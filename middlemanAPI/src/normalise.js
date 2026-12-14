import { fWmoDescription } from './wmo.js'

/**
 * Pure functions that turn raw provider responses into the Weatherbit-like
 * shape the front end already reads:
 *
 *   { CURRENT: { data: [ {...} ] }, DAILY: { data: [ ... ] }, AQ, META }
 *
 * Nothing in here touches the network, so it can be unit tested in Node.
 */

const aCompass = [
  'N',
  'NNE',
  'NE',
  'ENE',
  'E',
  'ESE',
  'SE',
  'SSE',
  'S',
  'SSW',
  'SW',
  'WSW',
  'W',
  'WNW',
  'NW',
  'NNW'
]

/**
 * Return a finite number or null
 *
 * @param {*} n
 * @returns {number|null}
 */
export const fNum = function (n) {
  return typeof n === 'number' && Number.isFinite(n) ? n : null
}

/**
 * Round a number to n decimal places, passing null through
 *
 * @param {number|null} n
 * @param {number} [nDp=2]
 * @returns {number|null}
 */
export const fRound = function (n, nDp = 2) {
  if (fNum(n) === null) return null
  const nFactor = 10 ** nDp
  // + 0 turns -0 into 0
  return Math.round(n * nFactor) / nFactor + 0
}

/**
 * Degrees to a 16-point compass abbreviation, e.g. 222 => 'SW'
 *
 * @param {number} nDeg
 * @returns {string|null}
 */
export const fDegToCompass = function (nDeg) {
  if (fNum(nDeg) === null) return null
  const nNormalised = ((nDeg % 360) + 360) % 360
  return aCompass[Math.round(nNormalised / 22.5) % 16]
}

/**
 * Open-Meteo returns local ISO times without an offset when timezone=auto,
 * e.g. '2026-12-14T03:15'. Convert one to a UTC Date.
 *
 * @param {string} sLocalIso
 * @param {number} nOffsetSeconds utc_offset_seconds from the response
 * @returns {Date|null}
 */
export const fLocalIsoToUtc = function (sLocalIso, nOffsetSeconds = 0) {
  if (
    typeof sLocalIso !== 'string' ||
    !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(sLocalIso)
  ) {
    return null
  }
  const nMs = Date.parse(`${sLocalIso}:00Z`) - (nOffsetSeconds || 0) * 1000
  return Number.isNaN(nMs) ? null : new Date(nMs)
}

/**
 * Weatherbit style ob_time: 'YYYY-MM-DD HH:MM' in UTC
 *
 * @param {Date|null} oDate
 * @returns {string|null}
 */
export const fFormatObTime = function (oDate) {
  if (!(oDate instanceof Date)) return null
  return oDate.toISOString().slice(0, 16).replace('T', ' ')
}

/**
 * Weatherbit style sunrise/sunset: 'HH:MM' in UTC
 *
 * @param {Date|null} oDate
 * @returns {string|null}
 */
export const fFormatUtcTime = function (oDate) {
  if (!(oDate instanceof Date)) return null
  return oDate.toISOString().slice(11, 16)
}

/**
 * Weatherbit-like weather object from a WMO code
 *
 * @param {number|null} iCode
 * @returns {object} { code, description }
 */
export const fWeather = function (iCode) {
  const nCode = Number.isInteger(iCode) ? iCode : null
  return { code: nCode, description: fWmoDescription(nCode) }
}

/**
 * Normalise an Open-Meteo forecast response
 *
 * @param {object} oRaw Open-Meteo /v1/forecast JSON
 * @returns {object} { current, daily, timezone }
 * @throws {Error} if there are no usable current conditions
 */
