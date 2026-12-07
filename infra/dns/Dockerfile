# DNS updater for the app host record (bead OtherTongue-uei.52, ADR-0005 section 4).
# Base image: Alpine 3.22, pinned by digest. To update the pin, see docs/deploy.md ("DNS updater").
FROM alpine:3.22@sha256:49340b346798875b5592e5d420241f2f9cfba5f47e62ebb1446a1b34734e898f

RUN apk add --no-cache curl ca-certificates \
 && adduser -D -H -u 10001 -s /sbin/nologin updater

COPY --chmod=0555 update.sh /usr/local/bin/update.sh

USER 10001:10001
ENTRYPOINT ["/usr/local/bin/update.sh"]
