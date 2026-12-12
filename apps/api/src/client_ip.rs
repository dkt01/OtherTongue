//! The address of the client, for the rate limits (`docs/specs/auth.md`
//! section 6.1).
//!
//! `X-Forwarded-For` is read only when the TCP peer is the trusted proxy
//! (`OT_TRUSTED_PROXY`). Any other client could write what it likes there.
//! An address is personal data: nothing here logs one.

use std::convert::Infallible;
use std::net::{IpAddr, Ipv4Addr, Ipv6Addr, SocketAddr};

use axum::extract::{ConnectInfo, FromRequestParts};
use axum::http::{HeaderMap, request::Parts};

use crate::state::AppState;

const FORWARDED_FOR: &str = "x-forwarded-for";

/// The key of a client in the rate limits: an IPv4 address, or the /64 prefix
/// of an IPv6 address (ADR-0004 section 6, row "IP key").
#[derive(Clone, Copy, PartialEq, Eq, Hash)]
pub struct ClientIp(IpAddr);

impl std::fmt::Debug for ClientIp {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.write_str("ClientIp(<redacted>)")
    }
}

impl ClientIp {
    /// The key for `address`. An IPv4 address in IPv6 form counts as IPv4.
    pub fn new(address: IpAddr) -> Self {
        Self(match address.to_canonical() {
            IpAddr::V4(v4) => IpAddr::V4(v4),
            IpAddr::V6(v6) => IpAddr::V6(Ipv6Addr::from_bits(v6.to_bits() & (u128::MAX << 64))),
        })
    }

    /// The client of a request from the TCP peer `peer`, with `trusted` as the
    /// address of the proxy.
    fn resolve(peer: IpAddr, trusted: Option<IpAddr>, headers: &HeaderMap) -> Self {
        if trusted.is_none_or(|proxy| proxy.to_canonical() != peer.to_canonical()) {
            return Self::new(peer);
        }
        // The rightmost value of the last header is the one that the trusted
        // proxy wrote. The values before it came from the client.
        let forwarded = headers
            .get_all(FORWARDED_FOR)
            .iter()
            .next_back()
            .and_then(|value| value.to_str().ok())
            .and_then(|value| value.rsplit(',').next())
            .and_then(|value| value.trim().parse::<IpAddr>().ok());
        match forwarded {
            Some(client) => Self::new(client),
            None => {
                tracing::warn!(
                    "the trusted proxy sent no usable X-Forwarded-For; using its own address"
                );
                Self::new(peer)
            }
        }
    }
}

impl FromRequestParts<AppState> for ClientIp {
    type Rejection = Infallible;

    async fn from_request_parts(parts: &mut Parts, state: &AppState) -> Result<Self, Infallible> {
        // `serve` always gives the peer address. A router that is called with
        // none puts all requests under one key, so they share the limits.
        let Some(ConnectInfo(peer)) = parts.extensions.get::<ConnectInfo<SocketAddr>>() else {
            return Ok(Self::new(IpAddr::V4(Ipv4Addr::UNSPECIFIED)));
        };
        Ok(Self::resolve(
            peer.ip(),
            state.trusted_proxy,
            &parts.headers,
        ))
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use axum::http::HeaderValue;

    fn ip(text: &str) -> IpAddr {
        text.parse().unwrap()
    }

    fn headers(values: &[&str]) -> HeaderMap {
        let mut headers = HeaderMap::new();
        for value in values {
            headers.append(FORWARDED_FOR, HeaderValue::from_str(value).unwrap());
        }
        headers
    }

    fn client(peer: &str, trusted: Option<&str>, values: &[&str]) -> ClientIp {
        ClientIp::resolve(ip(peer), trusted.map(ip), &headers(values))
    }

    fn key(text: &str) -> ClientIp {
        ClientIp::new(ip(text))
    }

    #[test]
    fn the_trusted_proxy_gives_the_rightmost_value_of_the_last_header() {
        let proxy = Some("10.0.0.2");
        assert_eq!(client("10.0.0.2", proxy, &["192.0.2.1"]), key("192.0.2.1"));
        assert_eq!(
            client("10.0.0.2", proxy, &["203.0.113.9, 192.0.2.1"]),
            key("192.0.2.1")
        );
        assert_eq!(
            client(
                "10.0.0.2",
                proxy,
                &["203.0.113.9", "198.51.100.7,192.0.2.1 "]
            ),
            key("192.0.2.1")
        );
    }

    #[test]
    fn a_header_from_another_peer_is_ignored() {
        for trusted in [Some("10.0.0.2"), None] {
            assert_eq!(
                client("198.51.100.7", trusted, &["192.0.2.1"]),
                key("198.51.100.7"),
                "{trusted:?}"
            );
        }
    }

    #[test]
    fn a_missing_or_bad_value_from_the_proxy_gives_its_own_address() {
        for values in [
            &[][..],
            &[""],
            &["unknown"],
            &["192.0.2.1, unknown"],
            &["192.0.2.1,"],
            &["192.0.2.1:443"],
            // The last header counts, not an earlier good one.
            &["192.0.2.1", "nonsense"],
        ] {
            assert_eq!(
                client("10.0.0.2", Some("10.0.0.2"), values),
                key("10.0.0.2"),
                "{values:?}"
            );
        }
        let mut bytes = HeaderMap::new();
        bytes.insert(FORWARDED_FOR, HeaderValue::from_bytes(b"\xff").unwrap());
        assert_eq!(
            ClientIp::resolve(ip("10.0.0.2"), Some(ip("10.0.0.2")), &bytes),
            key("10.0.0.2")
        );
    }

    #[test]
    fn a_proxy_in_ipv6_form_of_an_ipv4_address_is_the_same_proxy() {
        assert_eq!(
            client("::ffff:10.0.0.2", Some("10.0.0.2"), &["192.0.2.1"]),
            key("192.0.2.1")
        );
        assert_eq!(key("::ffff:192.0.2.1"), key("192.0.2.1"));
    }

    #[test]
    fn an_ipv6_client_is_its_64_bit_prefix() {
        assert_eq!(key("2001:db8:1:2:aaaa::1"), key("2001:db8:1:2:ffff::9"));
        assert_ne!(key("2001:db8:1:2::1"), key("2001:db8:1:3::1"));
        assert_ne!(key("192.0.2.1"), key("192.0.2.2"));
    }

    #[test]
    fn debug_does_not_show_the_address() {
        assert_eq!(format!("{:?}", key("192.0.2.1")), "ClientIp(<redacted>)");
    }
}