export const fNormaliseForecast = function (oRaw) {
  if (!oRaw || typeof oRaw !== 'object') {
    throw new Error('Forecast response was empty.')
  }
  if (oRaw.error) {
    throw new Error(oRaw.reason || 'Forecast provider returned an error.')
  }
  const oCur = oRaw.current
  if (!oCur || typeof oCur.time !== 'string') {
    throw new Error('Forecast response has no current conditions.')
  }

  const nOffset = fNum(oRaw.utc_offset_seconds) ?? 0
  // Current precipitation is summed over the preceding interval (usually
  // 15 min); the UI expects a rate in mm/hr, as Weatherbit supplied.
  const nPerHour = 3600 / (fNum(oCur.interval) || 900)

  const oDaily = oRaw.daily && typeof oRaw.daily === 'object' ? oRaw.daily : {}
  const aDates = Array.isArray(oDaily.time) ? oDaily.time : []
  const fDailyAt = function (sKey, i) {
    return Array.isArray(oDaily[sKey]) ? oDaily[sKey][i] : undefined
  }

  // Today's sunrise and sunset come from the daily block
  const iToday = Math.max(0, aDates.indexOf(oCur.time.slice(0, 10)))
  const oObs = fLocalIsoToUtc(oCur.time, nOffset)
  const nPrecip = fNum(oCur.precipitation)
  const nSnowfall = fNum(oCur.snowfall)
  const nVisibility = fNum(oCur.visibility)

  const oCurrent = {
    timezone: oRaw.timezone ?? null,
    ob_time: fFormatObTime(oObs),
    ts: oObs ? Math.round(oObs.getTime() / 1000) : null,
    temp: fNum(oCur.temperature_2m),
    app_temp: fNum(oCur.apparent_temperature),
    pod: oCur.is_day === 0 ? 'n' : 'd',
    weather: fWeather(oCur.weather_code),
    clouds: fNum(oCur.cloud_cover),
    precip: nPrecip === null ? null : fRound(nPrecip * nPerHour),
    // snowfall is in cm, Weatherbit's snow was in mm
    snow: nSnowfall === null ? null : fRound(nSnowfall * 10 * nPerHour),
    wind_spd: fNum(oCur.wind_speed_10m),
    wind_dir: fNum(oCur.wind_direction_10m),
    wind_cdir: fDegToCompass(oCur.wind_direction_10m),
    // visibility is in metres, Weatherbit's vis was in km
    vis: nVisibility === null ? null : fRound(nVisibility / 1000),
    uv: fNum(oCur.uv_index),
    sunrise: fFormatUtcTime(
      fLocalIsoToUtc(fDailyAt('sunrise', iToday), nOffset)
    ),
    sunset: fFormatUtcTime(fLocalIsoToUtc(fDailyAt('sunset', iToday), nOffset))
  }

  const aDaily = aDates
    .map(function (sDate, i) {
      const nMax = fNum(fDailyAt('temperature_2m_max', i))
      const nMin = fNum(fDailyAt('temperature_2m_min', i))
      const nMean = fNum(fDailyAt('temperature_2m_mean', i))
      return {
        datetime: sDate,
        valid_date: sDate,
        high_temp: nMax,
        low_temp: nMin,
        max_temp: nMax,
        min_temp: nMin,
        temp:
          nMean ??
          (nMax !== null && nMin !== null
            ? fRound((nMax + nMin) / 2, 1)
            : null),
        weather: fWeather(fDailyAt('weather_code', i)),
        uv: fNum(fDailyAt('uv_index_max', i))
      }
    })
    // The furthest days of a 16-day forecast can come back as nulls
    .filter(function (oDay) {
      return (
        typeof oDay.datetime === 'string' &&
        oDay.high_temp !== null &&
        oDay.low_temp !== null &&
        oDay.weather.code !== null
      )
    })

  return { timezone: oCurrent.timezone, current: oCurrent, daily: aDaily }
}

/**
 * Normalise an OSM Nominatim reverse geocoding response
 *
 * @param {object} oRaw Nominatim /reverse JSON (format=jsonv2)
 * @returns {object} { city_name, country_code }
 * @throws {Error} if no place could be found, e.g. in the middle of an ocean
 */
export const fNormalisePlace = function (oRaw) {
  if (!oRaw || typeof oRaw !== 'object') {
    throw new Error('Reverse geocoder response was empty.')
  }
  if (oRaw.error) {
    throw new Error(`Reverse geocoder: ${oRaw.error}`)
  }
  const oAddr = oRaw.address || {}
  const sCity =
    oAddr.city ||
    oAddr.town ||
    oAddr.village ||
    oAddr.hamlet ||
    oAddr.municipality ||
    oRaw.name ||
    oAddr.county ||
    oAddr.state ||
    null
  const sCountry =
    typeof oAddr.country_code === 'string'
      ? oAddr.country_code.toUpperCase()
      : null

  if (!sCity && !sCountry) {
    throw new Error('Reverse geocoder returned no place name.')
  }
  return { city_name: sCity, country_code: sCountry }
}

/**
 * US AQI category names, see issue #49
 *
 * @param {number|null} nAqi
 * @returns {string|null}
 */
export const fUsAqiCategory = function (nAqi) {
  if (fNum(nAqi) === null) return null
  if (nAqi <= 50) return 'Good'
  if (nAqi <= 100) return 'Moderate'
  if (nAqi <= 150) return 'Unhealthy for sensitive groups'
  if (nAqi <= 200) return 'Unhealthy'
  if (nAqi <= 300) return 'Very unhealthy'
  return 'Hazardous'
}

/**
 * Normalise an Open-Meteo air quality response
 *
 * @param {object} oRaw Open-Meteo /v1/air-quality JSON
 * @returns {object}
 * @throws {Error} if there are no usable current values
 */
