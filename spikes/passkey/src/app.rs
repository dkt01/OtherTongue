//! HTTP handlers and in-memory state for the spike.

use std::collections::HashMap;
use std::sync::{Arc, Mutex, MutexGuard};
use std::time::{Duration, Instant};

use axum::extract::{Request, State};
use axum::http::{HeaderMap, HeaderValue, Method, StatusCode, header};
use axum::middleware::{self, Next};
use axum::response::{Html, IntoResponse, Response};
use axum::routing::{get, post};
use axum::{Json, Router};
use serde::{Deserialize, Serialize};
use serde_json::json;
use uuid::Uuid;
use webauthn_rs::prelude::{
    CreationChallengeResponse, DiscoverableAuthentication, Passkey, PasskeyAuthentication,
    PasskeyRegistration, PublicKeyCredential, RegisterPublicKeyCredential,
    RequestChallengeResponse, Webauthn, WebauthnBuilder,
};

use crate::store::ExpiringStore;
use crate::{Config, password, username};

/// WebAuthn ceremony timeout. The ceremony store uses the same TTL.
const CEREMONY_TTL: Duration = Duration::from_secs(300);
/// Absolute session lifetime for the spike. Production adds idle timeout.
const SESSION_TTL: Duration = Duration::from_secs(12 * 60 * 60);
const SESSION_COOKIE: &str = "ot_session";

// ---------- errors ----------

#[derive(Debug)]
pub struct ApiError {
    status: StatusCode,
    code: &'static str,
    detail: Option<String>,
}

impl ApiError {
    fn new(status: StatusCode, code: &'static str) -> Self {
        Self {
            status,
            code,
            detail: None,
        }
    }
    fn bad(code: &'static str) -> Self {
        Self::new(StatusCode::BAD_REQUEST, code)
    }
    fn internal() -> Self {
        Self::new(StatusCode::INTERNAL_SERVER_ERROR, "internal")
    }
    /// One generic code for every login failure. Do not tell the caller
    /// whether the username, the password or the passkey was wrong.
    fn login_failed() -> Self {
        Self::new(StatusCode::UNAUTHORIZED, "login_failed")
    }
    fn with_detail(mut self, d: String) -> Self {
        self.detail = Some(d);
        self
    }
}

impl IntoResponse for ApiError {
    fn into_response(self) -> Response {
        let body = json!({ "error": self.code, "detail": self.detail });
        (self.status, Json(body)).into_response()
    }
}

impl From<username::UsernameError> for ApiError {
    fn from(e: username::UsernameError) -> Self {
        let err = ApiError::bad(e.code());
        match e {
            username::UsernameError::DisallowedChar(c) => {
                err.with_detail(format!("U+{:04X}", c as u32))
            }
            _ => err,
        }
    }
}

impl From<password::PasswordError> for ApiError {
    fn from(e: password::PasswordError) -> Self {
        match e {
            password::PasswordError::TooShort | password::PasswordError::TooLong => {
                ApiError::bad(e.code())
            }
            password::PasswordError::MalformedHash | password::PasswordError::Hashing => {
                ApiError::internal()
            }
        }
    }
}

type ApiResult<T> = Result<T, ApiError>;

// ---------- state ----------

struct User {
    id: Uuid,
    canonical: String,
    display_name: String,
    passkeys: Vec<Passkey>,
    password_hash: Option<String>,
}

struct PendingRegistration {
    user_id: Uuid,
    /// `Some` when this ceremony creates a new account.
    new_account: Option<NewAccount>,
    state: PasskeyRegistration,
}

struct NewAccount {
    name: username::Username,
    display_name: String,
}

struct PendingLogin {
    user_id: Uuid,
    state: PasskeyAuthentication,
}

#[derive(Default)]
struct Directory {
    users: HashMap<Uuid, User>,
    by_name: HashMap<String, Uuid>,
    by_skeleton: HashMap<String, Uuid>,
    /// Credential ID -> owner. A credential ID must belong to one account.
    cred_owner: HashMap<Vec<u8>, Uuid>,
}

