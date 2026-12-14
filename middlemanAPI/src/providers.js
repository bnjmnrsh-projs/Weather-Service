import {
  fNormaliseAirQuality,
  fNormaliseForecast,
  fNormalisePlace
} from './normalise.js'

/**
 * The constellation of keyless providers the Worker gathers from.
 * Names, links and licences are echoed in the response's META block.
 */
export const oProviders = {
  forecast: {
    name: 'Open-Meteo Forecast API',
    url: 'https://open-meteo.com/',
    licence: 'CC BY 4.0'
  },
  nominatim: {
    name: 'OpenStreetMap Nominatim',
    url: 'https://nominatim.openstreetmap.org/',
    licence: 'ODbL 1.0'
  },
  cloudflare: {
    name: 'Cloudflare request.cf',
    url: 'https://developers.cloudflare.com/workers/runtime-apis/request/#incomingrequestcfproperties'
  },
  air_quality: {
    name: 'Open-Meteo Air Quality API',
    url: 'https://open-meteo.com/en/docs/air-quality-api',
    licence: 'CC BY 4.0'
  }
}

const oForecastVars = {
  current: [
    'temperature_2m',
    'apparent_temperature',
    'is_day',
    'precipitation',
    'rain',
    'snowfall',
    'weather_code',
    'cloud_cover',
    'wind_speed_10m',
    'wind_direction_10m',
    'visibility',
    'uv_index'
  ].join(','),
  daily: [
    'weather_code',
    'temperature_2m_max',
    'temperature_2m_min',
    'temperature_2m_mean',
    'sunrise',
    'sunset',
    'uv_index_max'
  ].join(',')
}

/**
 * One Open-Meteo call covers current conditions and the 16-day forecast.
 * visibility and uv_index are requested as current values, so no hourly
 * arrays are needed.
 *
 * @param {number} nLat
 * @param {number} nLon
 * @returns {string}
 */
export const fForecastUrl = function (nLat, nLon) {
  return (
    'https://api.open-meteo.com/v1/forecast' +
    `?latitude=${nLat}&longitude=${nLon}` +
    `&current=${oForecastVars.current}` +
    `&daily=${oForecastVars.daily}` +
    '&wind_speed_unit=ms&forecast_days=16&timezone=auto'
  )
}

/**
 * @param {number} nLat
 * @param {number} nLon
 * @returns {string}
 */
export const fAirQualityUrl = function (nLat, nLon) {
  return (
    'https://air-quality-api.open-meteo.com/v1/air-quality' +
    `?latitude=${nLat}&longitude=${nLon}` +
    '&current=us_aqi,european_aqi,pm10,pm2_5&timezone=auto'
  )
}

/**
 * @param {string} sBase e.g. https://nominatim.openstreetmap.org/reverse
 * @param {number} nLat
 * @param {number} nLon
 * @returns {string}
 */
export const fNominatimUrl = function (sBase, nLat, nLon) {
  const oUrl = new URL(sBase)
  oUrl.search = new URLSearchParams({
    format: 'jsonv2',
    lat: String(nLat),
    lon: String(nLon),
    zoom: '10', // city level
    addressdetails: '1',
    'accept-language': 'en'
  }).toString()
  return oUrl.toString()
}

/**
 * Fetch JSON with a timeout, retrying network errors and 5XX responses.
 *
 * @param {string} sUrl
 * @param {object} [oInit]
 * @param {object} [oOptions]
 * @param {number} [oOptions.nTimeoutMs=8000]
 * @param {number} [oOptions.nRetries=1]
 * @param {function} [oOptions.fFetch=fetch]
 * @returns {Promise<object>}
 */
export const fFetchJson = async function (
  sUrl,
  oInit = {},
  { nTimeoutMs = 8000, nRetries = 1, fFetch = fetch } = {}
) {
  for (let nAttempt = 0; ; nAttempt++) {
    try {
      const oResponse = await fFetch(sUrl, {
        ...oInit,
        signal: AbortSignal.timeout(nTimeoutMs)
      })
      const oJson = await oResponse.json().catch(() => null)
      if (!oResponse.ok) {
        const sReason = oJson?.reason || oJson?.error || oResponse.statusText
        const oError = new Error(
          `HTTP ${oResponse.status}${sReason ? `: ${sReason}` : ''}`
        )
        oError.status = oResponse.status
        throw oError
      }
      if (!oJson) throw new Error('Response was not valid JSON.')
      return oJson
    } catch (oError) {
      const bRetryable = !oError.status || oError.status >= 500
      if (!bRetryable || nAttempt >= nRetries) throw oError
      console.warn(`fFetchJson: retrying ${sUrl}: ${oError.message}`)
    }
  }
}

