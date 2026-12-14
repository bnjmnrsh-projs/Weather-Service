# The Weather Service

Code kata in vanilla JavaScript using the [Geolocation](https://developer.mozilla.org/en-US/docs/Web/API/Geolocation_API) API and a [Cloudflare Worker](https://developers.cloudflare.com/workers/) "middleman API" that gathers several free, keyless weather and geo providers into a single JSON response.

[https://bnjmnrsh-projs.github.io/Weather-Service/](https://bnjmnrsh-projs.github.io/Weather-Service/)

## How it works

The front end makes **one** request, to the Worker in [`middlemanAPI/`](middlemanAPI/readme.md). The Worker calls the providers in parallel, normalises their answers into the shape the UI reads, and returns one combined object. If one provider fails, only its part of the response is degraded.

```mermaid
flowchart LR
  B["Browser (GitHub Pages)"] -- "GET /?lat=&lon=" --> W["Cloudflare Worker: weatherserv"]
  W -- "current + 16-day forecast" --> OM["Open-Meteo Forecast API"]
  W -- "city and country" --> N["OSM Nominatim (reverse geocoding)"]
  W -- "air quality" --> AQ["Open-Meteo Air Quality API"]
  W -. "no lat/lon? use request.cf" .-> CF["Cloudflare IP geolocation"]
  W -- "one JSON object: CURRENT, DAILY, AQ, META" --> B
```

- If the visitor allows browser geolocation, its coordinates (rounded to roughly 1 km) are sent to the Worker.
- If not, the Worker falls back to Cloudflare's own IP based location (`request.cf`), which also supplies the city and country, so no reverse geocoding is needed. There is no separate IP lookup service any more.
- The response's `META` block lists every provider, whether it succeeded, and how long it took.

See [`middlemanAPI/readme.md`](middlemanAPI/readme.md) for the response shape, caching, and how to deploy the Worker with Wrangler.

## Local development

Requires Node.js 22 or newer.

```sh
npm install                        # front end tooling
npm --prefix middlemanAPI install  # Wrangler, for the Worker

npm run worker:dev  # the Worker on http://localhost:8787 (origin safelist off)
npm run server      # the site on https://localhost:3000, rebuilt on change
```

When the site is served from `localhost`, it talks to the local Worker on port 8787; everywhere else it uses the deployed Worker at `https://weatherserv.bnjmnrsh.workers.dev/`.

Useful URL parameters: `?lat=55.86&lon=-4.25` to choose a location, `?DEBUG` for console logging, and `?DEV=DUMMY` (or `5XX_PARTIAL`, `5XX_FULL`, `RATE_LIMITED`, `NULL_ISLAND`) for canned Worker responses. Seed those locally first with `npm --prefix middlemanAPI run kv:seed:local`.

```sh
npm test              # icon mapping and Worker unit tests
npm run lint          # ESLint and Stylelint
npm run format:check  # Prettier
npm run build         # rebuild docs/, which GitHub Pages serves
```

## Data and attribution

- Weather and air quality data by [Open-Meteo.com](https://open-meteo.com/), licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The free API is for non-commercial use only (fewer than 10,000 calls a day); see the [Open-Meteo terms](https://open-meteo.com/en/terms).
- Place names © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), available under the ODbL, via [Nominatim](https://nominatim.org/). Use of the public Nominatim server is subject to the [Nominatim Usage Policy](https://operations.osmfoundation.org/policies/nominatim/): at most 1 request per second, an identifying User-Agent, cached results, and visible attribution. The Worker is built to respect it; see the Worker readme.
- Icons: [weather-icons](https://erikflowers.github.io/weather-icons/) & [Moon Phases](https://www.flaticon.com/packs/moon-phase-3)

This project previously used the [Weatherbit.io](https://weatherbit.io/) and [IPapi.co](https://ipapi.co/) APIs.