impl Directory {
    fn name_conflict(&self, name: &username::Username) -> Option<ApiError> {
        if self.by_name.contains_key(&name.canonical) {
            return Some(ApiError::new(StatusCode::CONFLICT, "username_taken"));
        }
        if self.by_skeleton.contains_key(&name.skeleton) {
            return Some(ApiError::new(StatusCode::CONFLICT, "username_confusable"));
        }
        None
    }

    fn add_user(&mut self, id: Uuid, name: username::Username, display_name: String) {
        self.by_name.insert(name.canonical.clone(), id);
        self.by_skeleton.insert(name.skeleton, id);
        self.users.insert(
            id,
            User {
                id,
                canonical: name.canonical,
                display_name,
                passkeys: Vec::new(),
                password_hash: None,
            },
        );
    }

    fn find_by_name(&self, canonical: &str) -> Option<&User> {
        self.by_name
            .get(canonical)
            .and_then(|id| self.users.get(id))
    }
}

struct Inner {
    dir: Directory,
    registrations: ExpiringStore<PendingRegistration>,
    logins: ExpiringStore<PendingLogin>,
    discoverable: ExpiringStore<DiscoverableAuthentication>,
    sessions: ExpiringStore<Uuid>,
}

pub struct AppState {
    webauthn: Webauthn,
    allowed_origins: Vec<String>,
    secure_cookie: bool,
    /// Verified when a username does not exist, to keep timing uniform.
    dummy_hash: String,
    inner: Mutex<Inner>,
}

impl AppState {
    pub fn new(config: &Config) -> Result<Arc<Self>, String> {
        let mut builder = WebauthnBuilder::new(&config.rp_id, &config.rp_origin)
            .map_err(|e| format!("RP ID {:?} does not match origin: {e}", config.rp_id))?
            .rp_name("Other Tongue (spike)")
            .timeout(CEREMONY_TTL);
        for o in &config.extra_origins {
            builder = builder.append_allowed_origin(o);
        }
        let webauthn = builder.build().map_err(|e| e.to_string())?;

        let mut allowed_origins = vec![config.rp_origin.origin().ascii_serialization()];
        allowed_origins.extend(
            config
                .extra_origins
                .iter()
                .map(|o| o.origin().ascii_serialization()),
        );

        let dummy_hash = password::dummy_hash().map_err(|e| format!("{e:?}"))?;

        Ok(Arc::new(Self {
            webauthn,
            allowed_origins,
            secure_cookie: config.rp_origin.scheme() == "https",
            dummy_hash,
            inner: Mutex::new(Inner {
                dir: Directory::default(),
                registrations: ExpiringStore::new(CEREMONY_TTL),
                logins: ExpiringStore::new(CEREMONY_TTL),
                discoverable: ExpiringStore::new(CEREMONY_TTL),
                sessions: ExpiringStore::new(SESSION_TTL),
            }),
        }))
    }

    /// Never hold this guard across an `.await`.
    fn lock(&self) -> ApiResult<MutexGuard<'_, Inner>> {
        self.inner.lock().map_err(|_| ApiError::internal())
    }

    fn session_cookie(&self, token: &str) -> HeaderValue {
        let secure = if self.secure_cookie { "; Secure" } else { "" };
        let v = format!(
            "{SESSION_COOKIE}={token}; HttpOnly; SameSite=Lax; Path=/; Max-Age={}{secure}",
            SESSION_TTL.as_secs()
        );
        // Token is hex, so the value is always a valid header.
        HeaderValue::from_str(&v).unwrap_or_else(|_| HeaderValue::from_static(""))
    }

    fn clear_cookie(&self) -> HeaderValue {
        HeaderValue::from_static("ot_session=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0")
    }
}

type Shared = Arc<AppState>;

fn session_token(headers: &HeaderMap) -> Option<String> {
    let raw = headers.get(header::COOKIE)?.to_str().ok()?;
    raw.split(';').map(str::trim).find_map(|kv| {
        let (k, v) = kv.split_once('=')?;
        (k == SESSION_COOKIE).then(|| v.to_string())
    })
}

fn current_user(inner: &Inner, headers: &HeaderMap) -> Option<Uuid> {
    let token = session_token(headers)?;
    inner.sessions.get(&token, Instant::now()).copied()
}

