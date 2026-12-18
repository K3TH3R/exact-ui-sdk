const noop = () => {};
const saved = Object.fromEntries(['document', 'window', 'getComputedStyle', 'MutationObserver', 'Element', 'HTMLElement', 'HTMLInputElement', 'HTMLTextAreaElement'].map((name) => [name, globalThis[name]]));

class StandElement {
  constructor(stand, tagName) {
    this.stand = stand;
    this.tagName = tagName;
    this.at = stand.made++;
    this.listeners = {};
    this.ownerDocument = stand.doc;
    this.isConnected = true;
    this.parentNode = null;
    this.parentElement = null;
  }
  addEventListener(type, listener) { (this.listeners[type] ??= []).push(listener); }
  removeEventListener(type, listener) { this.listeners[type] = (this.listeners[type] ?? []).filter((other) => other !== listener); }
  dispatch(type) { for (const listener of [...(this.listeners[type] ?? [])]) listener({ type, target: this }); }
  focus() {
    const was = this.stand.doc.activeElement;
    if (was === this) return;
    this.stand.doc.activeElement = this;
    was?.dispatch('blur');
    this.dispatch('focus');
  }
  compareDocumentPosition(other) { return other.at > this.at ? 4 : 2; }
  matches(selector) { return selector === 'a[href]' && this.tagName === 'A'; }
  closest() { return null; }
  getAttribute() { return null; }
  hasAttribute() { return false; }
  contains(other) { return other === this; }
}

class StandInput extends StandElement {
  constructor(stand, value) {
    super(stand, 'INPUT');
    this.value = value;
    this.type = 'text';
    this.selectionStart = value.length;
    this.selectionEnd = value.length;
  }
  setSelectionRange(start, end) { this.selectionStart = start; this.selectionEnd = end; }
}

let current = null;
globalThis.document = { get activeElement() { return current?.doc.activeElement ?? null; }, body: null, addEventListener: noop, removeEventListener: noop };
globalThis.window = { addEventListener: noop, removeEventListener: noop };
globalThis.getComputedStyle = (el) => ({ direction: el.stand?.rtl ? 'rtl' : 'ltr' });
globalThis.MutationObserver = class { observe() {} disconnect() {} takeRecords() { return []; } };
globalThis.Element = StandElement;
globalThis.HTMLElement = StandElement;
globalThis.HTMLInputElement = StandInput;
globalThis.HTMLTextAreaElement = class extends StandInput {};

class Stand {
  constructor(rtl = false) {
    this.rtl = rtl;
    this.made = 0;
    this.doc = { activeElement: null, body: null, addEventListener: noop, removeEventListener: noop };
    current = this;
    this.outside = this.element('BUTTON');
  }
  element(tagName) { return new StandElement(this, tagName); }
  input(value) { return new StandInput(this, value); }
  key(key, mods = '') {
    return { type: 'keydown', key, shiftKey: mods.includes('S'), altKey: mods.includes('A'), ctrlKey: mods.includes('C'), metaKey: mods.includes('M'), repeat: false, defaultPrevented: false, target: this.doc.activeElement, preventDefault() { this.defaultPrevented = true; } };
  }
}

const page = {
  flush: async () => {
    for (let k = 0; k < 6; k += 1) await new Promise((resolve) => queueMicrotask(resolve));
    await new Promise((resolve) => setTimeout(resolve, 0));
    for (let k = 0; k < 6; k += 1) await new Promise((resolve) => queueMicrotask(resolve));
  },
  restore: () => { for (const [name, value] of Object.entries(saved)) globalThis[name] = value; },
};

export { page, Stand };
