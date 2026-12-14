import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'

import {
  fBuildCombined,
  fDegToCompass,
  fLocalIsoToUtc,
  fNormaliseAirQuality,
  fNormaliseForecast,
  fNormalisePlace,
  fOverallStatus,
  fRound,
  fUsAqiCategory
} from '../src/normalise.js'
import { fWmoDescription, oWmoDescriptions } from '../src/wmo.js'
import { oProviders } from '../src/providers.js'

// Recorded, unmodified responses from the live providers
const fFixture = (sName) =>
  JSON.parse(
    readFileSync(new URL(`../fixtures/${sName}`, import.meta.url), 'utf8')
  )
const oGlasgowRaw = fFixture('open-meteo-forecast.glasgow.json')
const oNewYorkRaw = fFixture('open-meteo-forecast.new-york.json')
const oNullIslandRaw = fFixture('open-meteo-forecast.null-island.json')
const fClone = (o) => structuredClone(o)

describe('fNormaliseForecast: recorded Glasgow response', () => {
  const { current: oCur, daily: aDaily } = fNormaliseForecast(oGlasgowRaw)
  const oRaw = oGlasgowRaw.current

  it('maps every current field the UI reads', () => {
    assert.equal(oCur.temp, oRaw.temperature_2m)
    assert.equal(oCur.app_temp, oRaw.apparent_temperature)
    assert.equal(oCur.pod, oRaw.is_day === 1 ? 'd' : 'n')
    assert.equal(oCur.weather.code, oRaw.weather_code)
    assert.equal(oCur.weather.description, fWmoDescription(oRaw.weather_code))
    assert.equal(oCur.clouds, oRaw.cloud_cover)
    assert.equal(oCur.wind_spd, oRaw.wind_speed_10m)
    assert.equal(oCur.wind_dir, oRaw.wind_direction_10m)
    assert.equal(oCur.wind_cdir, fDegToCompass(oRaw.wind_direction_10m))
    assert.equal(oCur.vis, fRound(oRaw.visibility / 1000))
    assert.equal(oCur.uv, oRaw.uv_index)
    assert.equal(oCur.timezone, 'Europe/London')
  })

  it('converts precipitation sums over the interval into mm/hr', () => {
    const nPerHour = 3600 / oRaw.interval
    assert.equal(oCur.precip, fRound(oRaw.precipitation * nPerHour))
    assert.equal(oCur.snow, fRound(oRaw.snowfall * 10 * nPerHour))
  })

  it('formats ob_time, sunrise and sunset as Weatherbit did (UTC)', () => {
    assert.match(oCur.ob_time, /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/)
    // Glasgow is on GMT in December, so local time == UTC
    assert.equal(oCur.ob_time, oRaw.time.replace('T', ' '))
    assert.equal(oCur.sunrise, oGlasgowRaw.daily.sunrise[0].slice(11))
    assert.equal(oCur.sunset, oGlasgowRaw.daily.sunset[0].slice(11))
    assert.equal(oCur.ts, Date.parse(`${oRaw.time}:00Z`) / 1000)
  })

  it('maps the daily forecast and drops trailing days with no data', () => {
    const nUsable = oGlasgowRaw.daily.weather_code.filter(
      (n) => n !== null
    ).length
    assert.ok(nUsable < oGlasgowRaw.daily.time.length, 'fixture has nulls')
    assert.equal(aDaily.length, nUsable)
    aDaily.forEach((oDay, i) => {
      assert.equal(oDay.datetime, oGlasgowRaw.daily.time[i])
      assert.equal(oDay.high_temp, oGlasgowRaw.daily.temperature_2m_max[i])
      assert.equal(oDay.low_temp, oGlasgowRaw.daily.temperature_2m_min[i])
      assert.equal(oDay.temp, oGlasgowRaw.daily.temperature_2m_mean[i])
      assert.equal(typeof oDay.weather.description, 'string')
      assert.ok(oDay.weather.description.length > 0)
      assert.equal('pod' in oDay, false, 'daily icons use the day set')
    })
  })
})

