import { fClean } from '../_helpers'

/**
 * Render errors to the user
 *
 * @param {object} err
 * @param {object} _oSettings
 */
export const fRenderErrors = function (err, _oSettings) {
  const nApp = document.querySelector(_oSettings.target)
  const sStack = err?.stack ? fClean(String(err.stack)) : ''
  const sStatus = err?.status ? fClean(String(err.status)) : ''
  const sStatusMsg = fClean(
    String(err?.statusText ?? err?.status_message ?? '')
  )
  nApp.classList.remove('loading')
  nApp.innerHTML = `<div id="ohnos" class="c-screen errors">
                <h3><span aria-hidden="true">⥀.⥀</span><br>Oh Nooos!</h3>
                <p class="sr-only">There has been a critical error:</p>
                    <div class="errors-wrap">
                        ${sStack ? '<code>' + sStack + '</code>' : ''}
                        ${sStatus ? `<code>${sStatus}: ${sStatusMsg}</code>` : ''}
                    </div>
                <img alt="" class="screen-icon errors-icon" src="./svg/icons/weather/svg/wi-alien.svg"/>
            </div>`
}
