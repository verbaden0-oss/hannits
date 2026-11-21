# Research Notes: Positive app-review themes for Stride

**Status:** complete
**Depth:** Quick

## Plan

- **Question:** What recurring positive review themes and complaints in habit, goal-planning, and self-help apps should shape Stride's builders and recovery flow?
- **Scope:** Public App Store reviews and listings for habit trackers, planners, and CBT/recovery apps; prioritize Ukrainian storefront where available. Reviews indicate user experience, not clinical effectiveness.
- **Audience:** Stride owner and the implementation work for tasks #40 and #41.
- **Deliverable:** Short cited report with sample limits, recurring themes, complaints, and concrete product recommendations.

## Focus Areas

| # | Area | Status | Sources |
|---|---|---|---|
| 1 | Habit tracking and routine builders | done | 7 |
| 2 | Goal planning and progress displays | done | 10 |
| 3 | CBT, journaling, and gambling recovery | done | 5 |

## Coverage Checklist

- [x] Habit tracking: sample reviews praise simplicity and customization; this is not population-wide frequency. [@habitkit-us-reviews] [@habitify-ua-reviews]
- [x] Reminders, flexible targets, and progress: sample contains requests about schedules, milestones, and correcting progress. [@productive-ua-reviews] [@goalmap-us-reviews] [@strides-ua-reviews]
- [x] Goal planning: sample praises linking goals and tasks, and breaking larger aims into steps; editing friction also appears. [@griply-ua-reviews] [@structured-us-reviews]
- [x] CBT/recovery: sample points to short check-ins, thought organization, and supportive resources; no efficacy claim is made. [@mindshift-us-reviews] [@clarity-us-reviews] [@evive-us-reviews]
- [x] Complaints: sample includes paywall friction, complexity, reminders, and data/history concerns; these are unverified reports about other apps. [@productive-ua-reviews] [@griply-us-reviews] [@gambling-calendar-us-reviews]
- [x] Ukrainian storefronts raise language/localization signals, but the sample is too small to infer broad preferences; currency choice comes from the owner. [@habitica-ua-reviews] [@structured-ua-reviews] [@goalmap-ua-reviews]
- [x] Review sentiment is separated from clinical evidence; no independent CBT evidence was obtained in this run.
- [x] Product recommendations for simple tiles, goal links, editable progress, and short recovery actions are in `research/app-review-ux.md`.

## Findings Log

_[@key] markers reference sources in research/sources.json; they become numbered citations in the final report._

### Habit tracking and routine builders

- Initial source collection complete: UA App Store feeds for Productive, Habitica, and Habitify; sampled listings and review counts are not treated as population statistics.
- Repeated sample theme: people praise clear, low-clutter trackers and meaningful customization; separate feeds also contain requests for flexible schedules and progress corrections. [@habitkit-us-reviews] [@habitify-ua-reviews] [@productive-ua-reviews] [@strides-ua-reviews]
- Game mechanics appear specifically in Habitica praise; do not generalize them as a requirement for Stride. [@habitica-ua-reviews]
- Complaints about subscription access, missing localization, and unreliable history occur in the sample; current app behavior is not independently verified. [@productive-ua-reviews] [@habitica-ua-reviews] [@habitify-ua-reviews]

### Goal planning and progress displays

- Initial source collection complete: Structured, Griply, GoalMap, Goals Wizard, Strides, and HabitKit review feeds across UA and US storefronts.
- Reviewers describe value in linking goals, projects, habits, and daily tasks, and in breaking long-term aims into steps. [@griply-ua-reviews] [@goalmap-us-reviews]
- Reviews praise clean, understandable plans; other entries ask for milestones and clearer progress displays or complain about repeated editing and visual clutter. [@habitkit-us-reviews] [@goalmap-us-reviews] [@structured-ua-reviews]
- Reports about complex editing, lost progress, or date behavior are individual app reports and need product-side verification. [@griply-us-reviews] [@structured-us-reviews] [@strides-ua-reviews]

### CBT, journaling, and gambling recovery

- Initial source collection complete: MindShift CBT, Clarity, Evive, RecoverMe, and Gambling Addiction Calendar listings and recent review feeds.
- Sampled reviews praise short check-ins, simple thought organization, progress views, and supportive community; some users ask for more practical or audio options, reminders, or clearer milestones. [@mindshift-us-reviews] [@clarity-us-reviews] [@evive-us-reviews] [@gambling-calendar-us-reviews]
- A review feed returned no RecoverMe entries, so it provides no sentiment evidence. Product listing claims are not independent evidence. [@recoverme-us-reviews]
- No independent clinical evidence was obtained in this run; product reviews and descriptions are not evidence of treatment effectiveness.

## Conflicts & Open Questions

- The integrated web-search callback returned HTTP 402. Apple App Store Search, Lookup, and Customer Reviews feeds were used as a fallback; their sample and storefront limits must be explicit.
- Habitica/Stride/Structured reviews contain mixed language and platform-specific localization comments; they do not prove what all Ukrainian users prefer.
- Goal links, filled grids, and milestone markers are praised or requested by individual reviewers; they are design hypotheses, not evidence of improved completion.
- Reports about lost progress, syncing, and date handling are unverified user reports, not confirmed defects in the reviewed apps.
- Gambling recovery and CBT claims in product descriptions are developer statements; no independent clinical or privacy audit was available.

## Gaps

- App Store review feeds are self-selected snapshots and may not expose older or representative Ukrainian samples.
- Google Play review content and dedicated skill-learning apps were not included; do not describe the findings as cross-platform or skill-app patterns.
- No independent clinical evidence was reviewed; efficacy and clinical suitability remain outside this report.
- The integrated search callback returned HTTP 402; Apple public feeds were the fallback.