describe('fNormaliseForecast: other recorded responses', () => {
  it('converts local times to UTC using utc_offset_seconds (New York)', () => {
    const { current: oCur } = fNormaliseForecast(oNewYorkRaw)
    assert.equal(oNewYorkRaw.utc_offset_seconds, -18000)
    const oExpected = new Date(
      Date.parse(`${oNewYorkRaw.current.time}:00Z`) + 5 * 3600 * 1000
    )
    assert.equal(
      oCur.ob_time,
      oExpected.toISOString().slice(0, 16).replace('T', ' ')
    )
    const iToday = oNewYorkRaw.daily.time.indexOf(
      oNewYorkRaw.current.time.slice(0, 10)
    )
    const [sH, sM] = oNewYorkRaw.daily.sunrise[iToday].slice(11).split(':')
    assert.equal(
      oCur.sunrise,
      `${String((Number(sH) + 5) % 24).padStart(2, '0')}:${sM}`
    )
  })

  it('handles the 0,0 edge case', () => {
    const { current: oCur, daily: aDaily } = fNormaliseForecast(oNullIslandRaw)
    assert.equal(typeof oCur.temp, 'number')
    assert.ok(aDaily.length > 0)
  })
})

describe('fNormaliseForecast: missing and broken data', () => {
  it('returns nulls for missing current fields rather than throwing', () => {
    const oRaw = fClone(oGlasgowRaw)
    delete oRaw.current.visibility
    delete oRaw.current.uv_index
    delete oRaw.current.snowfall
    delete oRaw.current.wind_direction_10m
    delete oRaw.daily.sunrise
    const { current: oCur } = fNormaliseForecast(oRaw)
    assert.equal(oCur.vis, null)
    assert.equal(oCur.uv, null)
    assert.equal(oCur.snow, null)
    assert.equal(oCur.wind_dir, null)
    assert.equal(oCur.wind_cdir, null)
    assert.equal(oCur.sunrise, null)
    assert.equal(typeof oCur.sunset, 'string')
  })

  it('returns an empty weather description for a missing code', () => {
    const oRaw = fClone(oGlasgowRaw)
    delete oRaw.current.weather_code
    const { current: oCur } = fNormaliseForecast(oRaw)
    assert.deepEqual(oCur.weather, { code: null, description: '' })
  })

  it('falls back to the max/min average when the daily mean is missing', () => {
    const oRaw = fClone(oGlasgowRaw)
    delete oRaw.daily.temperature_2m_mean
    const { daily: aDaily } = fNormaliseForecast(oRaw)
    const nMax = oRaw.daily.temperature_2m_max[0]
    const nMin = oRaw.daily.temperature_2m_min[0]
    assert.equal(aDaily[0].temp, fRound((nMax + nMin) / 2, 1))
  })

  it('returns an empty daily list when there is no daily block', () => {
    const oRaw = fClone(oGlasgowRaw)
    delete oRaw.daily
    const oResult = fNormaliseForecast(oRaw)
    assert.deepEqual(oResult.daily, [])
    assert.equal(oResult.current.sunrise, null)
  })

  it('converts snowfall in cm per 15 min into mm/hr', () => {
    const oRaw = fClone(oGlasgowRaw)
    oRaw.current.snowfall = 0.21
    oRaw.current.interval = 900
    assert.equal(fNormaliseForecast(oRaw).current.snow, 8.4)
  })

  it('throws on Open-Meteo error payloads and empty responses', () => {
    assert.throws(
      () => fNormaliseForecast({ error: true, reason: 'Latitude must be…' }),
      /Latitude must be/
    )
    assert.throws(() => fNormaliseForecast(null), /empty/)
    assert.throws(
      () => fNormaliseForecast({ daily: oGlasgowRaw.daily }),
      /no current conditions/
    )
  })
})

