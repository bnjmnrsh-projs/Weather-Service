import { fRound } from './normalise.js'

// How far Cloudflare's IP based location may be from the browser's
// coordinates before we stop trusting its city name as a fallback.
export const nCfPlaceMaxKm = 50

/**
 * Great-circle distance between two points (haversine)
 *
 * @param {number} nLat1
 * @param {number} nLon1
 * @param {number} nLat2
 * @param {number} nLon2
 * @returns {number} kilometres
 */
export const fDistanceKm = function (nLat1, nLon1, nLat2, nLon2) {
  const fRad = (n) => (n * Math.PI) / 180
  const nDLat = fRad(nLat2 - nLat1)
  const nDLon = fRad(nLon2 - nLon1)
  const nA =
    Math.sin(nDLat / 2) ** 2 +
    Math.cos(fRad(nLat1)) * Math.cos(fRad(nLat2)) * Math.sin(nDLon / 2) ** 2
  return 6371 * 2 * Math.atan2(Math.sqrt(nA), Math.sqrt(1 - nA))
}

/**
 * Fallback place name from request.cf, for when the browser sent coordinates
 * but the reverse geocoder failed or was skipped.
 *
 * request.cf describes the visitor's IP address, not the coordinates, so it
 * is only used when it's within nMaxKm of them. On a VPN, or a mobile network
 * that routes through another city, it won't be, and the UI shows the
 * coordinates instead of naming the wrong town.
 *
 * @param {object} oLocation { lat, lon }
 * @param {object} [oCf] request.cf
 * @param {number} [nMaxKm=nCfPlaceMaxKm]
 * @returns {object|null} { city_name, country_code, distance_km } or null
 */
export const fCfPlaceNear = function (oLocation, oCf, nMaxKm = nCfPlaceMaxKm) {
  if (!oCf?.city && !oCf?.country) return null
  const nCfLat = Number(oCf.latitude)
  const nCfLon = Number(oCf.longitude)
  if (
    oCf.latitude === undefined ||
    oCf.longitude === undefined ||
    !Number.isFinite(nCfLat) ||
    !Number.isFinite(nCfLon)
  ) {
    return null
  }
  const nKm = fDistanceKm(oLocation.lat, oLocation.lon, nCfLat, nCfLon)
  if (nKm > nMaxKm) return null
  return {
    city_name: oCf.city || null,
    country_code: oCf.country || null,
    distance_km: Math.round(nKm)
  }
}

/**
 * Work out which coordinates to use for a request.
 *
 * 1. Explicit ?lat=&lon= query parameters (e.g. from browser geolocation)
 * 2. Otherwise Cloudflare's own IP based request.cf geolocation, which also
 *    gives us a city and country, so no reverse geocoding is needed.
 *
 * Coordinates are rounded to 2 decimal places (~1 km): plenty for a weather
 * forecast, kinder to users' privacy, and better for cache hit rates.
 *
 * @param {URLSearchParams} oParams
 * @param {object} [oCf] request.cf
 * @returns {object} { lat, lon, source, city_name?, country_code? } or { error }
 */
export const fResolveLocation = function (oParams, oCf) {
  const sLat = oParams.get('lat')
  const sLon = oParams.get('lon')
  const bHasLat = sLat !== null && sLat.trim() !== ''
  const bHasLon = sLon !== null && sLon.trim() !== ''

  if (bHasLat || bHasLon) {
    const nLat = Number(sLat)
    const nLon = Number(sLon)
    if (
      !bHasLat ||
      !bHasLon ||
      !Number.isFinite(nLat) ||
      !Number.isFinite(nLon) ||
      Math.abs(nLat) > 90 ||
      Math.abs(nLon) > 180
    ) {
      return {
        error:
          'Invalid parameters supplied: lat and lon must both be numbers, -90 to 90 and -180 to 180.'
      }
    }
    return { lat: fRound(nLat), lon: fRound(nLon), source: 'query' }
  }

  const nCfLat = Number(oCf?.latitude)
  const nCfLon = Number(oCf?.longitude)
  if (
    oCf?.latitude === undefined ||
    oCf?.longitude === undefined ||
    !Number.isFinite(nCfLat) ||
    !Number.isFinite(nCfLon)
  ) {
    return {
      error: 'No lat and lon supplied, and no location could be inferred.'
    }
  }
  return {
    lat: fRound(nCfLat),
    lon: fRound(nCfLon),
    source: 'cloudflare',
    city_name: oCf.city || null,
    country_code: oCf.country || null
  }
}
