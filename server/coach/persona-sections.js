export const SECTIONS = Object.freeze([
  "values",
  "helps",
  "triggers",
  "strengths",
  "direction",
  "relationships",
  "selfImage",
  "approach"
]);

export const SECTION_LABEL_RU = Object.freeze({
  values: "Что для меня важно",
  helps: "Что мне помогает",
  triggers: "Что меня выбивает",
  strengths: "Мои сильные стороны",
  direction: "Куда я иду",
  relationships: "Люди и отношения",
  selfImage: "Я и мои паттерны",
  approach: "Как со мной работать"
});

const LEGACY = Object.freeze({
  beliefs: "selfImage",
  patterns: "selfImage",
  goals: "direction",
  roles: "relationships",
  preferences: "approach",
  like: "approach",
  dislike: "approach",
  character: "selfImage",
  distortion: "selfImage",
  pattern: "selfImage",
  contradiction: "selfImage",
  tactic: "helps",
  schedule: "selfImage",
  preference: "approach",
  trigger: "triggers",
  strength: "strengths",
  goal: "direction"
});

export function sectionFor(legacy) {
  if (typeof legacy !== "string")
    return null;
  if (SECTIONS.includes(legacy))
    return legacy;
  return LEGACY[legacy] ?? null;
}
