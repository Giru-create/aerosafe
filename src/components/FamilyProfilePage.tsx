import { useMemo, useState } from 'react'
import { Copy, HeartPulse, Pencil, Plus, RotateCcw, Trash2 } from 'lucide-react'
import { assessFamilyRisk } from '../utils/riskEngine'
import {
  loadFamilyProfile,
  resetFamilyProfile,
  saveFamilyProfile,
} from '../services/profileStorage'
import type { AirQualitySnapshot } from '../types/airQuality'
import {
  ageGroups,
  alternatives,
  commuteModes,
  cookingFuels,
  exerciseOptions,
  healthConditions,
  languages,
  purifierLocations,
  type FamilyProfile,
  type HouseholdMember,
} from '../types/profile'
import { useAccessibility } from '../contexts/AccessibilityContext'

type Props = { snapshot: AirQualitySnapshot | null }

function newMember(): HouseholdMember {
  return {
    id: crypto.randomUUID(),
    name: '',
    ageGroup: 'Adult 18–59',
    healthConditions: ['none'],
    spendsOutdoors: false,
    outdoorMinutes: 30,
  }
}

function emptyProfile(): FamilyProfile {
  return {
    version: 1,
    consentAcknowledged: true,
    aiDataSharingAcknowledged: false,
    members: [newMember()],
    routine: {
      commuteMode: 'car',
      commuteTime: '30 minutes',
      exercise: 'none',
      usualActivityTime: 'Not applicable',
      schoolOrOfficeTiming: '',
    },
    home: {
      purifierAvailable: 'unsure',
      purifierLocation: 'none',
      cookingFuel: 'LPG',
      kitchenExhaust: 'yes',
      ventilation: 'open windows',
      smokeExposure: 'no',
      budget: 'low cost',
    },
    preferences: { language: 'English', alternatives: ['none'] },
    updatedAt: new Date().toISOString(),
  }
}

const steps = [
  'Household',
  'Daily routine',
  'Home environment',
  'Preferences',
  'Review',
] as const

function RiskBadge({ level, label }: { level: string; label: string }) {
  const classes =
    level === 'very high'
      ? 'bg-rose-950 text-white'
      : level === 'high'
        ? 'bg-red-100 text-red-900 dark:bg-red-950 dark:text-red-100'
        : level === 'moderate'
          ? 'bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-100'
          : 'bg-emerald-100 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-100'
  return (
    <span
      className={`rounded-full px-3 py-1 text-xs font-bold capitalize ${classes}`}
    >
      {label}
    </span>
  )
}

