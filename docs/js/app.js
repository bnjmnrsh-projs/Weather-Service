/*! weather-service v1.0.0 | (c) 2026 bnjmnrsh@gmail.com | MIT License | git+ssh://git@github.com/bnjmnrsh-projs/Weather-Service.git */
(function () {
  'use strict';

  /**
   * Parses the JSON returned by a network request.
   * inspired by: https://github.com/github/fetch/issues/203#issuecomment-266034180
   *
   * @param  {object} oResponse A network request response
   * @param  {boolean} [bDebug=false]
   *
   * @return {object} The parsed JSON and status from the response
   */
  const fParseJSONresponse = async function (oResponse, bDebug = false) {
    if (bDebug) {
      console.log('fParseJSONresponse', oResponse);
    }
    return new Promise((resolve) => {
      oResponse
        .json()
        .then((json) => {
          return resolve({
            status: oResponse.status,
            ok: oResponse.ok,
            json
          })
        })
        .catch((oError) => {
          resolve({
            ok: false,
            status: 'Request()::fParseJSONresponse()',
            status_message: oError
          });
        });
    })
  };

  const Request = async function (sUrl, oOptions, bDebug = false) {
    try {
      if (sUrl) {
        return new Promise((resolve, reject) => {
          window
            .fetch(sUrl, oOptions)
            .then((oResponse) => fParseJSONresponse(oResponse, bDebug))
            .then((oResponse) => {
              if (oResponse.ok) {
                if (bDebug) {
                  console.log('fRequest', 'ok');
                  console.log('fRequest response', oResponse.json);
                }
                return resolve(oResponse)
              }
              // extract the error from the server's json

              if (bDebug) {
                console.error('fRequest not ok');
                console.error('oResponse', oResponse);
              }
              if (
                oResponse.json &&
                Object.prototype.hasOwnProperty.call(oResponse.json, 'error')
              ) {
                return resolve({
                  ok: false,
                  status: oResponse.status,
                  status_message: oResponse.json.error
                })
              }
              return resolve(oResponse)
            })
            .catch((oError) => {
              if (bDebug) {
                console.error('fRequest catch', { ...oError });
                console.warn('oError', oError);
              }
              if (oError instanceof Error) {
                return reject(oError)
              }
              if (oError && Object.keys(oError).length === 0) {
                return resolve({
                  ok: false,
                  status: 'Request() fetch error',
                  status_message: oError
                })
              }
              return reject(new Error(String(oError)))
            });
        })
      } else {
        return {
          ok: false,
          status: 'Request() fetch error',
          status_message: `Invalid fetch URL: ${sUrl}`
        }
      }
    } catch (oError) {
      if (bDebug) {
        console.warn('Request() error', oError);
      }
      throw oError
    }
  };

  const RequestWithRetry = async function (
    sUrl,
    oOptions = {},
    n = 1,
    bDebug = false
  ) {
    try {
      return await Request(sUrl, oOptions, bDebug)
    } catch (oError) {
      if (bDebug) {
        console.error('fRequestWithRetry() error', oError);
      }
      if (oError.status) throw oError // received a reply from server, pass it on
      if (n <= 1) throw oError // out of tries
      if (bDebug) {
        console.warn(`Request::fRequestWithRetry(): Retrying fetch request: ${n}`);
      }
      return await RequestWithRetry(sUrl, oOptions, n - 1, bDebug)
    }
  };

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
    };

    const pResp = new Promise(function (resolve, reject) {
      navigator.geolocation.getCurrentPosition(
        function (pResp) {
          resolve(pResp.coords);
        },
        function (pResp) {
          reject(pResp);
        },
        oOptions
      );
    });
    return await pResp
  };

  /**
   * Gets the user's location from the browser's Geolocation API.
   * If it's unavailable or the user declines, resolve to null: the Cloudflare
   * Worker then locates the request by IP address itself (request.cf).
   *
   * @param {object} _oSettings
   * @returns {object|null} coordinates object, or null
   */
  const fGetLocation = async function (_oSettings) {
    if (!navigator.geolocation) return null
    try {
      if (_oSettings.debug) {
        console.log('fGetLocation: Checking geolocation API: fGeoLocApi.');
      }
      return await fGeoLocApi()
    } catch (oError) {
      if (_oSettings.debug) {
        console.warn(`fGetLocation: failed using fGeoLocApi: ${oError.message}`);
        console.warn('Falling back to the Worker locating us by IP address.');
      }
      return null
    }
  };

  /**
   * Round a coordinate to 2 decimal places (~1 km), which is plenty for a
   * forecast and avoids sending the user's precise location anywhere.
   *
   * @param {number|string} coord
   * @returns {string|null}
   */
  const fRoundCoord = function (coord) {
    if (coord === null || coord === undefined || coord === '') return null
    const nCoord = Number(coord);
    return Number.isFinite(nCoord) ? String(Math.round(nCoord * 100) / 100) : null
  };

  /**
   * Assembles the weather API URL & query string.
   * Without coordinates the Worker falls back to IP based location.
   *
   * @param {string} sUrlBase
   * @param {object|null} oLoc { latitude, longitude }
   * @param {object} _oSettings
   * @returns {string} Assembled url with query
   */
  const fAssembleWeatherQuery = function (sUrlBase, oLoc, _oSettings) {
    const oUrl = new URL(sUrlBase);
    const sLat = fRoundCoord(oLoc?.latitude);
    const sLon = fRoundCoord(oLoc?.longitude);

    if (sLat !== null && sLon !== null) {
      oUrl.searchParams.set('lat', sLat);
      oUrl.searchParams.set('lon', sLon);
    }

    if (_oSettings.debug) {
      console.log('sApiQuery query:', oUrl.toString());
    }

    return oUrl.toString()
  };

  /**
   * Fetch the weather for a user's location.
   *
   * @param {object} oLoc
   * @returns {object} weather object
   */
  const fGetWeather = async function (oLoc, sWeatherApi, _oSettings) {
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
  };

  const oEntities = {
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  };

  /**
   * Escape incoming API data so it can be safely interpolated into HTML
   * templates (including attribute values).
   *
   * Note: this previously parsed the string with `innerHTML` on a detached
   * element. That executes inline handlers such as `<img onerror>`, and the
   * `innerText` it returned decoded entities back into live markup, so it
   * could not be used as a sanitiser.
   *
   * @param {string} [sDirty='']
   * @returns {string|number|undefined} escaped text
   */
  const fClean = function (sDirty = '') {
    if (typeof sDirty === 'number') return sDirty
    if (!sDirty) return

    return String(sDirty).replace(/[&<>"']/g, (sChar) => oEntities[sChar])
  };

  /**
   * Weather icons for WMO weather interpretation codes (WMO 4677), the codes
   * Open-Meteo returns via our Cloudflare Worker.
   * [day icon, night icon], from ./svg/icons/weather/svg/
   *
   * https://open-meteo.com/en/docs#weather_variable_documentation
   *
   * This module has no imports so it can be unit tested in Node.
   */
  const oWeather = {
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
  };

  // [min, max, [day, night]] fallbacks for codes Open-Meteo does not emit
  const aWeatherGroups = [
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
  ];

  /**
   * [day, night] icon names for a WMO code, falling back to 'wi-na'
   *
   * @param {number} iCode
   * @returns {array}
   */
  const fGetWmoIconPair = function (iCode) {
    if (!Number.isInteger(iCode)) return ['wi-na', 'wi-na']
    if (Object.prototype.hasOwnProperty.call(oWeather, iCode)) {
      return oWeather[iCode]
    }
    const aGroup = aWeatherGroups.find(function (aEntry) {
      return iCode >= aEntry[0] && iCode <= aEntry[1]
    });
    return aGroup ? aGroup[2] : ['wi-na', 'wi-na']
  };

  const oCloudCover = {
    0: ['wi-day-sunny', 'wi-night-clear'],
    1: ['wi-day-cloudy-high', 'wi-night-alt-cloudy-high'],
    2: ['wi-day-sunny-overcast', 'wi-night-partly-cloudy'],
    3: ['wi-cloud', 'wi-cloud'],
    4: ['wi-cloudy', 'wi-cloudy'],
    5: ['dark-cloudy', 'dark-cloudy']
  };

  /**
   * Returns the string name of the weather icon
   *
   * @param {object} oData Either the current, daily, or iHourly forecast weather object
   * @param {string || int} [iHour]
   * @returns string
   */
  const fGetWeatherIcon = function (oData, iHour) {
    if (!oData) return

    let iCode, sPod;
    if (Object.prototype.hasOwnProperty.call(oData, 'pod')) {
      // Current weather object
      sPod = fClean(oData.pod) === 'd' ? 0 : 1;
      iCode = parseInt(fClean(oData.weather.code), 10);
    } else if ('hour' in oData) {
      // Forecast weather object (hourly)
      sPod = fClean(oData[iHour].pod) === 'd' ? 0 : 1;
      iCode = parseInt(fClean(oData[iHour].weather.code), 10);
    } else {
      // Forecast weather object (days)
      sPod = 0;
      iCode = parseInt(fClean(oData.weather.code), 10);
    }
    return fGetWmoIconPair(iCode)[sPod]
  };

  /**
   * Select the cloud iCoverage icon based on percentage value
   *
   * @param {int} iCoverage A percentage figure 0-100
   * @param {string} sPod Point of Day
   * @returns {string} the string name of the icon
   */
  const fGetCloudCoverIcon = function (iCoverage, sPod = 'd') {
    if (typeof iCoverage !== 'number') return

    // set day or night icon set
    sPod = sPod === 'd' ? 0 : 1;

    const icons = oCloudCover;

    iCoverage = Math.min(100, Math.max(0, parseInt(iCoverage, 10)));

    let aIconData = [icons[0][sPod], 0];

    switch (iCoverage) {
      case iCoverage >= 0 && iCoverage < 16 ? iCoverage : null:
        aIconData = [icons[0][sPod], 0];
        break
      case iCoverage >= 16 && iCoverage < 32 ? iCoverage : null:
        aIconData = [icons[1][sPod], 1];
        break
      case iCoverage >= 32 && iCoverage < 48 ? iCoverage : null:
        aIconData = [icons[2][sPod], 2];
        break
      case iCoverage >= 48 && iCoverage < 65 ? iCoverage : null:
        aIconData = [icons[3][sPod], 3];
        break
      case iCoverage >= 65 && iCoverage < 83 ? iCoverage : null:
        aIconData = [icons[4][sPod], 4];
        break
      case iCoverage >= 83 && iCoverage <= 100 ? iCoverage : null:
        aIconData = [icons[5][sPod], 5];
        break
    }
    const nIcon = document.querySelector(`#svgs .svg-${aIconData[0]}`);
    aIconData.push(nIcon ? nIcon.outerHTML : '');

    return aIconData
  };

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

  const fSetStringElAttrs = function (sEl, props = {}) {
    if ('content' in document.createElement('template')) {
      const nEl = document.createElement('div');
      nEl.innerHTML = sEl.trim();
      const nTarget = nEl.firstElementChild;
      if (!nTarget) return ''

      if (Object.prototype.hasOwnProperty.call(props, 'style')) {
        nTarget.setAttribute('style', props.style);
      }
      if (Object.prototype.hasOwnProperty.call(props, 'class')) {
        nTarget.classList.add(props.class);
      }
      if (
        Object.prototype.hasOwnProperty.call(props, 'data') &&
        Object.keys(props.data).length > 0
      ) {
        Object.keys(props.data).forEach((key) =>
          nTarget.setAttribute(`data-${key}`, props.data[key])
        );
      }
      return nEl.innerHTML
    }
    return ''
  };

  /**
   * Load DOM nodes into a reference object, good for staging hidden SVGs on the DOM for later use in application.
   *
   * @param {string} parentNodeSelector
   * @param {string} nestedNodesSelector
   * @returns {object} An object of node strings with their ID as the object property
   *
   * TODO: Moon phases currently loaded as img paths: <img src="./svg/icons/moon/svg/${oMoon.phase}.svg">
   */
  const fLoadIconObject = function (
    parentNodeSelector = '#svgs',
    nestedNodesSelector = 'svg'
  ) {
    const parentNode = document.querySelector(parentNodeSelector);
    if (!parentNode) return {}

    const nlSVGs = parentNode.querySelectorAll(nestedNodesSelector);
    const object = {};

    nlSVGs.forEach(function (node) {
      // add each node string with its node ID as key
      object[node.id] = node.outerHTML;
    });
    return object
  };

  const fBuildAppSettingsObj = function (
    _oDefaults = {},
    _oSettings = {}
  ) {
    // Merge settings with defaults
    _oSettings = Object.assign({}, _oDefaults, _oSettings);

    // Set debugging & dev flags via URL
    const { searchParams } = new URL(document.URL);
    if (searchParams.has('DEBUG')) {
      _oSettings.debug = true;
    }
    if (searchParams.has('DEV')) {
      _oSettings.devFlags = searchParams.get('DEV');
    }

    // Set location lat/lon flags via URL
    if (searchParams.has('lat') && searchParams.has('lon')) {
      _oSettings.loc = {
        latitude: searchParams.get('lat'),
        longitude: searchParams.get('lon')
      };
    }

    /**
     * SVG icons staged in index.html
     * TODO: Moon phases currently loaded as img paths: <img src="./svg/icons/moon/svg/${oMoon.phase}.svg">
     */
    _oSettings.icon = fLoadIconObject();

    return _oSettings
  };

  /**
   * Generate a visual scale based on 5km
   *
   * @param {number} vis (expects km units)
   */
  const fSetVisibilityScale = function (vis) {
    const distance = Math.min(100, Math.max(0, (parseFloat(vis) / 5) * 100));
    const nGraph = document.querySelector('.distance');
    if (!nGraph || Number.isNaN(distance)) return
    nGraph.style.setProperty('--distance', 100 - distance + '%');
  };

  /**
   * Assigns a named string based on temperature in C
   * 6 step scale for data-temp
   *
   * @param {number} nTemp
   * @returns {string|number}
   */
  const fTempDataPt = function (nTemp) {
    if (typeof nTemp !== 'number') return 0

    nTemp = parseFloat(nTemp);

    let sTempScale = 'none';
    switch (nTemp) {
      case nTemp <= 0 ? nTemp : null:
        sTempScale = 0;
        break
      case nTemp > 0 && nTemp < 10 ? nTemp : null:
        sTempScale = 1;
        break
      case nTemp >= 10 && nTemp < 22 ? nTemp : null:
        sTempScale = 2;
        break
      case nTemp >= 22 && nTemp < 27 ? nTemp : null:
        sTempScale = 3;
        break
      case nTemp >= 27 && nTemp < 34 ? nTemp : null:
        sTempScale = 4;
        break
      case nTemp >= 34 ? nTemp : null:
        sTempScale = 5;
        break
    }
    return sTempScale
  };

  /**
   * Takes a UV float value and returns a string int for CSS data-uv="*" selectors.
   *
   * @param {number} nUV
   * @returns {string} whole int value on 6 step scale
   */
  const fUvDataPt = function (nUV) {
    if (nUV === undefined || nUV === null || nUV === '') return
    nUV = parseFloat(nUV);
    if (Number.isNaN(nUV)) return

    let sUVclass = 'none';
    switch (nUV) {
      case nUV < 1 ? nUV : null:
        sUVclass = '0';
        break
      case nUV >= 1 && nUV < 3 ? nUV : null:
        sUVclass = '1';
        break
      case nUV >= 3 && nUV < 5 ? nUV : null:
        sUVclass = '2';
        break
      case nUV >= 5 && nUV < 7 ? nUV : null:
        sUVclass = '3';
        break
      case nUV >= 7 && nUV < 9 ? nUV : null:
        sUVclass = '4';
        break
      case nUV >= 9 ? nUV : null:
        sUVclass = '5';
        break
    }
    return sUVclass
  };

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
  const fPrecip = function (nMeasure, _oSettings) {
    if (typeof nMeasure !== 'number' && _oSettings.debug) {
      console.warn(
        `fPrecip received a non-numeric value: ${nMeasure} typeof: ${typeof nMeasure}`
      );
    }
    if (typeof nMeasure !== 'number' || nMeasure === 0) {
      return 0
    }

    if (_oSettings.units === 'M') {
      return `${parseFloat(nMeasure).toFixed(2)}&nbsp;mm/hr`
    } else {
      return `${(parseFloat(nMeasure) * 0.0393701).toFixed(2)}&nbsp;inch/hr`
    }
  };

  /**
   * C to F conversion
   *
   * @param {number} nMeasure
   * @returns {string|number} converted temp as string with units, or as a string float
   */
  const fTemp = function (nMeasure, _oSettings, withUnits = true) {
    if (typeof nMeasure !== 'number' && _oSettings.debug) {
      console.warn(
        `fTemp received a non-numeric value: ${nMeasure} typeof: ${typeof nMeasure}`
      );
    }
    if (typeof nMeasure !== 'number') return 0
    if (_oSettings.units === 'M') {
      const converted = parseFloat(nMeasure).toFixed(1);
      return withUnits ? `${converted}°&nbsp;C` : converted
    } else {
      const converted = ((parseFloat(nMeasure) * 9) / 5 + 32).toFixed(1);
      return withUnits ? `${converted}°&nbsp;F` : converted
    }
  };

  /**
   * m/s to km/hr or mi/hr
   *
   * @param {number} nMeasure
   * @returns {string|number} converted wind speed as string with units
   */
  const fKmPerHour = function (nMeasure, _oSettings) {
    if (typeof nMeasure !== 'number' && _oSettings.debug) {
      console.warn(
        `fKmPerHour received a non-numeric value: ${nMeasure} typeof: ${typeof nMeasure}`
      );
    }
    if (typeof nMeasure !== 'number') return 0

    if (_oSettings.units === 'M') {
      return `${(parseFloat(nMeasure) * 3.6).toFixed(2)}&nbsp;km/hr`
    } else {
      return `${(parseFloat(nMeasure) * 2.23694).toFixed(2)}&nbsp;mi/hr`
    }
  };

  /**
   * km to mi
   *
   * @param {number} nMeasure
   * @returns {string|number} converted distance as string with units
   */
  const fKm = function (nMeasure, _oSettings) {
    if (typeof nMeasure !== 'number' && _oSettings.debug) {
      console.warn(
        `fKm received a non-numeric value: ${nMeasure} typeof: ${typeof nMeasure}`
      );
    }

    if (typeof nMeasure !== 'number') return 0
    if (_oSettings.units === 'M') {
      return `${parseFloat(nMeasure).toFixed(2)}&nbsp;km`
    } else {
      return `${(parseFloat(nMeasure) * 0.621371).toFixed(2)}&nbsp;miles`
    }
  };

  /**
   * Date strings in the combined response from our Cloudflare Worker
   * (normalised from Open-Meteo into the shape Weatherbit.io used to return):
   *
   * 1) CURRENT.data[0].ob_time: "2021-06-30 18:58" (UTC) <- the space will throw an error on Safari
   * 2) CURRENT.data[0].sunrise / sunset: "08:40" (UTC)
   * 3) DAILY.data[x].datetime: "2021-06-30" (local to the forecast location)
   * 4) DAILY.data[x].valid_date: "2021-06-30" (as above)
   */

  /**
   * A helper to ensure that date strings from API are translated into the correct local time and not UTC
   * Dates without a time (as we have from the API) may be converted to an invalid date by Chrome
   * https://css-tricks.com/everything-you-need-to-know-about-date-in-javascript/
   * API:
   *
   * TODO: A regex for different valid date patterns might be a more robust solution, however in this case we trust the API to be consistent.
   *
   * @param {string} sDate
   * @returns {string} date as string with time component
   */
  const fAddTimeToDateString = function (sDate) {
    // If we have received ob_time, replace the space with a 'T'
    if (sDate.length >= 16) return sDate.replace(' ', 'T')

    // Will produce a string that can be converted into a valid date object
    const sNewDate = `${sDate}T00:00`;
    const oDate = new Date(sNewDate);

    // test to see if we now have a string which creates a valid date
    if (Number.isNaN(oDate.getTime())) {
      throw new Error(
        `fAddTimeToDateString not provided a string that can be converted to a valid date: "${sDate}"`
      )
    }

    // return the new date string valid for cases 3 and 4
    return sNewDate
  };

  /**
   * 24H to 12H conversion based on _oSettings.units = I or M
   * https://stackoverflow.com/a/58878443/362445
   *
   * @param {string} sTime24
   * @param {object} _oSettings
   * @returns {string} converted time as string with units
   */
  const fTime = function (sTime24, _oSettings) {
    if (typeof sTime24 !== 'string' || !/^\d{1,2}:\d{2}$/.test(sTime24)) {
      throw new Error('fTime not given a valid time string: HH:MM')
    }

    if (_oSettings.units === 'M') return sTime24
    if (_oSettings.debug) {
      console.log('fTime: sTime24', `${sTime24}`);
      console.log('fTime: sTime24 length', `${sTime24.length}`);
    }
    const [sHours, minutes] = sTime24.match(/([0-9]{1,2}):([0-9]{2})/).slice(1);
    const period = +sHours < 12 ? 'AM' : 'PM';
    const hours = +sHours % 12 || 12;

    return `${hours}:${minutes}&nbsp;${period}`
  };

  /**
   * UTC time provided by API into the local time of the users system.
   * If no date or time are provided, then the current datetime is returned
   *
   * @param {string} sDate (optional)
   * @param {object} _oSettings
   * @param {string} sTime24 (optional)
   * @returns {string} Time as string
   */
  const fGetLocalTime = function (sDate = '', _oSettings, sTime24 = '') {
    let oDate, aTime;
    if (_oSettings.debug) {
      console.log('fGetLocalTime: sDate', sDate);
    }
    if (sDate !== '') {
      oDate = new Date(fAddTimeToDateString(sDate));
    } else {
      oDate = new Date();
    }
    if (sTime24 !== '') {
      aTime = sTime24.split(':');
    } else {
      aTime = [oDate.getUTCHours(), oDate.getUTCMinutes()];
    }
    const aDate = [
      oDate.getUTCFullYear(),
      oDate.getUTCMonth(),
      oDate.getUTCDate(),
      aTime[0],
      aTime[1]
    ];

    const oDateUtc = new Date(Date.UTC(...aDate));

    if (_oSettings.debug) {
      console.log('fGetLocalTime provided sTime24: ', sTime24);
      console.log(
        'fGetLocalTime UTC converted time:',
        `${oDateUtc.getHours()}:${oDateUtc.getMinutes()}`
      );
      console.log('fGetLocalTime: oDate', oDate);
    }
    return fTime(
      `${oDateUtc.getHours()}`.padStart(2, '0') +
        ':' +
        `${oDateUtc.getMinutes()}`.padStart(2, '0'),
      _oSettings
    )
  };

  /**
   * Format date string to abbreviated weekday name
   *
   * @param {string} sDate, valid date string
   * @returns {string}
   */
  const fGetWeekday = function (sDate) {
    const oDate = new Date(fAddTimeToDateString(sDate));

    // test our oDate object
    if (Number.isNaN(oDate.getTime())) {
      throw new Error('fGetWeekday provided invalid date')
    }

    return oDate.toLocaleString('default', { weekday: 'short' })
  };

  /**
   * Format date string to weekday ordinal number (string)
   *
   * @param {string} sDate
   * @returns string, weekday ordinal number
   */
  const fGetDayOrdinal = function (sDate) {
    const oDate = new Date(fAddTimeToDateString(sDate));

    // test our date object
    if (Number.isNaN(oDate.getTime())) {
      throw new Error('fGetDayOrdinal provided invalid date')
    }
    // prettier-ignore
    const sFormattedDate =
      oDate.getDate() +
      (oDate.getDate() % 10 === 1 && oDate.getDate() !== 11
        ? 'st'
        : oDate.getDate() % 10 === 2 && oDate.getDate() !== 12
          ? 'nd'
          : oDate.getDate() % 10 === 3 && oDate.getDate() !== 13
            ? 'rd'
            : 'th');
    return sFormattedDate
  };

  const _oTextStrings = {
    en: {
      now: 'Currently: ',
      aria_now: 'The weather is currently: ',
      feels_like: 'Feels Like:',
      uv: 'UV:',
      cloud: 'Cloud:',
      snow: 'Snow:',
      precip: 'Rain:',
      wind: 'Wind:',
      aria_winds: 'Winds traveling at',
      aria_winds_join: 'from the',
      vis: 'Visibility:',
      sun: 'Sun:',
      moon: 'Moon:'
    }
  };

  /**
   * Format coordinates for display, e.g. 55.86°N, 4.25°W
   *
   * @param {number} nLat
   * @param {number} nLon
   * @returns {string}
   */
  const fFormatCoords = function (nLat, nLon) {
    if (typeof nLat !== 'number' || typeof nLon !== 'number') return ''
    return (
      `${Math.abs(nLat).toFixed(2)}°${nLat < 0 ? 'S' : 'N'}, ` +
      `${Math.abs(nLon).toFixed(2)}°${nLon < 0 ? 'W' : 'E'}`
    )
  };

  /**
   * Perform string replacement for strings in the HUD component.
   *
   * @param {string} string
   * @param {object} _oData
   * @param {object} _oSettings
   * @returns {string} Formatted string
   */
  const fHUDstr = function (
    string,
    _oData,
    _oSettings,
    _oStrings = _oTextStrings
  ) {
    const oCURRENT = _oData.CURRENT.data[0];
    const sWeatherDescription = fClean(oCURRENT.weather?.description) || '';
    // If the place lookup failed, show the coordinates instead
    const sLocation =
      [fClean(oCURRENT.city_name), fClean(oCURRENT.country_code)]
        .filter(Boolean)
        .join(', ') || fFormatCoords(oCURRENT.lat, oCURRENT.lon);

    if (!string) return ''
    return (
      string
        // HUD
        .replace('{{now}}', _oStrings.en.now)
        .replace(
          '{{aria_weather_description}}',
          `${_oStrings.en.aria_now} ${sWeatherDescription}`
        )
        .replace('{{weather_description}}', sWeatherDescription.toLowerCase())
        .replace('{{temp}}', fTemp(fClean(oCURRENT.temp), _oSettings))
        .replace('{{location}}', sLocation)
    )
  };

  /**
   * Perform string replacement for strings in the details component.
   *
   * @param {string} string
   * @param {object} _oData
   * @param {object} _oSettings
   * @returns {string} Formatted string
   */
  const fDetsStr = function (
    string,
    _oData,
    _oSettings,
    _oStrings = _oTextStrings
  ) {
    const oCURRENT = _oData.CURRENT.data[0];
    const sUvIndex =
      typeof oCURRENT.uv === 'number' ? fClean(oCURRENT.uv.toFixed(2)) : '';

    if (!string) return ''
    return (
      string
        // Details
        .replace('{{feels_like}}', _oStrings.en.feels_like)
        .replace(
          '{{app_temp}}',
          fTemp(fClean(oCURRENT.app_temp), _oSettings)
        )
        .replace('{{uv}}', _oStrings.en.uv)
        .replace('{{uv_index}}', sUvIndex)

        .replace('{{cloud}}', _oStrings.en.cloud)
        .replace('{{cloud_percent}}', `${fClean(oCURRENT.clouds)}%`)
        .replace('{{snow}}', _oStrings.en.snow)
        .replace(
          '{{snow_precip}}',
          fPrecip(fClean(oCURRENT.snow), _oSettings)
        )
        .replace('{{rain}}', _oStrings.en.precip)
        .replace(
          '{{rain_precip}}',
          fPrecip(fClean(oCURRENT.precip), _oSettings)
        )
        .replace('{{aria_winds}}', _oStrings.en.aria_winds)
        .replace('{{aria_winds_join}}', _oStrings.en.aria_winds_join)

        .replace('{{wind}}', _oStrings.en.wind)
        .replace(
          '{{wind_speed}}',
          fKmPerHour(fClean(oCURRENT.wind_spd), _oSettings)
        )
        .replace('{{wind_direction}}', fClean(oCURRENT.wind_cdir))
        .replace('{{vis}}', _oStrings.en.vis)
        .replace(
          '{{vis_distance}}',
          fKm(fClean(oCURRENT.vis), _oSettings)
        )
        .replace('{{sun_rise_set}}', _oStrings.en.sun)
        .replace(
          '{{sun_rise}}',
          fGetLocalTime(
            fClean(oCURRENT.ob_time),
            _oSettings,
            fClean(oCURRENT.sunrise)
          )
        )
        .replace(
          '{{sun_set}}',
          fGetLocalTime(
            fClean(oCURRENT.ob_time),
            _oSettings,
            fClean(oCURRENT.sunset)
          )
        )
        .replace('{{moon}}', _oStrings.en.moon)
    )
  };

  /**
   * Renders the app's header
   *
   * @param {array} _oData
   * @returns {string}
   */
  const fRenderHUD = function (_oData, _oSettings) {
    if (_oSettings.debug) {
      console.log('fRenderHUD: ', _oData);
    }
    const oCurrentResp = _oData?.CURRENT;
    const sErrorResponse = `<header id="hud" class="c-hud error">
            <h3>
              <img class="weather-icon icon-spin" alt="" src="./svg/icons/weather/svg/wi-wind-deg.svg" />
              Whoops!
            </h3>
            <ul class="unstyled">
              <li class="">There was an error loading the current weather:
                ${
                  oCurrentResp?.error
                    ? `<code>${fClean(oCurrentResp.error)}</code>`
                    : ''
                }
                ${
                  oCurrentResp?.status
                    ? `<code>${fClean(oCurrentResp.status)}</code>`
                    : ''
                }
              </li>
              <li class=""><button class="rounded">${
                _oSettings.icon.sRefresh
              } reload</button></li>
            </ul>
        </header>
        `;
    if (
      !oCurrentResp ||
      oCurrentResp.error ||
      oCurrentResp.status ||
      !Array.isArray(oCurrentResp.data) ||
      !oCurrentResp.data.length
    ) {
      return sErrorResponse
    }

    const oCURRENT = oCurrentResp.data[0];
    const sIconName = fGetWeatherIcon(oCURRENT);

    const sTemplate = `<header
        id="hud" class="c-hud" data-temp="${fTempDataPt(
          fClean(oCURRENT.temp)
        )}">
          <h3>
            <img class="weather-icon" alt="" src="./svg/icons/weather/svg/${sIconName}.svg" />
            <span aria-hidden="true">{{temp}}</span>
          </h3>
          <ul class="unstyled">
            <li aria-hidden="true">{{now}} {{weather_description}}</li>
            <li hidden>{{aria_weather_description}}</li>
            <li>{{location}}</li>
          </ul>
        </header>
        `;

    return fHUDstr(sTemplate, _oData, _oSettings)
  };

  /**
   * Renders individual upcoming forecast li elements
   *
   * @param {object} _oForecast
   * @param {object} _oSettings
   * @returns {string}
   */
  const fRenderForecastList = function (_oForecast, _oSettings) {
    if (_oSettings.debug) {
      console.log('fRenderForecast: ', _oForecast);
      console.log('_oSettings: ', _oSettings);
    }
    if (!_oForecast || typeof _oForecast !== 'object') return ''
    const days = Object.keys(_oForecast);
    return days
      .map(function (el) {
        return `<li data-temp="${fTempDataPt(
        fClean(_oForecast[el].temp))}">
                        <header datetime="${fClean(
                          _oForecast[el].datetime
                        )}" aria-description="The forecast for">${fGetWeekday(fClean(_oForecast[el].datetime))} ${fGetDayOrdinal(fClean(_oForecast[el].datetime))}</header>
                        <img class="weather-icon" alt="${fClean(
                          _oForecast[el].weather.description
                        )}" src="./svg/icons/weather/svg/${fGetWeatherIcon(_oForecast[el])}.svg" />
                        <p class="forecast-description" aria-hidden="true">${fClean(
                          _oForecast[el].weather.description.toLowerCase()
                        )}</p>
                         <span><strong>${fTemp(
                           fClean(_oForecast[el].high_temp),
                           _oSettings
                         )}</strong></span>
                          <span>${fTemp(
                            fClean(_oForecast[el].low_temp),
                            _oSettings
                          )}</span>

                    </li>`
      })
      .join('')
  };

  /**
   * Renders the app's upcoming forecast section
   *
   * @param {object} _oForecast
   * @returns {string}
   */
  const fRenderForecast = function (_oForecast, _oSettings) {
    if (_oSettings.debug) {
      console.log('fRenderForecast: ', _oForecast);
    }
    const hasForecastData =
      Array.isArray(_oForecast?.data) && _oForecast.data.length > 0;
    const bErrorState = hasForecastData ? '' : 'error';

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
                          </li>`;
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
  };

  /**
   * https://gist.github.com/endel/dfe6bb2fbe679781948c#gistcomment-2811037
   *
   * @param {Date object || date string} Date Object or String with valid formatting to make date object from.
   * @returns {object} Moon phase object
   */
  const fPhase = function (date, _oSettings) {
    const Moon = {
      phases: [
        'new',
        'waxing-crescent',
        'first-quarter',
        'waxing-gibbous',
        'full',
        'waning-gibbous',
        'third-quarter',
        'waning-crescent'
      ],
      phase: function (year, month, day) {
        let c = 0;
        let e = 0;
        let jd = 0;
        let b = 0;

        if (month < 3) {
          year--;
          month += 12;
        }

        ++month;
        c = 365.25 * year;
        e = 30.6 * month;
        jd = c + e + day - 694039.09; // jd is total days elapsed
        jd /= 29.5305882; // divide by the moon cycle
        b = parseInt(jd); // int(jd) -> b, take integer part of jd
        jd -= b; // subtract integer part to leave fractional part of original jd
        b = Math.round(jd * this.phases.length); // scale fraction from 0-8 and round

        if (b >= 8) b = 0; // 0 and 8 are the same so turn 8 into 0
        return { phase: b, name: Moon.phases[b] }
      }
    };

    // if no date, create date based on current system date
    date = date || new Date();

    // if provided a date string, try to make a new Date object
    date =
      typeof date === 'string' || date instanceof String
        ? new Date(date.toString().replace(' ', 'T'))
        : date;

    // test our date object
    if (!(date instanceof Date) || Number.isNaN(date.getTime())) {
      if (_oSettings?.debug) {
        console.error('fMoonPhase provided invalid date:', date);
      }
      date = new Date();
    }

    const yyyy = date.getFullYear();
    const mm = date.getMonth() + 1; // 0 indexed
    const dd = date.getDate();

    const oMoonPhase = Moon.phase(yyyy, mm, dd);

    if (_oSettings.debug) {
      console.log('fMoonPhase result: ', oMoonPhase);
    }

    return oMoonPhase
  };

  /**
   * Renders the app's details section
   *
   * @param {object} oCURRENT
   * @param {object} _oData
   * @param {object} _oSettings
   * @returns {string}
   */
  const fRenderDetails = function (oCURRENT, _oData, _oSettings) {
    const iconCloud = fGetCloudCoverIcon(oCURRENT.clouds, oCURRENT.pod);
    const oMoon = fPhase(oCURRENT.ob_time, _oSettings);
    const oIcons = _oSettings.icon;

    const template = `
        <div id="details" class="c-details">
            <ul class="unstyled">
                <li class="c-feels-like">
                    <span class="left-col">{{feels_like}} {{app_temp}}</span>
                    ${fSetStringElAttrs(oIcons.sThermometer, {
                      class: 'inline-icon',
                      data: {
                        temp: fTempDataPt(fClean(oCURRENT.app_temp))
                      }
                    })}
                </li>
                ${
                  oCURRENT.uv
                    ? `<li class="c-uv-index">
                            <span class="left-col">{{uv}} {{uv_index}}</span>
                            ${fSetStringElAttrs(oIcons.sSunnyDay, {
                              class: 'inline-icon',
                              data: {
                                uv: fUvDataPt(
                                  fClean(oCURRENT.uv))
                              }
                            })}
                          </li>`
                    : ''
                }
                <li class="c-cloud-cover">
                    <span class="left-col">{{cloud}} {{cloud_percent}}</span>
                    ${iconCloud[2]}
                </li>
                ${
                  oCURRENT.snow
                    ? `<li>
                            <span class="left-col">{{snow}} {{snow_precip}}</span>
                            ${oIcons.sSnow}
                          </li>`
                    : ''
                }
                <li class="c-precipitation">
                    <span class="left-col">{{rain}} {{rain_precip}}</span>
                    ${oIcons.sRaindrop}
                </li>
                <li class="c-windspeed" aria-description="{{aria_winds}} ">
                    <span class="left-col">
                        {{wind}} {{wind_speed}}<span aria-hidden="true">&nbsp;|&nbsp;</span><span hidden>{{aria_winds_join}}</span>{{wind_direction}}
                    </span>
                    <span class="inline-icon">
                        ${fSetStringElAttrs(oIcons.sWindDirection, {
                          style: `transform: rotate(${fClean(
                            oCURRENT.wind_dir + 180
                          )}deg)`
                        })}
                        ${oIcons.sStrongWind}
                    </span>
                </li>
                <li class="c-visibility">
                    <div class="visibility-wrap">
                        <span class="left-col">{{vis}} {{vis_distance}}</span>
                        ${oIcons.sBinoculars}
                    </div>
                    <div class="scale" aria-hidden="true"><div class="distance"></div></div>
                </li>
                <li class="c-sun-rise-set">
                    <span class="left-col">{{sun_rise_set}} {{sun_rise}} | {{sun_set}}</span>
                    ${oIcons.sSunrise}
                </li>
                <li class="c-moonphase">
                    <span class="left-col">{{moon}} ${oMoon.name}</span>
                    <img class="inline-icon moon"
                        alt=""
                        height="25" width="25"
                        src="./svg/icons/moon/svg/${oMoon.phase}.svg"/>
                </li>
            </ul>
        </div>`;
    return fDetsStr(template, _oData, _oSettings)
  };

  /**
   * Render the complete UI
   *
   * @param {array} data
   */
  const fRenderFullUI = function (_oData, _oSettings) {
    const nApp = document.querySelector(_oSettings.target);
    const hasCurrentData =
      _oData?.CURRENT &&
      !_oData.CURRENT.error &&
      !_oData.CURRENT.status &&
      Array.isArray(_oData.CURRENT.data) &&
      _oData.CURRENT.data.length > 0;

    nApp.querySelector('#hud').outerHTML = fRenderHUD(_oData, _oSettings);

    if (!hasCurrentData) {
      nApp.querySelector('#details').classList.remove('loading');
      nApp.querySelector('#details').classList.add('error');
    } else {
      nApp.querySelector('#details').outerHTML = fRenderDetails(
        _oData.CURRENT.data[0],
        _oData,
        _oSettings
      );
    }

    nApp.querySelector('#forecast').outerHTML = fRenderForecast(
      _oData?.DAILY,
      _oSettings
    );
    if (hasCurrentData) {
      // Adjust the visibility 'fog' bar in the details section
      fSetVisibilityScale(_oData.CURRENT.data[0].vis);
    }
    nApp.classList.remove('loading');
  };

  /**
   * Render errors to the user
   *
   * @param {object} err
   * @param {object} _oSettings
   */
  const fRenderErrors = function (err, _oSettings) {
    const nApp = document.querySelector(_oSettings.target);
    const sStack = err?.stack ? fClean(String(err.stack)) : '';
    const sStatus = err?.status ? fClean(String(err.status)) : '';
    const sStatusMsg = fClean(
      String(err?.statusText ?? err?.status_message ?? '')
    );
    nApp.classList.remove('loading');
    nApp.innerHTML = `<div id="ohnos" class="c-screen errors">
                <h3><span aria-hidden="true">⥀.⥀</span><br>Oh Nooos!</h3>
                <p class="sr-only">There has been a critical error:</p>
                    <div class="errors-wrap">
                        ${sStack ? '<code>' + sStack + '</code>' : ''}
                        ${sStatus ? `<code>${sStatus}: ${sStatusMsg}</code>` : ''}
                    </div>
                <img alt="" class="screen-icon errors-icon" src="./svg/icons/weather/svg/wi-alien.svg"/>
            </div>`;
  };

  /**
   * Darkmode Theme Toggle
   *
   * @author bnjmnrsh@gmail.com
   */

  //
  // Private methods
  //

  /**
   * Get the current value of the CSS '--color-mode' property.
   * https://piccalil.li/tutorial/get-css-custom-property-value-with-javascript/
   *
   * @returns {string} dark || light
   */
  const fGetColorModeCSSpropVal = function (oSettings = {}) {
    let sResponse = window
      .getComputedStyle(document.documentElement)
      .getPropertyValue(oSettings.COLOR_MODE_CSS_PROP);
    if (sResponse.length) {
      sResponse = sResponse.replace(/"/g, '').trim();
    }

    if (oSettings.debug) {
      console.log('ThemeToggle:fGetColorModeCSSpropVal: sResponse:', sResponse);
    }

    return sResponse
  };

  /**
   * Get the last saved value from local storage, falling back to System prefers-color-scheme via CSS prop.
   *
   * @param {obj} oSettings
   * @returns {string} light || dark
   */
  const fGetLocalStoreColorSchemeVal = function (oSettings = {}) {
    let sCurrentSetting = window.localStorage.getItem(oSettings.STORAGE_KEY);

    if (oSettings.debug) {
      console.log(
        'ThemeToggle:fGetLocalStoreColorSchemeVal: sCurrentSetting:',
        sCurrentSetting
      );
    }

    // If nothing stored, check which style sheet is active
    if (sCurrentSetting === null) {
      sCurrentSetting =
        fGetColorModeCSSpropVal(oSettings) === 'dark' ? 'dark' : 'light';
      // Set to window.localStorage
      window.localStorage.setItem(oSettings.STORAGE_KEY, sCurrentSetting);
    }

    return sCurrentSetting
  };

  /**
   * Save user preferred theme to window.localStorage
   *
   * @param {string} sCurrentSetting 'light' || 'dark'
   * @param {obj} oSettings
   */
  const fSetLocalStoreColorSchemeVal = function (
    sCurrentSetting,
    oSettings = {}
  ) {
    if (oSettings.debug) {
      console.log(
        'ThemeToggle:fSetLocalStoreColorSchemeVal: to sCurrentSetting:',
        sCurrentSetting
      );
    }
    if (sCurrentSetting === 'light' || sCurrentSetting === 'dark') {
      window.localStorage.setItem(oSettings.STORAGE_KEY, sCurrentSetting);
    }
  };

  /**
   * Apply data-user-color-scheme to document, update localStore.
   *
   * @param {string} sColorSetting
   * @param {obj} oSettings
   */
  const fSetHTMLdataAttr = function (sColorSetting, oSettings = {}) {
    const sCurrentSetting =
      sColorSetting || fGetLocalStoreColorSchemeVal(oSettings);

    if (sCurrentSetting === 'light' || sCurrentSetting === 'dark') {
      // Set the data attr
      document.documentElement.setAttribute(
        'data-user-color-scheme',
        sCurrentSetting
      );
    }

    if (oSettings.debug) {
      console.log('ThemeToggle:fSetHTMLdataAttr: sColorSetting:', sColorSetting);
    }
  };

  /**
   * Update the aria-pressed state of toggle-button based on passed value.
   *
   * @param {string} sSetButtonState 'light' || 'dark'
   * @param {obj} oSettings
   */
  const fSetButtonState = function (
    sSetButtonState,
    nThemeToggle,
    oSettings = {}
  ) {
    switch (sSetButtonState) {
      case 'dark':
        nThemeToggle.setAttribute('aria-pressed', 'true');
        break
      case 'light':
        nThemeToggle.removeAttribute('aria-pressed');
        break
    }

    if (oSettings.debug) {
      console.log(
        'ThemeToggle:fSetButtonState: sSetButtonState:',
        sSetButtonState
      );
    }
  };

  /**
   * Set the UI color scheme, button state, and update localStore.
   *
   * @param {string} sColorSetting 'light' || 'dark'
   * @param {obj} oSettings
   */
  const fSetGlobalColorScheme = function (
    sColorSetting,
    nThemeToggle,
    oSettings
  ) {
    const sCurrentSetting =
      sColorSetting || fGetLocalStoreColorSchemeVal(oSettings);

    if (oSettings.debug) {
      console.log(
        'ThemeToggle:fSetGlobalColorScheme: sCurrentSetting:',
        sCurrentSetting
      );
    }
    switch (sCurrentSetting) {
      case 'light':
        fSetHTMLdataAttr('light', oSettings);
        fSetButtonState('light', nThemeToggle, oSettings);
        fSetLocalStoreColorSchemeVal('light', oSettings);
        break
      case 'dark':
        fSetHTMLdataAttr('dark', oSettings);
        fSetButtonState('dark', nThemeToggle, oSettings);
        fSetLocalStoreColorSchemeVal('dark', oSettings);
        break
    }
  };

  /**
   * Toggle the UI color scheme & button state based on value saved in window.localStorage.
   *
   * @param {obj} oSettings
   */
  const fToggleGlobalColorScheme = function (nThemeToggle, oSettings = {}) {
    const sCurrentSetting = fGetLocalStoreColorSchemeVal(oSettings);
    if (oSettings.debug) {
      console.log(
        'ThemeToggle:fToggleGlobalColorScheme: sCurrentSetting:',
        sCurrentSetting
      );
    }
    switch (sCurrentSetting) {
      case 'light':
        fSetGlobalColorScheme('dark', nThemeToggle, oSettings);
        break
      case 'dark':
        fSetGlobalColorScheme('light', nThemeToggle, oSettings);
        break
    }
  };

  /**
   * Add listeners for button clicks, changes to prefers-color-scheme, and the html data-user-color-scheme attr.
   *
   * @param {obj} oSettings
   */
  const fAddEventListeners = function (nThemeToggle, oSettings = {}) {
    // Detect prefers-color-scheme system preference changes
    window
      .matchMedia('(prefers-color-scheme: dark)')
      .addEventListener('change', function (e) {
        if (e.matches) {
          fSetGlobalColorScheme('dark', nThemeToggle, oSettings);
        } else {
          fSetGlobalColorScheme('light', nThemeToggle, oSettings);
        }

        if (oSettings.debug && e.matches) {
          console.log(
            `ThemeToggle:fAddEventListeners: Window detected system color pref change: ${e.matches}`
          );
        }
      });

    // Capture clicks on the toggle
    document.addEventListener('click', function (e) {
      if (nThemeToggle.contains(e.target)) {
        if (oSettings.debug) {
          console.log(
            `ThemeToggle:fAddEventListeners: button "${nThemeToggle.id}" clicked.`
          );
        }
        fToggleGlobalColorScheme(nThemeToggle, oSettings);
      }
    });

    // listen for changes on html data-user-color-scheme attr if multiple toggle-buttons
    const observer = new window.MutationObserver(function (mutations) {
      mutations.forEach(function (mutation) {
        if (mutation.attributeName === `data-${oSettings.STORAGE_KEY}`) {
          const sHTMLcolorMode = document.documentElement.getAttribute(
            `data-${oSettings.STORAGE_KEY}`
          );
          // Update button state to reflect change
          fSetButtonState(sHTMLcolorMode, nThemeToggle, oSettings);
          // Update window.localStorage value to reflect change
          fSetLocalStoreColorSchemeVal(sHTMLcolorMode, oSettings);

          if (oSettings.debug) {
            console.log(
              `ThemeToggle:fAddEventListeners: MutationObserver change: data-${oSettings.STORAGE_KEY}="${sHTMLcolorMode}"`
            );
          }
        }
      });
    });
    // MutationObserver options
    observer.observe(document.documentElement, {
      attributeFilter: [`data-${oSettings.STORAGE_KEY}`],
      attributeOldValue: true
    });
  };

  const ThemeToggle = function (oOptions = {}) {
    //
    // Settings & Defaults
    //

    const oDefaults = {
      buttonID: '#theme-toggler',
      debug: false
    };

    // Merge user options into defaults
    const oSettings = Object.assign({}, oDefaults, oOptions);
    oSettings.STORAGE_KEY = 'user-color-scheme';
    oSettings.COLOR_MODE_CSS_PROP = '--color-mode';
    this.oSettings = oSettings;

    //
    // Variables
    //

    const nThemeToggle = document.querySelector(oSettings.buttonID);

    /**
     * Public init method
     *
     * @returns public init method
     */
    this.init = function () {
      if (!nThemeToggle) {
        console.warn(
          "ThemeToggle: Couldn't find the theme toggle button with selector:",
          oSettings.buttonID
        );
        return
      } else {
        // Enable the button
        nThemeToggle.removeAttribute('disabled');
      }

      // Establish toggle/theme state based on system and/or last pref saved in window.localStorage
      fSetGlobalColorScheme(
        fGetLocalStoreColorSchemeVal(oSettings),
        nThemeToggle,
        oSettings
      );

      // Add event listeners
      fAddEventListeners(nThemeToggle, oSettings);

      if (oSettings.debug) {
        console.log(
          'ThemeToggle:Init, current localStore setting: ',
          window.localStorage.getItem(oSettings.STORAGE_KEY)
        );
      }
    };
  };

  /**
   * The Weather Service
   *
   * @author bnjmnrsh@gmail.com
   *
   * @param {object} [_oSettings={}]
   */

  const weatherApp = function (_oSettings = {}) {
    // We have JS so remove the flag from the css class on the document element
    document.documentElement.classList.remove('js-disabled');

    /**
     * Default params
     *
     * fBuildBaseWeatherApiQuery() returns the base url with dev flags only.
     * Location information is assembled in Queries.fAssembleWeatherQuery()
     *
     * weatherApi: our Cloudflare Worker (middlemanAPI/), which gathers the
     * forecast, place name and air quality into one response. When the site is
     * served locally, use a local `wrangler dev` Worker instead.
     */
    const bLocalhost = ['localhost', '127.0.0.1'].includes(
      window.location.hostname
    );
    const _oDefaults = {
      target: '#app',
      units: 'M',
      debug: false,
      devFlags: false,
      loc: {
        longitude: '',
        latitude: ''
      },
      stale: 20 * 60000, // minutes to milliseconds, localStorage stale value
      key: 'WEATHERLOC', // localStorage key
      api_retries: 3,
      weatherApi: bLocalhost
        ? 'http://localhost:8787/?'
        : 'https://weatherserv.bnjmnrsh.workers.dev/?',
      fBuildBaseWeatherApiQuery() {
        return this.devFlags
          ? `${this.weatherApi}DEV=${this.devFlags}`
          : `${this.weatherApi}`
      }
    };

    // Build _oSettings object
    _oSettings = fBuildAppSettingsObj(_oDefaults, _oSettings);

    // Prep for saving to localstore or WebDB for PWA
    // const _oLocWeather = fGetLocWeatherObj(_oSettings)

    /**
     * Init
     */
    const fInit = async function () {
      try {
        const hasPresetLoc =
          _oSettings.loc &&
          _oSettings.loc.latitude !== '' &&
          _oSettings.loc.longitude !== '';
        const loc = hasPresetLoc
          ? _oSettings.loc
          : await fGetLocation(_oSettings);
        _oSettings.loc = loc;
        const _oWeather = await fGetWeather(
          loc,
          _oSettings.fBuildBaseWeatherApiQuery(),
          _oSettings
        );

        if (_oSettings.debug) {
          console.log('fGetLocation response:', loc);
          console.log('fGetWeather response:', _oWeather);
        }
        if (_oWeather) {
          fRenderFullUI(_oWeather, _oSettings);
        }
      } catch (e) {
        console.error('init error: ', e);
        fRenderErrors(e, _oSettings);
      }
    };
    fInit();

    // Enable ThemeToggle
    const themeToggle = new ThemeToggle({ debug: _oSettings.debug });
    themeToggle.init();

    // Example of multiple toggles
    // const themeToggle2 = new ThemeToggle({
    //   debug: true,
    //   buttonID: '#theme-toggler-2'
    // })
    // themeToggle2.init()
  };

  // With debugging and Imperial Units
  const settings = {
    units: 'I', // I, M
    debug: false,
    devFlags: false // true (error screen), 'DUMMY', '5XX_PARTIAL', '5XX_FULL', 'RATE_LIMITED', 'NULL_ISLAND'
  };

  // Kick off our application
  weatherApp(settings);

})();
//# sourceMappingURL=app.js.map
