// Вставить в javascript_tool на любом экране Stride (375 px). Возвращает:
// overflowX — элементы, вылезающие за ширину экрана (кроме горизонтальных лент);
// smallTargets — кнопки/ссылки/поля меньше 44×44;
// clipped — обрезанный текст; tabbar — перекрытие подписей вкладок кнопкой «+».
;(() => {
  const vw = document.documentElement.clientWidth
  const out = { vw, docScrollW: document.documentElement.scrollWidth, overflowX: [], smallTargets: [], clipped: [], tabbar: null }
  for (const el of document.querySelectorAll('body *')) {
    const r = el.getBoundingClientRect()
    if (r.width === 0 || r.height === 0) continue
    const cs = getComputedStyle(el)
    if (cs.visibility === 'hidden' || cs.opacity === '0') continue
    const name = `${el.tagName} ${(el.getAttribute('aria-label') || el.textContent || '').trim().slice(0, 30)}`
    if (r.right > vw + 1 && !el.closest('.no-scrollbar,[class*="overflow-x-auto"]')) out.overflowX.push(`${name} right=${Math.round(r.right)}`)
    // Допуск 0,5 px: под открытой шторкой фон уменьшается до 0.96 (backdropScale) — это не настоящая потеря зоны касания.
    if (el.matches('button,a,input,select,textarea,[role=button],[role=switch],[role=radio]') && (r.width < 43.5 || r.height < 43.5))
      out.smallTargets.push(`${name} ${Math.round(r.width)}x${Math.round(r.height)}`)
    if (el.children.length === 0 && el.scrollWidth > el.clientWidth + 1 && cs.overflow !== 'visible') out.clipped.push(name)
  }
  const nav = document.querySelector('nav')
  const plus = nav?.querySelector('button')
  if (plus) {
    const p = plus.getBoundingClientRect()
    out.tabbar = [...nav.querySelectorAll('a span')]
      .map((s) => ({ t: s.textContent, ...s.getBoundingClientRect().toJSON() }))
      .filter((s) => s.right > p.left && s.left < p.right)
      .map((s) => `«${s.t}» перекрыта кнопкой «+»`)
  }
  for (const k of ['overflowX', 'smallTargets', 'clipped']) out[k] = [...new Set(out[k])].slice(0, 25)
  return out
})()