describe('helpers', () => {
  it('fDegToCompass gives 16-point abbreviations', () => {
    const aCases = [
      [0, 'N'],
      [11.2, 'N'],
      [11.25, 'NNE'],
      [45, 'NE'],
      [90, 'E'],
      [180, 'S'],
      [222, 'SW'],
      [270, 'W'],
      [337.5, 'NNW'],
      [359, 'N'],
      [360, 'N'],
      [-45, 'NW'],
      [null, null]
    ]
    aCases.forEach(([nDeg, sExpected]) =>
      assert.equal(fDegToCompass(nDeg), sExpected, `${nDeg}°`)
    )
  })

  it('fLocalIsoToUtc rejects malformed input', () => {
    assert.equal(fLocalIsoToUtc('nope', 0), null)
    assert.equal(fLocalIsoToUtc(undefined, 0), null)
    assert.equal(
      fLocalIsoToUtc('2026-06-01T12:00', 3600).toISOString(),
      '2026-06-01T11:00:00.000Z'
    )
  })

  it('fRound turns -0 into 0', () => {
    assert.ok(Object.is(fRound(-0.001), 0))
  })

  it('describes every WMO code from 0 to 99', () => {
    for (let i = 0; i <= 99; i++) {
      assert.ok(fWmoDescription(i).length > 0, `code ${i}`)
    }
    Object.keys(oWmoDescriptions).forEach((sCode) =>
      assert.equal(fWmoDescription(Number(sCode)), oWmoDescriptions[sCode])
    )
    assert.equal(fWmoDescription(null), '')
  })

  it('fUsAqiCategory follows the US AQI bands from issue #49', () => {
    assert.equal(fUsAqiCategory(0), 'Good')
    assert.equal(fUsAqiCategory(51), 'Moderate')
    assert.equal(fUsAqiCategory(101), 'Unhealthy for sensitive groups')
    assert.equal(fUsAqiCategory(151), 'Unhealthy')
    assert.equal(fUsAqiCategory(201), 'Very unhealthy')
    assert.equal(fUsAqiCategory(301), 'Hazardous')
    assert.equal(fUsAqiCategory(null), null)
  })
})

describe('fNormalisePlace', () => {
  it('reads the city and upper-cases the country code', () => {
    assert.deepEqual(
      fNormalisePlace(fFixture('nominatim-reverse.glasgow.json')),
      { city_name: 'Glasgow', country_code: 'GB' }
    )
  })

  it('throws for open ocean (recorded 0,0 response)', () => {
    assert.throws(
      () => fNormalisePlace(fFixture('nominatim-reverse.null-island.json')),
      /Unable to geocode/
    )
  })

  it('falls back through town, village and county', () => {
    assert.equal(
      fNormalisePlace({ address: { town: 'Moffat', country_code: 'gb' } })
        .city_name,
      'Moffat'
    )
    assert.equal(
      fNormalisePlace({ address: { county: 'Dumfries and Galloway' } })
        .city_name,
      'Dumfries and Galloway'
    )
    assert.throws(() => fNormalisePlace({ address: {} }), /no place name/)
  })
})

describe('fNormaliseAirQuality', () => {
  it('maps the recorded Glasgow response', () => {
    const oRaw = fFixture('open-meteo-air-quality.glasgow.json')
    const oAq = fNormaliseAirQuality(oRaw)
    assert.equal(oAq.aqi, oRaw.current.us_aqi)
    assert.equal(oAq.european_aqi, oRaw.current.european_aqi)
    assert.equal(oAq.pm25, oRaw.current.pm2_5)
    assert.equal(oAq.aqi_category, fUsAqiCategory(oRaw.current.us_aqi))
  })

  it('throws without current values', () => {
    assert.throws(() => fNormaliseAirQuality({}), /no current values/)
  })
})