/// Make a new session and return the response with its cookie.
/// A new token on every login stops session fixation.
fn login_response(state: &AppState, inner: &mut Inner, user_id: Uuid) -> Response {
    let token = inner.sessions.insert(user_id, Instant::now());
    let name = inner
        .dir
        .users
        .get(&user_id)
        .map(|u| u.display_name.clone())
        .unwrap_or_default();
    let mut resp = Json(json!({ "ok": true, "username": name })).into_response();
    resp.headers_mut()
        .insert(header::SET_COOKIE, state.session_cookie(&token));
    resp
}

// ---------- router ----------

pub fn router(state: Shared) -> Router {
    Router::new()
        .route("/", get(index))
        .route("/app.js", get(app_js))
        .route("/api/me", get(me))
        .route("/api/logout", post(logout))
        .route("/api/passkey/register/start", post(register_start))
        .route("/api/passkey/register/finish", post(register_finish))
        .route("/api/passkey/login/start", post(login_start))
        .route("/api/passkey/login/finish", post(login_finish))
        .route("/api/passkey/discoverable/start", post(discoverable_start))
        .route(
            "/api/passkey/discoverable/finish",
            post(discoverable_finish),
        )
        .route("/api/password/signup", post(password_signup))
        .route("/api/password/login", post(password_login))
        .route("/api/password/set", post(password_set))
        .layer(middleware::from_fn_with_state(state.clone(), check_origin))
        .with_state(state)
}

/// CSRF defence in depth: every non-GET request must carry an `Origin`
/// header equal to a configured origin. SameSite=Lax cookies and the JSON
/// content type (which forces a CORS preflight) are the other two layers.
async fn check_origin(State(state): State<Shared>, req: Request, next: Next) -> Response {
    if req.method() != Method::GET && req.method() != Method::HEAD {
        let ok = req
            .headers()
            .get(header::ORIGIN)
            .and_then(|v| v.to_str().ok())
            .is_some_and(|o| state.allowed_origins.iter().any(|a| a == o));
        if !ok {
            return ApiError::new(StatusCode::FORBIDDEN, "bad_origin").into_response();
        }
    }
    next.run(req).await
}

async fn index() -> Html<&'static str> {
    Html(include_str!("../static/index.html"))
}

async fn app_js() -> impl IntoResponse {
    (
        [(header::CONTENT_TYPE, "text/javascript; charset=utf-8")],
        include_str!("../static/app.js"),
    )
}

async fn me(State(state): State<Shared>, headers: HeaderMap) -> ApiResult<Json<serde_json::Value>> {
    let inner = state.lock()?;
    let id = current_user(&inner, &headers)
        .ok_or_else(|| ApiError::new(StatusCode::UNAUTHORIZED, "not_logged_in"))?;
    let u = inner.dir.users.get(&id).ok_or_else(ApiError::internal)?;
    Ok(Json(json!({
        "user_id": u.id,
        "username": u.display_name,
        "canonical": u.canonical,
        "passkeys": u.passkeys.len(),
        "has_password": u.password_hash.is_some(),
    })))
}

async fn logout(State(state): State<Shared>, headers: HeaderMap) -> ApiResult<Response> {
    if let Some(token) = session_token(&headers) {
        state.lock()?.sessions.remove(&token);
    }
    let mut resp = Json(json!({ "ok": true })).into_response();
    resp.headers_mut()
        .insert(header::SET_COOKIE, state.clear_cookie());
    Ok(resp)
}

// ---------- passkey registration ----------

#[derive(Deserialize)]
struct RegisterStartReq {
    /// Required when not logged in (new account). Ignored when logged in
    /// (adds a passkey to the current account).
    username: Option<String>,
}

#[derive(Serialize)]
struct RegisterStartResp {
    ceremony_id: String,
    options: CreationChallengeResponse,
}

