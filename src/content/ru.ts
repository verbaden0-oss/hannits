import { ruCommon } from './ru/common'
import { ruPath } from './ru/path'
import { ruPlan } from './ru/plan'
import { ruToday } from './ru/today'
import { ruProfile } from './ru/profile'
import { ruExtras } from './ru/extras'
import { ruCoach } from './ru/coach'
import { ruRecovery } from './ru/recovery'
import { ruCoachAi } from './ru/coach-ai'
import { ruMunger } from './ru/munger'
import { ruCasino } from './ru/casino'
import { ruMotivation } from './ru/motivation'
import { ruLogic } from './ru/logic'
import { ruJournal } from './ru/journal'

export { formatDate, formatDecimal } from './ru/shared'

/** Stable public dictionary facade; UI copy is grouped by feature in ./ru/. */
export const ru = {
  appName: ruCommon.appName,
  slogan: ruCommon.slogan,
  telegram: ruCommon.telegram,
  pathLayout: ruPath.pathLayout,
  agenda: ruPlan.agenda,
  tabs: ruCommon.tabs,
  add: ruCommon.add,
  screens: ruCommon.screens,
  common: ruCommon.common,
  screenHints: ruCommon.screenHints,
  weekdaysShort: ruCommon.weekdaysShort,
  weekdaysPresets: ruCommon.weekdaysPresets,
  months: ruCommon.months,
  monthsGenitive: ruCommon.monthsGenitive,
  weekdaysLong: ruCommon.weekdaysLong,
  categories: ruCommon.categories,
  colors: ruCommon.colors,
  onboarding: ruCommon.onboarding,
  today: ruToday.today,
  habitBuilder: ruToday.habitBuilder,
  skillBuilder: ruPath.skillBuilder,
  stages: ruPath.stages,
  achievements: ruPath.achievements,
  skills: ruPath.skills,
  path: ruPath.path,
  plan: ruPlan.plan,
  skill: ruPath.skill,
  session: ruPath.session,
  progress: ruProfile.progress,
  profile: ruProfile.profile,
  sync: ruProfile.sync,
  reminders: ruProfile.reminders,
  install: ruProfile.install,
  surprise: ruExtras.surprise,
  coach: ruCoach.coach,
  sos: ruRecovery.sos,
  woop: ruPlan.woop,
  tips: ruExtras.tips,
  update: ruExtras.update,
  coachAi: ruCoachAi.coachAi,
  munger: ruMunger.munger,
  casino: ruCasino.casino,
  motivation: ruMotivation.motivation,
  logic: ruLogic.logic,
  journal: ruJournal.journal,
} as const
