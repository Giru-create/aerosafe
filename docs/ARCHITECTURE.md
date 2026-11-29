# Architecture

This document describes the current AeroSafe implementation. It is an
application architecture overview, not a medical or security certification.

## Runtime boundaries

```mermaid
flowchart TB
  subgraph Browser
    UI[React UI]
    Profile[Family profile in local storage]
    Settings[Accessibility preferences in local storage]
    Cache[Ten-minute in-memory data cache]
    Impact[Deterministic impact model]
  end

  subgraph Providers
    Geo[Open-Meteo Geocoding]
    AQ[Open-Meteo Air Quality]
    Weather[Open-Meteo Forecast]
    Model[Google Gemini]
    Redis[(Redis)]
  end

  subgraph Server[Express server]
    Headers[Security headers and origin/method checks]
    Limits[Shared Redis rate limit in production]
    Schemas[Zod request and response schemas]
    Routes[Plan, chat, and explanation routes]
    Fallback[Rule-based plan and chat fallbacks]
  end

  UI -->|Search query| Geo
  UI -->|Selected coordinates| AQ
  UI -->|Selected coordinates| Weather
  Geo --> UI
  AQ --> UI
  Weather --> UI
  UI <--> Profile
  UI <--> Settings
  UI -->|Same-origin request| Headers
  Headers --> Limits --> Schemas --> Routes
  Limits -.-> Redis
  Routes -->|Server-side key; bounded request| Model
  Model --> Schemas
  Routes -->|Missing key, model error, or invalid plan| Fallback
  Schemas --> UI
  Fallback --> UI
  UI --> Impact
```

In development, the API's rate limiter is process-local. Production requires
`REDIS_URL`; requests fail closed if Redis cannot be reached. The server trusts
no forwarded IP headers by default. Configure `TRUST_PROXY_HOPS` only when the
proxy chain is controlled.

## Data flow

1. The browser searches Open-Meteo Geocoding directly, then requests current
   air-quality readings and a 48-hour air-quality forecast for selected
   coordinates. Weather data is requested separately and is optional.
2. The client validates provider payloads, normalizes pollutant/forecast data
   into an `AirQualitySnapshot`, and caches snapshots and location results for
   ten minutes in memory. If live air-quality data is unavailable, the UI can
   show an explicitly labeled demo snapshot.
3. The Family Risk Profile and accessibility preferences are saved in browser
   local storage. Creating a plan requires a user opt-in before selected
   location, air-quality, forecast, profile, and risk context are sent to the
   server.
4. Express applies security headers, API origin/method rules, a 200 KB JSON
   body limit, and AI-route rate limiting. Zod schemas validate every submitted
   route payload before handler logic uses it.
5. Where configured, the server sends bounded context to Gemini with
   server-only credentials and timeouts. Structured plan/explanation responses
   are schema-validated. Chat replies are treated as plain text and sanitized.
6. If Gemini is not configured or a plan/chat model request fails, deterministic
   rule-based responses keep the feature usable. Provider/model failures are
   not presented as live readings or guaranteed results.
7. The client recomputes plan impact fields using deterministic code. The model
   cannot supply authoritative exposure or emissions numbers.

## API routes

| Route                                        | Purpose                                    | Validation and fallback                                                          |
| -------------------------------------------- | ------------------------------------------ | -------------------------------------------------------------------------------- |
| `POST /api/daily-plan`                       | Generate a personalized day plan.          | Zod request/response validation; deterministic plan fallback.                    |
| `POST /api/chat`                             | Answer a grounded air-quality question.    | Zod request validation; plain-text Gemini response or context-based fallback.    |
| `POST /api/indoor-coach/explain`             | Explain deterministic indoor actions.      | Zod request/response validation; deterministic UI guidance remains available.    |
| `POST /api/sustainable-alternatives/explain` | Explain deterministic sustainable options. | Zod request/response validation; deterministic recommendations remain available. |

All API routes share the server's method and origin policy, request-size limit,
generic error handling, and rate-limit middleware. The API does not expose a
Gemini key or let a model replace deterministic recommendation/impact logic.

## Impact model

The model is pure and deterministic:

- Relative exposure proxy: sum of `outdoor minutes x matching hourly PM2.5 x
activity factor` for each schedule, then compare baseline and planned totals.
  Factors are rest `1.0`, walking `1.5`, and jogging `2.5`.
- Mask benefit: illustrative filter ranges only; not a wearer-level dose or
  health benefit.
- Indoor benefit: a qualitative label based on selected purifier, closed
  windows, and exhaust controls. No indoor PM2.5 percentage is inferred.
- Travel emissions: distance multiplied by a rounded passenger-kilometre
  factor, converted from grams to kilograms of CO2-equivalent.

Missing required inputs return unavailable results. These simplified models do
not capture personal breathing rate, route-level pollution, indoor measurements,
vehicle-specific conditions, health outcomes, or all relevant local factors.
Every user-facing estimate must be read with its limitation.

## Key modules

| Area                            | Responsibility                                                             |
| ------------------------------- | -------------------------------------------------------------------------- |
| `src/components/`               | Dashboard and feature pages/components.                                    |
| `src/contexts/` and `src/i18n/` | Persistent accessibility settings and English/Hindi catalogs.              |
| `src/hooks/`                    | Client state for air quality and daily plan generation.                    |
| `src/services/`                 | Provider/API clients, local persistence, caching, and impact calculations. |
| `src/services/impact/`          | Pure impact model and plan-impact recomputation.                           |
| `src/server/ai/`                | Gemini clients, grounded prompts, and Zod schemas.                         |
| `src/server/routes/`            | Validated Express handlers and route-specific rate limiters.               |
| `src/utils/`                    | Risk, AQI, recommendation, and deterministic fallback logic.               |
| `e2e/`                          | Chromium browser tests with network responses mocked using Playwright.     |

## Related documentation

- [Project setup and demo checklist](../README.md)
- [Threat model and deployment security](../SECURITY.md)
