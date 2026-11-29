import { z } from 'zod'
import {
  INDOOR_CHECKLIST_IDS,
  type IndoorChecklistId,
  type IndoorChecklistState,
} from '../types/indoorCoach'

export const INDOOR_CHECKLIST_STORAGE_KEY = 'aerosafe.indoorCoach.checklist.v1'

const checklistStateSchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  checkedIds: z
    .array(z.enum(INDOOR_CHECKLIST_IDS))
    .max(INDOOR_CHECKLIST_IDS.length),
  hiddenIds: z
    .array(z.enum(INDOOR_CHECKLIST_IDS))
    .max(INDOOR_CHECKLIST_IDS.length),
})

export function getChecklistDate(date: Date = new Date()): string {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

function emptyState(date: string): IndoorChecklistState {
  return { date, checkedIds: [], hiddenIds: [] }
}

function getStorage(storage?: Storage): Storage | null {
  if (storage) return storage
  try {
    return typeof localStorage === 'undefined' ? null : localStorage
  } catch {
    return null
  }
}

function uniqueIds(ids: IndoorChecklistId[]): IndoorChecklistId[] {
  return [...new Set(ids)]
}

export function toggleChecklistCompletion(
  state: IndoorChecklistState,
  id: IndoorChecklistId,
): IndoorChecklistState {
  const checkedIds = new Set(state.checkedIds)
  if (checkedIds.has(id)) checkedIds.delete(id)
  else checkedIds.add(id)
  return { ...state, checkedIds: [...checkedIds] }
}

export function toggleChecklistVisibility(
  state: IndoorChecklistState,
  id: IndoorChecklistId,
): IndoorChecklistState {
  const hiddenIds = new Set(state.hiddenIds)
  if (hiddenIds.has(id)) hiddenIds.delete(id)
  else hiddenIds.add(id)
  return {
    ...state,
    checkedIds: state.checkedIds.filter((checkedId) => checkedId !== id),
    hiddenIds: [...hiddenIds],
  }
}

export function loadIndoorChecklistState(
  date: string = getChecklistDate(),
  storage?: Storage,
): IndoorChecklistState {
  const target = getStorage(storage)
  if (!target) return emptyState(date)

  try {
    const raw = target.getItem(INDOOR_CHECKLIST_STORAGE_KEY)
    if (!raw) return emptyState(date)
    const parsed = checklistStateSchema.safeParse(JSON.parse(raw))
    if (!parsed.success) {
      target.removeItem(INDOOR_CHECKLIST_STORAGE_KEY)
      return emptyState(date)
    }
    if (parsed.data.date !== date) return emptyState(date)
    return {
      ...parsed.data,
      checkedIds: uniqueIds(parsed.data.checkedIds),
      hiddenIds: uniqueIds(parsed.data.hiddenIds),
    }
  } catch {
    try {
      target.removeItem(INDOOR_CHECKLIST_STORAGE_KEY)
    } catch {
      return emptyState(date)
    }
    return emptyState(date)
  }
}

export function saveIndoorChecklistState(
  state: IndoorChecklistState,
  storage?: Storage,
): boolean {
  const target = getStorage(storage)
  if (!target) return false
  const parsed = checklistStateSchema.safeParse({
    ...state,
    checkedIds: uniqueIds(state.checkedIds),
    hiddenIds: uniqueIds(state.hiddenIds),
  })
  if (!parsed.success) return false

  try {
    target.setItem(INDOOR_CHECKLIST_STORAGE_KEY, JSON.stringify(parsed.data))
    return true
  } catch {
    return false
  }
}
