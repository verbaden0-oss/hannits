export function requestPersonal(service, db, userId) {
  const grant = () => {
    if (!service?.isAvailable(userId))
      return null;
    const settings = db.getSettings(userId);
    return settings.enabled ? settings.notes_consent_at || null : null;
  };
  const started = grant();
  const current = () => grant() === started;
  let context = null;
  let knowledge = null;
  return {
    cacheKey: (key) => started ? `${key}:notes:${started}` : key,
    current,
    async load(query, options) {
      if (!started || !current())
        return;
      try {
        context = await service.forUser(userId, query, options);
      } catch {
        console.warn("[coach] personal source unavailable");
      }
    },
    omit() {
      context = null;
    },
    knowledge() {
      if (!started || !current())
        return null;
      knowledge ??= service.knowledge?.(userId) ?? null;
      return knowledge;
    },
    payload(input) {
      const { personal: ignored, sources: ignoredSources, ...data } = input;
      return context?.text && current() ? { ...data, personal: context.text } : data;
    },
    sourceFields() {
      if (!current())
        return {};
      const seen = new Set;
      const sources = [...context?.text ? context.sources ?? [] : [], ...knowledge?.sources() ?? []].flatMap((s) => {
        if (s?.kind === "note" && typeof s.vault === "string" && typeof s.path === "string")
          return [{ kind: "note", vault: s.vault, path: s.path }];
        if (s?.kind === "stride" && typeof s.table === "string" && typeof s.id === "string")
          return [{ kind: "stride", table: s.table, id: s.id }];
        return [];
      }).filter((s) => {
        const key = JSON.stringify(s);
        return !seen.has(key) && seen.add(key);
      });
      return sources.length ? { sources } : {};
    }
  };
}
