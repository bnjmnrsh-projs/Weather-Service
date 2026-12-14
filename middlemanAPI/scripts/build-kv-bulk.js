/**
 * Builds the canned ?DEV= responses for the DUMMYRESPONSE KV store.
 *
 * 1. Runs the recorded provider responses in fixtures/ through the real
 *    normaliser to (re)write fixtures/kv/KEY.json
 * 2. Writes fixtures/kv-bulk.json for `wrangler kv bulk put`
 *
 * Usage: npm run kv:bulk (or kv:seed:local / kv:seed:remote)
 */
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

import {
  fBuildCombined,
  fNormaliseAirQuality,
  fNormaliseForecast,
  fNormalisePlace
} from '../src/normalise.js'
import { oProviders } from '../src/providers.js'

const sFixtures = join(dirname(fileURLToPath(import.meta.url)), '../fixtures')
const sKvDir = join(sFixtures, 'kv')
const fRead = (sName) =>
  JSON.parse(readFileSync(join(sFixtures, sName), 'utf8'))

const fOk = (oProvider, value) => ({ provider: oProvider, status: 'ok', value })
const fFailed = (oProvider, sError) => ({
  provider: oProvider,
  status: 'failed',
  error: sError
})

const oGlasgow = { lat: 55.86, lon: -4.25, source: 'query' }
const oNullIsland = { lat: 0, lon: 0, source: 'query' }
const sFetchedAt = '2026-12-14T03:32:00.000Z'

const oScenarios = {
  // Everything worked
  DUMMY: [
    oGlasgow,
    {
      forecast: fOk(
        oProviders.forecast,
        fNormaliseForecast(fRead('open-meteo-forecast.glasgow.json'))
      ),
      place: fOk(
        oProviders.nominatim,
        fNormalisePlace(fRead('nominatim-reverse.glasgow.json'))
      ),
      air_quality: fOk(
        oProviders.air_quality,
        fNormaliseAirQuality(fRead('open-meteo-air-quality.glasgow.json'))
      )
    }
  ],
  // The forecast worked, but the geocoder and air quality did not
  '5XX_PARTIAL': [
    oGlasgow,
    {
      forecast: fOk(
        oProviders.forecast,
        fNormaliseForecast(fRead('open-meteo-forecast.glasgow.json'))
      ),
      place: fFailed(oProviders.nominatim, 'HTTP 503: Service Unavailable'),
      air_quality: fFailed(oProviders.air_quality, 'HTTP 502: Bad Gateway')
    }
  ],
  // Every provider is down
  '5XX_FULL': [
    oGlasgow,
    {
      forecast: fFailed(oProviders.forecast, 'HTTP 503: Service Unavailable'),
      place: fFailed(oProviders.nominatim, 'HTTP 503: Service Unavailable'),
      air_quality: fFailed(
        oProviders.air_quality,
        'HTTP 503: Service Unavailable'
      )
    }
  ],
  // Open-Meteo's free tier daily limit has been reached
  RATE_LIMITED: [
    oGlasgow,
    {
      forecast: fFailed(
        oProviders.forecast,
        'HTTP 429: Daily API request limit exceeded. Please try again tomorrow.'
      ),
      place: fOk(
        oProviders.nominatim,
        fNormalisePlace(fRead('nominatim-reverse.glasgow.json'))
      ),
      air_quality: fFailed(
        oProviders.air_quality,
        'HTTP 429: Daily API request limit exceeded. Please try again tomorrow.'
      )
    }
  ],
  // 0,0 is open ocean, so there is no place name
  NULL_ISLAND: [
    oNullIsland,
    {
      forecast: fOk(
        oProviders.forecast,
        fNormaliseForecast(fRead('open-meteo-forecast.null-island.json'))
      ),
      place: fFailed(
        oProviders.nominatim,
        'Reverse geocoder: Unable to geocode'
      ),
      air_quality: fOk(
        oProviders.air_quality,
        fNormaliseAirQuality(fRead('open-meteo-air-quality.null-island.json'))
      )
    }
  ]
}

mkdirSync(sKvDir, { recursive: true })
Object.entries(oScenarios).forEach(function ([sKey, [oLocation, oResults]]) {
  const oCombined = fBuildCombined({ oLocation, oResults, sFetchedAt })
  oCombined.META.fixture = sKey
  writeFileSync(
    join(sKvDir, `${sKey}.json`),
    JSON.stringify(oCombined, null, 2) + '\n'
  )
})

const aBulk = readdirSync(sKvDir)
  .filter((sName) => sName.endsWith('.json'))
  .map((sName) => ({
    key: sName.replace(/\.json$/, ''),
    value: JSON.stringify(JSON.parse(readFileSync(join(sKvDir, sName), 'utf8')))
  }))
writeFileSync(join(sFixtures, 'kv-bulk.json'), JSON.stringify(aBulk))
console.log(
  `Wrote ${aBulk.length} DEV fixtures: ${aBulk.map((o) => o.key).join(', ')}`
)
