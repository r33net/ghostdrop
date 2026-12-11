# ghostdrop: page and PHP API in one small image (Alpine, Apache, PHP 8.4).
# Apache listens on port 80 without TLS; a reverse proxy in front terminates
# HTTPS. Ready-made compose files and instructions: docker/README.md
#
# Build from the repository root:
#   docker build -f docker/Dockerfile -t ghostdrop .
# Several platforms at once (needs buildx, and emulation for the foreign
# platform, once per host: docker run --privileged --rm tonistiigi/binfmt --install all):
#   docker buildx build -f docker/Dockerfile --platform linux/amd64,linux/arm64 -t ghostdrop .
FROM alpine:3.25

ARG VERSION=dev
ARG REVISION=unknown
ARG CREATED=unknown
LABEL org.opencontainers.image.title="ghostdrop" \
      org.opencontainers.image.description="One-time links for passwords, keys and other secrets, encrypted in the browser" \
      org.opencontainers.image.url="https://ghostdrop.de" \
      org.opencontainers.image.documentation="https://ghostdrop.de/docs/docker/" \
      org.opencontainers.image.source="https://github.com/r33net/ghostdrop" \
      org.opencontainers.image.licenses="Apache-2.0" \
      org.opencontainers.image.version="${VERSION}" \
      org.opencontainers.image.revision="${REVISION}" \
      org.opencontainers.image.created="${CREATED}"

# Only what ghostdrop needs: Apache, the PHP core (hash, json, random), ctype
# and OPcache. No compiler, no curl, no further PHP extensions.
# The upgrade pulls security fixes that are newer than the base image.
RUN apk upgrade --no-cache \
 && apk add --no-cache apache2 php84 php84-apache2 php84-ctype php84-opcache \
 && rm -rf /etc/apache2/conf.d /var/www/localhost \
 && install -d -o apache -g apache -m 700 /var/lib/ghostdrop \
 && install -d -m 755 /run/apache2

COPY docker/httpd.conf /etc/apache2/httpd.conf
COPY docker/php.ini /etc/php84/conf.d/99-ghostdrop.ini
COPY docker/config.php /etc/ghostdrop/config.php
COPY docker/entrypoint.sh /usr/local/bin/ghostdrop-entrypoint
COPY public/ /var/www/html/
COPY api/index.php api/lib.php api/cleanup.php /var/www/html/api/
RUN chmod 755 /usr/local/bin/ghostdrop-entrypoint \
 && GHOSTDROP_IP_HEADER=X-Forwarded-For GHOSTDROP_TRUSTED_PROXIES=127.0.0.1 httpd -t

ENV GHOSTDROP_CONFIG=/etc/ghostdrop/config.php
VOLUME /var/lib/ghostdrop
EXPOSE 80
# Apache finishes running requests and stops on SIGWINCH.
STOPSIGNAL SIGWINCH

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD wget -q -O /dev/null "http://127.0.0.1/api/?a=info" || exit 1

ENTRYPOINT ["/usr/local/bin/ghostdrop-entrypoint"]
