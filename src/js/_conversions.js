/**
 * *NOTE: the API has params for both imperial and metric units, however,
 * we do the conversion ourselves so that we can switch without additional api calls.
 */

/**
 * mm/hr to inch/hr
 *
 * @param {number} nMeasure
 * @returns {string|number} converted measurement as string with units
 */
export const fPrecip = function (nMeasure, _oSettings) {
  if (typeof nMeasure !== 'number' && _oSettings.debug) {
    console.warn(
      `fPrecip received a non-numeric value: ${nMeasure} typeof: ${typeof nMeasure}`
    )
  }
  if (typeof nMeasure !== 'number' || nMeasure === 0) {
    return 0
  }

  if (_oSettings.units === 'M') {
    return `${parseFloat(nMeasure).toFixed(2)}&nbsp;mm/hr`
  } else {
    return `${(parseFloat(nMeasure) * 0.0393701).toFixed(2)}&nbsp;inch/hr`
  }
}

/**
 * C to F conversion
 *
 * @param {number} nMeasure
 * @returns {string|number} converted temp as string with units, or as a string float
 */
export const fTemp = function (nMeasure, _oSettings, withUnits = true) {
  if (typeof nMeasure !== 'number' && _oSettings.debug) {
    console.warn(
      `fTemp received a non-numeric value: ${nMeasure} typeof: ${typeof nMeasure}`
    )
  }
  if (typeof nMeasure !== 'number') return 0
  if (_oSettings.units === 'M') {
    const converted = parseFloat(nMeasure).toFixed(1)
    return withUnits ? `${converted}°&nbsp;C` : converted
  } else {
    const converted = ((parseFloat(nMeasure) * 9) / 5 + 32).toFixed(1)
    return withUnits ? `${converted}°&nbsp;F` : converted
  }
}

/**
 * m/s to km/hr or mi/hr
 *
 * @param {number} nMeasure
 * @returns {string|number} converted wind speed as string with units
 */
export const fKmPerHour = function (nMeasure, _oSettings) {
  if (typeof nMeasure !== 'number' && _oSettings.debug) {
    console.warn(
      `fKmPerHour received a non-numeric value: ${nMeasure} typeof: ${typeof nMeasure}`
    )
  }
  if (typeof nMeasure !== 'number') return 0

  if (_oSettings.units === 'M') {
    return `${(parseFloat(nMeasure) * 3.6).toFixed(2)}&nbsp;km/hr`
  } else {
    return `${(parseFloat(nMeasure) * 2.23694).toFixed(2)}&nbsp;mi/hr`
  }
}

/**
 * km to mi
 *
 * @param {number} nMeasure
 * @returns {string|number} converted distance as string with units
 */
export const fKm = function (nMeasure, _oSettings) {
  if (typeof nMeasure !== 'number' && _oSettings.debug) {
    console.warn(
      `fKm received a non-numeric value: ${nMeasure} typeof: ${typeof nMeasure}`
    )
  }

  if (typeof nMeasure !== 'number') return 0
  if (_oSettings.units === 'M') {
    return `${parseFloat(nMeasure).toFixed(2)}&nbsp;km`
  } else {
    return `${(parseFloat(nMeasure) * 0.621371).toFixed(2)}&nbsp;miles`
  }
}
