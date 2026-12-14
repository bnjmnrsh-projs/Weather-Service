/**
 * WMO weather interpretation codes (WMO 4677), as used by Open-Meteo.
 *
 * Open-Meteo only emits the codes listed in oWmoDescriptions, but the
 * aWmoGroups fallback means any code in the 0-99 range still gets a sensible
 * description.
 *
 * https://open-meteo.com/en/docs#weather_variable_documentation
 */

export const oWmoDescriptions = {
  0: 'Clear sky',
  1: 'Mainly clear',
  2: 'Partly cloudy',
  3: 'Overcast',
  45: 'Fog',
  48: 'Depositing rime fog',
  51: 'Light drizzle',
  53: 'Moderate drizzle',
  55: 'Dense drizzle',
  56: 'Light freezing drizzle',
  57: 'Dense freezing drizzle',
  61: 'Slight rain',
  63: 'Moderate rain',
  65: 'Heavy rain',
  66: 'Light freezing rain',
  67: 'Heavy freezing rain',
  71: 'Slight snowfall',
  73: 'Moderate snowfall',
  75: 'Heavy snowfall',
  77: 'Snow grains',
  80: 'Slight rain showers',
  81: 'Moderate rain showers',
  82: 'Violent rain showers',
  85: 'Slight snow showers',
  86: 'Heavy snow showers',
  95: 'Thunderstorm',
  96: 'Thunderstorm with slight hail',
  99: 'Thunderstorm with heavy hail'
}

// [min, max, description] for codes Open-Meteo does not currently emit
export const aWmoGroups = [
  [0, 3, 'Cloud development'],
  [4, 9, 'Haze, dust or smoke'],
  [10, 12, 'Mist'],
  [13, 19, 'Lightning or squalls nearby'],
  [20, 29, 'Recent precipitation'],
  [30, 39, 'Dust, sand or blowing snow'],
  [40, 49, 'Fog'],
  [50, 59, 'Drizzle'],
  [60, 69, 'Rain'],
  [70, 79, 'Snow'],
  [80, 89, 'Showers'],
  [90, 99, 'Thunderstorm']
]

/**
 * Human readable description for a WMO weather code
 *
 * @param {number} iCode
 * @returns {string}
 */
export const fWmoDescription = function (iCode) {
  if (!Number.isInteger(iCode)) return ''
  if (Object.hasOwn(oWmoDescriptions, iCode)) return oWmoDescriptions[iCode]
  const aGroup = aWmoGroups.find(function ([nMin, nMax]) {
    return iCode >= nMin && iCode <= nMax
  })
  return aGroup ? aGroup[2] : ''
}
