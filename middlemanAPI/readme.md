# A simple middleman API boilerplate for Cloudflare Workers

A recipe for a light middleman API using [Cloudflare Workers](https://blog.cloudflare.com/introducing-cloudflare-workers/), which includes safelisting origin requests, fetching multiple third-party endpoints in parallel, normalising their responses, caching, and a single collated JSON response. PRs welcome.

In this recipe the Worker gathers a small constellation of free, keyless providers for [The Weather Service](https://bnjmnrsh-projs.github.io/Weather-Service/):

```mermaid
flowchart LR
  App["Front end"] -- "GET /?lat=55.86&lon=-4.25" --> W["Worker"]
  W --> F["Open-Meteo Forecast API"]
  W --> G["OSM Nominatim reverse geocoding"]
  W --> A["Open-Meteo Air Quality API"]
  W -. "no lat/lon, or geocoder down" .-> C["request.cf"]
  W -- "CURRENT, DAILY, AQ, META" --> App
```

## Why?

### Keeping secrets, secret 👮🏼‍♂️

With Cloudflare Workers we can leverage [environment variables and secrets](https://developers.cloudflare.com/workers/configuration/secrets/) to keep API keys out of your HTTP requests, code base and repos. 🎉 The providers in this recipe don't need keys at all, but the pattern is there when you add one that does: `npx wrangler secret put MY_KEY`, then read it from `env.MY_KEY`.

### Simplicity & Cost 💰

Cloudflare Workers are 'serverless', written in JavaScript, and are easy to spool up. This cuts out the setup and maintenance overhead of complex tooling. Cloudflare's generous free tier makes them perfect for side projects, GitHub Pages, etc.

### Speed 🏎

Cloudflare's global network of low-latency servers ensures that your requests are handled by a hub nearest to your users. Further, any subsequent 3rd party API fetch calls your worker makes use Cloudflare's best-in-class global network, resulting in flaming hot tacos for response times 🌮🌮 (and who doesn't like tacos).

Anecdotal experience based on flaky broadband in rural Scotland, and an even shoddier 3G network _prove™️_ that this middleman API approach greatly improved the responsiveness of my apps, especially when collating two or more asynchronous fetch requests. Also, I can now run faster, can learn new languages in a day, and have lasers for eyes .... your mileage may vary. 🏃🏼‍♂️ 🕶️

### One shape for the front end 🧩

Each provider has its own units, field names and error formats. The Worker normalises them all into one predictable object, so the front end doesn't need to know or care which providers are behind it, and swapping one out doesn't need a front end release.

## What's included?

### Roll your own API from multiple sources 🚪🚪🚪

[`src/index.js`](src/index.js) runs every provider with `Promise.allSettled`, so they're fetched in parallel and a single non-responsive endpoint won't bring the whole thing down. [`src/normalise.js`](src/normalise.js) turns the raw responses into one unified JSON object, with a `META` block describing the constellation:

| Provider                                                                                                    | Used for                                                | Key | Licence   |
| ----------------------------------------------------------------------------------------------------------- | ------------------------------------------------------- | --- | --------- |
| [Open-Meteo Forecast API](https://open-meteo.com/en/docs)                                                   | Current conditions and the 16-day forecast, in one call | No  | CC BY 4.0 |
| [OSM Nominatim](https://nominatim.org/release-docs/latest/api/Reverse/)                                     | City name and country code for the coordinates          | No  | ODbL 1.0  |
| [Open-Meteo Air Quality API](https://open-meteo.com/en/docs/air-quality-api)                                | US and European AQI, PM10 and PM2.5 (see issue #49)     | No  | CC BY 4.0 |
| [`request.cf`](https://developers.cloudflare.com/workers/runtime-apis/request/#incomingrequestcfproperties) | Location, city and country when no `lat`/`lon` are sent | No  | n/a       |

### Hotlink protection ⛓️⛓️

The `Origin` header of incoming requests is checked against the `ALLOWED_ORIGINS` safelist in [`wrangler.toml`](wrangler.toml). If it's not from one of your safelisted origins (i.e. your app), it's rejected with a `403` response -- No tacos for you sir/ma'am! Set `DEBUG = "true"` to switch this off; `npm run dev` does so for local work only.

### Caching 🚤

The Worker uses the [Cache API](https://developers.cloudflare.com/workers/runtime-apis/cache/):

- Combined responses are cached for 15 minutes per (rounded) location, which matches how often Open-Meteo updates its current conditions. If a secondary provider failed, the response is cached for only 60 seconds; if the forecast failed, it isn't cached at all.
- Place names from Nominatim are cached for 30 days (places rarely move), and "no result" answers, such as the middle of an ocean, for a day.
- Coordinates are rounded to 2 decimal places (about 1 km) before anything else happens, which is plenty for a forecast, keeps visitors' exact location out of upstream requests, and improves cache hit rates.

The Cache API is local to each Cloudflare data centre and isn't replicated, and Cloudflare documents that it works on custom domains (and is a no-op in the dashboard editor and Playground previews). If it turns out to be inactive for your `*.workers.dev` deployment, everything still works, just with more upstream calls; attach the Worker to a [custom domain](https://developers.cloudflare.com/workers/configuration/routing/custom-domains/) to be sure.

### Errors 🚨

Every response is valid JSON. If a provider fails, its section carries an `{ "error": "..." }` entry instead of `data`, and `META.providers` says which provider failed and why. The front end already handles a `CURRENT` or `DAILY` error by showing a friendly message for that section. If the place lookup fails, `city_name` and `country_code` are `null` and the front end shows the coordinates instead.

## The response

`GET https://YOURWORKER.YOURACCOUNT.workers.dev/?lat=55.86&lon=-4.25` (abridged):

```json
{
  "CURRENT": {
    "count": 1,
    "data": [
      {
        "city_name": "Glasgow",
        "country_code": "GB",
        "lat": 55.86,
        "lon": -4.25,
        "timezone": "Europe/London",
        "ob_time": "2026-12-14 03:30",
        "ts": 1797219000,
        "temp": 10.4,
        "app_temp": 7.5,
        "pod": "n",
        "weather": { "code": 3, "description": "Overcast" },
        "clouds": 100,
        "precip": 0,
        "snow": 0,
        "wind_spd": 5.1,
        "wind_dir": 220,
        "wind_cdir": "SW",
        "vis": 14.34,
        "uv": 0,
        "sunrise": "08:40",
        "sunset": "15:42"
      }
    ]
  },
  "DAILY": {
    "city_name": "Glasgow",
    "country_code": "GB",
    "timezone": "Europe/London",
    "data": [
      {
        "datetime": "2026-12-14",
        "valid_date": "2026-12-14",
        "high_temp": 12.3,
        "low_temp": 9.5,
        "max_temp": 12.3,
        "min_temp": 9.5,
        "temp": 11.2,
        "weather": { "code": 53, "description": "Moderate drizzle" },
        "uv": 0
      }
    ]
  },
  "AQ": {
    "count": 1,
    "data": [
      {
        "ob_time": "2026-12-14 03:00",
        "aqi": 33,
        "aqi_category": "Good",
        "us_aqi": 33,
        "european_aqi": 24,
        "pm10": 3.2,
        "pm25": 1.3
      }
    ]
  },
  "META": {
    "version": "2.0.0",
    "fetched_at": "2026-12-14T03:42:59.932Z",
    "cache": "MISS",
    "location": { "lat": 55.86, "lon": -4.25, "source": "query" },
    "providers": {
      "forecast": { "name": "Open-Meteo Forecast API", "status": "ok", "ms": 175 },
      "place": { "name": "OpenStreetMap Nominatim", "status": "ok", "ms": 112 },
      "air_quality": { "name": "Open-Meteo Air Quality API", "status": "ok", "ms": 160 }
    },
    "attribution": ["Weather data by Open-Meteo.com (CC BY 4.0)", "Place names © OpenStreetMap contributors (ODbL)"]
  }
}
```

The fields follow the [Weatherbit.io](https://www.weatherbit.io/) names the front end was written against, with Open-Meteo's units converted to match:

| Field                           | From                                     | Notes                                                                              |
| ------------------------------- | ---------------------------------------- | ---------------------------------------------------------------------------------- |
| `temp`, `app_temp`              | `temperature_2m`, `apparent_temperature` | °C                                                                                 |
| `weather.code`                  | `weather_code`                           | [WMO code](https://open-meteo.com/en/docs#weather_variable_documentation), 0 to 99 |
| `weather.description`           | `weather_code`                           | e.g. "Moderate drizzle", from [`src/wmo.js`](src/wmo.js)                           |
| `pod`                           | `is_day`                                 | `d` or `n`                                                                         |
| `clouds`                        | `cloud_cover`                            | %                                                                                  |
| `precip`                        | `precipitation`                          | mm per 15 minutes converted to mm/hr                                               |
| `snow`                          | `snowfall`                               | cm per 15 minutes converted to mm/hr                                               |
| `wind_spd`, `wind_dir`          | `wind_speed_10m`, `wind_direction_10m`   | m/s, degrees                                                                       |
| `wind_cdir`                     | `wind_direction_10m`                     | 16-point compass, e.g. `SSW`                                                       |
| `vis`                           | `visibility`                             | m converted to km                                                                  |
| `uv`                            | `uv_index`                               |                                                                                    |
| `ob_time`, `ts`                 | `current.time` and `utc_offset_seconds`  | UTC `YYYY-MM-DD HH:MM`, and a Unix timestamp                                       |
| `sunrise`, `sunset`             | today's `daily.sunrise`, `daily.sunset`  | UTC `HH:MM`                                                                        |
| `city_name`, `country_code`     | Nominatim `address`, or `request.cf`     | `request.cf` if Nominatim fails and it's within 50 km; otherwise `null`            |
| `DAILY.data[].datetime`         | `daily.time`                             | the forecast location's local date                                                 |
| `high_temp`, `low_temp`, `temp` | `temperature_2m_max`, `_min`, `_mean`    | days with no data at the end of the forecast are dropped                           |

## Getting started 🍲 🥘

You'll need [Node.js](https://nodejs.org/) 22 or newer, and a [Cloudflare account](https://dash.cloudflare.com/sign-up/workers) to deploy. Everything below runs from this `middlemanAPI/` directory.

```sh
npm install              # installs Wrangler 4
npm run kv:seed:local    # loads the ?DEV= fixtures into a local KV store
npm run dev              # http://localhost:8787, origin safelist off
npm test                 # unit tests, using recorded provider responses
```

Then try:

- `http://localhost:8787/?lat=55.86&lon=-4.25` 🌧️ Glasgow
- `http://localhost:8787/?lat=0&lon=0` 🌊 open ocean, so no place name
- `http://localhost:8787/` 📍 located by `request.cf` (locally, Wrangler uses your own IP address's location)
- `http://localhost:8787/?DEV=DUMMY` 🧪 a canned response. The fixtures are `DUMMY`, `5XX_PARTIAL`, `5XX_FULL`, `RATE_LIMITED` and `NULL_ISLAND`; `npm run kv:bulk` rebuilds them from the recorded responses in [`fixtures/`](fixtures/).

### Configuration

All in [`wrangler.toml`](wrangler.toml) under `[vars]`:

| Variable          | Purpose                                                                                  |
| ----------------- | ---------------------------------------------------------------------------------------- |
| `ALLOWED_ORIGINS` | Comma separated origin safelist                                                          |
| `DEBUG`           | `"true"` disables the safelist. Keep it `"false"` in production                          |
| `NOMINATIM_URL`   | The reverse geocoding endpoint. Set it to `""` to switch geocoding off                   |
| `USER_AGENT`      | Identifies the app to Nominatim. Add contact details, e.g. an email address, if you like |

The `DUMMYRESPONSE` KV namespace holds the `?DEV=` fixtures.

### A word on Nominatim 🗺️

The public Nominatim server is run by the OpenStreetMap Foundation on donated hardware, and its use is governed by the [Nominatim Usage Policy](https://operations.osmfoundation.org/policies/nominatim/). Read it before you deploy. In short: no more than 1 request per second for the whole app, a User-Agent that identifies the app, cached results, visible attribution ("© OpenStreetMap contributors"), and the ability to switch to another service at any time without a software update. This Worker:

- only calls Nominatim when the browser supplied coordinates; otherwise `request.cf` already knows the city;
- sends `USER_AGENT`, asks for city-level results (`zoom=10`), and caches answers by rounded coordinates;
- skips the lookup rather than call Nominatim more than once a second (per Worker isolate);
- reads the endpoint from `NOMINATIM_URL`, so it can be switched or turned off from the Cloudflare dashboard without touching the front end.

If Nominatim fails, is skipped or is turned off, the Worker falls back to the city and country in `request.cf`, but only when Cloudflare's location is within 50 km of the browser's coordinates. `request.cf` describes the visitor's IP address, not where they are, so on a VPN or a mobile network that routes through another city it would name the wrong town; in that case the UI shows the coordinates instead. A fallback answer is reported in `META.providers.place.fallback_for` and cached for only 60 seconds, so Nominatim gets another go soon.

It's fine for a portfolio app with modest traffic. If yours gets busy, use a commercial provider or run your own Nominatim. Note that [BigDataCloud's free reverse geocoding endpoint](https://www.bigdatacloud.com/free-api/free-reverse-geocode-to-city-api) is not an option here, as its terms only allow it to be called client-side.

## Deploying 🚀

```sh
npx wrangler login           # once
npm run kv:seed:remote       # optional: upload the ?DEV= fixtures
npm run deploy               # wrangler deploy
```

Once your worker is published, try running the URL for it in your browser: `https://YOURWORKER.YOURACCOUNT.workers.dev/?lat=55.86&lon=-4.25`

You should receive the following response, because your browser didn't send a safelisted `Origin`:

> **403 Not a whitelisted domain.** <br>
> **content-type:** `text/plain;charset=UTF-8` <br>
> `Requests are not allowed from this domain.`<br>

To check the real thing, pop open the console in your browser while on one of your safelisted domains, and run the following:

```js
fetch('https://YOURWORKER.YOURACCOUNT.workers.dev/?lat=28.385233&lon=-81.563873')
  .then(function (response) {
    if (response.ok) {
      return response.json()
    }
    return Promise.reject(response)
  })
  .then(function (data) {
    console.log(data)
  })
  .catch(function (error) {
    console.warn(error)
  })
```

🍸!

## What happens when... 🔥🔥🔥🔥

### What happens if my Cloudflare worker uses up its quota?

At the time of writing, free Workers plans are subject to a daily limit of 100,000 requests, resetting at midnight UTC. Beyond that, Cloudflare returns an error ([Error 1027](https://developers.cloudflare.com/workers/platform/limits/#daily-requests)) instead of running your Worker, which your application should handle gracefully.

Details on limits: [Workers Limits](https://developers.cloudflare.com/workers/platform/limits/)

---

#### How many fetch sub-requests can I make on a CF Worker?

At the time of writing, 50 per request on the free plan, with each redirect counting towards this limit. This Worker makes at most three. [[1]](https://developers.cloudflare.com/workers/platform/limits/#subrequests)

#### What if I go over quota on one of my 3rd party APIs?

Third parties may handle this differently, though rejection will likely come in the form of some flavour of `4XX`, with `429 Too Many Requests` typical for rate limiting. Open-Meteo's free API allows fewer than 10,000 calls a day (and 5,000 an hour, 600 a minute) for non-commercial use, and counts requests with more than 10 variables or more than 2 weeks of data as fractionally more than one call, so each uncached forecast here costs a little over 2. Once over the limit it responds with:
`{ "error": true, "reason": "Daily API request limit exceeded. Please try again tomorrow." }`

The Worker passes that reason through in the failed section's `error` and in `META.providers`, while the rest of the response carries on. The `RATE_LIMITED` fixture shows what that looks like. Caching is what keeps you well under the limits in the first place.

#### What if I am using sloooowApi.com?

CF states that the typical CPU time for a worker is a few milliseconds, with a cap of 10 ms on the free plan [[2]](https://developers.cloudflare.com/workers/platform/limits/#cpu-time). So long-running compute processes have a hard ceiling, however this doesn't include time spent waiting on `fetch()` responses. There's **no 'hard limit'** on the amount of "real time" a Worker may use waiting for a fetch response, as long as the client that made the request remains connected [[3]](https://developers.cloudflare.com/workers/platform/limits/#duration). This Worker gives up on a provider after 8 seconds (5 for the geocoder and air quality), and reports it as failed.

## Further Reading

If you're new to Cloudflare Workers, these articles are a good place to start:

- [Introducing Cloudflare Workers: Run JavaScript Service Workers at the Edge](https://blog.cloudflare.com/introducing-cloudflare-workers/)
- [How Workers works](https://developers.cloudflare.com/workers/reference/how-workers-works/)

This project was greatly inspired by these two articles by Chris Ferdinandi, who provides a great intro to the subject:

- [Getting started with serverless using Cloudflare Workers and vanilla JS](https://gomakethings.com/getting-started-with-serverless-using-cloudflare-workers-and-vanilla-js/)
- [How to create a middleman API with Cloudflare Workers and vanilla JS](https://gomakethings.com/how-to-create-a-middleman-api-with-cloudflare-workers-and-vanilla-js/)

- Workers Docs: https://developers.cloudflare.com/workers/
- Workers Examples: https://developers.cloudflare.com/workers/examples/
- Wrangler: https://developers.cloudflare.com/workers/wrangler/
- Migrating from Service Workers to ES modules: https://developers.cloudflare.com/workers/reference/migrate-to-module-workers/

- Fetch JSON: https://developers.cloudflare.com/workers/examples/fetch-json/
- Return JSON: https://developers.cloudflare.com/workers/examples/return-json/
- Hotlink Protection: https://developers.cloudflare.com/workers/examples/hot-link-protection/

- How the Cache works: https://developers.cloudflare.com/workers/reference/how-the-cache-works/
- Cache API: https://developers.cloudflare.com/workers/runtime-apis/cache/
