import { fCfPlaceNear, fResolveLocation } from './location.js'
import { fBuildCombined, fOverallStatus } from './normalise.js'
import {
  SkippedError,
  fLookupAirQuality,
  fLookupForecast,
  fLookupPlace,
  oProviders
} from './providers.js'

/**
 * Cloudflare Worker middleman API
 *
 * @author https://github.com/bnjmnrsh
 * (c) 2021 Benjamin Rush/bnjmnrsh | MIT License | https://github.com/bnjmnrsh/CloudflareWorker-middleman-API
 *
 * GET /?lat=55.86&lon=-4.25 => one combined JSON object:
 *   { CURRENT, DAILY, AQ, META }
 * GET /                     => as above, located by Cloudflare's request.cf
 * GET /?DEV=DUMMY           => a canned response from the DUMMYRESPONSE KV store
 *
 * Providers (all keyless, fetched in parallel):
 * - Open-Meteo Forecast API: current conditions + 16-day forecast
 * - OpenStreetMap Nominatim: reverse geocoding (city and country)
 * - Open-Meteo Air Quality API
 *
 * Configuration lives in wrangler.toml [vars]:
 * - ALLOWED_ORIGINS: comma separated origin safelist
 * - DEBUG: 'true' disables the origin safelist (local development only)
 * - NOMINATIM_URL: reverse geocoding endpoint; empty disables geocoding
 * - USER_AGENT: identifies this app to Nominatim, as its usage policy requires
 */

const sVersion = '2.0.0'

// Cache lifetimes (seconds)
const nTtlOk = 900 // 15 min: Open-Meteo's current values update every 15 min
const nTtlPartial = 60 // retry sooner if a secondary provider failed

/**
 * @returns {object} CORS headers
 */
const fCorsHeaders = function () {
  return {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, OPTIONS',
    'Access-Control-Allow-Headers': '*'
  }
}

/**
 * @param {object|string} body
 * @param {number} [nStatus=200]
 * @param {object} [oHeaders]
 * @returns {Response}
 */
const fJsonResponse = function (body, nStatus = 200, oHeaders = {}) {
  return new Response(typeof body === 'string' ? body : JSON.stringify(body), {
    status: nStatus,
    headers: {
      ...fCorsHeaders(),
      'content-type': 'application/json;charset=UTF-8',
      ...oHeaders
    }
  })
}

/**
 * @param {object} oEnv
 * @returns {array} allowed origins
 */
const fAllowedOrigins = function (oEnv) {
  return String(oEnv.ALLOWED_ORIGINS || '')
    .split(',')
    .map((sOrigin) => sOrigin.trim())
    .filter(Boolean)
}

/**
 * Run the providers in parallel. Promise.allSettled means one failing
 * provider only degrades its own part of the response.
 *
 * If the browser sent coordinates and Nominatim fails or is skipped, the
 * place falls back to request.cf when that's close enough to trust.
 *
 * @param {object} oLocation
 * @param {object} oDeps { oEnv, oCache, oCtx, sCacheOrigin, oCf }
 * @returns {Promise<object>} { forecast, place, air_quality }
 */
export const fGatherProviders = async function (oLocation, oDeps) {
  const bCfPlace =
    oLocation.source === 'cloudflare' &&
    Boolean(oLocation.city_name || oLocation.country_code)

  const aTasks = [
    ['forecast', oProviders.forecast, () => fLookupForecast(oLocation)],
    bCfPlace
      ? [
          'place',
          oProviders.cloudflare,
          async () => ({
            city_name: oLocation.city_name,
            country_code: oLocation.country_code
          })
        ]
      : ['place', oProviders.nominatim, () => fLookupPlace(oLocation, oDeps)],
    ['air_quality', oProviders.air_quality, () => fLookupAirQuality(oLocation)]
  ]

  const aSettled = await Promise.allSettled(
    aTasks.map(async function ([, , fTask]) {
      const nStart = Date.now()
      try {
        return { value: await fTask(), ms: Date.now() - nStart }
      } catch (oError) {
        throw Object.assign(oError, { ms: Date.now() - nStart })
      }
    })
  )

  const oResults = {}
  aSettled.forEach(function (oSettled, i) {
    const [sKey, oProvider] = aTasks[i]
    if (oSettled.status === 'fulfilled') {
      oResults[sKey] = { provider: oProvider, status: 'ok', ...oSettled.value }
    } else {
      const oError = oSettled.reason
      oResults[sKey] = {
        provider: oProvider,
        status: oError instanceof SkippedError ? 'skipped' : 'failed',
        error: oError?.message || String(oError),
        ms: oError?.ms
      }
      console.warn(`${sKey}: ${oResults[sKey].status}: ${oResults[sKey].error}`)
    }
  })

  if (oResults.place.status !== 'ok' && oLocation.source === 'query') {
    const oCfPlace = fCfPlaceNear(oLocation, oDeps.oCf)
    if (oCfPlace) {
      const { distance_km: nKm, ...oValue } = oCfPlace
      oResults.place = {
        provider: oProviders.cloudflare,
        status: 'ok',
        value: oValue,
        ms: 0,
        fallback: {
          name: oResults.place.provider.name,
          status: oResults.place.status,
          error: oResults.place.error,
          distance_km: nKm
        }
      }
    }
  }
  return oResults
}

