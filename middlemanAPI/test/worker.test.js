import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { afterEach, beforeEach, describe, it } from 'node:test'

import worker from '../src/index.js'
import { fCfPlaceNear, fDistanceKm, fResolveLocation } from '../src/location.js'
import { fResetPlaceState } from '../src/providers.js'

const fFixtureText = (sName) =>
  readFileSync(new URL(`../fixtures/${sName}`, import.meta.url), 'utf8')

const sOrigin = 'https://bnjmnrsh-projs.github.io'
const oEnv = {
  ALLOWED_ORIGINS: sOrigin,
  DEBUG: 'false',
  NOMINATIM_URL: 'https://nominatim.openstreetmap.org/reverse',
  USER_AGENT: 'weatherserv-test/1.0'
}

/**
 * Replace global fetch with a stub that answers per provider host.
 * Each handler gets the Request-ish arguments and returns a Response.
 */
let aCalls = []
const oRealFetch = globalThis.fetch
const fMockProviders = function (oHandlers) {
  globalThis.fetch = async function (sUrl, oInit = {}) {
    const oUrl = new URL(sUrl)
    aCalls.push({ host: oUrl.host, url: oUrl, init: oInit })
    const fHandler = oHandlers[oUrl.host]
    if (!fHandler) throw new TypeError(`Unexpected fetch: ${sUrl}`)
    return fHandler(oUrl, oInit)
  }
}
const fJson = (sText, nStatus = 200) =>
  new Response(sText, {
    status: nStatus,
    headers: { 'content-type': 'application/json' }
  })
const oHealthy = {
  'api.open-meteo.com': () =>
    fJson(fFixtureText('open-meteo-forecast.glasgow.json')),
  'nominatim.openstreetmap.org': () =>
    fJson(fFixtureText('nominatim-reverse.glasgow.json')),
  'air-quality-api.open-meteo.com': () =>
    fJson(fFixtureText('open-meteo-air-quality.glasgow.json'))
}

const fRequest = function (sQuery = '', oOptions = {}) {
  const oRequest = new Request(`https://weatherserv.example.dev/${sQuery}`, {
    headers: oOptions.headers ?? { Origin: sOrigin }
  })
  if (oOptions.cf) {
    Object.defineProperty(oRequest, 'cf', { value: oOptions.cf })
  }
  return oRequest
}
const fCall = (oRequest, oEnvOverride = oEnv) =>
  worker.fetch(oRequest, oEnvOverride, { waitUntil() {} })

beforeEach(() => {
  aCalls = []
  fResetPlaceState()
})
afterEach(() => {
  globalThis.fetch = oRealFetch
})

describe('origin safelist', () => {
  it('rejects requests from origins not on the safelist', async () => {
    fMockProviders(oHealthy)
    const oResp = await fCall(
      fRequest('?lat=55.86&lon=-4.25', {
        headers: { Origin: 'https://evil.example' }
      })
    )
    assert.equal(oResp.status, 403)
    assert.equal(aCalls.length, 0)
  })

  it('allows any origin when DEBUG is true', async () => {
    fMockProviders(oHealthy)
    const oResp = await fCall(
      fRequest('?lat=55.86&lon=-4.25', { headers: {} }),
      {
        ...oEnv,
        DEBUG: 'true'
      }
    )
    assert.equal(oResp.status, 200)
  })
})

describe('DEV fixtures', () => {
  const oKv = {
    async get(sKey) {
      return sKey === 'DUMMY' ? fFixtureText('kv/DUMMY.json') : null
    }
  }

  it('returns a canned response without calling any provider', async () => {
    fMockProviders(oHealthy)
    const oResp = await fCall(fRequest('?DEV=DUMMY&lat=1&lon=1'), {
      ...oEnv,
      DUMMYRESPONSE: oKv
    })
    assert.equal(oResp.status, 200)
    const oBody = await oResp.json()
    assert.equal(oBody.META.fixture, 'DUMMY')
    assert.equal(aCalls.length, 0)
  })

  it('404s for an unknown fixture (issue #99)', async () => {
    const oResp = await fCall(fRequest('?DEV=taco'), {
      ...oEnv,
      DUMMYRESPONSE: oKv
    })
    assert.equal(oResp.status, 404)
    assert.match((await oResp.json()).error, /Unknown DEV fixture/)
  })

  it('501s when the KV binding is missing', async () => {
    const oResp = await fCall(fRequest('?DEV=DUMMY'))
    assert.equal(oResp.status, 501)
  })
})

