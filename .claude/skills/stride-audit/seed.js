// Тестовые данные для проверки интерфейса без прохождения онбординга (только dev-сервер, localhost:5173).
// Вставить в javascript_tool. Модули берутся из того же графа Vite, что и у приложения.
// ВНИМАНИЕ: пишет в IndexedDB текущего браузера. Очистка: indexedDB.deleteDatabase('stride'); localStorage.clear()
;(async () => {
  const { useHabitStore } = await import('/src/state/habits.ts')
  const { useProfileStore } = await import('/src/state/profile.ts')
  const { useSkillStore } = await import('/src/state/skills.ts')
  const { db } = await import('/src/db/schema.ts')
  const { addDays, today } = await import('/src/engine/dates.ts')
  const t = today()
  const cat = await db.catalog.limit(5).toArray()
  const hs = useHabitStore.getState()
  await hs.addFromCatalog(cat[0].id)
  const times = ['07:30', '13:00', '21:00']
  const colors = ['green', 'orange', 'purple']
  for (const [i, c] of cat.slice(1, 4).entries()) {
    await hs.addCustom({
      catalogId: c.id, title: c.title, mini: c.mini, full: c.full, progression: c.progression,
      days: [1, 2, 3, 4, 5, 6, 7], time: times[i], icon: c.icon, color: colors[i],
    })
  }
  // История за 20 дней, каждый 5-й день пропущен.
  const habits = await db.habits.toArray()
  for (const h of habits) {
    await db.habits.update(h.id, { createdAt: addDays(t, -20) })
    for (let d = 1; d <= 20; d++) {
      if (d % 5 !== 0) await db.checkins.put({ id: crypto.randomUUID(), habitId: h.id, date: addDays(t, -d), status: 'done' })
    }
  }
  const sid = await useSkillStore.getState().create({
    kind: 'skill', title: 'Гитара', goal: 'Сыграть три песни целиком без ошибок',
    startLevel: 1, minutesPerSession: 30, days: [1, 3, 5], stageWeeks: 3,
  })
  await useSkillStore.getState().addCard(sid, 'Аккорд Am', 'x02210')
  await useProfileStore.getState().update({ name: 'Аня', identity: 'Я человек, который читает', onboarded: true })
  location.href = '/today'
  return `seeded ${habits.length} habits + 1 skill`
})()