export const fNormaliseAirQuality = function (oRaw) {
  if (!oRaw || typeof oRaw !== 'object' || oRaw.error) {
    throw new Error(oRaw?.reason || 'Air quality response was empty.')
  }
  const oCur = oRaw.current
  if (!oCur || typeof oCur.time !== 'string') {
    throw new Error('Air quality response has no current values.')
  }
  const nUsAqi = fNum(oCur.us_aqi)
  return {
    ob_time: fFormatObTime(
      fLocalIsoToUtc(oCur.time, fNum(oRaw.utc_offset_seconds) ?? 0)
    ),
    aqi: nUsAqi,
    aqi_category: fUsAqiCategory(nUsAqi),
    us_aqi: nUsAqi,
    european_aqi: fNum(oCur.european_aqi),
    pm10: fNum(oCur.pm10),
    pm25: fNum(oCur.pm2_5)
  }
}

/**
 * Build a provider entry for the META block
 *
 * @param {object} oResult { provider, status, ms, error }
 * @returns {object}
 */
const fMetaProvider = function (oResult) {
  const oEntry = {
    name: oResult.provider.name,
    url: oResult.provider.url,
    status: oResult.status
  }
  if (oResult.provider.licence) oEntry.licence = oResult.provider.licence
  if (typeof oResult.ms === 'number') oEntry.ms = oResult.ms
  if (oResult.error) oEntry.error = oResult.error
  if (oResult.fallback) oEntry.fallback_for = oResult.fallback
  return oEntry
}

/**
 * Collate the normalised provider results into one response object.
 *
 * Each result is { provider, status: 'ok'|'failed'|'skipped', value, error, ms }
 *
 * @param {object} oArgs
 * @param {object} oArgs.oLocation { lat, lon, source }
 * @param {object} oArgs.oResults { forecast, place, air_quality }
 * @param {string} [oArgs.sFetchedAt] ISO date string
 * @param {string} [oArgs.sVersion]
 * @returns {object} { CURRENT, DAILY, AQ, META }
 */
export const fBuildCombined = function ({
  oLocation,
  oResults,
  sFetchedAt = new Date().toISOString(),
  sVersion = '2'
}) {
  const { forecast: oForecast, place: oPlace, air_quality: oAir } = oResults
  const oPlaceValue =
    oPlace?.status === 'ok' && oPlace.value
      ? oPlace.value
      : { city_name: null, country_code: null }
  const oWhere = {
    city_name: oPlaceValue.city_name ?? null,
    country_code: oPlaceValue.country_code ?? null,
    lat: oLocation.lat,
    lon: oLocation.lon
  }
  const oCombined = {}

  if (oForecast?.status === 'ok' && oForecast.value) {
    oCombined.CURRENT = {
      count: 1,
      data: [{ ...oWhere, ...oForecast.value.current }]
    }
    oCombined.DAILY = oForecast.value.daily.length
      ? {
          ...oWhere,
          timezone: oForecast.value.timezone,
          data: oForecast.value.daily
        }
      : { error: 'Forecast response has no daily data.' }
  } else {
    const sError = `Forecast unavailable: ${oForecast?.error || 'unknown error'}`
    oCombined.CURRENT = { error: sError }
    oCombined.DAILY = { error: sError }
  }

  oCombined.AQ =
    oAir?.status === 'ok' && oAir.value
      ? { count: 1, data: [{ ...oWhere, ...oAir.value }] }
      : {
          error: `Air quality unavailable: ${oAir?.error || oAir?.status || 'unknown error'}`
        }

  const oProviders = {}
  Object.entries(oResults).forEach(function ([sKey, oResult]) {
    if (oResult?.provider) oProviders[sKey] = fMetaProvider(oResult)
  })

  oCombined.META = {
    version: sVersion,
    fetched_at: sFetchedAt,
    cache: 'MISS',
    location: {
      lat: oLocation.lat,
      lon: oLocation.lon,
      source: oLocation.source
    },
    providers: oProviders,
    attribution: [
      'Weather data by Open-Meteo.com (CC BY 4.0)',
      'Place names © OpenStreetMap contributors (ODbL)'
    ]
  }

  return oCombined
}

/**
 * Did the forecast (the part the UI cannot do without) succeed, and did
 * everything else? Deliberately skipped providers do not count as failures.
 * A fallback answer counts as partial, so it's cached briefly and the
 * primary provider gets another go soon.
 *
 * @param {object} oResults
 * @returns {string} 'ok' | 'partial' | 'failed'
 */
export const fOverallStatus = function (oResults) {
  if (oResults.forecast?.status !== 'ok') return 'failed'
  const bAllOk = Object.values(oResults).every(function (oResult) {
    return oResult?.status !== 'failed' && !oResult?.fallback
  })
  return bAllOk ? 'ok' : 'partial'
}
