# Security

## Threat model

AeroSafe accepts untrusted location, profile, chat, and planning data in a browser and sends selected context to same-origin API routes. The main risks are secret exposure, prompt injection, abusive AI/API usage, malformed or oversized requests, cross-origin requests, unsafe rendered content, and exposure of sensitive profile data.

## Mitigations

- `GEMINI_API_KEY` is read only by server-side code; keep it out of `VITE_*` variables and client bundles. `.env.example` contains placeholders only.
- API routes validate request payloads with Zod, limit JSON bodies to 200 KB, accept only POST requests, and return generic errors. AI calls use timeouts and rate limits.
- Production rate limiting requires a shared Redis service configured with `REDIS_URL`. Redis failures and missing production configuration fail closed with HTTP 503. Local development uses a process-local limiter only.
- Configure `APP_ORIGIN` to the exact public frontend origin. The server rejects other request origins and does not enable wildcard CORS.
- Configure `TRUST_PROXY_HOPS` only when the deployment proxy chain is known and controlled. The default is `0`, so client IP headers are not trusted by default.
- Responses set CSP, `X-Content-Type-Options`, `Referrer-Policy`, `X-Frame-Options`, and `Permissions-Policy`. React renders user/model text as text rather than HTML.
- Location queries are control-character-sanitized and length-limited. Geocoding and air-quality responses are schema-validated and cached for ten minutes.
- Playwright tests mock Open-Meteo and application API responses; they do not require live credentials.

## Deployment requirements and limitations

- Production AI endpoints remain unavailable until `REDIS_URL` points to a reachable, access-controlled Redis service. Use TLS and a restricted credential where supported.
- Rate limiting uses atomic Redis sliding windows keyed by a SHA-256 hash of Express's resolved client IP. Configure proxy hops carefully; incorrect proxy trust can cause requests to share or spoof an IP identity.
- The default development limiter is per-process and is not suitable for production or multi-instance deployments.
- CSP blocks inline styles, inline scripts, and `eval`; all app styling is served from the same origin.
- Open-Meteo is a third-party data provider; availability, coverage, and forecast accuracy are outside AeroSafe's control.
- The app stores the family profile in browser local storage. Do not use shared or public devices for sensitive profile information.
- This document is operational guidance, not a penetration-test certification. Reassess headers and infrastructure settings when deployment architecture changes.