describe('fBuildCombined', () => {
  const oLocation = { lat: 55.86, lon: -4.25, source: 'query' }
  const oForecastOk = {
    provider: oProviders.forecast,
    status: 'ok',
    value: fNormaliseForecast(oGlasgowRaw),
    ms: 120
  }
  const oPlaceOk = {
    provider: oProviders.nominatim,
    status: 'ok',
    value: { city_name: 'Glasgow', country_code: 'GB' }
  }
  const oAirOk = {
    provider: oProviders.air_quality,
    status: 'ok',
    value: fNormaliseAirQuality(fFixture('open-meteo-air-quality.glasgow.json'))
  }
  const fFailed = (oProvider, sError) => ({
    provider: oProvider,
    status: 'failed',
    error: sError
  })

  it('combines everything when all providers succeed', () => {
    const oResults = {
      forecast: oForecastOk,
      place: oPlaceOk,
      air_quality: oAirOk
    }
    const oOut = fBuildCombined({ oLocation, oResults })
    assert.equal(oOut.CURRENT.data.length, 1)
    assert.equal(oOut.CURRENT.data[0].city_name, 'Glasgow')
    assert.equal(oOut.CURRENT.data[0].country_code, 'GB')
    assert.equal(oOut.CURRENT.data[0].lat, 55.86)
    assert.ok(oOut.DAILY.data.length > 0)
    assert.equal(oOut.AQ.data[0].aqi, oAirOk.value.aqi)
    assert.deepEqual(
      Object.values(oOut.META.providers).map((o) => o.status),
      ['ok', 'ok', 'ok']
    )
    assert.equal(oOut.META.providers.forecast.ms, 120)
    assert.equal(oOut.META.location.source, 'query')
    assert.ok(oOut.META.attribution.join(' ').includes('OpenStreetMap'))
    assert.equal(fOverallStatus(oResults), 'ok')
  })

  it('geocoder down: weather still renders, place is null', () => {
    const oResults = {
      forecast: oForecastOk,
      place: fFailed(oProviders.nominatim, 'HTTP 503'),
      air_quality: oAirOk
    }
    const oOut = fBuildCombined({ oLocation, oResults })
    assert.equal(oOut.CURRENT.data[0].city_name, null)
    assert.equal(oOut.CURRENT.data[0].country_code, null)
    assert.equal(typeof oOut.CURRENT.data[0].temp, 'number')
    assert.equal(oOut.META.providers.place.status, 'failed')
    assert.equal(oOut.META.providers.place.error, 'HTTP 503')
    assert.equal(fOverallStatus(oResults), 'partial')
  })

  it('forecast down: CURRENT and DAILY carry errors the UI understands', () => {
    const oResults = {
      forecast: fFailed(oProviders.forecast, 'HTTP 500'),
      place: oPlaceOk,
      air_quality: oAirOk
    }
    const oOut = fBuildCombined({ oLocation, oResults })
    assert.match(oOut.CURRENT.error, /Forecast unavailable: HTTP 500/)
    assert.match(oOut.DAILY.error, /Forecast unavailable/)
    assert.equal(oOut.CURRENT.data, undefined)
    assert.equal(oOut.AQ.data[0].aqi, oAirOk.value.aqi)
    assert.equal(fOverallStatus(oResults), 'failed')
  })

  it('air quality down: only AQ carries an error', () => {
    const oResults = {
      forecast: oForecastOk,
      place: oPlaceOk,
      air_quality: fFailed(oProviders.air_quality, 'timeout')
    }
    const oOut = fBuildCombined({ oLocation, oResults })
    assert.match(oOut.AQ.error, /timeout/)
    assert.ok(Array.isArray(oOut.CURRENT.data))
  })

  it('skipped providers do not count as failures', () => {
    const oResults = {
      forecast: oForecastOk,
      place: { provider: oProviders.nominatim, status: 'skipped' },
      air_quality: oAirOk
    }
    assert.equal(fOverallStatus(oResults), 'ok')
  })

  it('reports an empty daily forecast as a DAILY error', () => {
    const oResults = {
      forecast: {
        ...oForecastOk,
        value: { ...oForecastOk.value, daily: [] }
      },
      place: oPlaceOk,
      air_quality: oAirOk
    }
    const oOut = fBuildCombined({ oLocation, oResults })
    assert.match(oOut.DAILY.error, /no daily data/)
    assert.ok(Array.isArray(oOut.CURRENT.data))
  })
})
