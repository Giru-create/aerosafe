# AeroSafe

**Breathe smarter. Plan safer. Live cleaner.**

AeroSafe helps families navigate urban air pollution with grounded, personalized
daily plans, practical indoor guidance, and lower-emission routine options.

## Problem and solution

Severe winter smog can disrupt school, work, travel, exercise, and household
routines. Generic air-quality readings do not explain how a family might adapt
its day, and environmental guidance can be difficult to act on when time,
transport, and household resources are limited.

AeroSafe combines current and forecast air-quality data with an optional
on-device family profile and routine details. It offers personalized low-emission
routines, indoor air hacks, sustainable alternatives, and an Impact Explainer
that shows transparent estimates alongside their assumptions. Its guidance is
general information, not medical advice.

## Features

- Search locations and view current AQI, pollutant readings, and a 48-hour
  Open-Meteo air-quality forecast.
- See a deterministic family risk assessment based on supplied readings and
  profile details.
- Generate a personalized Daily Smog Plan with Gemini or a rule-based fallback.
- Use the Indoor Air Coach and a daily household checklist.
- Compare commute and routine alternatives with exposure-aware outdoor timing.
- Coordinate a local-only community checklist and share a summary without location or family-profile details.
- Review deterministic impact estimates for activity exposure proxies, masks,
  indoor measures, and travel emissions.
- Ask AeroSafe grounded questions with Gemini or context-aware fallback replies.
- Use English or Hindi, adjustable text size, high contrast, and reduced motion.
- See clearly labeled demo data when live air-quality data is unavailable.

## Screenshots

Screenshots are not included yet. Add reviewed desktop and mobile captures to
[docs/screenshots/](docs/screenshots/) before submission. Do not include
personal profile details or API credentials in screenshots.

## Architecture

```mermaid
flowchart LR
  Person[Family or community member] --> Client[React client]
  Client -->|Location search and air-quality requests| Meteo[Open-Meteo APIs]
  Meteo -->|Validated provider data| Client
  Client -->|Same-origin JSON requests| API[Express API routes]
  API --> Limit[Rate limiter]
  Limit --> Validate[Zod request validation]
  Validate -->|Valid, consented context| Gemini[Gemini server-side]
  Gemini -->|Structured response where applicable| ResponseCheck[Zod response validation]
  ResponseCheck -->|Valid plan or explanation| Plan[Plan or explanation]
  Validate -->|Missing key, model error, or invalid plan| Fallback[Deterministic fallback planner]
  Plan --> Recompute[Impact model recomputes estimates]
  Fallback --> Recompute
  Recompute --> Client
  API -.->|Production shared limits| Redis[(Redis)]
  Client -->|Family profile and accessibility settings| BrowserStorage[(Browser local storage)]
```

