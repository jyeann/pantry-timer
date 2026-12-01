// Minimal DOM for unit tests of src/client modules (no dependency). Supports only what those modules use.

class FakeEvent {
  constructor(type, init = {}) {
    this.type = type;
    this.key = init.key;
    this.shiftKey = Boolean(init.shiftKey);
    this.defaultPrevented = false;
  }
  preventDefault() { this.defaultPrevented = true; }
}

class FakeElement {
  constructor(doc, tag) {
    this.ownerDocument = doc;
    this.tagName = tag.toUpperCase();
    this.attributes = new Map();
    this.children = [];
    this.parentNode = null;
    this.listeners = new Map();
    this.text = '';
    this.value = '';
    this.disabled = false;
    this.type = '';
  }
  get id() { return this.attributes.get('id') ?? ''; }
  set id(v) { this.attributes.set('id', v); }
  get className() { return this.attributes.get('class') ?? ''; }
  set className(v) { this.attributes.set('class', v); }
  get hidden() { return this.attributes.has('hidden'); }
  set hidden(v) { if (v) this.attributes.set('hidden', ''); else this.attributes.delete('hidden'); }
  get href() { return this.attributes.get('href') ?? ''; }
  set href(v) { this.attributes.set('href', v); }
  get textContent() { return this.text + this.children.map((c) => c.textContent).join(''); }
  set textContent(v) { this.children = []; this.text = String(v); }
  setAttribute(k, v) { this.attributes.set(k, String(v)); }
  getAttribute(k) { return this.attributes.has(k) ? this.attributes.get(k) : null; }
  removeAttribute(k) { this.attributes.delete(k); }
  hasAttribute(k) { return this.attributes.has(k); }
  append(...nodes) {
    for (const n of nodes) {
      if (typeof n === 'string') { const t = this.ownerDocument.createElement('#text'); t.text = n; t.parentNode = this; this.children.push(t); continue; }
      n.parentNode = this;
      this.children.push(n);
    }
  }
  remove() {
    if (!this.parentNode) return;
    this.parentNode.children = this.parentNode.children.filter((c) => c !== this);
    this.parentNode = null;
  }
  replaceChildren(...nodes) { this.children = []; this.text = ''; this.append(...nodes); }
  addEventListener(type, fn) {
    if (!this.listeners.has(type)) this.listeners.set(type, []);
    this.listeners.get(type).push(fn);
  }
  dispatch(type, init) {
    const e = new FakeEvent(type, init);
    for (const fn of this.listeners.get(type) ?? []) fn(e);
    return e;
  }
  click() { return this.dispatch('click'); }
  focus() { this.ownerDocument.activeElement = this; }
  *walk() {
    yield this;
    for (const c of this.children) yield* c.walk();
  }
}

/** @returns {Document-like} with body, createElement, getElementById, activeElement */
export function createDocument() {
  const doc = {
    activeElement: null,
    createElement: (tag) => new FakeElement(doc, tag),
    createTextNode: (text) => { const t = new FakeElement(doc, '#text'); t.text = text; return t; },
    getElementById(id) {
      for (const el of doc.body.walk()) if (el.id === id) return el;
      return null;
    },
  };
  doc.body = new FakeElement(doc, 'body');
  return doc;
}

/** Build `<tag id=...>` children under parent; attrs may include hidden, text, class. */
export function el(doc, parent, tag, attrs = {}) {
  const e = doc.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'text') e.textContent = v;
    else if (k === 'hidden') e.hidden = v;
    else if (k === 'type') { e.type = v; e.setAttribute('type', v); }
    else e.setAttribute(k, v);
  }
  parent.append(e);
  return e;
}
