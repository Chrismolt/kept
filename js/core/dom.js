/**
 * A tiny rendering kit.
 *  - html`` builds markup and escapes every interpolated value unless it is raw().
 *  - patch() morphs the live DOM towards new markup, keeping existing elements alive,
 *    so CSS transitions run, focus stays put and nothing flickers.
 * Elements with data-key are matched by key; data-keep opts a subtree out of morphing.
 */
const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ESC[c]);

export class Safe {
  constructor(s) { this.s = s; }
  toString() { return this.s; }
}
export const raw = (s) => new Safe(String(s ?? ''));

function part(v) {
  if (v == null || v === false || v === true) return '';
  if (v instanceof Safe) return v.s;
  if (Array.isArray(v)) return v.map(part).join('');
  return esc(v);
}

/**
 * true / false render as nothing in content, so ${cond && html`…`} works, but as the
 * words "true" / "false" inside a quoted attribute value, so aria-pressed="${on}" works.
 * `tag` holds the template text since the last tag opened; an odd count of quotes in it
 * means the value sits inside an attribute.
 */
export function html(strings, ...values) {
  let out = strings[0];
  let tag = strings[0];
  for (let i = 0; i < values.length; i++) {
    const v = values[i];
    const lt = tag.lastIndexOf('<');
    const inTag = lt > tag.lastIndexOf('>');
    const inValue = inTag && tag.slice(lt).split('"').length % 2 === 0;
    out += (inValue && typeof v === 'boolean' ? String(v) : part(v)) + strings[i + 1];
    tag = (inTag ? tag.slice(lt) : '') + strings[i + 1];
  }
  return new Safe(out);
}

const keyOf = (n) => (n.nodeType === 1 ? n.getAttribute('data-key') : null);
const same = (a, b) => a.nodeType === b.nodeType && a.nodeName === b.nodeName && keyOf(a) === keyOf(b);

function syncAttrs(a, b) {
  const aa = a.attributes;
  for (let i = aa.length - 1; i >= 0; i--) {
    const name = aa[i].name;
    if (!b.hasAttribute(name)) a.removeAttribute(name);
  }
  for (const { name, value } of b.attributes) if (a.getAttribute(name) !== value) a.setAttribute(name, value);
}

function syncForm(a, b) {
  if (a.nodeName === 'INPUT') {
    if (a.type === 'checkbox' || a.type === 'radio') a.checked = b.hasAttribute('checked');
    else if (document.activeElement !== a) {
      const v = b.getAttribute('value') ?? '';
      if (a.value !== v) a.value = v;
    }
  } else if (a.nodeName === 'TEXTAREA') {
    if (document.activeElement !== a && a.value !== b.textContent) a.value = b.textContent;
  }
}

export function morph(a, b) {
  if (!same(a, b)) { a.replaceWith(b); return b; }
  if (a.nodeType === 3 || a.nodeType === 8) {
    if (a.nodeValue !== b.nodeValue) a.nodeValue = b.nodeValue;
    return a;
  }
  if (a.nodeType !== 1) return a;
  if (a.hasAttribute('data-keep') && b.hasAttribute('data-keep')) return a;
  syncAttrs(a, b);
  syncForm(a, b);
  if (a.nodeName !== 'TEXTAREA') morphChildren(a, b);
  if (a.nodeName === 'SELECT') {
    const chosen = b.querySelector('option[selected]');
    if (chosen && document.activeElement !== a) a.value = chosen.value;
  }
  return a;
}

export function morphChildren(parent, next) {
  const incoming = Array.from(next.childNodes);
  const keyed = new Map();
  for (let c = parent.firstChild; c; c = c.nextSibling) {
    const k = keyOf(c);
    if (k != null) keyed.set(k, c);
  }
  let cursor = parent.firstChild;
  for (const nb of incoming) {
    const k = keyOf(nb);
    let match = null;
    if (k != null) {
      match = keyed.get(k) || null;
      if (match) keyed.delete(k);
    } else if (cursor && keyOf(cursor) == null && cursor.nodeType === nb.nodeType && cursor.nodeName === nb.nodeName) {
      match = cursor;
    }
    if (match) {
      if (match === cursor) cursor = cursor.nextSibling;
      else parent.insertBefore(match, cursor);
      morph(match, nb);
    } else {
      parent.insertBefore(nb, cursor);
    }
  }
  while (cursor) {
    const n = cursor.nextSibling;
    parent.removeChild(cursor);
    cursor = n;
  }
}

/** Morph container's children towards markup. */
export function patch(container, markup) {
  const next = container.cloneNode(false);
  next.innerHTML = String(markup);
  morphChildren(container, next);
}

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
