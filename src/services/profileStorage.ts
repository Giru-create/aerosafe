import {
  familyProfileSchema,
  type FamilyProfile,
  type HouseholdMember,
} from '../types/profile'

export const PROFILE_STORAGE_KEY = 'aerosafe.familyProfile.v1'

export function loadFamilyProfile(
  storage: Storage = localStorage,
): FamilyProfile | null {
  try {
    const raw = storage.getItem(PROFILE_STORAGE_KEY)
    if (!raw) return null
    const parsed = familyProfileSchema.safeParse(JSON.parse(raw))
    if (!parsed.success) {
      storage.removeItem(PROFILE_STORAGE_KEY)
      return null
    }
    return parsed.data
  } catch {
    try {
      storage.removeItem(PROFILE_STORAGE_KEY)
    } catch {
      // Storage may be unavailable in privacy mode.
    }
    return null
  }
}

export function saveFamilyProfile(
  profile: FamilyProfile,
  storage: Storage = localStorage,
): boolean {
  if (!profile.consentAcknowledged) return false
  const parsed = familyProfileSchema.safeParse(profile)
  if (!parsed.success) return false
  try {
    storage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(parsed.data))
    return true
  } catch {
    return false
  }
}

export function resetFamilyProfile(storage: Storage = localStorage): void {
  try {
    storage.removeItem(PROFILE_STORAGE_KEY)
  } catch {
    // The UI still resets in memory even when browser storage is unavailable.
  }
}

export function addMember(
  profile: FamilyProfile,
  member: HouseholdMember,
): FamilyProfile {
  if (profile.members.length >= 10) return profile
  return {
    ...profile,
    members: [...profile.members, member],
    updatedAt: new Date().toISOString(),
  }
}

export function updateMember(
  profile: FamilyProfile,
  member: HouseholdMember,
): FamilyProfile {
  return {
    ...profile,
    members: profile.members.map((item) =>
      item.id === member.id ? member : item,
    ),
    updatedAt: new Date().toISOString(),
  }
}

export function removeMember(
  profile: FamilyProfile,
  memberId: string,
): FamilyProfile {
  return {
    ...profile,
    members: profile.members.filter((item) => item.id !== memberId),
    updatedAt: new Date().toISOString(),
  }
}