describe('combined response', () => {
  it('gathers every provider in one response', async () => {
    fMockProviders(oHealthy)
    const oResp = await fCall(fRequest('?lat=55.8642&lon=-4.2518'))
    assert.equal(oResp.status, 200)
    assert.equal(oResp.headers.get('Cache-Control'), 'public, max-age=900')
    assert.equal(oResp.headers.get('Access-Control-Allow-Origin'), '*')
    const oBody = await oResp.json()
    assert.equal(oBody.CURRENT.data[0].city_name, 'Glasgow')
    assert.equal(oBody.CURRENT.data[0].lat, 55.86)
    assert.ok(oBody.DAILY.data.length > 0)
    assert.equal(typeof oBody.AQ.data[0].aqi, 'number')
    assert.deepEqual(
      Object.values(oBody.META.providers).map((o) => o.status),
      ['ok', 'ok', 'ok']
    )
    // Rounded coordinates are sent upstream
    const oForecastCall = aCalls.find((o) => o.host === 'api.open-meteo.com')
    assert.equal(oForecastCall.url.searchParams.get('latitude'), '55.86')
    assert.equal(oForecastCall.url.searchParams.get('longitude'), '-4.25')
  })

  it('identifies itself to Nominatim and asks for city-level results', async () => {
    fMockProviders(oHealthy)
    await fCall(fRequest('?lat=55.86&lon=-4.25'))
    const oCall = aCalls.find((o) => o.host === 'nominatim.openstreetmap.org')
    assert.equal(oCall.init.headers['User-Agent'], 'weatherserv-test/1.0')
    assert.equal(oCall.url.searchParams.get('zoom'), '10')
  })

  it('geocoder down: still 200, place is null, cached briefly', async () => {
    fMockProviders({
      ...oHealthy,
      'nominatim.openstreetmap.org': () =>
        fJson('{"error":"Service Unavailable"}', 503)
    })
    const oResp = await fCall(fRequest('?lat=55.86&lon=-4.25'))
    assert.equal(oResp.status, 200)
    assert.equal(oResp.headers.get('Cache-Control'), 'public, max-age=60')
    const oBody = await oResp.json()
    assert.equal(oBody.CURRENT.data[0].city_name, null)
    assert.equal(typeof oBody.CURRENT.data[0].temp, 'number')
    assert.equal(oBody.META.providers.place.status, 'failed')
    assert.match(oBody.META.providers.place.error, /HTTP 503/)
  })

  it('forecast down: errors in CURRENT and DAILY, not cached', async () => {
    fMockProviders({
      ...oHealthy,
      'api.open-meteo.com': () =>
        fJson('{"error":true,"reason":"Internal error"}', 500)
    })
    const oResp = await fCall(fRequest('?lat=55.86&lon=-4.25'))
    assert.equal(oResp.status, 200)
    assert.equal(oResp.headers.get('Cache-Control'), 'no-store')
    const oBody = await oResp.json()
    assert.match(oBody.CURRENT.error, /HTTP 500: Internal error/)
    assert.match(oBody.DAILY.error, /HTTP 500/)
    assert.equal(oBody.CURRENT.data, undefined)
    assert.equal(oBody.META.providers.forecast.status, 'failed')
    assert.equal(oBody.META.providers.place.status, 'ok')
    // 5XX responses are retried once
    assert.equal(
      aCalls.filter((o) => o.host === 'api.open-meteo.com').length,
      2
    )
  })

  it('forecast network failure is reported, not thrown', async () => {
    fMockProviders({
      ...oHealthy,
      'api.open-meteo.com': () => {
        throw new TypeError('fetch failed')
      }
    })
    const oBody = await (await fCall(fRequest('?lat=55.86&lon=-4.25'))).json()
    assert.match(oBody.CURRENT.error, /fetch failed/)
  })

  it('does not hammer Nominatim: one call per second per isolate', async () => {
    fMockProviders(oHealthy)
    await fCall(fRequest('?lat=55.86&lon=-4.25'))
    const oBody = await (await fCall(fRequest('?lat=51.5&lon=-0.12'))).json()
    assert.equal(oBody.META.providers.place.status, 'skipped')
    // The same coordinates again come from memory
    const oAgain = await (await fCall(fRequest('?lat=55.86&lon=-4.25'))).json()
    assert.equal(oAgain.CURRENT.data[0].city_name, 'Glasgow')
    assert.equal(
      aCalls.filter((o) => o.host === 'nominatim.openstreetmap.org').length,
      1
    )
  })

  it('falls back to request.cf and skips the geocoder', async () => {
    fMockProviders(oHealthy)
    const oResp = await fCall(
      fRequest('', {
        cf: {
          latitude: '55.86080',
          longitude: '-4.25120',
          city: 'Glasgow',
          country: 'GB'
        }
      })
    )
    const oBody = await oResp.json()
    assert.equal(oBody.META.location.source, 'cloudflare')
    assert.equal(oBody.META.providers.place.name, 'Cloudflare request.cf')
    assert.equal(oBody.CURRENT.data[0].city_name, 'Glasgow')
    assert.equal(
      aCalls.some((o) => o.host === 'nominatim.openstreetmap.org'),
      false
    )
  })

  it('geocoder down: names the place from request.cf when it is nearby', async () => {
    fMockProviders({
      ...oHealthy,
      'nominatim.openstreetmap.org': () =>
        fJson('{"error":"Service Unavailable"}', 503)
    })
    const oResp = await fCall(
      fRequest('?lat=55.86&lon=-4.25', {
        cf: {
          latitude: '55.84',
          longitude: '-4.43',
          city: 'Paisley',
          country: 'GB'
        }
      })
    )
    // A fallback is a partial answer: cached briefly, Nominatim retried soon
    assert.equal(oResp.headers.get('Cache-Control'), 'public, max-age=60')
    const oBody = await oResp.json()
    assert.equal(oBody.CURRENT.data[0].city_name, 'Paisley')
    assert.equal(oBody.CURRENT.data[0].country_code, 'GB')
    assert.equal(oBody.META.location.source, 'query')
    const oPlace = oBody.META.providers.place
    assert.equal(oPlace.name, 'Cloudflare request.cf')
    assert.equal(oPlace.status, 'ok')
    assert.equal(oPlace.fallback_for.name, 'OpenStreetMap Nominatim')
    assert.equal(oPlace.fallback_for.status, 'failed')
    assert.match(oPlace.fallback_for.error, /HTTP 503/)
    assert.equal(oPlace.fallback_for.distance_km, 11)
  })

  it('geocoder skipped: also falls back to request.cf', async () => {
    fMockProviders(oHealthy)
    const oCf = {
      latitude: '51.51',
      longitude: '-0.13',
      city: 'London',
      country: 'GB'
    }
    await fCall(fRequest('?lat=55.86&lon=-4.25'))
    const oBody = await (
      await fCall(fRequest('?lat=51.5&lon=-0.12', { cf: oCf }))
    ).json()
    assert.equal(oBody.CURRENT.data[0].city_name, 'London')
    assert.equal(oBody.META.providers.place.fallback_for.status, 'skipped')
  })

  it('geocoder down: ignores request.cf when it is far from the coordinates', async () => {
    fMockProviders({
      ...oHealthy,
      'nominatim.openstreetmap.org': () =>
        fJson('{"error":"Service Unavailable"}', 503)
    })
    const oBody = await (
      await fCall(
        fRequest('?lat=55.86&lon=-4.25', {
          // e.g. a VPN exit in London
          cf: {
            latitude: '51.51',
            longitude: '-0.13',
            city: 'London',
            country: 'GB'
          }
        })
      )
    ).json()
    assert.equal(oBody.CURRENT.data[0].city_name, null)
    assert.equal(oBody.META.providers.place.name, 'OpenStreetMap Nominatim')
    assert.equal(oBody.META.providers.place.status, 'failed')
  })

  it('geocoder healthy: request.cf is not used even when present', async () => {
    fMockProviders(oHealthy)
    const oBody = await (
      await fCall(
        fRequest('?lat=55.86&lon=-4.25', {
          cf: {
            latitude: '55.84',
            longitude: '-4.43',
            city: 'Paisley',
            country: 'GB'
          }
        })
      )
    ).json()
    assert.equal(oBody.CURRENT.data[0].city_name, 'Glasgow')
    assert.equal(oBody.META.providers.place.fallback_for, undefined)
  })

  it('400s on bad or half-supplied coordinates', async () => {
    for (const sQuery of ['?lat=55.86', '?lat=abc&lon=1', '?lat=91&lon=0']) {
      const oResp = await fCall(fRequest(sQuery))
      assert.equal(oResp.status, 400, sQuery)
    }
  })

  it('400s when there is no location at all', async () => {
    const oResp = await fCall(fRequest(''))
    assert.equal(oResp.status, 400)
  })

  it('rejects non-GET methods', async () => {
    const oResp = await fCall(
      new Request('https://weatherserv.example.dev/', {
        method: 'POST',
        headers: { Origin: sOrigin }
      })
    )
    assert.equal(oResp.status, 405)
  })
})

