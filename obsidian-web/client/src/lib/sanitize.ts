const BLOCKED_TAGS = new Set([
  'SCRIPT',
  'IFRAME',
  'OBJECT',
  'EMBED',
  'APPLET',
  'FORM',
  'BASE',
  'META',
  'LINK',
  'STYLE',
  'SVG',
  'MATH',
  'ANIMATE',
  'SET',
  'USE',
  'FOREIGNOBJECT',
  'NOSCRIPT',
  'TEMPLATE',
]);

const URL_ATTRS = new Set(['href', 'src', 'xlink:href', 'action', 'formaction', 'poster']);

function isSafeUrl(val: string): boolean {
  const trimmed = val.trim().replace(/[\u0000-\u001f\u007f\s]+/g, '').toLowerCase();
  if (!trimmed) return true;
  if (trimmed.startsWith('javascript:') || trimmed.startsWith('vbscript:')) return false;
  if (trimmed.startsWith('data:image/svg')) return false;
  if (trimmed.startsWith('data:') && !trimmed.startsWith('data:image/')) return false;
  return true;
}

export function sanitizeHtml(dirtyHtml: string): string {
  if (typeof DOMParser === 'undefined') return dirtyHtml;
  const parser = new DOMParser();
  const doc = parser.parseFromString(dirtyHtml, 'text/html');

  const walk = (node: Node) => {
    const children = Array.from(node.childNodes);
    for (const child of children) {
      if (child.nodeType === Node.ELEMENT_NODE) {
        const el = child as Element;
        if (BLOCKED_TAGS.has(el.tagName.toUpperCase())) {
          el.remove();
          continue;
        }
        for (const attr of Array.from(el.attributes)) {
          const name = attr.name.toLowerCase();
          if (name.startsWith('on')) {
            el.removeAttribute(attr.name);
            continue;
          }
          if (URL_ATTRS.has(name) && !isSafeUrl(attr.value)) {
            el.removeAttribute(attr.name);
          }
        }
        walk(el);
      }
    }
  };

  walk(doc.body);
  return doc.body.innerHTML;
}
