import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { describe, it } from 'node:test'

import { fGetWmoIconPair, oWeather } from '../src/js/_wmoIcons.js'

const fIconExists = (sName) =>
  existsSync(
    new URL(`../src/svg/icons/weather/svg/${sName}.svg`, import.meta.url)
  )

describe('WMO weather icons', () => {
  it('maps every WMO code from 0 to 99 to day and night icons that exist', () => {
    for (let i = 0; i <= 99; i++) {
      const aPair = fGetWmoIconPair(i)
      assert.equal(aPair.length, 2, `code ${i}`)
      aPair.forEach((sName) => {
        assert.notEqual(sName, 'wi-na', `code ${i} has no icon`)
        assert.ok(fIconExists(sName), `code ${i}: ${sName}.svg is missing`)
      })
    }
  })

  it('has an explicit icon for every code Open-Meteo documents', () => {
    const aDocumented = [
      0, 1, 2, 3, 45, 48, 51, 53, 55, 56, 57, 61, 63, 65, 66, 67, 71, 73, 75,
      77, 80, 81, 82, 85, 86, 95, 96, 99
    ]
    assert.deepEqual(Object.keys(oWeather).map(Number), aDocumented)
  })

  it('falls back to wi-na for anything else', () => {
    assert.deepEqual(fGetWmoIconPair(NaN), ['wi-na', 'wi-na'])
    assert.deepEqual(fGetWmoIconPair(800), ['wi-na', 'wi-na'])
    assert.ok(fIconExists('wi-na'))
  })
})
