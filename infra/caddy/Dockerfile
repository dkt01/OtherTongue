FROM caddy:2.11.9@sha256:4851e54a46b206517c574821bb5cc67f170d2156041e9fbc4c9193b45e84a75b
COPY infra/caddy/Caddyfile /etc/caddy/Caddyfile
COPY apps/web/dist/ /srv/
USER 10001:10001
EXPOSE 8081
