import * as Convert from '../_conversions'
import * as Dates from '../_datetime'
import * as Icons from '../_icons'
import * as Scales from '../_scales'
import { fClean } from '../_helpers'

/**
 * Renders individual upcoming forecast li elements
 *
 * @param {object} _oForecast
 * @param {object} _oSettings
 * @returns {string}
 */
const fRenderForecastList = function (_oForecast, _oSettings) {
  if (_oSettings.debug) {
    console.log('fRenderForecast: ', _oForecast)
    console.log('_oSettings: ', _oSettings)
  }
  if (!_oForecast || typeof _oForecast !== 'object') return ''
  const days = Object.keys(_oForecast)
  return days
    .map(function (el) {
      return `<li data-temp="${Scales.fTempDataPt(
        fClean(_oForecast[el].temp),
        _oSettings
      )}">
                        <header datetime="${fClean(
                          _oForecast[el].datetime
                        )}" aria-description="The forecast for">${Dates.fGetWeekday(fClean(_oForecast[el].datetime))} ${Dates.fGetDayOrdinal(fClean(_oForecast[el].datetime))}</header>
                        <img class="weather-icon" alt="${fClean(
                          _oForecast[el].weather.description
                        )}" src="./svg/icons/weather/svg/${Icons.fGetWeatherIcon(_oForecast[el])}.svg" />
                        <p class="forecast-description" aria-hidden="true">${fClean(
                          _oForecast[el].weather.description.toLowerCase()
                        )}</p>
                         <span><strong>${Convert.fTemp(
                           fClean(_oForecast[el].high_temp),
                           _oSettings
                         )}</strong></span>
                          <span>${Convert.fTemp(
                            fClean(_oForecast[el].low_temp),
                            _oSettings
                          )}</span>

                    </li>`
    })
    .join('')
}

/**
 * Renders the app's upcoming forecast section
 *
 * @param {object} _oForecast
 * @returns {string}
 */
export const fRenderForecast = function (_oForecast, _oSettings) {
  if (_oSettings.debug) {
    console.log('fRenderForecast: ', _oForecast)
  }
  const hasForecastData =
    Array.isArray(_oForecast?.data) && _oForecast.data.length > 0
  const bErrorState = hasForecastData ? '' : 'error'

  const sErrorResponse = `<li class="error">
                            <p>There was an error loading the forecast: ${
                              _oForecast?.error
                                ? `<code>${fClean(_oForecast.error)}</code>`
                                : ''
                            }
                            ${
                              _oForecast?.status
                                ? `<code>${fClean(_oForecast.status)}</code>`
                                : ''
                            }</p>
                            <button class="rounded">${
                              _oSettings.icon.sRefresh
                            } reload</button>
                          </li>`
  return `
        <div id="forecast" class="c-forecast ${bErrorState}" aria-description="The weather forecast for the next 16 days.">
            <ul class="unstyled">
                ${
                  hasForecastData
                    ? fRenderForecastList(_oForecast.data, _oSettings)
                    : sErrorResponse
                }
            </ul>
        </div>
        `
}