describe('fCfPlaceNear', () => {
  const oGlasgow = { lat: 55.86, lon: -4.25 }

  it('measures distance in kilometres', () => {
    // Glasgow to Edinburgh is ~67 km
    assert.equal(Math.round(fDistanceKm(55.86, -4.25, 55.95, -3.19)), 67)
    assert.equal(fDistanceKm(0, 0, 0, 0), 0)
  })

  it('returns the place when request.cf is within range', () => {
    assert.deepEqual(
      fCfPlaceNear(oGlasgow, {
        latitude: '55.86',
        longitude: '-4.25',
        city: 'Glasgow',
        country: 'GB'
      }),
      { city_name: 'Glasgow', country_code: 'GB', distance_km: 0 }
    )
  })

  it('keeps a country on its own when there is no city', () => {
    assert.deepEqual(
      fCfPlaceNear(oGlasgow, {
        latitude: '55.9',
        longitude: '-4.3',
        country: 'GB'
      }),
      { city_name: null, country_code: 'GB', distance_km: 5 }
    )
  })

  it('returns null when out of range, unnamed or without coordinates', () => {
    const oEdinburgh = {
      latitude: '55.95',
      longitude: '-3.19',
      city: 'Edinburgh',
      country: 'GB'
    }
    assert.equal(fCfPlaceNear(oGlasgow, oEdinburgh), null)
    assert.equal(fCfPlaceNear(oGlasgow, oEdinburgh, 100).city_name, 'Edinburgh')
    assert.equal(
      fCfPlaceNear(oGlasgow, { latitude: '55.86', longitude: '-4.25' }),
      null
    )
    assert.equal(
      fCfPlaceNear(oGlasgow, { city: 'Glasgow', country: 'GB' }),
      null
    )
    assert.equal(fCfPlaceNear(oGlasgow, undefined), null)
  })
})

