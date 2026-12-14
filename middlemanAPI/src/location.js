import { fRound } from './normalise.js'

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
