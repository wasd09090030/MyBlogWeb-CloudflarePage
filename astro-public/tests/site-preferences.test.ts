import assert from 'node:assert/strict'
import test from 'node:test'

import {
  ATMOSPHERE_STORAGE_KEY,
  THEME_STORAGE_KEY,
  getNextTheme,
  getThemeToggleLabel,
  normalizeAtmospherePreference,
  normalizeThemePreference,
  resolveTheme
} from '../src/lib/site-preferences.ts'

test('normalizes only supported saved theme preferences', () => {
  assert.equal(normalizeThemePreference('light'), 'light')
  assert.equal(normalizeThemePreference('dark'), 'dark')
  assert.equal(normalizeThemePreference('system'), null)
  assert.equal(normalizeThemePreference('unexpected'), null)
  assert.equal(normalizeThemePreference(null), null)
})

test('resolves system theme when no explicit preference exists', () => {
  assert.equal(resolveTheme(null, false), 'light')
  assert.equal(resolveTheme(null, true), 'dark')
  assert.equal(resolveTheme('light', true), 'light')
  assert.equal(resolveTheme('dark', false), 'dark')
})

test('toggles explicit theme preferences from the current effective theme', () => {
  assert.equal(getNextTheme('light'), 'dark')
  assert.equal(getNextTheme('dark'), 'light')
  assert.equal(getThemeToggleLabel('light'), '切换到深色模式')
  assert.equal(getThemeToggleLabel('dark'), '切换到浅色模式')
})

test('background atmosphere defaults on and supports an explicit off preference', () => {
  assert.equal(normalizeAtmospherePreference(null), true)
  assert.equal(normalizeAtmospherePreference('on'), true)
  assert.equal(normalizeAtmospherePreference('off'), false)
  assert.equal(normalizeAtmospherePreference('unexpected'), true)
})

test('storage keys remain stable across releases', () => {
  assert.equal(THEME_STORAGE_KEY, 'wyrmkk-theme')
  assert.equal(ATMOSPHERE_STORAGE_KEY, 'wyrmkk-atmosphere')
})