async fn register_start(
    State(state): State<Shared>,
    headers: HeaderMap,
    Json(req): Json<RegisterStartReq>,
) -> ApiResult<Json<RegisterStartResp>> {
    let mut inner = state.lock()?;
    let now = Instant::now();

    let (user_id, user_name, display, exclude, new_account) =
        if let Some(id) = current_user(&inner, &headers) {
            let u = inner.dir.users.get(&id).ok_or_else(ApiError::internal)?;
            let exclude = u.passkeys.iter().map(|p| p.cred_id().clone()).collect();
            (
                id,
                u.canonical.clone(),
                u.display_name.clone(),
                Some(exclude),
                None,
            )
        } else {
            let raw = req
                .username
                .ok_or_else(|| ApiError::bad("username_required"))?;
            let name = username::normalize(&raw)?;
            if let Some(err) = inner.dir.name_conflict(&name) {
                return Err(err);
            }
            let display = raw.trim().to_string();
            (
                Uuid::new_v4(),
                name.canonical.clone(),
                display.clone(),
                None,
                Some(NewAccount {
                    name,
                    display_name: display,
                }),
            )
        };

    let (options, reg_state) = state
        .webauthn
        .start_passkey_registration(user_id, &user_name, &display, exclude)
        .map_err(|e| {
            tracing::warn!("start_passkey_registration failed: {e}");
            ApiError::internal()
        })?;

    let ceremony_id = inner.registrations.insert(
        PendingRegistration {
            user_id,
            new_account,
            state: reg_state,
        },
        now,
    );
    Ok(Json(RegisterStartResp {
        ceremony_id,
        options,
    }))
}

#[derive(Deserialize)]
struct RegisterFinishReq {
    ceremony_id: String,
    credential: RegisterPublicKeyCredential,
}

async fn register_finish(
    State(state): State<Shared>,
    Json(req): Json<RegisterFinishReq>,
) -> ApiResult<Response> {
    let mut inner = state.lock()?;
    let pending = inner
        .registrations
        .take(&req.ceremony_id, Instant::now())
        .ok_or_else(|| ApiError::bad("ceremony_expired"))?;

    let passkey = state
        .webauthn
        .finish_passkey_registration(&req.credential, &pending.state)
        .map_err(|e| {
            tracing::info!("passkey registration rejected: {e}");
            ApiError::bad("passkey_rejected").with_detail(e.to_string())
        })?;

    let cred_id = passkey.cred_id().clone();
    if inner.dir.cred_owner.contains_key(&cred_id) {
        return Err(ApiError::new(
            StatusCode::CONFLICT,
            "credential_already_registered",
        ));
    }

    if let Some(acct) = pending.new_account {
        // Check again: another ceremony could have taken the name.
        if let Some(err) = inner.dir.name_conflict(&acct.name) {
            return Err(err);
        }
        inner
            .dir
            .add_user(pending.user_id, acct.name, acct.display_name);
    }
    let user = inner
        .dir
        .users
        .get_mut(&pending.user_id)
        .ok_or_else(ApiError::internal)?;
    user.passkeys.push(passkey);
    inner.dir.cred_owner.insert(cred_id, pending.user_id);
    tracing::info!(user_id = %pending.user_id, "passkey registered");

    Ok(login_response(&state, &mut inner, pending.user_id))
}

// ---------- passkey login with username ----------

#[derive(Deserialize)]
struct LoginStartReq {
    username: String,
}

#[derive(Serialize)]
struct LoginStartResp {
    ceremony_id: String,
    options: RequestChallengeResponse,
}

async fn login_start(
    State(state): State<Shared>,
    Json(req): Json<LoginStartReq>,
) -> ApiResult<Json<LoginStartResp>> {
    let canonical = username::canonicalize(&req.username);
    let mut inner = state.lock()?;
    // NOTE: this path reveals whether a username has passkeys. The
    // discoverable flow below does not. See the spike report.
    let user = inner
        .dir
        .find_by_name(&canonical)
        .filter(|u| !u.passkeys.is_empty())
        .ok_or_else(ApiError::login_failed)?;
    let user_id = user.id;
    let (options, auth_state) = state
        .webauthn
        .start_passkey_authentication(&user.passkeys)
        .map_err(|e| {
            tracing::warn!("start_passkey_authentication failed: {e}");
            ApiError::internal()
        })?;
    let ceremony_id = inner.logins.insert(
        PendingLogin {
            user_id,
            state: auth_state,
        },
        Instant::now(),
    );
    Ok(Json(LoginStartResp {
        ceremony_id,
        options,
    }))
}

#[derive(Deserialize)]
struct LoginFinishReq {
    ceremony_id: String,
    credential: PublicKeyCredential,
}

