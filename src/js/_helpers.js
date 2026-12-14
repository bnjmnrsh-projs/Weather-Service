const oEntities = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;'
}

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
export const fClean = function (sDirty = '') {
  if (typeof sDirty === 'number') return sDirty
  if (!sDirty) return

  return String(sDirty).replace(/[&<>"']/g, (sChar) => oEntities[sChar])
}
