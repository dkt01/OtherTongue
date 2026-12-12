FROM rust:1.100.1-bookworm@sha256:e8e9a26557403bec5a37ba8b0c3f57ec0992f984ade7dee820071ab418a86b85 AS build
WORKDIR /src
COPY Cargo.toml Cargo.lock rust-toolchain.toml ./
COPY .sqlx ./.sqlx
COPY apps/api ./apps/api
RUN SQLX_OFFLINE=true cargo build --release --locked -p othertongue-api

FROM gcr.io/distroless/cc-debian12:nonroot@sha256:9dac0a79194e45a7da0158a9c6da57b217585af0786db3845d1f0ec1a0dd182f
COPY --from=build /src/target/release/othertongue-api /usr/local/bin/othertongue-api
COPY --from=build /src/apps/api/data/NOTICE.txt /usr/share/doc/othertongue-api/NOTICE.txt
USER 10001:10001
ENV OT_API_ADDR=0.0.0.0:8080 OT_LOG_FORMAT=json
EXPOSE 8080
ENTRYPOINT ["/usr/local/bin/othertongue-api"]
