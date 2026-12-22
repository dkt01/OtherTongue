# The dependency layer. It changes only when a manifest, the lock file or the toolchain changes, so
# a build cache can keep it (docs/building.md, "API image build cache").
# Slim base: the CI cache and the pull are smaller, and the build needs no package beyond the C
# compiler that slim has.
FROM rust:1.100.1-slim-bookworm@sha256:e7e97f5b70b6b2ddad4aa07a235d2cf56863618ea254483aebf9e93fbac6f3bc AS deps
WORKDIR /src
COPY Cargo.toml Cargo.lock rust-toolchain.toml ./
COPY apps/api/Cargo.toml ./apps/api/
# Stub sources, so that Cargo compiles the dependencies. The stub build prints "unused dependency"
# warnings, which are expected. `cargo clean` then removes the stub binary and library: without
# that, Cargo can treat them as newer than the real sources and keep them.
RUN mkdir -p apps/api/src \
 && touch apps/api/src/lib.rs \
 && echo 'fn main() {}' > apps/api/src/main.rs \
 && cargo build --release --locked -p othertongue-api \
 && cargo clean --release -p othertongue-api \
 && rm -rf apps/api/src

FROM deps AS build
COPY .sqlx ./.sqlx
COPY apps/api ./apps/api
# The API includes the event schema files in the binary.
COPY schemas ./schemas
# The lesson allowlist of problem reports is in the binary.
COPY content/shipped-ids.json ./content/
# Optimization level of the API crate only, not of the dependencies. A release keeps 3. CI passes 0
# for a pull request and a push to main, to compile faster (docs/building.md).
ARG APP_OPT_LEVEL=3
RUN SQLX_OFFLINE=true cargo build --release --locked -p othertongue-api \
    --config "profile.release.package.othertongue-api.opt-level=${APP_OPT_LEVEL}"

FROM gcr.io/distroless/cc-debian12:nonroot@sha256:9dac0a79194e45a7da0158a9c6da57b217585af0786db3845d1f0ec1a0dd182f
COPY --from=build /src/target/release/othertongue-api /usr/local/bin/othertongue-api
COPY --from=build /src/apps/api/data/NOTICE.txt /usr/share/doc/othertongue-api/NOTICE.txt
USER 10001:10001
ENV OT_API_ADDR=0.0.0.0:8080 OT_LOG_FORMAT=json
EXPOSE 8080
ENTRYPOINT ["/usr/local/bin/othertongue-api"]
