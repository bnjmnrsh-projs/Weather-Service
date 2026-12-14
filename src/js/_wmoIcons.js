/**
 * Weather icons for WMO weather interpretation codes (WMO 4677), the codes
 * Open-Meteo returns via our Cloudflare Worker.
 * [day icon, night icon], from ./svg/icons/weather/svg/
 *
 * https://open-meteo.com/en/docs#weather_variable_documentation
 *
 * This module has no imports so it can be unit tested in Node.
 */
export const oWeather = {
  0: ['wi-day-sunny', 'wi-night-clear'], // Clear sky
  1: ['wi-day-sunny-overcast', 'wi-night-alt-partly-cloudy'], // Mainly clear
  2: ['wi-day-cloudy', 'wi-night-alt-cloudy'], // Partly cloudy
  3: ['wi-cloudy', 'wi-cloudy'], // Overcast
  45: ['wi-day-fog', 'wi-night-fog'], // Fog
  48: ['wi-day-fog', 'wi-night-fog'], // Depositing rime fog
  51: ['wi-day-sprinkle', 'wi-night-alt-sprinkle'], // Light drizzle
  53: ['wi-day-sprinkle', 'wi-night-alt-sprinkle'], // Moderate drizzle
  55: ['wi-day-showers', 'wi-night-alt-showers'], // Dense drizzle
  56: ['wi-day-sleet', 'wi-night-alt-sleet'], // Light freezing drizzle
  57: ['wi-day-sleet', 'wi-night-alt-sleet'], // Dense freezing drizzle
  61: ['wi-day-rain', 'wi-night-alt-rain'], // Slight rain
  63: ['wi-day-rain', 'wi-night-alt-rain'], // Moderate rain
  65: ['wi-day-rain-wind', 'wi-night-alt-rain-wind'], // Heavy rain
  66: ['wi-day-rain-mix', 'wi-night-alt-rain-mix'], // Light freezing rain
  67: ['wi-day-sleet', 'wi-night-alt-sleet'], // Heavy freezing rain
  71: ['wi-day-snow', 'wi-night-alt-snow'], // Slight snowfall
  73: ['wi-day-snow', 'wi-night-alt-snow'], // Moderate snowfall
  75: ['wi-day-snow-wind', 'wi-night-alt-snow-wind'], // Heavy snowfall
  77: ['wi-day-snow', 'wi-night-alt-snow'], // Snow grains
  80: ['wi-day-showers', 'wi-night-alt-showers'], // Slight rain showers
  81: ['wi-day-showers', 'wi-night-alt-showers'], // Moderate rain showers
  82: ['wi-day-storm-showers', 'wi-night-alt-storm-showers'], // Violent rain showers
  85: ['wi-day-snow', 'wi-night-alt-snow'], // Slight snow showers
  86: ['wi-day-snow-wind', 'wi-night-alt-snow-wind'], // Heavy snow showers
  95: ['wi-day-thunderstorm', 'wi-night-alt-thunderstorm'], // Thunderstorm
  96: ['wi-day-hail', 'wi-night-alt-hail'], // Thunderstorm with slight hail
  99: ['wi-hail', 'wi-hail'] // Thunderstorm with heavy hail
}

// [min, max, [day, night]] fallbacks for codes Open-Meteo does not emit
export const aWeatherGroups = [
  [0, 3, ['wi-day-cloudy', 'wi-night-alt-cloudy']],
  [4, 9, ['wi-day-haze', 'wi-dust']], // Haze, dust or smoke
  [10, 12, ['wi-day-fog', 'wi-night-fog']], // Mist
  [13, 19, ['wi-day-lightning', 'wi-night-alt-lightning']], // Lightning or squalls
  [20, 29, ['wi-day-showers', 'wi-night-alt-showers']], // Recent precipitation
  [30, 39, ['wi-sandstorm', 'wi-sandstorm']], // Dust, sand or blowing snow
  [40, 49, ['wi-day-fog', 'wi-night-fog']], // Fog
  [50, 59, ['wi-day-sprinkle', 'wi-night-alt-sprinkle']], // Drizzle
  [60, 69, ['wi-day-rain', 'wi-night-alt-rain']], // Rain
  [70, 79, ['wi-day-snow', 'wi-night-alt-snow']], // Snow
  [80, 89, ['wi-day-showers', 'wi-night-alt-showers']], // Showers
  [90, 99, ['wi-day-thunderstorm', 'wi-night-alt-thunderstorm']] // Thunderstorm
]

/**
 * [day, night] icon names for a WMO code, falling back to 'wi-na'
 *
 * @param {number} iCode
 * @returns {array}
 */
export const fGetWmoIconPair = function (iCode) {
  if (!Number.isInteger(iCode)) return ['wi-na', 'wi-na']
  if (Object.prototype.hasOwnProperty.call(oWeather, iCode)) {
    return oWeather[iCode]
  }
  const aGroup = aWeatherGroups.find(function (aEntry) {
    return iCode >= aEntry[0] && iCode <= aEntry[1]
  })
  return aGroup ? aGroup[2] : ['wi-na', 'wi-na']
}