// Isolate-level memory for place names. Each isolate is short-lived and
// local to one data centre, so this only takes the edge off; the Cache API
// below does the heavier lifting.
const oPlaceMemo = new Map()
let nLastNominatimCall = 0

/**
 * Forget memoised places and the rate limit clock (for tests)
 */
export const fResetPlaceState = function () {
  oPlaceMemo.clear()
  nLastNominatimCall = 0
}

/**
 * Error for a provider that was deliberately not called
 */
export class SkippedError extends Error {
  constructor(sMessage) {
    super(sMessage)
    this.name = 'SkippedError'
  }
}

/**
 * Reverse geocode with OSM Nominatim, respecting its usage policy:
 * https://operations.osmfoundation.org/policies/nominatim/
 * - an identifying User-Agent
 * - no more than 1 request per second (per isolate, enforced here)
 * - results cached (memory + Cache API), including "no result" answers,
 *   so the same query is not repeated
 *
 * @param {object} oLocation { lat, lon }
 * @param {object} oDeps
 * @param {object} oDeps.oEnv Worker env
 * @param {object} [oDeps.oCache] caches.default
 * @param {object} [oDeps.oCtx] Worker ExecutionContext
 * @param {string} oDeps.sCacheOrigin origin used to build cache keys
 * @returns {Promise<object>} { city_name, country_code }
 */
export const fLookupPlace = async function (
  oLocation,
  { oEnv, oCache, oCtx, sCacheOrigin }
) {
  if (!oEnv.NOMINATIM_URL) {
    throw new SkippedError('Reverse geocoding is disabled (NOMINATIM_URL).')
  }
  const sKey = `${oLocation.lat},${oLocation.lon}`
  const fUnpack = function (oStored) {
    if (oStored.error) throw new Error(oStored.error)
    return oStored
  }

  if (oPlaceMemo.has(sKey)) return fUnpack(oPlaceMemo.get(sKey))

  const oCacheKey = new Request(
    `${sCacheOrigin}/__cache/place?lat=${oLocation.lat}&lon=${oLocation.lon}`
  )
  const oHit = oCache ? await oCache.match(oCacheKey) : null
  if (oHit) {
    const oStored = await oHit.json()
    oPlaceMemo.set(sKey, oStored)
    return fUnpack(oStored)
  }

  if (Date.now() - nLastNominatimCall < 1000) {
    throw new SkippedError(
      "Skipped to respect Nominatim's 1 request per second limit."
    )
  }
  nLastNominatimCall = Date.now()

  const oRaw = await fFetchJson(
    fNominatimUrl(oEnv.NOMINATIM_URL, oLocation.lat, oLocation.lon),
    {
      headers: {
        'User-Agent': oEnv.USER_AGENT || 'weatherserv',
        Accept: 'application/json'
      }
    },
    { nTimeoutMs: 5000, nRetries: 0 }
  )

  let oStored, nTtl
  try {
    oStored = fNormalisePlace(oRaw)
    nTtl = 60 * 60 * 24 * 30 // places rarely move: 30 days
  } catch (oError) {
    // Cache "Unable to geocode" (e.g. open ocean) too, but for less time
    oStored = { error: oError.message }
    nTtl = 60 * 60 * 24
  }

  if (oPlaceMemo.size > 500) oPlaceMemo.clear()
  oPlaceMemo.set(sKey, oStored)
  if (oCache) {
    const pPut = oCache.put(
      oCacheKey,
      new Response(JSON.stringify(oStored), {
        headers: {
          'content-type': 'application/json',
          'Cache-Control': `public, max-age=${nTtl}`
        }
      })
    )
    oCtx?.waitUntil ? oCtx.waitUntil(pPut) : await pPut
  }
  return fUnpack(oStored)
}

/**
 * @param {object} oLocation { lat, lon }
 * @returns {Promise<object>} normalised forecast
 */
export const fLookupForecast = async function (oLocation) {
  return fNormaliseForecast(
    await fFetchJson(fForecastUrl(oLocation.lat, oLocation.lon))
  )
}

/**
 * @param {object} oLocation { lat, lon }
 * @returns {Promise<object>} normalised air quality
 */
export const fLookupAirQuality = async function (oLocation) {
  return fNormaliseAirQuality(
    await fFetchJson(
      fAirQualityUrl(oLocation.lat, oLocation.lon),
      {},
      {
        nTimeoutMs: 5000,
        nRetries: 0
      }
    )
  )
}
