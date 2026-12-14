import { RequestWithRetry } from './_request'

/**
 * Browser based location API
 *
 * @returns {object} coordinates object
 */
const fGeoLocApi = async function () {
  const oOptions = {
    enableHighAccuracy: false,
    timeout: 5000,
    maximumAge: 0
  }

  const pResp = new Promise(function (resolve, reject) {
    navigator.geolocation.getCurrentPosition(
      function (pResp) {
        resolve(pResp.coords)
      },
      function (pResp) {
        reject(pResp)
      },
      oOptions
    )
  })
  return await pResp
}

/**
 * Gets the user's location from the browser's Geolocation API.
 * If it's unavailable or the user declines, resolve to null: the Cloudflare
 * Worker then locates the request by IP address itself (request.cf).
 *
 * @param {object} _oSettings
 * @returns {object|null} coordinates object, or null
 */
export const fGetLocation = async function (_oSettings) {
  if (!navigator.geolocation) return null
  try {
    if (_oSettings.debug) {
      console.log('fGetLocation: Checking geolocation API: fGeoLocApi.')
    }
    return await fGeoLocApi()
  } catch (oError) {
    if (_oSettings.debug) {
      console.warn(`fGetLocation: failed using fGeoLocApi: ${oError.message}`)
      console.warn('Falling back to the Worker locating us by IP address.')
    }
    return null
  }
}

/**
 * Round a coordinate to 2 decimal places (~1 km), which is plenty for a
 * forecast and avoids sending the user's precise location anywhere.
 *
 * @param {number|string} coord
 * @returns {string|null}
 */
const fRoundCoord = function (coord) {
  if (coord === null || coord === undefined || coord === '') return null
  const nCoord = Number(coord)
  return Number.isFinite(nCoord) ? String(Math.round(nCoord * 100) / 100) : null
}

/**
 * Assembles the weather API URL & query string.
 * Without coordinates the Worker falls back to IP based location.
 *
 * @param {string} sUrlBase
 * @param {object|null} oLoc { latitude, longitude }
 * @param {object} _oSettings
 * @returns {string} Assembled url with query
 */
export const fAssembleWeatherQuery = function (sUrlBase, oLoc, _oSettings) {
  const oUrl = new URL(sUrlBase)
  const sLat = fRoundCoord(oLoc?.latitude)
  const sLon = fRoundCoord(oLoc?.longitude)

  if (sLat !== null && sLon !== null) {
    oUrl.searchParams.set('lat', sLat)
    oUrl.searchParams.set('lon', sLon)
  }

  if (_oSettings.debug) {
    console.log('sApiQuery query:', oUrl.toString())
  }

  return oUrl.toString()
}

/**
 * Fetch the weather for a user's location.
 *
 * @param {object} oLoc
 * @returns {object} weather object
 */
export const fGetWeather = async function (oLoc, sWeatherApi, _oSettings) {
  return await RequestWithRetry(
    fAssembleWeatherQuery(sWeatherApi, oLoc, _oSettings),
    {},
    _oSettings.api_retries,
    _oSettings.debug
  ).then(function (pResp) {
    if (pResp.ok) {
      return pResp.json
    } else {
      throw pResp
    }
  })
}
