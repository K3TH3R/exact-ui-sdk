// Opt-in Web motion & composable gesture runtime for `exact-static-web` (`LLP 1241` D4, `LLP 1215.001`–`1215.004`).
// Loaded dynamically only on documents that declare `gesture="..."`, gesture events, or reorder handles (`0 B` otherwise).

const PROPS = ['translate', 'scale', 'rotate', 'opacity', 'height'];
const GP_KINDS = ['began', 'changed', 'ended', 'cancelled'];
const GP_HAPTICS = ['selection', 'impact-light', 'impact-medium', 'commit'];
const GP_PHASES = ['pointerdown', 'pointermove', 'pointerup', 'pointercancel', 'lostpointercapture'];
const GP_SAMPLES = GP_PHASES.slice(1);



function touchActionCss(mask) {
  const m = mask & 0x3f;
  if (m === 0x3f) return 'auto';
  if (m === 0x1f) return 'manipulation';
  const horizontal = ['', 'pan-left', 'pan-right', 'pan-x'][m & 3];
  const vertical = ['', 'pan-up', 'pan-down', 'pan-y'][(m >> 2) & 3];
  return [horizontal, vertical, m & 0x10 && 'pinch-zoom'].filter(Boolean).join(' ') || 'none';
}

function defaultInertAncestor(el) {
  return !!(el.closest && el.closest('[inert]'));
}

function transformValues({style}) {
  return [style?.translate || '0px 0px', parseFloat(style?.scale) || 1, parseFloat(style?.rotate) || 0,
    parseFloat(style?.opacity) || 1, style?.transition || null, null];
}

function translationAxis(px, percent) {
  if (!percent) return `${px}px`;
  if (!px) return `${percent}%`;
  return `calc(${px}px ${percent < 0 ? '-' : '+'} ${Math.abs(percent)}%)`;
}

function defaultController(views) {
  const active = new Map();
  function cancel(key) {
    try { active.get(key)?.cancel(); } catch {}
    active.delete(key);
  }
  return {
    animate(op) {
      const el = views.get(op.id);
      if (!el || typeof el.animate !== 'function') return;
      const key = `${op.id}:${op.property}`;
      cancel(key);
      if (!op.values?.length || !(op.duration > 0)) return;
      const frames = op.values.map((v) => {
        if (op.property === 'translate') {
          const [x, y, xPercent, yPercent] = Array.isArray(v) ? v : [v, 0];
          return { translate: `${translationAxis(x, xPercent)} ${translationAxis(y, yPercent)}` };
        }
        if (op.property === 'rotate') return { rotate: `${v}deg` };
        if (op.property === 'height') return { height: `${v}px` };
        return { [op.property]: String(v) };
      });
      const anim = el.animate(frames, { duration: op.duration, delay: op.delay || 0, fill: 'backwards' });
      active.set(key, anim);
          },
    retire(id, property) { cancel(`${id}:${property}`); },
    destroy(id) {
      const prefix = `${id}:`;
      for (const key of active.keys()) if (key.startsWith(prefix)) cancel(key);
    },
  };
}

async function fetchMotionWasm(wasmUrl) {
  const url = new URL(wasmUrl, typeof document === 'object' ? document.baseURI : 'http://localhost/');
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const res = await fetch(url);
      if (res.ok) return await res.arrayBuffer();
      if (res.status < 500 || attempt === 2) throw Error(`motion: wasm fetch HTTP ${res.status}`);
    } catch (err) {
      if (attempt === 2 || /^motion: wasm fetch HTTP 4/.test(err?.message)) throw err;
    }
    await new Promise((r) => setTimeout(r, 10 * (attempt + 1)));
  }
}

