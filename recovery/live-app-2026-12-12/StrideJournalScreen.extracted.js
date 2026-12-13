function StrideJournalScreen() {
  const jx = (t, p, ...c) => (0, K.jsx)(t, c.length === 0 ? p || {} : { ...p || {}, children: c.length === 1 ? c[0] : c });
  const jMotion = E(), jNav = u(), jToken = $((e) => e.session?.token ?? null), jToast = st((e) => e.toast), jGoals = ka((e) => e.goals), jTasks = J((e) => e.tasks);
  const [jEntries, jSetEntries] = (0, G.useState)(() => {
    try {
      let r = localStorage.getItem(`stride:journal-cache`);
      return r ? JSON.parse(r) : [];
    } catch {
      return [];
    }
  });
  const [jLoading, jSetLoading] = (0, G.useState)(true);
  const [jOpen, jSetOpen] = (0, G.useState)(false);
  const [jEditId, jSetEditId] = (0, G.useState)(null);
  const [jDate, jSetDate] = (0, G.useState)(() => V());
  const [jTime, jSetTime] = (0, G.useState)(() => Nt());
  const [jTitle, jSetTitle] = (0, G.useState)(``);
  const [jBody, jSetBody] = (0, G.useState)(``);
  const [jMood, jSetMood] = (0, G.useState)(null);
  const [jEnergy, jSetEnergy] = (0, G.useState)(null);
  const [jStress, jSetStress] = (0, G.useState)(null);
  const [jTags, jSetTags] = (0, G.useState)([]);
  const [jTagDraft, jSetTagDraft] = (0, G.useState)(``);
  const [jSaving, jSetSaving] = (0, G.useState)(false);
  const [jSearch, jSetSearch] = (0, G.useState)(``);
  const [jSearchOpen, jSetSearchOpen] = (0, G.useState)(false);
  const [jFilter, jSetFilter] = (0, G.useState)(`all`);
  const [jDelete, jSetDelete] = (0, G.useState)(null);
  const [jExpanded, jSetExpanded] = (0, G.useState)(null);
  const [jMoreOpen, jSetMoreOpen] = (0, G.useState)(false);
  const [jTemplate, jSetTemplate] = (0, G.useState)(null);
  const jFaces = [`\uD83D\uDE23`, `\uD83D\uDE15`, `\uD83D\uDE10`, `\uD83D\uDE42`, `\uD83D\uDE04`];
  const jMoodWords = [`Тяжело`, `Так себе`, `Норм`, `Хорошо`, `Отлично`];
  const jPresetTags = [`мысли`, `работа`, `отношения`, `опора`, `идеи`, `итоги дня`, `триггер`, `благодарность`];
  const jTemplates = [{ key: `thought`, title: `Мысль`, meta: `Записать, что в голове`, icon: `brain`, color: `purple`, tag: `мысли`, prefill: ``, hint: `Что крутится в голове? Запиши как есть, без оценок.` }, { key: `day`, title: `Итоги дня`, meta: `3 коротких вопроса`, icon: `sunset`, color: `orange`, tag: `итоги дня`, prefill: `Что получилось: 
Что было трудно: 
Завтра сделаю иначе: `, hint: `Пара строк о сегодняшнем дне` }, { key: `thanks`, title: `Благодарность`, meta: `3 хороших момента`, icon: `heart`, color: `red`, tag: `благодарность`, prefill: `Я благодарен за:
1. 
2. 
3. `, hint: `За что сегодня спасибо?` }, { key: `trigger`, title: `Триггер`, meta: `Разобрать тягу или срыв`, icon: `zap`, color: `yellow`, tag: `триггер`, prefill: `Ситуация: 
Что почувствовал: 
Что сделал: 
Что помогло: `, hint: `Что произошло и как ты справился?` }];
  const jCache = (e) => {
    try {
      localStorage.setItem(`stride:journal-cache`, JSON.stringify(e.slice(0, 50)));
    } catch {}
  };
  const jLoad = (0, G.useCallback)(async () => {
    if (!jToken) {
      jSetLoading(false);
      return;
    }
    try {
      let e = await fo(jToken, `journal`), t = Array.isArray(e?.entries) ? e.entries : [];
      jSetEntries(t), jCache(t);
    } catch {} finally {
      jSetLoading(false);
    }
  }, [jToken]);
  (0, G.useEffect)(() => {
    jLoad();
  }, [jLoad]);
  const jReset = () => {
    jSetEditId(null), jSetDate(V()), jSetTime(Nt()), jSetTitle(``), jSetBody(``), jSetMood(null), jSetEnergy(null), jSetStress(null), jSetTags([]), jSetTagDraft(``), jSetMoreOpen(false), jSetTemplate(null);
  };
  const jStart = (opts = {}) => {
    jReset();
    if (opts.template) {
      jSetTemplate(opts.template.key), jSetBody(opts.template.prefill), jSetTags([opts.template.tag]);
    }
    opts.mood && jSetMood(opts.mood);
    jSetOpen(true);
  };
  const jEdit = (e) => {
    jReset(), jSetEditId(e.id), jSetDate(e.date || V()), jSetTime(e.time || Nt()), jSetTitle(e.title ?? ``), jSetBody(e.body ?? ``), jSetMood(e.mood ?? null), jSetEnergy(e.energy ?? null), jSetStress(e.stress ?? null), jSetTags(Array.isArray(e.tags) ? e.tags : []), jSetMoreOpen(!!(e.energy || e.stress || (e.tags ?? []).length)), jSetOpen(true);
  };
  const jToggleTag = (e) => {
    jSetTags((t) => t.includes(e) ? t.filter((t) => t !== e) : t.length < 10 ? [...t, e] : t);
  };
  const jAddTag = () => {
    let e = jTagDraft.replace(/[#,\r\n]/g, ` `).trim();
    e && (jSetTags((t) => t.includes(e) || t.length >= 10 ? t : [...t, e]), jSetTagDraft(``));
  };
  const jSave = async () => {
    let e = jBody.trim();
    if (!e || jSaving)
      return;
    if (!jToken) {
      jToast(`Нужен вход в аккаунт`);
      return;
    }
    jSetSaving(true);
    try {
      let today = V(), goals = jGoals.filter((e) => e.status === `active`).map((e) => e.title).slice(0, 6), open = jTasks.filter((e) => e.status === `open` && e.date === today).length, done = jTasks.filter((e) => e.status === `done` && (e.completedAt?.slice(0, 10) === today || e.date === today)).length, draft = jTagDraft.replace(/[#,\r\n]/g, ` `).trim(), tags = draft && !jTags.includes(draft) && jTags.length < 10 ? [...jTags, draft] : jTags, res = await fo(jToken, `journal`, `POST`, { ...jEditId ? { id: jEditId } : {}, date: jDate, time: jTime, title: jTitle.trim(), body: e, mood: jMood, energy: jEnergy, stress: jStress, tags, context: { activeGoals: goals, openTasksToday: open, doneToday: done } });
      if (res?.entry) {
        jSetEntries((t) => {
          let n = [res.entry, ...t.filter((e) => e.id !== res.entry.id)];
          jCache(n);
          return n;
        }), jSetOpen(false), jReset(), jToast(res.synced ? `Запись сохранена` : `Сохранено, синхронизация с Obsidian позже`);
      } else
        jToast(`Не удалось сохранить`);
    } catch {
      jToast(N.common.saveError);
    } finally {
      jSetSaving(false);
    }
  };
  const jRemove = async (e) => {
    if (!jToken || !e)
      return;
    try {
      await fo(jToken, `journal?id=${encodeURIComponent(e.id)}`, `DELETE`), jSetEntries((t) => {
        let n = t.filter((t) => t.id !== e.id);
        jCache(n);
        return n;
      }), jToast(`Запись удалена`);
    } catch {
      jToast(N.common.saveError);
    }
  };
  const jDiscuss = (e) => {
    let p = e.title ? `Разберём мою запись из дневника «${e.title}» (${e.date}):
${e.body.slice(0, 900)}` : `Разберём мою запись из дневника от ${e.date}:
${e.body.slice(0, 900)}`;
    jNav(`/chat`, { state: { prompt: p } });
  };
  const jToday = V(), jYesterday = U(jToday, -1);
  const jDayLabel = (d) => d === jToday ? `Сегодня` : d === jYesterday ? `Вчера` : P(d, Number(jToday.slice(0, 4)));
  const jAllTags = (0, G.useMemo)(() => {
    let e = new Map;
    for (let t of jEntries)
      for (let n of t.tags ?? [])
        e.set(n, (e.get(n) ?? 0) + 1);
    return [...e.entries()].sort((a, b) => b[1] - a[1]).map((e) => e[0]);
  }, [jEntries]);
  const jFiltered = (0, G.useMemo)(() => {
    let q = jSearch.trim().toLowerCase();
    return jEntries.filter((t) => {
      if (jFilter !== `all` && !(t.tags ?? []).includes(jFilter))
        return false;
      if (!q)
        return true;
      return `${t.title ?? ``} ${t.body ?? ``} ${(t.tags ?? []).join(` `)}`.toLowerCase().includes(q);
    });
  }, [jEntries, jSearch, jFilter]);
  const jGroups = (0, G.useMemo)(() => {
    let g = [], m = new Map;
    for (let e of [...jFiltered].sort((a, b) => `${b.date} ${b.time ?? ``}`.localeCompare(`${a.date} ${a.time ?? ``}`))) {
      let k = e.date || jToday;
      m.has(k) || (m.set(k, []), g.push(k)), m.get(k).push(e);
    }
    return g.map((k) => ({ date: k, items: m.get(k) }));
  }, [jFiltered, jToday]);
  const jStreak = (0, G.useMemo)(() => {
    let days = new Set(jEntries.map((e) => e.date)), d = days.has(jToday) ? jToday : jYesterday, n = 0;
    for (;days.has(d) && n < 400; )
      n++, d = U(d, -1);
    return n;
  }, [jEntries, jToday, jYesterday]);
  const jTrend = (0, G.useMemo)(() => {
    let out = [];
    for (let i = 13;i >= 0; i--) {
      let d = U(jToday, -i), xs = jEntries.filter((e) => e.date === d && e.mood), avg = xs.length ? xs.reduce((s, e) => s + e.mood, 0) / xs.length : null;
      out.push({ date: d, avg });
    }
    return out;
  }, [jEntries, jToday]);
  const jAvg = (key) => {
    let xs = jEntries.filter((e) => e.date >= U(jToday, -13) && e[key]);
    return xs.length ? (xs.reduce((s, e) => s + e[key], 0) / xs.length).toFixed(1).replace(`.`, `,`) : null;
  };
  const jSearching = jSearchOpen || jFilter !== `all`;
  const jHasTrend = jTrend.some((e) => e.avg !== null);
  const jHour = new Date().getHours(), jGreeting = jHour < 5 ? `Доброй ночи` : jHour < 12 ? `Доброе утро` : jHour < 18 ? `Добрый день` : `Добрый вечер`;
  const jSubtitle = jEntries.length === 0 ? `Мысли, итоги дня и разборы` : `${jEntries.length} ${jEntries.length % 10 === 1 && jEntries.length % 100 !== 11 ? `запись` : jEntries.length % 10 >= 2 && jEntries.length % 10 <= 4 && (jEntries.length % 100 < 10 || jEntries.length % 100 >= 20) ? `записи` : `записей`}${jStreak > 1 ? ` · ${jStreak} дн. подряд` : ``}`;
  const jScale = (label, value, set, cls) => jx(`div`, { className: `flex items-center justify-between gap-2` }, jx(`span`, { className: `text-caption font-medium text-label-secondary` }, label), jx(`div`, { className: `flex items-center gap-1` }, ...[1, 2, 3, 4, 5].map((n) => jx(`button`, { key: n, type: `button`, onClick: () => {
    B(), set(value === n ? null : n);
  }, "aria-pressed": value === n, className: [`size-4 rounded-full text-caption font-semibold tabular-nums transition-colors`, value === n ? `${cls} text-on-accent` : `bg-fill text-label-secondary`].join(` `) }, n))));
  const jMoodPicker = (value, onPick, big) => jx(`div`, { className: `flex items-center justify-between gap-1` }, ...jFaces.map((f, i) => jx(r.button, { key: i, type: `button`, whileTap: jMotion.press.whileTap, transition: jMotion.spring, onClick: () => {
    B(), onPick(i + 1);
  }, "aria-label": jMoodWords[i], "aria-pressed": value === i + 1, className: [`flex min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-button px-0.5 py-1 transition-colors`, value === i + 1 ? `bg-accent/15 ring-2 ring-accent` : `bg-fill/70`].join(` `) }, jx(`span`, { className: `leading-none`, style: { fontSize: big ? `26px` : `22px` } }, f), big && jx(`span`, { className: `w-full truncate text-center font-medium text-label-secondary`, style: { fontSize: `10px` } }, jMoodWords[i]))));
  const jIconBtn = (icon, label, onClick, tone) => jx(r.button, { type: `button`, whileTap: jMotion.pressIcon.whileTap, transition: jMotion.spring, onClick: () => {
    B(), onClick();
  }, "aria-label": label, className: `flex size-4.5 shrink-0 items-center justify-center rounded-full bg-fill/70 ${tone ?? `text-label-secondary`}` }, jx(A, { icon, size: 16 }));
  const jCard = (e) => {
    let open = jExpanded === e.id, long = (e.body ?? ``).length > 180, heading = e.title || (e.body ?? ``).split(`
`)[0].slice(0, 80), rest = e.title ? e.body : (e.body ?? ``).split(`
`).slice(1).join(`
`).trim();
    return jx(O, { key: e.id, padding: 2, className: `flex flex-col gap-1.5` }, jx(`div`, { className: `flex items-start gap-1.5` }, e.mood ? jx(`span`, { className: `flex size-[var(--stride-list-icon)] shrink-0 items-center justify-center rounded-full bg-accent/12 leading-none`, style: { fontSize: `22px` }, "aria-label": jMoodWords[e.mood - 1] }, jFaces[e.mood - 1]) : jx(`span`, { className: `flex size-[var(--stride-list-icon)] shrink-0 items-center justify-center rounded-full bg-accent/12 text-accent` }, jx(A, { icon: We, size: 18 })), jx(`div`, { className: `flex min-w-0 flex-1 flex-col` }, jx(`span`, { className: `text-caption tabular-nums text-label-secondary` }, `${e.time ?? ``}${e.syncedAt ? `` : ` · не в Obsidian`}`), jx(`h3`, { className: `text-body font-semibold leading-snug text-label` }, heading))), rest && jx(`p`, { className: `whitespace-pre-wrap text-body leading-relaxed text-label ${!open && long ? `line-clamp-3` : ``}` }, rest), long && jx(`button`, { type: `button`, onClick: () => jSetExpanded(open ? null : e.id), className: `self-start text-caption font-semibold text-accent` }, open ? `Свернуть` : `Читать полностью`), (e.energy || e.stress || (e.tags?.length ?? 0) > 0) && jx(`div`, { className: `flex flex-wrap gap-1` }, e.energy && jx(`span`, { className: `rounded-full bg-ring-green/15 px-1 py-0.5 text-caption font-medium text-ring-green-label` }, `Энергия ${e.energy}/5`), e.stress && jx(`span`, { className: `rounded-full bg-warning/15 px-1 py-0.5 text-caption font-medium text-warning` }, `Стресс ${e.stress}/5`), ...(e.tags ?? []).map((t) => jx(`button`, { key: t, type: `button`, onClick: () => {
      B(), jSetFilter(t);
    }, className: `rounded-full bg-fill px-1 py-0.5 text-caption text-label-secondary` }, `#${t}`))), jx(`div`, { className: `flex items-center gap-1 pt-0.5` }, jx(r.button, { type: `button`, whileTap: jMotion.press.whileTap, transition: jMotion.spring, onClick: () => {
      B(), jDiscuss(e);
    }, className: `inline-flex min-w-0 flex-1 items-center justify-center gap-0.5 rounded-full bg-accent/12 px-1.5 py-1 text-caption font-semibold text-accent` }, jx(A, { icon: xe, size: 14 }), `Обсудить с наставником`), jIconBtn(Ae, `Редактировать`, () => jEdit(e)), jIconBtn(ee, `Удалить`, () => jSetDelete(e), `text-danger`)));
  };
  const jComposer = jx(z, { open: jOpen, onClose: () => {
    jSetOpen(false);
  }, label: jEditId ? `Редактировать запись` : `Новая запись`, footer: jx(`div`, { className: `px-2 pb-2` }, jx(j, { onClick: jSave, disabled: !jBody.trim() || jSaving, className: `w-full` }, jx(A, { icon: re, size: 17 }), jSaving ? `Сохраняю…` : jEditId ? `Сохранить изменения` : `Сохранить запись`)) }, jx(`div`, { className: `flex flex-col gap-2 px-2 pb-2` }, jx(`h2`, { className: `text-title font-bold` }, jEditId ? `Редактировать запись` : jTemplates.find((t) => t.key === jTemplate)?.title ?? `Новая запись`), !jEditId && jx(`div`, { className: `agenda-filter-scroll -mx-0.5 flex gap-1 overflow-x-auto px-0.5 pb-0.5` }, ...jTemplates.map((t) => jx(se, { key: t.key, selected: jTemplate === t.key, onClick: () => {
    let wasPrefill = jTemplates.some((tp) => tp.prefill && tp.prefill === jBody);
    jSetTemplate(jTemplate === t.key ? null : t.key);
    (!jBody.trim() || wasPrefill) && jSetBody(jTemplate === t.key ? `` : t.prefill);
    jSetTags((cur) => jTemplate === t.key ? cur.filter((tg) => tg !== t.tag) : cur.includes(t.tag) ? cur : [...cur.filter((tg) => !jTemplates.some((tp) => tp.tag === tg)), t.tag]);
  }, className: `text-caption font-semibold` }, t.title))), jx(`div`, { className: `flex flex-col gap-1` }, jx(`span`, { className: `text-caption font-semibold text-label-secondary` }, `Как ты сейчас?`), jMoodPicker(jMood, (n) => jSetMood(jMood === n ? null : n), false)), jx(`input`, { type: `text`, value: jTitle, onChange: (e) => jSetTitle(e.target.value), placeholder: `Заголовок (необязательно)`, maxLength: 120, className: `w-full rounded-button bg-fill px-1.5 text-body font-semibold text-label outline-none`, style: { minHeight: `44px`, fontSize: `16px` } }), jx(`textarea`, { value: jBody, onChange: (e) => jSetBody(e.target.value), placeholder: jTemplates.find((t) => t.key === jTemplate)?.hint ?? `О чём сейчас думаешь? Что произошло, что заметил?`, rows: 7, autoFocus: true, style: { fontSize: `16px` }, className: `w-full resize-y rounded-card bg-fill p-1.5 leading-relaxed text-label outline-none` }), jx(`button`, { type: `button`, onClick: () => jSetMoreOpen(!jMoreOpen), className: `flex items-center justify-between rounded-button bg-fill/60 px-1.5 py-1 text-caption font-semibold text-label-secondary` }, jx(`span`, null, `Энергия, стресс, теги и дата`), jx(A, { icon: jMoreOpen ? ln : sn, size: 16 })), jMoreOpen && jx(`div`, { className: `flex flex-col gap-2` }, jx(`div`, { className: `flex flex-col gap-1 rounded-card bg-fill/50 p-1.5` }, jScale(`Энергия`, jEnergy, jSetEnergy, `bg-ring-green`), jScale(`Стресс`, jStress, jSetStress, `bg-warning`)), jx(`div`, { className: `flex flex-wrap gap-1` }, ...[...new Set([...jPresetTags, ...jTags])].map((t) => jx(`button`, { key: t, type: `button`, onClick: () => {
    B(), jToggleTag(t);
  }, className: [`rounded-full px-1 py-0.5 text-caption font-medium transition-colors`, jTags.includes(t) ? `bg-accent text-on-accent` : `bg-fill text-label-secondary`].join(` `) }, `#${t}`))), jx(`div`, { className: `flex gap-1.5` }, jx(`input`, { type: `text`, value: jTagDraft, onChange: (e) => jSetTagDraft(e.target.value), onKeyDown: (e) => {
    e.key === `Enter` && (e.preventDefault(), jAddTag());
  }, placeholder: `Свой тег…`, maxLength: 32, className: `min-w-0 flex-1 rounded-button bg-fill px-1.5 text-label outline-none`, style: { minHeight: `40px`, fontSize: `16px` } }), jTagDraft.trim() && jx(j, { variant: `secondary`, onClick: jAddTag, className: `px-1.5 text-caption` }, `Добавить`)), jx(`div`, { className: `grid grid-cols-2 gap-1.5` }, jx(`input`, { type: `date`, value: jDate, onChange: (e) => jSetDate(e.target.value || V()), className: `rounded-button bg-fill px-1 font-medium text-label outline-none`, style: { minHeight: `40px`, fontSize: `16px` } }), jx(`input`, { type: `time`, value: jTime, onChange: (e) => jSetTime(e.target.value || Nt()), className: `rounded-button bg-fill px-1 font-medium text-label outline-none`, style: { minHeight: `40px`, fontSize: `16px` } })))));
  return (0, K.jsxs)(Se, { title: `Дневник`, subtitle: jSubtitle, tabbed: true, leading: (0, K.jsx)(Bp, {}), trailing: (0, K.jsxs)(`div`, { className: `flex items-center`, children: [jEntries.length > 0 && jx(r.button, { type: `button`, whileTap: jMotion.pressIcon.whileTap, transition: jMotion.spring, onClick: () => {
    B(), jSetSearchOpen(!jSearchOpen), jSearchOpen && jSetSearch(``);
  }, "aria-label": `Поиск`, className: `touch flex size-[var(--stride-touch)] items-center justify-center text-accent` }, jx(A, { icon: jSearchOpen ? rt : lr, size: 20 })), (0, K.jsx)(Ip, {}), (0, K.jsx)(uh, { label: `Новая запись`, onClick: () => jStart() })] }), children: [(jSearchOpen || jFilter !== `all`) && jx(`div`, { key: `filters`, className: `flex flex-col gap-1` }, jSearchOpen && jx(`input`, { type: `search`, value: jSearch, autoFocus: true, onChange: (e) => jSetSearch(e.target.value), placeholder: `Поиск по записям и тегам…`, style: { fontSize: `16px` }, className: `w-full rounded-button surface px-1.5 text-label outline-none`, style: { minHeight: `44px` } })), !jSearching && jx(O, { key: `hero`, padding: 2, className: `flex flex-col gap-1.5` }, jx(`div`, { className: `flex items-baseline justify-between gap-1` }, jx(`span`, { className: `text-body font-semibold` }, `${jGreeting}! Как ты?`), jStreak > 0 && jx(`span`, { className: `inline-flex items-center gap-0.5 text-caption font-semibold text-warning` }, jx(A, { icon: ye, size: 14 }), `${jStreak} дн.`)), jMoodPicker(null, (n) => jStart({ mood: n }), true)), !jSearching && jx(`div`, { key: `tpl`, className: `grid grid-cols-2 gap-1` }, ...jTemplates.map((t) => jx(y, { key: t.key, size: `compact`, flipped: false, color: Re(t.color), label: t.title, leading: jx(ke, { name: t.icon, color: t.color, size: 36 }), title: t.title, meta: jx(`span`, { className: `truncate` }, t.meta), onPress: () => {
    B(), jStart({ template: t });
  } }))), !jSearching && jHasTrend && jx(O, { key: `trend`, padding: 2, className: `flex flex-col gap-1.5` }, jx(`div`, { className: `flex items-baseline justify-between gap-1` }, jx(`span`, { className: `shrink-0 text-caption font-semibold uppercase text-label-secondary` }, `2 недели`), jx(`span`, { className: `truncate text-caption tabular-nums text-label-secondary` }, [jAvg(`mood`) && `настр. ${jAvg(`mood`)}`, jAvg(`energy`) && `энерг. ${jAvg(`energy`)}`, jAvg(`stress`) && `стресс ${jAvg(`stress`)}`].filter(Boolean).join(` · `))), jx(`div`, { className: `flex h-8`, style: { alignItems: `flex-end`, gap: `3px` } }, ...jTrend.map((d) => jx(`div`, { key: d.date, className: `flex flex-1 flex-col items-center justify-end gap-0.5`, title: `${jDayLabel(d.date)}${d.avg ? `: ${d.avg.toFixed(1)}` : ``}` }, d.avg ? jx(`div`, { className: `w-full rounded-full ${d.avg >= 4 ? `bg-ring-green` : d.avg >= 3 ? `bg-accent` : `bg-warning`}`, style: { height: `${Math.round(d.avg / 5 * 52) + 8}px` } }) : jx(`div`, { className: `size-1 rounded-full bg-fill` })))), jx(`div`, { className: `flex justify-between tabular-nums text-label-secondary`, style: { fontSize: `11px` } }, jx(`span`, null, jDayLabel(jTrend[0].date)), jx(`span`, null, `Сегодня`))), jAllTags.length > 0 && jx(`div`, { key: `tags`, className: `agenda-filter-scroll -mr-2 flex gap-1 overflow-x-auto pr-2` }, jx(se, { selected: jFilter === `all`, onClick: () => jSetFilter(`all`), className: `text-caption font-semibold` }, `Все`), ...jAllTags.map((t) => jx(se, { key: t, selected: jFilter === t, onClick: () => jSetFilter(jFilter === t ? `all` : t), className: `text-caption font-semibold` }, `#${t}`))), jLoading && jEntries.length === 0 ? jx(O, { key: `loading`, padding: 2, className: `text-center text-body text-label-secondary` }, `Загружаю записи…`) : jEntries.length === 0 ? jx(O, { key: `empty`, padding: 3, className: `flex flex-col items-center gap-1.5 text-center` }, jx(ke, { name: `notebook-pen`, color: `blue`, size: 48 }), jx(`strong`, { className: `text-body` }, `Здесь будут твои записи`), jx(`p`, { className: `text-caption text-label-secondary` }, `Пиши как есть: мысли, итоги дня, что помогло. Наставник сможет разобрать любую запись вместе с тобой.`), jx(j, { onClick: () => jStart(), className: `mt-0.5` }, jx(A, { icon: tr, size: 17 }), `Написать первую запись`)) : jGroups.length === 0 ? jx(O, { key: `nothing`, padding: 2, className: `text-center text-body text-label-secondary` }, `Ничего не нашлось`) : jx(`div`, { key: `feed`, className: `flex flex-col gap-2` }, ...jGroups.map((g) => jx(`section`, { key: g.date, className: `flex flex-col gap-1` }, jx(`span`, { className: `px-1 text-caption font-semibold uppercase text-label-secondary` }, jDayLabel(g.date)), ...g.items.map(jCard)))), jComposer, (0, K.jsx)($e, { open: jDelete !== null, title: `Удалить запись?`, message: `Запись удалится из дневника и из Obsidian.`, confirmLabel: `Удалить`, danger: true, onClose: () => jSetDelete(null), onConfirm: () => jRemove(jDelete) })] });
}

export { StrideJournalScreen };
