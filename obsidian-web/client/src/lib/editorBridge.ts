import { indentLess, indentMore, redo, undo } from '@codemirror/commands';
import type { EditorView } from '@codemirror/view';

let activeView: EditorView | null = null;

export function setActiveEditorView(view: EditorView | null): void {
  activeView = view;
}

export function clearActiveEditorView(view: EditorView | null): void {
  if (activeView === view) {
    activeView = null;
  }
}

export function getActiveEditorView(): EditorView | null {
  return activeView;
}

/**
 * Wraps the current selection with before/after markers, matching MarkdownEditor's wrapSelection.
 */
export function wrap(before: string, after = ''): boolean {
  const view = activeView;
  if (!view) return false;
  const { from, to } = view.state.selection.main;
  const selected = view.state.sliceDoc(from, to);
  view.dispatch({
    changes: { from, to, insert: `${before}${selected}${after}` },
    selection: { anchor: from + before.length, head: from + before.length + selected.length },
  });
  view.focus();
  return true;
}

/**
 * Inserts a prefix at the start of the current line (or replaces selection if no line match).
 */
export function insertAtLinePrefix(prefix: string): boolean {
  const view = activeView;
  if (!view) return false;
  const { from } = view.state.selection.main;
  const line = view.state.doc.lineAt(from);
  view.dispatch({
    changes: { from: line.from, to: line.from, insert: prefix },
    selection: { anchor: from + prefix.length },
  });
  view.focus();
  return true;
}

export function runUndo(): boolean {
  const view = activeView;
  if (!view) return false;
  const ok = undo(view);
  view.focus();
  return ok;
}

export function runRedo(): boolean {
  const view = activeView;
  if (!view) return false;
  const ok = redo(view);
  view.focus();
  return ok;
}

export function runIndentMore(): boolean {
  const view = activeView;
  if (!view) return false;
  const ok = indentMore(view);
  view.focus();
  return ok;
}

export function runIndentLess(): boolean {
  const view = activeView;
  if (!view) return false;
  const ok = indentLess(view);
  view.focus();
  return ok;
}

export function insertTextAtCursor(text: string): boolean {
  const view = activeView;
  if (!view) return false;
  const { from, to } = view.state.selection.main;
  view.dispatch({
    changes: { from, to, insert: text },
    selection: { anchor: from + text.length },
  });
  view.focus();
  return true;
}

export function blur(): void {
  const view = activeView;
  if (view) {
    view.contentDOM.blur();
  }
  if (document.activeElement instanceof HTMLElement) {
    document.activeElement.blur();
  }
}