export function FamilyProfilePage({ snapshot }: Props) {
  const { t } = useAccessibility()
  const [storedProfile, setStoredProfile] = useState<FamilyProfile | null>(() =>
    loadFamilyProfile(),
  )
  const [draft, setDraft] = useState<FamilyProfile>(
    () => storedProfile ?? emptyProfile(),
  )
  const [step, setStep] = useState(storedProfile ? 4 : 0)
  const [saved, setSaved] = useState(false)
  const [errors, setErrors] = useState<string[]>([])

  const assessment = useMemo(
    () =>
      storedProfile
        ? assessFamilyRisk(snapshot, storedProfile, new Date())
        : null,
    [storedProfile, snapshot],
  )

  function updateDraft(next: FamilyProfile) {
    const withTime = { ...next, updatedAt: new Date().toISOString() }
    setDraft(withTime)
    setSaved(false)
    saveFamilyProfile(withTime)
  }

  function updateMember(member: HouseholdMember) {
    updateDraft({
      ...draft,
      members: draft.members.map((item) =>
        item.id === member.id ? member : item,
      ),
    })
  }

  function reset() {
    if (
      !window.confirm(
        t('Reset and delete the saved family profile from this device?'),
      )
    )
      return
    resetFamilyProfile()
    setStoredProfile(null)
    setDraft(emptyProfile())
    setStep(0)
    setSaved(false)
  }

  function save() {
    if (!draft.consentAcknowledged) {
      setErrors([
        t('You must acknowledge the general-guidance notice before saving.'),
      ])
      return
    }
    if (draft.members.some((member) => member.name.trim().length === 0)) {
      setErrors([t('Add a name or label for every household member.')])
      setStep(0)
      return
    }
    if (saveFamilyProfile(draft)) {
      setStoredProfile(draft)
      setSaved(true)
      setErrors([])
    } else {
      setErrors([
        t('The profile could not be validated or saved on this device.'),
      ])
    }
  }

  if (storedProfile && step === 4) {
    return (
      <main
        className="min-w-0"
        data-page-route="family-profile"
        id="main-content"
        tabIndex={-1}
      >
        <div className="mb-6 flex items-start justify-between gap-4">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-forest">
              {t('Family Risk Profile')}
            </p>
            <h1 className="mt-2 font-display text-3xl font-semibold tracking-tight text-ink">
              {t('Profile summary')}
            </h1>
          </div>
          <button
            className="focus-ring inline-flex items-center gap-2 rounded-xl border border-line bg-surface px-3 py-2 text-sm font-semibold text-ink"
            onClick={reset}
            type="button"
          >
            <RotateCcw aria-hidden="true" className="h-4 w-4" />{' '}
            {t('Reset profile')}
          </button>
        </div>
        {assessment && (
          <div className="space-y-5">
            <section
              aria-labelledby="risk-summary-title"
              className="rounded-2xl border border-line bg-surface p-5 shadow-card sm:p-6"
            >
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-[0.13em] text-muted">
                    {t('Household risk')}
                  </p>
                  <h2
                    className="mt-2 font-display text-2xl font-semibold text-ink"
                    id="risk-summary-title"
                  >
                    {assessment.score} / 100
                  </h2>
                </div>
                <RiskBadge
                  label={`${t(assessment.level)} risk`}
                  level={assessment.level}
                />
              </div>
              <p className="mt-4 text-sm leading-6 text-muted">
                {assessment.explanation}
              </p>
              {snapshot && (
                <p className="mt-3 text-sm font-medium text-ink">
                  {t('Current context')}: {snapshot.locationName},{' '}
                  {snapshot.country} · AQI{' '}
                  {snapshot.currentAqi ?? t('Unavailable')} · PM2.5{' '}
                  {snapshot.pollutants.pm2_5.value?.toFixed(1) ??
                    t('Unavailable')}{' '}
                  µg/m³
                </p>
              )}
            </section>
            <div className="grid gap-5 lg:grid-cols-2">
              <section
                className="rounded-2xl border border-line bg-surface p-5"
                aria-labelledby="factors-title"
              >
                <h2 className="font-semibold text-ink" id="factors-title">
                  {t('Main factors')}
                </h2>
                <ul className="mt-3 space-y-2 text-sm text-muted">
                  {assessment.factors.map((factor) => (
                    <li className="rounded-lg bg-canvas px-3 py-2" key={factor}>
                      {factor}
                    </li>
                  ))}
                </ul>
                {assessment.highestRiskMember && (
                  <p className="mt-4 text-sm text-ink">
                    <strong>{t('Highest-risk household member:')}</strong>{' '}
                    {assessment.highestRiskMember.name}
                  </p>
                )}
              </section>
              <section
                className="rounded-2xl border border-line bg-surface p-5"
                aria-labelledby="precautions-title"
              >
                <h2 className="font-semibold text-ink" id="precautions-title">
                  {t('Precautions to consider')}
                </h2>
                <ul className="mt-3 list-disc space-y-2 pl-5 text-sm leading-6 text-muted">
                  {assessment.precautions.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
              </section>
            </div>
            <button
              className="focus-ring inline-flex items-center gap-2 rounded-xl bg-forest px-4 py-3 text-sm font-semibold text-white"
              onClick={() => setStep(0)}
              type="button"
            >
              <Pencil aria-hidden="true" className="h-4 w-4" />{' '}
              {t('Edit profile')}
            </button>
          </div>
        )}
      </main>
    )
  }

  return (
    <main
      className="min-w-0"
      data-page-route="family-profile"
      id="main-content"
      tabIndex={-1}
    >
      <div className="mb-6">
        <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-forest">
          {t('Family Risk Profile')}
        </p>
        <h1 className="mt-2 font-display text-3xl font-semibold tracking-tight text-ink">
          {t('Personal protection setup')}
        </h1>
        <p className="mt-2 text-sm text-muted">
          {t(
            'Your saved profile stays on this device. Selected details are shared with the AI service only after you opt in to plan generation.',
          )}
        </p>
      </div>
      <nav
        aria-label={t('Profile progress')}
        className="mb-5 grid grid-cols-5 gap-1"
      >
        {steps.map((label, index) => (
          <button
            aria-current={index === step ? 'step' : undefined}
            className={`focus-ring rounded-lg px-1 py-2 text-[10px] font-semibold sm:text-xs ${index <= step ? 'bg-forest text-white' : 'bg-surface text-muted'}`}
            key={label}
            onClick={() => setStep(index)}
            type="button"
          >
            {index + 1}. {t(label)}
          </button>
        ))}
      </nav>

      {errors.length > 0 && (
        <div
          aria-live="assertive"
          className="mb-4 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-900"
          id="profile-errors"
          role="alert"
        >
          {errors.map((error) => (
            <p key={error}>{error}</p>
          ))}
        </div>
      )}
      {saved && (
        <p
          className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-900"
          role="status"
        >
          {t('Profile saved on this device.')}
        </p>
      )}

      <section className="rounded-2xl border border-line bg-surface p-5 shadow-card sm:p-6">
        {step === 0 && (
          <div>
            <h2 className="font-display text-xl font-semibold text-ink">
              {t('Household members')}
            </h2>
            <div className="mt-4 space-y-4">
              {draft.members.map((member, index) => (
                <fieldset
                  className="rounded-xl border border-line p-4"
                  key={member.id}
                >
                  <legend className="px-2 text-sm font-semibold text-ink">
                    {t('Member')} {index + 1}
                  </legend>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <label className="text-sm font-medium text-ink">
                      {t('Name or label')}
                      <input
                        aria-describedby={
                          errors.length > 0 && !member.name.trim()
                            ? 'profile-errors'
                            : undefined
                        }
                        aria-invalid={errors.length > 0 && !member.name.trim()}
                        className="mt-2 w-full rounded-lg border border-line bg-canvas px-3 py-2.5"
                        onChange={(event) =>
                          updateMember({ ...member, name: event.target.value })
                        }
                        required
                        value={member.name}
                      />
                    </label>
                    <label className="text-sm font-medium text-ink">
                      {t('Age group')}
                      <select
                        className="mt-2 min-h-11 w-full rounded-lg border border-line bg-canvas px-3 py-2.5"
                        onChange={(event) =>
                          updateMember({
                            ...member,
                            ageGroup: event.target
                              .value as HouseholdMember['ageGroup'],
                          })
                        }
                        value={member.ageGroup}
                      >
                        {ageGroups.map((option) => (
                          <option key={option} value={option}>
                            {t(option)}
                          </option>
                        ))}
                      </select>
                    </label>
                    <fieldset>
                      <legend className="text-sm font-medium text-ink">
                        {t('Health conditions')}
                      </legend>
                      <div className="mt-2 grid grid-cols-2 gap-2">
                        {healthConditions.map((condition) => (
                          <label
                            className="flex items-center gap-2 text-xs text-muted"
                            key={condition}
                          >
                            <input
                              type="checkbox"
                              checked={member.healthConditions.includes(
                                condition,
                              )}
                              onChange={(event) => {
                                const next: HouseholdMember['healthConditions'] =
                                  event.target.checked
                                    ? [
                                        ...member.healthConditions.filter(
                                          (item) => item !== 'none',
                                        ),
                                        condition,
                                      ]
                                    : member.healthConditions.filter(
                                        (item) => item !== condition,
                                      )
                                updateMember({
                                  ...member,
                                  healthConditions:
                                    next.length > 0 ? next : ['none'],
                                })
                              }}
                            />{' '}
                            {t(condition)}
                          </label>
                        ))}
                      </div>
                    </fieldset>
                    <div className="grid gap-3">
                      <label className="flex min-h-11 items-center gap-2 text-sm text-ink">
                        <input
                          type="checkbox"
                          checked={member.spendsOutdoors}
                          onChange={(event) =>
                            updateMember({
                              ...member,
                              spendsOutdoors: event.target.checked,
                            })
                          }
                        />{' '}
                        {t('Spends time outdoors')}
                      </label>
                      <label className="text-sm text-ink">
                        {t('Typical outdoor minutes')}
                        <input
                          className="mt-2 w-full rounded-lg border border-line bg-canvas px-3 py-2.5"
                          min="0"
                          max="960"
                          type="number"
                          value={member.outdoorMinutes}
                          onChange={(event) =>
                            updateMember({
                              ...member,
                              outdoorMinutes: Number(event.target.value),
                            })
                          }
                        />
                      </label>
                    </div>
                  </div>
                  <div className="mt-4 flex flex-wrap gap-2">
                    {draft.members.length > 1 && (
                      <button
                        className="focus-ring inline-flex items-center gap-2 rounded-lg border border-line px-3 py-2 text-sm"
                        onClick={() =>
                          updateDraft({
                            ...draft,
                            members: draft.members.filter(
                              (item) => item.id !== member.id,
                            ),
                          })
                        }
                        type="button"
                      >
                        <Trash2 aria-hidden="true" className="h-4 w-4" />{' '}
                        {t('Remove')}
                      </button>
                    )}
                    {draft.members.length < 10 && (
                      <button
                        className="focus-ring inline-flex items-center gap-2 rounded-lg border border-line px-3 py-2 text-sm"
                        onClick={() =>
                          updateDraft({
                            ...draft,
                            members: [
                              ...draft.members,
                              {
                                ...member,
                                id: crypto.randomUUID(),
                                name: `${member.name} copy`,
                              },
                            ],
                          })
                        }
                        type="button"
                      >
                        <Copy aria-hidden="true" className="h-4 w-4" />{' '}
                        {t('Duplicate')}
                      </button>
                    )}
                  </div>
                </fieldset>
              ))}
            </div>
            {draft.members.length < 10 && (
              <button
                className="focus-ring mt-4 inline-flex items-center gap-2 rounded-lg border border-line px-3 py-2 text-sm font-semibold"
                onClick={() =>
                  updateDraft({
                    ...draft,
                    members: [...draft.members, newMember()],
                  })
                }
                type="button"
              >
                <Plus aria-hidden="true" className="h-4 w-4" />{' '}
                {t('Add household member')}
              </button>
            )}
          </div>
        )}
        {step === 1 && (
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="text-sm font-medium text-ink">
              {t('Primary commute mode')}
              <select
                className="mt-2 min-h-11 w-full rounded-lg border border-line bg-canvas px-3 py-2.5"
                value={draft.routine.commuteMode}
                onChange={(event) =>
                  updateDraft({
                    ...draft,
                    routine: {
                      ...draft.routine,
                      commuteMode: event.target
                        .value as FamilyProfile['routine']['commuteMode'],
                    },
                  })
                }
              >
                {commuteModes.map((option) => (
                  <option key={option} value={option}>
                    {t(option)}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-sm font-medium text-ink">
              {t('Typical commute time')}
              <input
                className="mt-2 min-h-11 w-full rounded-lg border border-line bg-canvas px-3 py-2.5"
                value={draft.routine.commuteTime}
                onChange={(event) =>
                  updateDraft({
                    ...draft,
                    routine: {
                      ...draft.routine,
                      commuteTime: event.target.value,
                    },
                  })
                }
              />
            </label>
            <label className="text-sm font-medium text-ink">
              {t('Outdoor exercise preference')}
              <select
                className="mt-2 min-h-11 w-full rounded-lg border border-line bg-canvas px-3 py-2.5"
                value={draft.routine.exercise}
                onChange={(event) =>
                  updateDraft({
                    ...draft,
                    routine: {
                      ...draft.routine,
                      exercise: event.target
                        .value as FamilyProfile['routine']['exercise'],
                    },
                  })
                }
              >
                {exerciseOptions.map((option) => (
                  <option key={option} value={option}>
                    {t(option)}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-sm font-medium text-ink">
              {t('Usual outdoor activity time')}
              <input
                className="mt-2 min-h-11 w-full rounded-lg border border-line bg-canvas px-3 py-2.5"
                value={draft.routine.usualActivityTime}
                onChange={(event) =>
                  updateDraft({
                    ...draft,
                    routine: {
                      ...draft.routine,
                      usualActivityTime: event.target.value,
                    },
                  })
                }
              />
            </label>
            <label className="text-sm font-medium text-ink sm:col-span-2">
              {t('School or office timing (optional)')}
              <input
                className="mt-2 min-h-11 w-full rounded-lg border border-line bg-canvas px-3 py-2.5"
                value={draft.routine.schoolOrOfficeTiming}
                onChange={(event) =>
                  updateDraft({
                    ...draft,
                    routine: {
                      ...draft.routine,
                      schoolOrOfficeTiming: event.target.value,
                    },
                  })
                }
              />
            </label>
          </div>
        )}
        {step === 2 && (
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="text-sm font-medium text-ink">
              {t('Air purifier available')}
              <select
                className="mt-2 min-h-11 w-full rounded-lg border border-line bg-canvas px-3 py-2.5"
                value={draft.home.purifierAvailable}
                onChange={(event) =>
                  updateDraft({
                    ...draft,
                    home: {
                      ...draft.home,
                      purifierAvailable: event.target
                        .value as FamilyProfile['home']['purifierAvailable'],
                    },
                  })
                }
              >
                <option value="yes">{t('yes')}</option>
                <option value="no">{t('no')}</option>
                <option value="unsure">{t('unsure')}</option>
              </select>
            </label>
            <label className="text-sm font-medium text-ink">
              {t('Purifier location')}
              <select
                className="mt-2 min-h-11 w-full rounded-lg border border-line bg-canvas px-3 py-2.5"
                value={draft.home.purifierLocation}
                onChange={(event) =>
                  updateDraft({
                    ...draft,
                    home: {
                      ...draft.home,
                      purifierLocation: event.target
                        .value as FamilyProfile['home']['purifierLocation'],
                    },
                  })
                }
              >
                {purifierLocations.map((option) => (
                  <option key={option} value={option}>
                    {t(option)}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-sm font-medium text-ink">
              {t('Cooking fuel')}
              <select
                className="mt-2 min-h-11 w-full rounded-lg border border-line bg-canvas px-3 py-2.5"
                value={draft.home.cookingFuel}
                onChange={(event) =>
                  updateDraft({
                    ...draft,
                    home: {
                      ...draft.home,
                      cookingFuel: event.target
                        .value as FamilyProfile['home']['cookingFuel'],
                    },
                  })
                }
              >
                {cookingFuels.map((option) => (
                  <option key={option} value={option}>
                    {t(option)}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-sm font-medium text-ink">
              {t('Kitchen exhaust/chimney')}
              <select
                className="mt-2 min-h-11 w-full rounded-lg border border-line bg-canvas px-3 py-2.5"
                value={draft.home.kitchenExhaust}
                onChange={(event) =>
                  updateDraft({
                    ...draft,
                    home: {
                      ...draft.home,
                      kitchenExhaust: event.target.value as 'yes' | 'no',
                    },
                  })
                }
              >
                <option value="yes">{t('yes')}</option>
                <option value="no">{t('no')}</option>
              </select>
            </label>
            <label className="text-sm font-medium text-ink">
              {t('Home ventilation')}
              <select
                className="mt-2 min-h-11 w-full rounded-lg border border-line bg-canvas px-3 py-2.5"
                value={draft.home.ventilation}
                onChange={(event) =>
                  updateDraft({
                    ...draft,
                    home: {
                      ...draft.home,
                      ventilation: event.target
                        .value as FamilyProfile['home']['ventilation'],
                    },
                  })
                }
              >
                <option value="open windows">{t('open windows')}</option>
                <option value="limited ventilation">
                  {t('limited ventilation')}
                </option>
                <option value="air-conditioned">{t('air-conditioned')}</option>
                <option value="unsure">{t('unsure')}</option>
              </select>
            </label>
            <label className="text-sm font-medium text-ink">
              {t('Tobacco smoke or incense')}
              <select
                className="mt-2 min-h-11 w-full rounded-lg border border-line bg-canvas px-3 py-2.5"
                value={draft.home.smokeExposure}
                onChange={(event) =>
                  updateDraft({
                    ...draft,
                    home: {
                      ...draft.home,
                      smokeExposure: event.target
                        .value as FamilyProfile['home']['smokeExposure'],
                    },
                  })
                }
              >
                <option value="yes">{t('yes')}</option>
                <option value="no">{t('no')}</option>
                <option value="sometimes">{t('sometimes')}</option>
              </select>
            </label>
            <label className="text-sm font-medium text-ink sm:col-span-2">
              {t('Budget preference')}
              <select
                className="mt-2 min-h-11 w-full rounded-lg border border-line bg-canvas px-3 py-2.5"
                value={draft.home.budget}
                onChange={(event) =>
                  updateDraft({
                    ...draft,
                    home: {
                      ...draft.home,
                      budget: event.target
                        .value as FamilyProfile['home']['budget'],
                    },
                  })
                }
              >
                <option value="free only">{t('free only')}</option>
                <option value="low cost">{t('low cost')}</option>
                <option value="flexible">{t('flexible')}</option>
              </select>
            </label>
          </div>
        )}
        {step === 3 && (
          <div className="space-y-5">
            <fieldset>
              <legend className="text-sm font-semibold text-ink">
                {t('Preferred language')}
              </legend>
              <div className="mt-2 flex gap-4">
                {languages.map((language) => (
                  <label
                    className="flex min-h-11 items-center gap-2 text-sm"
                    key={language}
                  >
                    <input
                      type="radio"
                      checked={draft.preferences.language === language}
                      onChange={() =>
                        updateDraft({
                          ...draft,
                          preferences: { ...draft.preferences, language },
                        })
                      }
                    />{' '}
                    {t(language)}
                  </label>
                ))}
              </div>
            </fieldset>
            <fieldset>
              <legend className="text-sm font-semibold text-ink">
                {t('Preferred low-emission alternatives')}
              </legend>
              <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">
                {alternatives.map((alternative) => (
                  <label
                    className="flex min-h-11 items-center gap-2 text-sm text-muted"
                    key={alternative}
                  >
                    <input
                      type="checkbox"
                      checked={draft.preferences.alternatives.includes(
                        alternative,
                      )}
                      onChange={(event) => {
                        const selected: FamilyProfile['preferences']['alternatives'] =
                          event.target.checked
                            ? [
                                ...draft.preferences.alternatives.filter(
                                  (item) => item !== 'none',
                                ),
                                alternative,
                              ]
                            : draft.preferences.alternatives.filter(
                                (item) => item !== alternative,
                              )
                        updateDraft({
                          ...draft,
                          preferences: {
                            ...draft.preferences,
                            alternatives:
                              selected.length > 0 ? selected : ['none'],
                          },
                        })
                      }}
                    />{' '}
                    {t(alternative)}
                  </label>
                ))}
              </div>
            </fieldset>
            <label className="flex items-start gap-3 rounded-xl border border-line p-4 text-sm text-ink">
              <input
                aria-invalid={errors.length > 0 && !draft.consentAcknowledged}
                aria-describedby={
                  errors.length > 0 && !draft.consentAcknowledged
                    ? 'profile-errors'
                    : undefined
                }
                type="checkbox"
                checked={draft.consentAcknowledged}
                onChange={(event) =>
                  updateDraft({
                    ...draft,
                    consentAcknowledged: event.target.checked,
                  })
                }
              />
              <span>
                {t(
                  'I understand AeroSafe provides general guidance, not medical advice.',
                )}
              </span>
            </label>
          </div>
        )}
        {step === 4 && (
          <div>
            <h2 className="font-display text-xl font-semibold text-ink">
              {t('Review and save')}
            </h2>
            <div className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
              <p className="rounded-lg bg-canvas p-3">
                <strong>{t('Members')}:</strong>{' '}
                {draft.members
                  .map((member) => member.name || t('Unnamed'))
                  .join(', ')}
              </p>
              <p className="rounded-lg bg-canvas p-3">
                <strong>{t('Commute')}:</strong> {t(draft.routine.commuteMode)}
              </p>
              <p className="rounded-lg bg-canvas p-3">
                <strong>{t('Exercise')}:</strong> {t(draft.routine.exercise)}
              </p>
              <p className="rounded-lg bg-canvas p-3">
                <strong>{t('Purifier')}:</strong>{' '}
                {t(draft.home.purifierAvailable)}
              </p>
              <p className="rounded-lg bg-canvas p-3">
                <strong>{t('Cooking fuel')}:</strong>{' '}
                {t(draft.home.cookingFuel)}
              </p>
              <p className="rounded-lg bg-canvas p-3">
                <strong>{t('Language')}:</strong>{' '}
                {t(draft.preferences.language)}
              </p>
            </div>
            <p className="mt-4 text-xs text-muted">
              {t(
                'Your profile stays on this device. Follow local official advisories and consult a qualified healthcare professional for personal medical decisions.',
              )}
            </p>
          </div>
        )}
      </section>
      <div className="mt-5 flex justify-between">
        <button
          className="focus-ring rounded-xl border border-line px-4 py-2.5 text-sm font-semibold"
          disabled={step === 0}
          onClick={() => setStep((value) => Math.max(0, value - 1))}
          type="button"
        >
          {t('Back')}
        </button>
        {step < 4 ? (
          <button
            className="focus-ring rounded-xl bg-forest px-4 py-2.5 text-sm font-semibold text-white"
            onClick={() => setStep((value) => value + 1)}
            type="button"
          >
            {t('Continue')}
          </button>
        ) : (
          <button
            className="focus-ring inline-flex items-center gap-2 rounded-xl bg-forest px-4 py-2.5 text-sm font-semibold text-white"
            onClick={save}
            type="button"
          >
            <HeartPulse aria-hidden="true" className="h-4 w-4" />{' '}
            {t('Save profile')}
          </button>
        )}
      </div>
    </main>
  )
}