async fn login_finish(
    State(state): State<Shared>,
    Json(req): Json<LoginFinishReq>,
) -> ApiResult<Response> {
    let mut inner = state.lock()?;
    let pending = inner
        .logins
        .take(&req.ceremony_id, Instant::now())
        .ok_or_else(|| ApiError::bad("ceremony_expired"))?;
    let result = state
        .webauthn
        .finish_passkey_authentication(&req.credential, &pending.state)
        .map_err(|e| {
            tracing::info!("passkey login rejected: {e}");
            ApiError::login_failed()
        })?;
    let user = inner
        .dir
        .users
        .get_mut(&pending.user_id)
        .ok_or_else(ApiError::login_failed)?;
    // Store the new counter and backup flags. webauthn-rs already rejected
    // a counter that went backwards (possible cloned authenticator).
    for pk in user.passkeys.iter_mut() {
        pk.update_credential(&result);
    }
    tracing::info!(user_id = %pending.user_id, uv = result.user_verified(), "passkey login");
    Ok(login_response(&state, &mut inner, pending.user_id))
}

// ---------- discoverable (usernameless) login ----------

async fn discoverable_start(State(state): State<Shared>) -> ApiResult<Json<LoginStartResp>> {
    // webauthn-rs sets mediation = "conditional" in the options. The page
    // removes it for the button flow (modal dialog) and keeps it for the
    // autofill flow.
    let (options, disc_state) =
        state
            .webauthn
            .start_discoverable_authentication()
            .map_err(|e| {
                tracing::warn!("start_discoverable_authentication failed: {e}");
                ApiError::internal()
            })?;
    let ceremony_id = state
        .lock()?
        .discoverable
        .insert(disc_state, Instant::now());
    Ok(Json(LoginStartResp {
        ceremony_id,
        options,
    }))
}

async fn discoverable_finish(
    State(state): State<Shared>,
    Json(req): Json<LoginFinishReq>,
) -> ApiResult<Response> {
    let mut inner = state.lock()?;
    let disc_state = inner
        .discoverable
        .take(&req.ceremony_id, Instant::now())
        .ok_or_else(|| ApiError::bad("ceremony_expired"))?;

    // The authenticator returns the user handle (our user UUID) and the
    // credential ID. Both must match our records.
    let (user_id, cred_id) = state
        .webauthn
        .identify_discoverable_authentication(&req.credential)
        .map_err(|_| ApiError::login_failed())?;
    if inner.dir.cred_owner.get(cred_id) != Some(&user_id) {
        return Err(ApiError::login_failed());
    }
    let user = inner
        .dir
        .users
        .get_mut(&user_id)
        .ok_or_else(ApiError::login_failed)?;
    let pk = user
        .passkeys
        .iter()
        .find(|p| p.cred_id().as_slice() == cred_id)
        .ok_or_else(ApiError::login_failed)?;
    let result = state
        .webauthn
        .finish_discoverable_authentication_v2(&req.credential, disc_state, pk)
        .map_err(|e| {
            tracing::info!("discoverable login rejected: {e}");
            ApiError::login_failed()
        })?;
    for pk in user.passkeys.iter_mut() {
        pk.update_credential(&result);
    }
    tracing::info!(user_id = %user_id, "discoverable passkey login");
    Ok(login_response(&state, &mut inner, user_id))
}

// ---------- password fallback ----------

#[derive(Deserialize)]
struct PasswordReq {
    username: String,
    password: String,
}

async fn password_signup(
    State(state): State<Shared>,
    Json(req): Json<PasswordReq>,
) -> ApiResult<Response> {
    let name = username::normalize(&req.username)?;
    password::check_policy(&req.password)?;
    if let Some(err) = state.lock()?.dir.name_conflict(&name) {
        return Err(err);
    }
    // Hash outside the lock and off the async worker threads.
    let pw = req.password;
    let phc = tokio::task::spawn_blocking(move || password::hash(&pw))
        .await
        .map_err(|_| ApiError::internal())??;

    let mut inner = state.lock()?;
    if let Some(err) = inner.dir.name_conflict(&name) {
        return Err(err);
    }
    let id = Uuid::new_v4();
    inner
        .dir
        .add_user(id, name, req.username.trim().to_string());
    if let Some(u) = inner.dir.users.get_mut(&id) {
        u.password_hash = Some(phc);
    }
    tracing::info!(user_id = %id, "password account created");
    Ok(login_response(&state, &mut inner, id))
}

