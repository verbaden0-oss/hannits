/** Shared focus handling for portalled dialogs and menus, including nested confirmations. */
const layers: HTMLElement[] = []
const inertOwners = new WeakMap<HTMLElement, { count: number; previous: boolean }>()
const focusableSelector = 'button:not(:disabled), a[href], input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])'

export function focusableElements(panel: HTMLElement): HTMLElement[] {
  return Array.from(panel.querySelectorAll<HTMLElement>(focusableSelector))
    .filter((element) => element.tabIndex >= 0 && !element.closest('[inert], [hidden]') && element.getClientRects().length > 0)
}

/**
 * Only the topmost overlay handles Escape/Tab. The exact prior inert state is
 * restored so closing a nested confirmation never unlocks the page underneath.
 */
export function containDialogFocus(panel: HTMLElement, close: () => void, restoreFocus?: HTMLElement | null): () => void {
  const previous = restoreFocus ?? (document.activeElement instanceof HTMLElement ? document.activeElement : null)
  const host = panel.parentElement
  const background = Array.from(document.body.children)
    .filter((element): element is HTMLElement => element instanceof HTMLElement && element !== host && !element.contains(panel))
  for (const element of background) {
    const owner = inertOwners.get(element) ?? { count: 0, previous: element.inert }
    owner.count++
    inertOwners.set(element, owner)
    element.inert = true
  }
  layers.push(panel)
  if (!panel.contains(document.activeElement)) panel.focus({ preventScroll: true })

  const onKey = (event: KeyboardEvent) => {
    if (layers.at(-1) !== panel) return
    if (event.key === 'Escape') {
      event.preventDefault()
      event.stopImmediatePropagation()
      close()
    } else if (event.key === 'Tab') {
      const elements = focusableElements(panel)
      const first = elements[0]
      const last = elements.at(-1)
      if (!first || !last) {
        event.preventDefault()
        panel.focus({ preventScroll: true })
      } else if (event.shiftKey && (document.activeElement === first || document.activeElement === panel || !panel.contains(document.activeElement))) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && (document.activeElement === last || !panel.contains(document.activeElement) || document.activeElement === panel)) {
        event.preventDefault()
        first.focus()
      }
    }
  }
  window.addEventListener('keydown', onKey, true)
  return () => {
    const wasTop = layers.at(-1) === panel
    const index = layers.indexOf(panel)
    if (index >= 0) layers.splice(index, 1)
    window.removeEventListener('keydown', onKey, true)
    for (const element of background) {
      const owner = inertOwners.get(element)
      if (!owner || --owner.count > 0) continue
      element.inert = owner.previous
      inertOwners.delete(element)
    }
    if (wasTop && previous?.isConnected && !previous.closest('[inert]')) previous.focus({ preventScroll: true })
  }
}
