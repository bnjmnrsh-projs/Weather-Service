import { fClean } from './_helpers'
import { fGetWmoIconPair } from './_wmoIcons'

export { oWeather } from './_wmoIcons'

export const oCloudCover = {
  0: ['wi-day-sunny', 'wi-night-clear'],
  1: ['wi-day-cloudy-high', 'wi-night-alt-cloudy-high'],
  2: ['wi-day-sunny-overcast', 'wi-night-partly-cloudy'],
  3: ['wi-cloud', 'wi-cloud'],
  4: ['wi-cloudy', 'wi-cloudy'],
  5: ['dark-cloudy', 'dark-cloudy']
}

/**
 * Returns the string name of the weather icon
 *
 * @param {object} oData Either the current, daily, or iHourly forecast weather object
 * @param {string || int} [iHour]
 * @returns string
 */
export const fGetWeatherIcon = function (oData, iHour) {
  if (!oData) return

  let iCode, sPod
  if (!iHour && Object.prototype.hasOwnProperty.call(oData, 'pod')) {
    // Current weather object
    sPod = fClean(oData.pod) === 'd' ? 0 : 1
    iCode = parseInt(fClean(oData.weather.code), 10)
  } else if ('hour' in oData) {
    // Forecast weather object (hourly)
    sPod = fClean(oData[iHour].pod) === 'd' ? 0 : 1
    iCode = parseInt(fClean(oData[iHour].weather.code), 10)
  } else {
    // Forecast weather object (days)
    sPod = 0
    iCode = parseInt(fClean(oData.weather.code), 10)
  }
  return fGetWmoIconPair(iCode)[sPod]
}

/**
 * Select the cloud iCoverage icon based on percentage value
 *
 * @param {int} iCoverage A percentage figure 0-100
 * @param {string} sPod Point of Day
 * @returns {string} the string name of the icon
 */
export const fGetCloudCoverIcon = function (iCoverage, sPod = 'd') {
  if (typeof iCoverage !== 'number') return

  // set day or night icon set
  sPod = sPod === 'd' ? 0 : 1

  const icons = oCloudCover

  iCoverage = Math.min(100, Math.max(0, parseInt(iCoverage, 10)))

  let aIconData = [icons[0][sPod], 0]

  switch (iCoverage) {
    case iCoverage >= 0 && iCoverage < 16 ? iCoverage : null:
      aIconData = [icons[0][sPod], 0]
      break
    case iCoverage >= 16 && iCoverage < 32 ? iCoverage : null:
      aIconData = [icons[1][sPod], 1]
      break
    case iCoverage >= 32 && iCoverage < 48 ? iCoverage : null:
      aIconData = [icons[2][sPod], 2]
      break
    case iCoverage >= 48 && iCoverage < 65 ? iCoverage : null:
      aIconData = [icons[3][sPod], 3]
      break
    case iCoverage >= 65 && iCoverage < 83 ? iCoverage : null:
      aIconData = [icons[4][sPod], 4]
      break
    case iCoverage >= 83 && iCoverage <= 100 ? iCoverage : null:
      aIconData = [icons[5][sPod], 5]
      break
  }
  const nIcon = document.querySelector(`#svgs .svg-${aIconData[0]}`)
  aIconData.push(nIcon ? nIcon.outerHTML : '')

  return aIconData
}

/**
 * Takes a string based representation of a DOM element, and adds inline style and/or data-* attributes to it.
 *
 * @param {string} sEl
 * @param {object} props
 * @returns {string}
 *
 * The props object may contain a top level `style` property for inline css string
 * and or a `data` object which will be mapped to data-* attributes on the element.
 *
 *  `<span class="inline-icon">
 *    ${Icons.fSetStringElAttrs(oIcons.sWindDirection, {
 *        style: `transform: rotate(${sWindDeg}deg)`,
 *        class: 'some-class',
 *        data: { temp: '6' },
 *    })}
 *  </span>`
 */

export const fSetStringElAttrs = function (sEl, props = {}) {
  if ('content' in document.createElement('template')) {
    const nEl = document.createElement('div')
    nEl.innerHTML = sEl.trim()
    const nTarget = nEl.firstElementChild
    if (!nTarget) return ''

    if (Object.prototype.hasOwnProperty.call(props, 'style')) {
      nTarget.setAttribute('style', props.style)
    }
    if (Object.prototype.hasOwnProperty.call(props, 'class')) {
      nTarget.classList.add(props.class)
    }
    if (
      Object.prototype.hasOwnProperty.call(props, 'data') &&
      Object.keys(props.data).length > 0
    ) {
      Object.keys(props.data).forEach((key) =>
        nTarget.setAttribute(`data-${key}`, props.data[key])
      )
    }
    return nEl.innerHTML
  }
  return ''
}

/**
 * Load DOM nodes into a reference object, good for staging hidden SVGs on the DOM for later use in application.
 *
 * @param {string} parentNodeSelector
 * @param {string} nestedNodesSelector
 * @returns {object} An object of node strings with their ID as the object property
 *
 * TODO: Moon phases currently loaded as img paths: <img src="./svg/icons/moon/svg/${oMoon.phase}.svg">
 */
export const fLoadIconObject = function (
  parentNodeSelector = '#svgs',
  nestedNodesSelector = 'svg'
) {
  const parentNode = document.querySelector(parentNodeSelector)
  if (!parentNode) return {}

  const nlSVGs = parentNode.querySelectorAll(nestedNodesSelector)
  const object = {}

  nlSVGs.forEach(function (node) {
    // add each node string with its node ID as key
    object[node.id] = node.outerHTML
  })
  return object
}