async fn password_login(
    State(state): State<Shared>,
    Json(req): Json<PasswordReq>,
) -> ApiResult<Response> {
    let canonical = username::canonicalize(&req.username);
    let (user_id, phc) = {
        let inner = state.lock()?;
        match inner.dir.find_by_name(&canonical) {
            Some(u) => (
                Some(u.id),
                u.password_hash
                    .clone()
                    .unwrap_or_else(|| state.dummy_hash.clone()),
            ),
            None => (None, state.dummy_hash.clone()),
        }
    };
    // Always run one argon2 verify, so timing is similar for unknown users.
    let pw = req.password;
    let ok = tokio::task::spawn_blocking(move || password::verify(&pw, &phc))
        .await
        .map_err(|_| ApiError::internal())??;
    match (ok, user_id) {
        (true, Some(id)) => {
            let mut inner = state.lock()?;
            tracing::info!(user_id = %id, "password login");
            Ok(login_response(&state, &mut inner, id))
        }
        _ => Err(ApiError::login_failed()),
    }
}

#[derive(Deserialize)]
struct PasswordSetReq {
    password: String,
}

/// Add or replace the password of the logged-in user. Production must ask
/// for re-authentication (passkey or old password) first.
async fn password_set(
    State(state): State<Shared>,
    headers: HeaderMap,
    Json(req): Json<PasswordSetReq>,
) -> ApiResult<Json<serde_json::Value>> {
    let user_id = {
        let inner = state.lock()?;
        current_user(&inner, &headers)
            .ok_or_else(|| ApiError::new(StatusCode::UNAUTHORIZED, "not_logged_in"))?
    };
    let pw = req.password;
    let phc = tokio::task::spawn_blocking(move || password::hash(&pw))
        .await
        .map_err(|_| ApiError::internal())??;
    let mut inner = state.lock()?;
    let u = inner
        .dir
        .users
        .get_mut(&user_id)
        .ok_or_else(ApiError::internal)?;
    u.password_hash = Some(phc);
    Ok(Json(json!({ "ok": true })))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn cfg(rp_id: &str, origin: &str) -> Config {
        Config {
            rp_id: rp_id.into(),
            rp_origin: webauthn_rs::prelude::Url::parse(origin).unwrap(),
            extra_origins: vec![],
            bind: "127.0.0.1:0".into(),
        }
    }

    #[test]
    fn localhost_rp_is_accepted() {
        assert!(AppState::new(&cfg("localhost", "http://localhost:8080")).is_ok());
    }

    #[test]
    fn ip_address_origin_is_rejected() {
        // WebAuthn RP IDs must be domains. 127.0.0.1 does not work.
        assert!(AppState::new(&cfg("127.0.0.1", "http://127.0.0.1:8080")).is_err());
    }

    #[test]
    fn rp_id_must_be_suffix_of_origin_host() {
        assert!(AppState::new(&cfg("othertongue.net", "https://app.othertongue.net")).is_ok());
        assert!(AppState::new(&cfg("othertongue.net", "https://ot.duckdns.org")).is_err());
    }

    #[test]
    fn secure_cookie_only_on_https() {
        let http = AppState::new(&cfg("localhost", "http://localhost:8080")).unwrap();
        let https = AppState::new(&cfg("othertongue.net", "https://othertongue.net")).unwrap();
        let c1 = http.session_cookie("ab").to_str().unwrap().to_string();
        let c2 = https.session_cookie("ab").to_str().unwrap().to_string();
        assert!(!c1.contains("Secure"));
        assert!(c2.contains("; Secure"));
        assert!(c1.contains("HttpOnly") && c1.contains("SameSite=Lax"));
    }

    #[test]
    fn session_cookie_is_parsed_from_header() {
        let mut h = HeaderMap::new();
        h.insert(
            header::COOKIE,
            HeaderValue::from_static("a=1; ot_session=deadbeef; b=2"),
        );
        assert_eq!(session_token(&h).as_deref(), Some("deadbeef"));
        assert_eq!(session_token(&HeaderMap::new()), None);
    }
}