/**
 * Handle an incoming request
 *
 * @param {Request} oRequest
 * @param {object} oEnv bindings and vars
 * @param {object} oCtx ExecutionContext
 * @returns {Promise<Response>}
 */
export const fHandleRequest = async function (oRequest, oEnv = {}, oCtx) {
  const oUrl = new URL(oRequest.url)
  const bDebug = String(oEnv.DEBUG).toLowerCase() === 'true'

  if (oRequest.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: fCorsHeaders() })
  }
  if (oRequest.method !== 'GET') {
    return fJsonResponse({ error: 'Method not allowed.' }, 405, {
      Allow: 'GET, OPTIONS'
    })
  }

  // If we're not debugging, and the origin is not on the safelist, return 403
  const sOrigin = oRequest.headers.get('origin')
  if (!bDebug && !fAllowedOrigins(oEnv).includes(sOrigin)) {
    console.log('Rejected origin:', sOrigin)
    return new Response('Requests are not allowed from this domain.', {
      status: 403,
      statusText: 'Not a whitelisted domain.'
    })
  }

  // Are we asking for a canned DEV response?
  const sDev = oUrl.searchParams.get('DEV')
  if (sDev) {
    if (!oEnv.DUMMYRESPONSE) {
      return fJsonResponse(
        { error: 'DEV fixtures are not configured (DUMMYRESPONSE KV).' },
        501
      )
    }
    const sDummy = await oEnv.DUMMYRESPONSE.get(sDev)
    if (!sDummy) {
      return fJsonResponse({ error: 'Unknown DEV fixture requested.' }, 404)
    }
    return fJsonResponse(sDummy, 200, { 'Cache-Control': 'no-store' })
  }

  const oLocation = fResolveLocation(oUrl.searchParams, oRequest.cf)
  if (oLocation.error) {
    return fJsonResponse({ error: oLocation.error }, 400)
  }

  // caches.default is per data centre; see the readme for workers.dev notes
  const oCache = typeof caches !== 'undefined' ? caches.default : null
  const oCacheKey = new Request(
    `${oUrl.origin}/__cache/weather?v=${sVersion}` +
      `&lat=${oLocation.lat}&lon=${oLocation.lon}&src=${oLocation.source}`
  )
  if (oCache) {
    const oHit = await oCache.match(oCacheKey)
    if (oHit) {
      const oBody = await oHit.json()
      oBody.META.cache = 'HIT'
      return fJsonResponse(oBody, 200, {
        'Cache-Control': oHit.headers.get('Cache-Control') || 'no-store'
      })
    }
  }

  const oResults = await fGatherProviders(oLocation, {
    oEnv,
    oCache,
    oCtx,
    sCacheOrigin: oUrl.origin,
    oCf: oRequest.cf
  })
  const oCombined = fBuildCombined({ oLocation, oResults, sVersion })
  const sStatus = fOverallStatus(oResults)
  const sCacheControl = {
    ok: `public, max-age=${nTtlOk}`,
    partial: `public, max-age=${nTtlPartial}`,
    failed: 'no-store'
  }[sStatus]
  const sBody = JSON.stringify(oCombined)

  if (bDebug) console.log('Combined response status:', sStatus)

  if (oCache && sStatus !== 'failed') {
    const pPut = oCache.put(
      oCacheKey,
      new Response(sBody, {
        headers: {
          'content-type': 'application/json;charset=UTF-8',
          'Cache-Control': sCacheControl
        }
      })
    )
    oCtx?.waitUntil ? oCtx.waitUntil(pPut) : await pPut
  }

  return fJsonResponse(sBody, 200, { 'Cache-Control': sCacheControl })
}

export default {
  async fetch(oRequest, oEnv, oCtx) {
    try {
      return await fHandleRequest(oRequest, oEnv, oCtx)
    } catch (oError) {
      console.error('Unhandled Worker error:', oError)
      return fJsonResponse({ error: 'Unexpected Worker error.' }, 500)
    }
  }
}
