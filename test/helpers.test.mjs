import assert from 'node:assert/strict'
import { describe, it } from 'node:test'

import { fClean } from '../src/js/_helpers.js'

describe('fClean', () => {
  it('escapes markup so it renders as text', () => {
    assert.equal(
      fClean('<img src=x onerror="alert(1)">'),
      '&lt;img src=x onerror=&quot;alert(1)&quot;&gt;'
    )
  })

  it('does not decode entities back into markup', () => {
    assert.equal(fClean('&lt;script&gt;'), '&amp;lt;script&amp;gt;')
  })

  it('escapes quotes for attribute values', () => {
    assert.equal(fClean(`a"b'c`), 'a&quot;b&#39;c')
  })

  it('leaves ordinary place names untouched', () => {
    assert.equal(fClean('Glasgow'), 'Glasgow')
    assert.equal(fClean('Saint-Étienne'), 'Saint-Étienne')
  })

  it('keeps numbers, including 0, and returns undefined for empty values', () => {
    assert.equal(fClean(0), 0)
    assert.equal(fClean(12.5), 12.5)
    assert.equal(fClean(''), undefined)
    assert.equal(fClean(null), undefined)
    assert.equal(fClean(undefined), undefined)
  })

  it('stringifies non-string values', () => {
    assert.equal(fClean(true), 'true')
  })
})
