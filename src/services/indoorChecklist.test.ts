import { describe, expect, it } from 'vitest'
import {
  getChecklistDate,
  INDOOR_CHECKLIST_STORAGE_KEY,
  loadIndoorChecklistState,
  saveIndoorChecklistState,
  toggleChecklistCompletion,
  toggleChecklistVisibility,
} from './indoorChecklist'

class MockStorage implements Storage {
  private values = new Map<string, string>()
  get length() {
    return this.values.size
  }
  clear() {
    this.values.clear()
  }
  getItem(key: string) {
    return this.values.get(key) ?? null
  }
  key(index: number) {
    return [...this.values.keys()][index] ?? null
  }
  removeItem(key: string) {
    this.values.delete(key)
  }
  setItem(key: string, value: string) {
    this.values.set(key, value)
  }
}

describe('indoor checklist storage', () => {
  it('persists completion and hidden actions for the current day', () => {
    const storage = new MockStorage()
    const state = {
      date: '2026-11-29',
      checkedIds: ['check-air-quality'] as 'check-air-quality'[],
      hiddenIds: ['run-purifier'] as 'run-purifier'[],
    }
    expect(saveIndoorChecklistState(state, storage)).toBe(true)
    expect(loadIndoorChecklistState(state.date, storage)).toEqual(state)
  })

  it('resets the checklist on a new local day', () => {
    const storage = new MockStorage()
    saveIndoorChecklistState(
      {
        date: '2026-11-29',
        checkedIds: ['check-air-quality'],
        hiddenIds: [],
      },
      storage,
    )

    expect(loadIndoorChecklistState('2026-11-30', storage)).toEqual({
      date: '2026-11-30',
      checkedIds: [],
      hiddenIds: [],
    })
  })

  it('removes corrupted storage and recovers with an empty state', () => {
    const storage = new MockStorage()
    storage.setItem(INDOOR_CHECKLIST_STORAGE_KEY, '{broken')

    expect(loadIndoorChecklistState('2026-11-29', storage)).toEqual({
      date: '2026-11-29',
      checkedIds: [],
      hiddenIds: [],
    })
    expect(storage.getItem(INDOOR_CHECKLIST_STORAGE_KEY)).toBeNull()
  })

  it('uses the browser local date rather than UTC date', () => {
    const date = new Date(2026, 10, 29, 0, 30)
    expect(getChecklistDate(date)).toBe('2026-11-29')
  })

  it('checks, unchecks, and hides actions without counting hidden items complete', () => {
    const empty = { date: '2026-11-29', checkedIds: [], hiddenIds: [] }
    const checked = toggleChecklistCompletion(empty, 'run-purifier')
    const hidden = toggleChecklistVisibility(checked, 'run-purifier')
    const restored = toggleChecklistVisibility(hidden, 'run-purifier')

    expect(checked.checkedIds).toContain('run-purifier')
    expect(hidden.checkedIds).not.toContain('run-purifier')
    expect(hidden.hiddenIds).toContain('run-purifier')
    expect(restored.hiddenIds).not.toContain('run-purifier')
    expect(
      toggleChecklistCompletion(checked, 'run-purifier').checkedIds,
    ).toEqual([])
  })
})