Provider air-quality and geocoding calls are made from the client. Gemini
credentials and model calls stay on the Express server. See
[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for request and data-flow details.

## Tech stack

- React, Vite, TypeScript (strict mode), and Tailwind CSS
- Express server routes, Zod schemas, and server-side Gemini integration
- Open-Meteo Geocoding, Air Quality, and Forecast APIs
- Redis-backed production rate limiting
- Vitest, Testing Library, Playwright, and axe-core
- GitHub Actions for lint, type-check, tests, and build

## Project structure

```text
src/
  components/       Dashboard and feature UI
  config/           Risk-engine configuration
  contexts/         Accessibility settings and translations
  hooks/            Air-quality and plan state
  i18n/             English and Hindi message catalogs
  services/         API clients, caching, storage, and impact calculations
    impact/         Deterministic exposure and emissions model
  server/
    ai/             Gemini clients, prompts, and Zod schemas
    routes/         Validated, rate-limited API endpoints
  types/            Domain types and profile schemas
  utils/            AQI, risk, fallback, and recommendation logic
e2e/                Deterministic Chromium browser tests
docs/screenshots/   Submission screenshot placeholder
public/             Static public assets
```

## Setup

### Prerequisites

- Node.js 20.19 or newer and npm
- Chromium for local E2E tests (`npx playwright install chromium`)
- A Redis service for production AI routes; local development does not require
  Redis

### Install and run

```sh
npm install
npm run dev
```

Create a local `.env` from the placeholder file first if you want to configure
Gemini or other server settings:

```powershell
Copy-Item .env.example .env
```

On macOS or Linux, use `cp .env.example .env`. The Gemini key is optional:
without it, supported features use their rule-based fallbacks. `npm run dev`
starts the Vite client and Express API server.

For a production build, configure the production environment variables below,
then run `npm run build` and `npm start`.

### Vercel deployment

The Vercel configuration builds the static client into `dist` and routes API
requests through the shared Express application in `src/server/app.ts`. Set
`APP_ORIGIN` to the exact deployed site origin and configure a reachable
`REDIS_URL` in the Vercel project settings; production AI routes fail closed
without shared rate limiting. `GEMINI_API_KEY` is optional and must be added as
a server environment variable, never as a `VITE_` variable.

## Environment variables

`.env.example` contains placeholders only. Never expose server variables using
a `VITE_` prefix.

| Variable           | Required              | Purpose                                                                                                | Example placeholder        |
| ------------------ | --------------------- | ------------------------------------------------------------------------------------------------------ | -------------------------- |
| `GEMINI_API_KEY`   | Optional              | Server-side Gemini access for AI explanations, plans, and chat. Fallbacks remain available without it. | `your_gemini_api_key_here` |
| `REDIS_URL`        | Production            | Shared rate-limit store. Production AI routes fail closed if it is missing or unavailable.             | `redis://localhost:6379`   |
| `APP_ORIGIN`       | Production deployment | Exact public frontend origin allowed by API CORS checks.                                               | `https://aerosafe.example` |
| `TRUST_PROXY_HOPS` | Optional              | Number of known, trusted reverse-proxy hops; defaults to `0`.                                          | `0`                        |
| `PORT`             | Optional              | Express server port; defaults to `8787`.                                                               | `8787`                     |

Open-Meteo's free non-commercial endpoints used by this project do not require
an API key. Check the provider's current terms before deploying for other uses.

## Scripts

| Command                 | Purpose                                                          |
| ----------------------- | ---------------------------------------------------------------- |
| `npm run dev`           | Start Vite and the local Express API server.                     |
| `npm run build`         | Type-check and create the production client bundle.              |
| `npm run test`          | Run Vitest unit and component tests.                             |
| `npm run test:coverage` | Run Vitest and generate a V8 coverage report.                    |
| `npm run test:e2e`      | Run Chromium Playwright E2E tests.                               |
| `npm run test:all`      | Run unit tests followed by E2E tests.                            |
| `npm run lint`          | Run ESLint with warnings treated as errors.                      |
| `npm run typecheck`     | Run the TypeScript project checks.                               |
| `npm start`             | Start the Express server to serve the production bundle and API. |

E2E tests mock Open-Meteo and AeroSafe API requests; no live provider calls or
Gemini key are needed. CI installs Chromium and runs lint, type-check, unit
tests, build, and E2E tests on pushes and pull requests.

## AI design

- Plan and explanation prompts use supplied context and instruct the model not
  to invent readings, health conditions, or guarantees.
- User text and provider data are treated as untrusted input. API payloads and
  model responses are checked with Zod schemas.
- Gemini is called only from server-side code, with request timeouts and
  rate-limited routes.
- Daily plans and chat have deterministic rule-based fallbacks for missing
  credentials or model failures. The rest of the interface remains usable.
- The model does not set trusted impact numbers. Plan impact values are
  recomputed by the deterministic impact model from supplied schedules,
  readings, and modes.
- Chat replies are rendered as plain text. Structured plan and explanation
  routes validate their response shapes before use.

## Impact model: methodology and limits

- **Exposure proxy:** outdoor minutes x the matching hourly PM2.5 reading x an
  activity factor (rest 1.0, walking 1.5, jogging 2.5). The comparison reports
  a relative change only when the necessary readings and durations are
  available. It is not a measurement of personal inhaled dose.
- **Mask range:** illustrative filter-efficiency ranges, not wearer-protection
  estimates. The N95 upper bound reflects a certification test rating; actual
  protection depends on fit and consistent use.
- **Indoor benefit:** a qualitative Low/Medium/High label based on selected
  controls. The app does not calculate an indoor PM2.5 percentage or measure
  indoor air.
- **Travel emissions:** distance multiplied by rounded grams of CO2-equivalent
  per passenger-kilometre factors, divided by 1,000 to show kilograms. Factors
  are simplified planning assumptions, not locally measured vehicle values or
  formal emissions-reporting factors. Actual results vary with vehicle, fuel,
  occupancy, electricity mix, and route.

Every estimate has limitations; missing inputs produce an unavailable result
rather than an invented value. None of these estimates predicts health
outcomes, replaces official local advisories, or constitutes medical advice.
Outdoor exposure also varies with route, traffic, duration, intensity, and mask
use.

## Security, accessibility, and testing

- Security headers, same-origin API behavior, strict CORS allow-listing,
  request-size limits, Zod route validation, and server-only secrets are
  documented in [SECURITY.md](SECURITY.md).
- Production rate limits use Redis and fail closed; the process-local limiter
  is for development only.
- The UI supports keyboard navigation, visible focus, semantic landmarks,
  English/Hindi, high contrast, text sizing, and reduced motion.
- Unit, component, and browser tests cover core behavior and accessibility.
  Vitest axe checks the main feature pages and Playwright checks the overview.

## How to demo

1. Search for a city and show the current AQI and forecast.
2. Create and save a family profile with a commute and household preferences.
3. Open Daily Smog Plan and opt in to send the selected context for generation.
4. Show the plan and its Impact Explainer cards, totals, and limitations.
5. Open Sustainable Alternatives, create the plan, and check/share the local Community Advisory summary.
6. Ask a suggested question in Ask AeroSafe and show the grounded reply.
7. Open Accessibility Settings, switch to Hindi, then enable high contrast.
8. Demonstrate a failed AI request and the clearly labeled rule-based fallback.

For a recorded video, use mocked requests or a configured demo environment;
exclude personal profile information and credentials.

## Limitations and future work

- Open-Meteo coverage and forecast accuracy vary; readings are not route-level
  or indoor measurements.
- The demo's fallback snapshot is synthetic and clearly labeled. Do not present
  it as live data.
- Travel factors are generic assumptions; route, occupancy, and local vehicle
  information are not measured.
- The profile is stored in this browser's local storage. It is not an account
  system or a secure shared-device store.
- Production deployment must provision Redis, set the exact public origin, and
  configure trusted proxy hops correctly.
- Future work includes adding reviewed screenshots and a recorded walkthrough,
  evaluating recommendation usefulness with communities, and refining
  localized guidance with appropriate domain review.

- **Live demo:** [Add the deployed demo URL](https://aerosafe.example/live-demo)
- **Demo video:** [Add the walkthrough video URL](https://aerosafe.example/demo-video)
