import type { AiFamilyProfile, FamilyProfile } from '../types/profile'

export function toAiFamilyProfile(profile: FamilyProfile): AiFamilyProfile {
  if (!profile.consentAcknowledged || !profile.aiDataSharingAcknowledged) {
    throw new Error(
      'Consent is required before sharing profile details for AI planning.',
    )
  }
  return {
    consentAcknowledged: profile.consentAcknowledged,
    aiDataSharingAcknowledged: profile.aiDataSharingAcknowledged,
    members: profile.members.map(
      ({ ageGroup, healthConditions, spendsOutdoors, outdoorMinutes }) => ({
        ageGroup,
        healthConditions,
        spendsOutdoors,
        outdoorMinutes,
      }),
    ),
    routine: profile.routine,
    home: profile.home,
    preferences: profile.preferences,
  }
}
