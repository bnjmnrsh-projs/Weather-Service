import * as Queries from './_queries'
import { fBuildAppSettingsObj } from './_buildAppSettingsObj'
import { fRenderFullUI } from './_buildUI'
import { fRenderErrors } from './components/_errors'
import { ThemeToggle } from './_ThemeToggle'

/**
 * The Weather Service
 *
 * @author bnjmnrsh@gmail.com
 *
 * @param {object} [_oSettings={}]
 */

const weatherApp = function (_oSettings = {}) {
  // We have JS so remove the flag from the css class on the document element
  document.documentElement.classList.remove('js-disabled')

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
  )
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
  }

  // Build _oSettings object
  _oSettings = fBuildAppSettingsObj(_oDefaults, _oSettings)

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
        _oSettings.loc.longitude !== ''
      const loc = hasPresetLoc
        ? _oSettings.loc
        : await Queries.fGetLocation(_oSettings)
      _oSettings.loc = loc
      const _oWeather = await Queries.fGetWeather(
        loc,
        _oSettings.fBuildBaseWeatherApiQuery(),
        _oSettings
      )

      if (_oSettings.debug) {
        console.log('fGetLocation response:', loc)
        console.log('fGetWeather response:', _oWeather)
      }
      if (_oWeather) {
        fRenderFullUI(_oWeather, _oSettings)
      }
    } catch (e) {
      console.error('init error: ', e)
      fRenderErrors(e, _oSettings)
    }
  }
  fInit()

  // Enable ThemeToggle
  const themeToggle = new ThemeToggle({ debug: _oSettings.debug })
  themeToggle.init()

  // Example of multiple toggles
  // const themeToggle2 = new ThemeToggle({
  //   debug: true,
  //   buttonID: '#theme-toggler-2'
  // })
  // themeToggle2.init()
}

// With debugging and Imperial Units
const settings = {
  units: 'I', // I, M
  debug: false,
  devFlags: false // true (error screen), 'DUMMY', '5XX_PARTIAL', '5XX_FULL', 'RATE_LIMITED', 'NULL_ISLAND'
}

// Kick off our application
weatherApp(settings)