describe('fResolveLocation', () => {
  const fParams = (s) => new URLSearchParams(s)

  it('rounds query coordinates to 2 decimal places', () => {
    assert.deepEqual(fResolveLocation(fParams('lat=55.8642&lon=-4.2518')), {
      lat: 55.86,
      lon: -4.25,
      source: 'query'
    })
  })

  it('accepts 0,0', () => {
    assert.deepEqual(fResolveLocation(fParams('lat=0&lon=0')), {
      lat: 0,
      lon: 0,
      source: 'query'
    })
  })

  it('prefers query coordinates over request.cf', () => {
    const oLoc = fResolveLocation(fParams('lat=1&lon=2'), {
      latitude: '55',
      longitude: '-4'
    })
    assert.equal(oLoc.source, 'query')
  })

  it('treats empty parameters as missing', () => {
    const oLoc = fResolveLocation(fParams('lat=&lon='), {
      latitude: '55.86',
      longitude: '-4.25',
      city: 'Glasgow',
      country: 'GB'
    })
    assert.equal(oLoc.source, 'cloudflare')
    assert.equal(oLoc.city_name, 'Glasgow')
  })

  it('errors when nothing is available', () => {
    assert.ok(fResolveLocation(fParams(''), undefined).error)
    assert.ok(fResolveLocation(fParams(''), {}).error)
  })
})
