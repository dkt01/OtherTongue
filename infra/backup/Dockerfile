# age for the database backup (docs/deploy.md, "Database backups"). The host needs only Docker.
# Build once on each computer that runs backup.sh or restore-test.sh:
#   docker build -t othertongue-backup-age:local infra/backup
# Update the base tag, its digest and the age version by hand (docs/dependencies.md).
FROM golang:1.26-alpine@sha256:d8fb4fff81351d1107e8cf6e1e542e556dcb78bb55e70631c65813e4a4e685dd AS build
# Go checks the module against the public checksum database.
RUN CGO_ENABLED=0 GOBIN=/out go install -trimpath \
  filippo.io/age/cmd/age@v1.4.0 filippo.io/age/cmd/age-keygen@v1.4.0

FROM scratch
COPY --from=build /out/age /out/age-keygen /
USER 65534:65534
ENTRYPOINT ["/age"]