/** Instantiate the `exact-web-motion` WASM runtime (`motion.wasm`) over a session's view registry. */
export async function engine({
  clock = { agent: false, now: 0 },
  wall = () => (typeof performance === 'object' ? performance.now() : Date.now()),
  views = new Map(),
  viewId = () => null,
  hooks = {},
  say = () => {},
  controller = null,
  inertAncestor = defaultInertAncestor,
  wasmUrl = new URL('motion.d7148dcc6856.wasm', import.meta.url),
} = {}) {
  const bytes = globalThis.__files ? globalThis.__files('motion.wasm') : await fetchMotionWasm(wasmUrl);
  const made = await WebAssembly.instantiate(bytes, {});
  const w = (made.instance ?? made).exports;
  const enc = new TextEncoder();
  const put = (text) => {
    const b = enc.encode(text);
    const p = w.m_in(b.length);
    if (!p && b.length > 0) throw Error('motion: failed to allocate input buffer');
    if (b.length > 0) new Uint8Array(w.memory.buffer, p, b.length).set(b);
    return b.length;
  };
  const putF64 = (arr, allocate = w.m_in_f64) => {
    if (!allocate) return 0;
    const p = allocate(arr.length);
    if (!p && arr.length > 0) return 0;
    if (arr.length > 0) new Float64Array(w.memory.buffer, p, arr.length).set(arr);
    return arr.length;
  };
  const now = () => (clock.agent ? clock.now : Math.max(clock.now, wall()));
  const api = controller ?? defaultController(views);
  const nodes = new Map(), heights = new Map(), observedEls = new Map(), gpDetachers = new Map(), gpHeightNodes = new Set();

  const visObserver = typeof IntersectionObserver === 'function' && w.m_set_visible
    ? new IntersectionObserver((entries) => {
        for (const e of entries) {
          const id = observedEls.get(e.target);
          if (id != null) w.m_set_visible(id, e.isIntersecting ? 1 : 0);
        }
      })
    : null;
  const watchVis = (id) => {
    if (!visObserver) return;
    const el = views.get(id);
    if (!el || observedEls.has(el)) return;
    observedEls.set(el, id);
    visObserver.observe(el);
  };
  const unwatchVis = (id) => {
    const el = views.get(id);
    if (el && observedEls.delete(el)) visObserver.unobserve(el);
    else for (const [k, v] of observedEls) if (v === id) { observedEls.delete(k); visObserver.unobserve(k); }
  };

  const lower = () => {
    const n = w.m_lower(now() / 1000), f = new Float64Array(w.memory.buffer, w.m_out(), n), out = [];
    for (let i = 0; i < n;) {
      const [kind, id, p] = [f[i], f[i + 1], PROPS[f[i + 2]]];
      if (kind === 2) { out.push({ op: 'animate', id, property: p, delay: 0, duration: 0, values: [] }); i += 3; continue; }
      const k = f[i + 6], values = [];
      for (let j = 0, at = i + 7; j < k; j++, at += 4) {
        values.push(p === 'translate' ? (f[at + 2] || f[at + 3] ? [f[at], f[at + 1], f[at + 2], f[at + 3]] : [f[at], f[at + 1]]) : f[at]);
      }
      out.push({ op: 'animate', id, property: p, at: f[i + 3] * 1000, delay: f[i + 4] * 1000, duration: f[i + 5] * 1000, values });
      i += 7 + 4 * k;
    }
    return out;
  };

  const applyBatch = (list) => {
    for (const op of list ?? []) {
      if (op.op === 'animate') api.animate?.(op);
      else if (op.op === 'retire-motion') api.retire?.(op.id, op.property, op.token, op.runtime);
    }
  };

  const setStill = (still) => {
    if (!w.m_set_still) return;
    w.m_set_still(still ? 1 : 0);
    if (still) applyBatch(lower());
  };
  const preference = w.m_set_still && globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
  const motionChanged = () => setStill(preference.matches);
  if (preference?.addEventListener) preference.addEventListener('change', motionChanged);
  else preference?.addListener?.(motionChanged);
  if (preference?.matches) w.m_set_still(1);

  const num = (v, d) => {
    const n = typeof v === 'number' ? v : parseFloat(v);
    return Number.isFinite(n) ? n : d;
  };

  const observe = (id, [tr, scale, rotate, opacity, transition, velocity], cause) => {
    let n = nodes.get(id);
    if (!n) { nodes.set(id, n = {}); watchVis(id); }
    const parts = typeof tr === 'string' ? tr.trim().split(/\s+/) : [];
    const axis = (p) => (p?.endsWith('%') ? [0, num(p.slice(0, -1), 0)] : [num(p, 0), 0]);
    const [[x, px], [y, py]] = [axis(parts[0] ?? '0'), axis(parts[1] ?? '0')];
    if (n.transition !== transition) {
      n.transition = transition;
      if (!w.m_transitions(id, put(transition ?? '')) && transition) say(`motion: transition ${JSON.stringify(transition)} refused`);
    }
    const speed = typeof velocity === 'string' ? velocity.split(/[ \t\r\n\f]+/).filter(Boolean)
      .map(v => /^[+-]?(?:\d*\.)?\d+(?:e[+-]?\d+)?$/i.test(v) ? Math.fround(Number(v)) : NaN) : [];
    const supplied = speed.length === 2 && speed.every(Number.isFinite);
    n.velocity = velocity;
    // A spring returning from a percentage still needs its untransformed box.
    const relative = px !== 0 || py !== 0;
    if ((relative || n.relative) && /-exact-spring\(/i.test(transition)) {
      const el = views.get(id);
      w.m_translate_box(id, el?.offsetWidth ?? NaN, el?.offsetHeight ?? NaN);
    }
    n.relative = relative;
    const ok = cause === 'environment' && w.m_observe_cause
      ? w.m_observe_cause(id, x, y, px, py, num(scale, 1), num(rotate, 0), num(opacity, 1), supplied ? 1 : 0, supplied ? speed[0] : 0, supplied ? speed[1] : 0, 1, now() / 1000)
      : w.m_observe(id, x, y, px, py, num(scale, 1), num(rotate, 0), num(opacity, 1), supplied ? 1 : 0, supplied ? speed[0] : 0, supplied ? speed[1] : 0, now() / 1000);
    if (!ok) say(`motion: targets for #${id} refused`);
  };

  const observeHeight = (id, [h, transition] = []) => {
    if (!gpHeightNodes.has(id) || typeof h !== 'number') return;
    let n = nodes.get(id);
    if (!n) nodes.set(id, n = {});
    if (n.transition !== transition) { n.transition = transition; w.m_transitions(id, put(transition ?? '')); }
    w.m_height(id, h, now() / 1000);
  };

  // The page plays its own height transition. The engine takes the new height and ends a return to the old one.
  const placeHeight = (id, el) => {
    el.$height = el.style.height;
    const height = parseFloat(el.$height);
    if (!Number.isFinite(height)) return;
    heights.set(id, [height, el.style.transition || null]);
    observeHeight(id, heights.get(id));
    api.animate?.({op: 'animate', id, property: 'height', delay: 0, duration: 0, values: []});
    applyBatch(lower().filter(op => op.id !== id || op.property !== 'height'));
  };
  const readGpEvents = () => {
    const n = w.m_gp_events?.() ?? 0;
    if (!n || !w.m_gp_events_out) return [];
    const f = new Float64Array(w.memory.buffer, w.m_gp_events_out(), n), out = [];
    for (let i = 0; i < n;) {
      const tag = f[i];
      if (tag === 1 && i + 10 <= n) {
        out.push({
          type: 'lifecycle',
          programId: f[i + 1],
          node: f[i + 2],
          property: PROPS[f[i + 3]] ?? 'translate',
          kind: GP_KINDS[f[i + 4]] ?? 'cancelled',
          committedTarget: f[i + 5] ? [f[i + 6], f[i + 7]] : null,
          velocity: [f[i + 8], f[i + 9]],
        });
        i += 10;
      } else if (tag === 2 || tag === 5) {
        const end = i + (tag === 5 ? 8 : 6);
        if (end > n) break;
        out.push({
          type: 'present',
          programId: f[i + 1],
          node: f[i + 2],
          property: PROPS[f[i + 3]] ?? 'translate',
          value: tag === 5 ? [f[i + 4], f[i + 5], f[i + 6], f[i + 7]] : [f[i + 4], f[i + 5]],
        });
        i = end;
      } else if (tag === 3 && i + 3 <= n) {
        out.push({ type: 'haptic', node: f[i + 1], kind: GP_HAPTICS[f[i + 2]] ?? 'selection' });
        i += 3;
      } else if (tag === 4 && i + 9 <= n) {
        out.push({
          type: 'commit',
          node: f[i + 1],
          wireKind: f[i + 2],
          values: [f[i + 3], f[i + 4], f[i + 5], f[i + 6], f[i + 7], f[i + 8]],
        });
        i += 9;
      } else {
        break;
      }
    }
    return out;
  };

  const applyLiveProp = (el, prop, val) => {
    if (!el?.style) return;
    if (prop === 'translate') {
      el.style.translate = `${translationAxis(val[0], val[2])} ${translationAxis(val[1], val[3])}`;
      el.$translate = el.style.translate;
    } else if (prop === 'scale') el.style.scale = `${val[0]}`;
    else if (prop === 'rotate') el.style.rotate = `${val[0]}deg`;
    else if (prop === 'opacity') el.style.opacity = `${val[0]}`;
    else if (prop === 'height') {
      el.style.height = `${val[0]}px`;
      el.$height = el.style.height;
    }
  };
  // The finger places the element. A transition of the page would show it behind the finger.
  const stopTransition = (el, prop) => {
    for (const animation of el.getAnimations()) if (animation.transitionProperty === prop) animation.cancel();
  };
  

  const gpResult = (status = 0) => ({ status, events: status & 2 ? readGpEvents() : [] });

  
  // A mouse sends a click when it lets go of a drag or a hold. The next press ends the wait for it.
  // A click after a drag is on `el`. A hold can end elsewhere and names no element.
  let taken;
  const endTaken = (event) => {
    // A click from the keyboard has no detail. It can come before the one that is awaited.
    if (!event.isTrusted || event.type === 'click' && !event.detail) return;
    const {el, pointer} = taken;
    event.currentTarget.removeEventListener('click', endTaken, true);
    event.currentTarget.removeEventListener('pointerdown', endTaken, true);
    if (event.type !== 'click' || (event.pointerId ?? pointer) !== pointer ||
        el && !event.composedPath().includes(el)) return;
    event.preventDefault();
    event.stopImmediatePropagation();
  };
  // Another contact can deliver a hold, so each surface keeps its own press.
  const takeClick = (surface, el) => {
    if (!surface.$press) return;
    const scope = surface.ownerDocument.defaultView;
    taken = {el, pointer: surface.$press.pointer};
    surface.$press = null;
    scope.addEventListener('click', endTaken, true);
    scope.addEventListener('pointerdown', endTaken, true);
  };
  
  const canAct = el => el?.isConnected && !inertAncestor(el) && !el.closest?.('[disabled]');
  const gestureProgram = {
    registerDsl(node, dsl) {
      return w.m_gp_register_dsl?.(node, put(dsl ?? '')) ?? 0;
    },
    registerSwipe(node, direction = 0, knee = 64, resistance = 0.2, committedTarget = null) {
      return w.m_gp_register_swipe?.(node, direction, knee, resistance, committedTarget != null ? 1 : 0, committedTarget ?? 0) ?? 0;
    },
    registerDetents(node, property = 'translate', detents = [], resistance = 0.2) {
      const propIdx = typeof property === 'number' ? property : PROPS.indexOf(property);
      if (propIdx < 0 || !detents.length || !w.m_gp_register_detents) return 0;
      const n = putF64(detents);
      return n ? w.m_gp_register_detents(node, propIdx, n, resistance) : 0;
    },
    registerPhotoTransform(node, cx = 0, cy = 0, minScale = 1, maxScale = 4) {
      return w.m_gp_register_photo_transform?.(node, cx, cy, minScale, maxScale) ?? 0;
    },
    
    remove(programId) {
      return gpResult(w.m_gp_remove?.(programId));
    },
    touchAction(node) {
      return touchActionCss(w.m_gp_touch_action?.(node) ?? 0x3f);
    },
    pointer(pointerId, phase, x, y, timeS, hitChain = [], edgeLeading = Infinity, edgeTrailing = Infinity) {
      if (!w.m_gp_pointer) return gpResult();
      const hitLen = phase === 0 ? putF64(hitChain) : 0;
      return gpResult(w.m_gp_pointer(pointerId, phase, x, y, timeS, edgeLeading, edgeTrailing, hitLen));
    },
    advance(timeS) {
      return gpResult(w.m_gp_advance?.(timeS));
    },
    nextDeadline() {
      const d = w.m_gp_next_deadline?.() ?? -1;
      return d < 0 ? null : d;
    },
    cancelNode(node) {
      return gpResult(w.m_gp_cancel_node?.(node));
    },
    attachProgram(el, programId, { onEvent, onPresent, onHaptic, onCommit, ancestorScrollAxes, cancelNodeOnDetach, handleBinding } = {}) {
      const id = handleBinding?.node ?? viewId(el);
      if (id == null) return () => {};
      const prevTouchAction = el.style?.touchAction ?? '';
      if (!handleBinding && el.style) el.style.touchAction = gestureProgram.touchAction(id);
      
      // Keep the browser's own spelling, or what it kept of a value that it refuses.
      if (!handleBinding && el.style) el.$touchAction = el.style.touchAction;
      
      const hitChainOf = (start) => {
        const chain = [];
        for (let cur = start; cur; cur = cur.parentElement) {
          const cid = cur === el ? id : viewId(cur);
          if (cid != null) chain.push(cid);
        }
        return chain.length ? chain : [id];
      };
      const edgeDistances = (e) => {
        const rtl = (typeof getComputedStyle === 'function' ? getComputedStyle(el)?.direction : el.dir) === 'rtl';
        const vw = typeof globalThis.innerWidth === 'number' && globalThis.innerWidth > 0 ? globalThis.innerWidth : 0;
        const left = Number.isFinite(e.clientX) ? Math.max(0, e.clientX) : Infinity;
        const right = vw > 0 && Number.isFinite(e.clientX) ? Math.max(0, vw - e.clientX) : Infinity;
        return rtl ? [right, left] : [left, right];
      };
      let deadlineTimer = null;
      const dispatchBatch = ({ status, events }, move) => {
        for (const ev of events) {
          const targetEl = views.get(ev.node) ?? (ev.node === id ? el : null);
          if (ev.type === 'lifecycle') {
            if (ev.kind === 'began') {
              
              // The surface inside another one can be the first to hear of the other's drag.
              // That one can hold the pointer, and taking it would cancel its gesture.
              const surface = ev.node === id ? el : targetEl;
              el.$captures ||= surface === el && !!move;
              if (surface) {
                surface.$began = true;
                surface.$eases = globalThis.getComputedStyle?.(surface).transitionDuration?.split(',').some(parseFloat);
              }
              
              api.animate?.({ op: 'animate', id: ev.node, property: ev.property, delay: 0, duration: 0, values: [] });
            } else if (targetEl && (ev.kind === 'ended' || ev.kind === 'cancelled')) {
              for (const p in targetEl.$live) if (targetEl.$live[p][0] === ev.programId) delete targetEl.$live[p];
              // The release action can write the style again. With reduced motion the final value takes effect at once.
              if (targetEl.$eases && preference?.matches) queueMicrotask(() => stopTransition(targetEl, ev.property));
              
              if (ev.property === 'translate' && w.m_gp_translate_target(ev.node)) {
                applyLiveProp(targetEl, ev.property, [0, 1, 2, 3].map(i => w.m_scratch(i)));
              } else if (ev.committedTarget) {
                applyLiveProp(targetEl, ev.property, ev.committedTarget);
              }
            }
            onEvent?.(ev, { ancestorScrollAxes });
          } else if (ev.type === 'present') {
            if (targetEl) applyLiveProp(targetEl, ev.property, ev.value);
            if (targetEl?.$eases) stopTransition(targetEl, ev.property);
            if (targetEl) (targetEl.$live ??= {})[ev.property] = [ev.programId, targetEl.style[ev.property]];
            onPresent?.(ev);
          } else if (ev.type === 'haptic') {
            onHaptic?.(ev);
          } else if (ev.type === 'commit') {
            if (canAct(targetEl)) {
              const v = ev.values;
              if (ev.wireKind === 9) targetEl.$swipe?.();
              else if (ev.wireKind === 10) targetEl.$swipeleft?.();
              else if (ev.wireKind === 11 && Number.isFinite(v[0]) && Number.isFinite(v[1])) targetEl.$detentrelease?.(v[0], v[1]);
              else if (ev.wireKind === 12 && Number.isFinite(v[0]) && Number.isFinite(v[1])) targetEl.$heightrelease?.(v[0], v[1]);
              else if (ev.wireKind === 13 && v.every(Number.isFinite) && v[2] > 0) {
                const receiver = ev.node === id && handleBinding ? handleBinding.receiver() : targetEl;
                receiver?.$trelease?.(...v);
              }
              else if (ev.wireKind === 14 && targetEl.$dblclick) {
                targetEl.$dblclick();
                if (targetEl.isConnected && views.get(ev.node) === targetEl) {
                  observe(ev.node, transformValues(targetEl));
                }
              }
              else if (ev.wireKind === 15) takeClick(targetEl), targetEl.$longpress?.();
              else if (ev.wireKind === 16 && v.every(Number.isFinite)) targetEl.$panrelease?.(...v);
              onCommit?.(ev);
            }
          }
        }
        if (status & 4) applyBatch(lower());
      };
      const scheduleDeadline = (curS) => {
        if (deadlineTimer != null) { clearTimeout(deadlineTimer); deadlineTimer = null; }
        const d = gestureProgram.nextDeadline();
        if (d == null || typeof setTimeout !== 'function') return;
        const delayMs = Math.max(1, Math.ceil((d - curS) * 1000));
        deadlineTimer = setTimeout(() => {
          deadlineTimer = null;
          if (detached) return;
          dispatchBatch(gestureProgram.advance(d));
          scheduleDeadline(d);
        }, delayMs);
      };
      // Track the contact beyond the hit box without taking the child's click.
      const scope = el.ownerDocument?.defaultView ?? el;
      let contacts;
      // A native drag, of a link or of selected text, would cancel the pointer of a gesture that moves.
      const keepPointer = (e) => { if (handleBinding || !/^(auto|manipulation)$/.test(el.style?.touchAction)) e.preventDefault(); };
      const stopTracking = () => {
        scope.removeEventListener('dragstart', keepPointer, true);
        for (const type of GP_SAMPLES) scope.removeEventListener(type, onPointer, true);
        for (const pointer of contacts) {
          if (el.hasPointerCapture?.(pointer)) el.releasePointerCapture(pointer);
        }
        contacts = null;
      };
      const onPointer = (e) => {
        if (e.type === 'lostpointercapture' && e.target && e.target !== el) return;
        const phase = GP_PHASES.indexOf(e.type);
        const pointer = e.pointerId ?? 1;
        if (phase !== 0 && !contacts?.has(pointer)) return;
        const point = handleBinding ? handleBinding.sample(e, phase) : e;
        if (!point) return;
        if (phase === 0) {
          if (e.isPrimary) {
            el.$press = e.isTrusted && {pointer, x: e.clientX, y: e.clientY};
            el.$began = el.$captures = false;
          }
          if (!contacts) {
            contacts = new Set();
            scope.addEventListener('dragstart', keepPointer, true);
            for (const type of GP_SAMPLES) scope.addEventListener(type, onPointer, true);
          }
          contacts.add(pointer);
          if (e.isTrusted && (handleBinding || e.target === el)) el.setPointerCapture(pointer);
        } else if (phase >= 2) {
          contacts.delete(pointer);
          if (!contacts.size) stopTracking();
        }
        const timeS = (typeof e.timeStamp === 'number' && Number.isFinite(e.timeStamp) && e.timeStamp >= 0 ? e.timeStamp : now()) / 1000;
        const [lead, trail] = phase === 0 ? edgeDistances(e) : [Infinity, Infinity];
        const chain = phase === 0 ? hitChainOf(el) : [];
        
        const batch = gestureProgram.pointer(pointer, phase, point.clientX ?? 0, point.clientY ?? 0, timeS, chain, lead, trail);
        dispatchBatch(batch, phase === 1 ? e : null);
        
        // An unsteady press moves a little. Until the drag takes it, its click belongs to the button inside.
        // A captured pointer sends the click here. One that is let go in this event can click outside `el`.
        if (e.isTrusted && el.$began && pointer === el.$press?.pointer &&
            Math.hypot(e.clientX - el.$press.x, e.clientY - el.$press.y) >= 10) {
          if (phase === 1 && el.$captures) el.setPointerCapture(pointer);
          takeClick(el, phase === 1 && el);
        }
        
        handleBinding?.afterSample(e, phase);
        scheduleDeadline(timeS);
      };
      el.addEventListener('pointerdown', onPointer);
      let detached = false;
      const detach = () => {
        if (detached) return;
        detached = true;
        if (deadlineTimer != null) { clearTimeout(deadlineTimer); deadlineTimer = null; }
        el.removeEventListener('pointerdown', onPointer);
        if (contacts) stopTracking();
        if (!handleBinding) el.$touchAction = el.$live = undefined;
        if (!handleBinding && el.style) el.style.touchAction = prevTouchAction;
        if (cancelNodeOnDetach) gestureProgram.cancelNode(id);
        else if (programId) gestureProgram.remove(programId);
        const set = gpDetachers.get(id);
        if (set) { set.delete(detach); if (!set.size) gpDetachers.delete(id); }
      };
      let set = gpDetachers.get(id);
      if (!set) gpDetachers.set(id, set = new Set());
      set.add(detach);
      return detach;
    },
  };

  hooks.observe = observe;

  return {
    api,
    now,
    observe,
    gestureProgram,
    
    setVisible(id, visible) { w.m_set_visible?.(id, visible ? 1 : 0); },
    setStill,
    flush() { applyBatch(lower()); },
    
    // The page writes the whole style of a gesture's element, and with it removes the runtime's
    // values. The engine takes the new place, and a finger keeps the element until it lets go.
    restyle(el) {
      const {style, $touchAction: own, $live: live} = el;
      if (own === undefined) return;
      // The browser spells the attribute as `cssText` after each write of one property. The page's text
      // has no spaces, so it differs even when the page writes the very place where the finger is.
      const written = el.getAttribute('style') !== style.cssText;
      if (style.touchAction !== own) style.touchAction = own;
      // During a drag the last authored height can differ from the one under the finger.
      const id = viewId(el);
      if (gpHeightNodes.has(id) && (live?.height
          ? written && parseFloat(style.height) !== heights.get(id)?.[0]
          : style.height !== el.$height)) placeHeight(id, el);
      if (style.translate === el.$translate && !(written && Object.keys(live ?? {}).length)) return;
      // The page plays its own transitions. The engine only ends a return to the old place.
      observe(id, transformValues(el), 'environment');
      for (const prop in live) style[prop] = live[prop][1];
      el.$translate = style.translate;
      el.$height = style.height;
      applyBatch(lower());
    },
    
    height(id, v) { heights.set(id, v); observeHeight(id, v); },
    gone(id) {
      unwatchVis(id);
      gpHeightNodes.delete(id);
      const ds = gpDetachers.get(id);
      if (ds) for (const d of [...ds]) d();
      heights.delete(id);
      nodes.delete(id);
      w.m_remove?.(id);
      api.destroy?.(id);
    },
    gesture(el, dsl, opts) {
      if (!w.m_gp_register_dsl) return null;
      if (el.$gestureDsl === dsl && el.$gestureDetach) return el.$gestureDetach;
      if (el.$gestureDetach) { el.$gestureDetach(); el.$gestureDetach = null; el.$gestureDsl = null; }
      if (!dsl) return null;
      const id = viewId(el);
      if (id == null) return null;
      const pid = gestureProgram.registerDsl(id, dsl);
      if (!pid) return null;
      const bindsHeight = /\b(?:height-drag|detents\s*\(\s*height\b)/.test(dsl);
      if (bindsHeight) {
        gpHeightNodes.add(id);
        if (heights.has(id)) observeHeight(id, heights.get(id));
      }
      const rawDetach = gestureProgram.attachProgram(el, pid, { ...opts, cancelNodeOnDetach: true });
      const detach = () => {
        if (el.$gestureDetach === detach) { el.$gestureDetach = null; el.$gestureDsl = null; }
        if (bindsHeight) gpHeightNodes.delete(id);
        rawDetach();
      };
      el.$gestureDsl = dsl;
      el.$gestureDetach = detach;
      return detach;
    },
    swipe(el) {
      if (el.$swiping) return;
      el.$swiping = true;
      const id = viewId(el);
      if (w.m_gp_register_swipe && id != null) {
        const dir = el.$swipe && el.$swipeleft ? 2 : el.$swipeleft ? 1 : 0;
        const pid = gestureProgram.registerSwipe(id, dir, w.m_gesture(0) || 64, w.m_gesture(1) || 0.2, null);
        if (pid) gestureProgram.attachProgram(el, pid);
      }
    },
    close() {
      if (preference?.removeEventListener) preference.removeEventListener('change', motionChanged);
      else preference?.removeListener?.(motionChanged);
      for (const id of [...gpDetachers.keys()]) {
        for (const d of [...(gpDetachers.get(id) ?? [])]) d();
      }
      gpDetachers.clear();
      for (const [el] of [...observedEls]) visObserver?.unobserve(el);
      observedEls.clear();
    },
  };
}



/** Keep gesture programs attached to their mounted DOM elements. */
export async function mountMotion(root, options = {}) {
  const selector = '[data-exact-gesture]'   ;
  const views = new Map(), records = new Map();
  const mo = await engine({views, viewId: el => records.get(el)?.id, ...options});
  
  
  let nextId = 1, closed = false;
  function retire(el) {
    const record = records.get(el);
    if (!record) return;
    
    el.$gestureDetach?.();
    mo.gone(record.id);
    records.delete(el);
    views.delete(record.id);
  }
  function register(el, target, dsl, key) {
    const record = {id:nextId++, dsl, key};
    records.set(el, record);
    views.set(record.id, target);
    return record;
  }
  
  
  function update(el) {
    
    const dsl = el.getAttribute('data-exact-gesture'), key = el.getAttribute('data-k');
    let record = records.get(el);
    
    if (record && (!dsl || key !== record.key )) {
      retire(el);
      record = undefined;
    }
    if (!dsl) return;
    const known = record;
    if (!record) record = register(el, el, dsl, key);
    else record.dsl = dsl;
    const h = parseFloat(el.style?.height);
    if (Number.isFinite(h)) mo.height(record.id, [h, el.style?.transition || null]);
    if (known) mo.restyle(el);
    else mo.observe(record.id, transformValues(el));
    mo.gesture(el, dsl );
  }
  function sync() {
    if (closed || !root?.querySelectorAll) return;
    const current = new Set(root.querySelectorAll(selector));
    for (const el of records.keys()) if (!current.has(el)) retire(el);
    for (const el of current) update(el);
    mo.flush();
      }
  function collect(node, query, into) {
    if (node.nodeType !== 1) return;
    if (query === '*' || node.matches(query)) into.add(node);
    for (const el of node.querySelectorAll(query)) into.add(el);
  }
  function changed(mutations) {
    if (closed) return;
    const removed = new Set(), touched = new Set();
    for (const mutation of mutations) {
      if (mutation.attributeName === 'style') {
        mo.restyle(mutation.target);
        continue;
      }
      if (mutation.type === 'attributes') {
        if (records.has(mutation.target) || mutation.target.matches(selector)) touched.add(mutation.target);
        
      } else {
        for (const node of mutation.removedNodes) collect(node, '*', removed);
        for (const node of mutation.addedNodes) collect(node, selector, touched);
      }
    }
    for (const el of removed) if (records.has(el) && !root.contains(el)) retire(el);
    for (const el of touched) if (root.contains(el)) update(el);
    if (touched.size) mo.flush();
    }
  const observer = typeof MutationObserver === 'function' && root?.nodeType ? new MutationObserver(changed) : null;
  observer?.observe(root, {subtree:true, childList:true, attributes:true, attributeFilter:['style','data-exact-gesture','data-k' ]});
  sync();
  return {engine:mo, sync, close() {
    if (closed) return;
    closed = true;
    observer?.disconnect();
        
    for (const el of records.keys()) retire(el);
    mo.close();
  }};
}


