import { indentLess, indentMore, redo, undo } from '@codemirror/commands';
import { openSearchPanel } from '@codemirror/search';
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
export function toggleWrapInView(view: EditorView, before: string, after = ''): boolean {
  const { from, to } = view.state.selection.main;
  const selected = view.state.sliceDoc(from, to);

  // Unwrap if selection itself starts with `before` and ends with `after`
  if (after && selected.startsWith(before) && selected.endsWith(after) && selected.length >= before.length + after.length) {
    const inner = selected.slice(before.length, selected.length - after.length);
    view.dispatch({
      changes: { from, to, insert: inner },
      selection: { anchor: from, head: from + inner.length },
    });
    view.focus();
    return true;
  }

  // Unwrap if markers sit immediately around selection
  if (after && from >= before.length && to + after.length <= view.state.doc.length) {
    const surroundingBefore = view.state.sliceDoc(from - before.length, from);
    const surroundingAfter = view.state.sliceDoc(to, to + after.length);
    if (surroundingBefore === before && surroundingAfter === after) {
      view.dispatch({
        changes: [
          { from: from - before.length, to: from, insert: '' },
          { from: to, to: to + after.length, insert: '' },
        ],
        selection: { anchor: from - before.length, head: to - before.length },
      });
      view.focus();
      return true;
    }
  }

  view.dispatch({
    changes: { from, to, insert: `${before}${selected}${after}` },
    selection: { anchor: from + before.length, head: from + before.length + selected.length },
  });
  view.focus();
  return true;
}

export function wrap(before: string, after = ''): boolean {
  const view = activeView;
  if (!view) return false;
  return toggleWrapInView(view, before, after);
}

/**
 * Inserts or toggles a prefix at the start of the current line.
 */
export function insertLinePrefixInView(view: EditorView, prefix: string): boolean {
  const { from } = view.state.selection.main;
  const line = view.state.doc.lineAt(from);
  if (line.text.startsWith(prefix)) {
    view.dispatch({
      changes: { from: line.from, to: line.from + prefix.length, insert: '' },
      selection: { anchor: Math.max(line.from, from - prefix.length) },
    });
  } else {
    view.dispatch({
      changes: { from: line.from, to: line.from, insert: prefix },
      selection: { anchor: from + prefix.length },
    });
  }
  view.focus();
  return true;
}

export function insertAtLinePrefix(prefix: string): boolean {
  const view = activeView;
  if (!view) return false;
  return insertLinePrefixInView(view, prefix);
}

export function toggleTaskInView(view: EditorView): boolean {
  const { from } = view.state.selection.main;
  const line = view.state.doc.lineAt(from);
  const taskM = /^(\s*(?:[-*+]|\d+[.)])\s+\[)([ xX])(\]\s*.*)$/.exec(line.text);
  if (taskM) {
    const nextChar = taskM[2] === ' ' ? 'x' : ' ';
    const boxPos = line.from + taskM[1].length;
    view.dispatch({ changes: { from: boxPos, to: boxPos + 1, insert: nextChar } });
    return true;
  }
  const ulM = /^(\s*[-*+]\s+)(.*)$/.exec(line.text);
  if (ulM) {
    const insertPos = line.from + ulM[1].length;
    view.dispatch({
      changes: { from: insertPos, to: insertPos, insert: '[ ] ' },
      selection: { anchor: from + 4 },
    });
    return true;
  }
  const indent = /^(\s*)/.exec(line.text)?.[1] || '';
  const insertPos = line.from + indent.length;
  view.dispatch({
    changes: { from: insertPos, to: insertPos, insert: '- [ ] ' },
    selection: { anchor: from + 6 },
  });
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

export function openSearchInEditor(): boolean {
  const view = activeView;
  if (!view) return false;
  view.focus();
  return openSearchPanel(view);
}
