![ghostdrop](https://raw.githubusercontent.com/r33net/ghostdrop/main/docs/logo-128.png)

# ghostdrop

Share passwords, API keys and confidential text through a one-time link,
encrypted and without sign-up. The browser encrypts the secret before it
leaves the device; the server stores ciphertext only and deletes it on the
first read. A request mode uses X-Wing (ML-KEM-768 and
X25519), so a recorded handover stays safe against a future quantum computer.
A chat for two uses the same key exchange and leaves nothing behind once
it ends.

This image runs your own instance: Alpine, Apache and the PHP backend, about
11 MB to download, for `linux/amd64` and `linux/arm64`.

- Live instance and documentation: [ghostdrop.de](https://ghostdrop.de) · [Docs](https://ghostdrop.de/docs/docker/)
- Source code and issues: [github.com/r33net/ghostdrop](https://github.com/r33net/ghostdrop)
- Also on GHCR: `ghcr.io/r33net/ghostdrop`
- License: Apache-2.0

## Try it

```sh
docker run -d --name ghostdrop -p 127.0.0.1:8080:80 \
  -v ghostdrop-data:/var/lib/ghostdrop r33net/ghostdrop
```

Open `http://localhost:8080`. That works on your own machine only: the
encryption in the browser (WebCrypto) needs HTTPS for every other address.

## Run it with HTTPS

The container speaks plain HTTP on port 80. A reverse proxy in front handles
HTTPS. The repository has three compose files; you need one of them and the
`.env` file, no clone:

| You have | Use | File |
|---|---|---|
| a server with ports 80 and 443 free | Traefik with Let's Encrypt | `compose.traefik.yml` |
| the same, but you prefer nginx | nginx-proxy with acme-companion | `compose.nginx.yml` |
| a reverse proxy already | ghostdrop only, on `127.0.0.1:8080` | `compose.proxy.yml` |

```sh
mkdir ghostdrop && cd ghostdrop
curl -fsSLO https://raw.githubusercontent.com/r33net/ghostdrop/main/docker/compose.traefik.yml
curl -fsSL -o .env https://raw.githubusercontent.com/r33net/ghostdrop/main/docker/.env.example
nano .env               # set GHOSTDROP_DOMAIN and ACME_EMAIL
docker compose -f compose.traefik.yml up -d
```

The domain must point to the server before the start, so that Let's Encrypt
can issue the certificate.

## Settings

| Variable | Default | Meaning |
|---|---|---|
| `GHOSTDROP_TTL_OPTIONS` | `3600,86400,604800` | validity choices in seconds |
| `GHOSTDROP_POW_BITS` | `16` | proof of work for write requests, `0` = off |
| `GHOSTDROP_RATE_WRITE` | `30` | write requests per client and hour, `0` = no limit |
| `GHOSTDROP_RATE_READ` | `300` | read requests per client and hour, `0` = no limit |
| `GHOSTDROP_RATE_CHAT` | `10` | new chats per client and hour, `0` = no limit |
| `GHOSTDROP_RECEIPT_DAYS` | `7` | days a read receipt stays available after expiry |
| `GHOSTDROP_TRUSTED_PROXIES` | all private networks | proxies allowed to pass the client address |
| `GHOSTDROP_IP_HEADER` | `X-Forwarded-For` | header with the client address |

All settings: [docs](https://ghostdrop.de/docs/configuration/).

## Data and updates

- Encrypted entries live in `/var/lib/ghostdrop`. Keep that path on a volume.
  The server cannot read them; without the link they are useless.
- The container writes no access log, and the error log (`docker logs`)
  holds no client addresses. Turn off the access log of your proxy as well.
- Update: `docker compose -f compose.proxy.yml pull && docker compose -f compose.proxy.yml up -d` (with the name of your compose file). Open secrets are kept.

## Security

- Runs with `cap_drop: ALL` (four capabilities added back), `no-new-privileges`
  and a memory limit in the compose files. Apache works as user `apache`.
- No compiler and no curl in the image. PHP may not start programs or open URLs.
- Each release is scanned with Trivy and published with provenance and SBOM.
- Report vulnerabilities privately: [security policy](https://github.com/r33net/ghostdrop/security/policy).
