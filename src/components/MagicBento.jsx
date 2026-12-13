// React Bits MagicBento light layers, scheduled only for visible, nearby surfaces.
import React, { useLayoutEffect, useRef } from 'react';
import './MagicBento.css';

const SURFACES = [
  '.suggestion-card', '.file-card', '.file-result', '.category-card', '.panel',
  '.stat-card', '.details-panel', '.document-viewer', '.upload-dropzone', '.upload-row',
  '.chat-input-form', '.message-bubble', '.search-box', '.model-display', '.theme-preview',
  '.privacy-information', '.session-card', '.local-demo-notice', '.dropdown-panel', '.modal',
  '.document-question', '.collection-tip'
].join(',');
const FRAME_INTERVAL = 1000 / 60;
const RADIUS = 300;
const parseRgb = value => {
  const hex = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(String(value));
  if (!hex) return [244, 248, 255];
  const full = hex[1].length === 3 ? hex[1].replace(/./g, digit => digit + digit) : hex[1];
  return [0, 2, 4].map(index => parseInt(full.slice(index, index + 2), 16));
};

export default function MagicBento({ children, glowColor = '#F4F8FF', disableAnimations = false }) {
  const rootRef = useRef(null);
  useLayoutEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const motion = !disableAnimations && !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const states = new Map();
    const visible = new Set();
    const pointer = { x: -9999, y: -9999, inside: false };
    let alive = true, raf = 0, syncRaf = 0, dirty = true, last = 0, wave = null;

    // Only the decorative layer inherits changing properties. Labels and SVGs
    // keep their existing computed styles while the cursor moves.
    const write = (state, name, value) => {
      if (state.written[name] === value) return;
      state.written[name] = value;
      state.overlay.style.setProperty(name, value);
    };
    const reset = state => {
      state.hot = 0; state.near = 0;
      write(state, '--mb-hot', '0'); write(state, '--mb-near', '0'); write(state, '--mb-wa', '0');
    };
    const measure = () => {
      dirty = false;
      for (const card of visible) states.get(card).rect = card.getBoundingClientRect();
    };
    const wake = () => {
      if (!motion || !alive || document.hidden || raf) return;
      raf = requestAnimationFrame(frame);
    };
    const frame = now => {
      raf = 0;
      if (!alive || document.hidden) return;
      if (last && now - last < FRAME_INTERVAL - .5) { wake(); return; }
      const dt = last ? Math.min(.05, (now - last) / 1000) : FRAME_INTERVAL / 1000;
      last = now;
      if (dirty) measure();
      let busy = false;
      const progress = wave ? Math.min(1, (now - wave.started) / 1100) : 1;
      const waveRadius = wave ? wave.reach * (1 - Math.pow(1 - progress, 2.2)) : 0;
      const waveAlpha = wave ? Math.pow(1 - progress, 1.3) : 0;
      for (const card of visible) {
        const state = states.get(card), rect = state.rect;
        if (!rect || !rect.width || !rect.height) continue;
        const x = pointer.x - rect.left, y = pointer.y - rect.top;
        const distance = Math.hypot(Math.max(0, -x, x - rect.width), Math.max(0, -y, y - rect.height));
        const near = pointer.inside && distance < RADIUS ? 1 : 0;
        const hot = pointer.inside && x >= 0 && y >= 0 && x <= rect.width && y <= rect.height ? 1 : 0;
        for (const [key, target] of [['near', near], ['hot', hot]]) {
          const current = state[key];
          let next = current + (target - current) * (1 - Math.exp(-dt / (target ? .12 : .22)));
          if (Math.abs(target - next) < .005) next = target;
          else busy = true;
          state[key] = next;
          if (next !== current) write(state, `--mb-${key}`, next.toFixed(3));
        }
        if (near || state.near > 0) {
          write(state, '--mb-x', `${x.toFixed(1)}px`);
          write(state, '--mb-y', `${y.toFixed(1)}px`);
        }
        if (wave) {
          write(state, '--mb-wx', `${(wave.x - rect.left).toFixed(1)}px`);
          write(state, '--mb-wy', `${(wave.y - rect.top).toFixed(1)}px`);
          write(state, '--mb-wr', `${waveRadius.toFixed(1)}px`);
          write(state, '--mb-wa', waveAlpha.toFixed(3));
        }
      }
      if (wave && progress >= 1) wave = null;
      if (busy || wave) wake();
    };
    const resize = new ResizeObserver(() => { dirty = true; wake(); });
    const intersection = new IntersectionObserver(entries => {
      for (const entry of entries) {
        const state = states.get(entry.target);
        if (!state) continue;
        if (entry.isIntersecting) { visible.add(entry.target); dirty = true; }
        else { visible.delete(entry.target); reset(state); }
      }
      wake();
    });
    const release = (card, state) => {
      resize.unobserve(card); intersection.unobserve(card); visible.delete(card);
      card.classList.remove('magic-bento-surface');
      state.overlay.remove(); states.delete(card);
    };
    const sync = () => {
      syncRaf = 0;
      if (!alive) return;
      for (const [card, state] of states) if (!root.contains(card)) release(card, state);
      for (const card of root.querySelectorAll(SURFACES)) {
        let state = states.get(card);
        if (state && state.overlay.parentNode === card) continue;
        if (state) release(card, state);
        const overlay = document.createElement('span');
        overlay.className = 'magic-bento-fx'; overlay.setAttribute('aria-hidden', 'true');
        for (const kind of ['light', 'rim', 'border']) {
          const layer = document.createElement('span'); layer.className = `magic-bento__${kind}`; overlay.appendChild(layer);
        }
        card.classList.add('magic-bento-surface'); card.appendChild(overlay);
        state = { overlay, rect: null, hot: 0, near: 0, written: {} };
        states.set(card, state);
        if (motion) { resize.observe(card); intersection.observe(card); }
      }
      dirty = true; wake();
    };
    const mutations = new MutationObserver(records => {
      if (syncRaf) return;
      const changed = records.some(record => [...record.addedNodes, ...record.removedNodes].some(node => {
        if (!(node instanceof Element)) return false;
        if (node.matches('.magic-bento-fx')) return !node.isConnected && root.contains(record.target);
        return !node.closest('.magic-bento-fx') && (node.matches(SURFACES) || node.querySelector(SURFACES));
      }));
      if (changed) syncRaf = requestAnimationFrame(sync);
    });
    const onPointerMove = event => {
      if (event.pointerType === 'touch') return;
      pointer.x = event.clientX; pointer.y = event.clientY; pointer.inside = true; wake();
    };
    const leave = () => { pointer.inside = false; wake(); };
    const onPointerOut = event => { if (!event.relatedTarget) leave(); };
    const onScroll = () => { dirty = true; wake(); };
    const onClick = event => {
      if (!(event.target instanceof Element) || !event.target.closest('.magic-bento-surface')) return;
      const rect = event.target.closest('.magic-bento-surface').getBoundingClientRect();
      const x = event.detail ? event.clientX : rect.left + rect.width / 2;
      const y = event.detail ? event.clientY : rect.top + rect.height / 2;
      wave = { x, y, started: performance.now(), reach: Math.hypot(innerWidth, innerHeight) + 140 };
      wake();
    };
    const onVisibility = () => {
      if (document.hidden) { cancelAnimationFrame(raf); raf = 0; last = 0; }
      else { dirty = true; wake(); }
    };
    mutations.observe(root, { childList: true, subtree: true });
    if (motion) {
      window.addEventListener('pointermove', onPointerMove, { passive: true });
      window.addEventListener('scroll', onScroll, { passive: true, capture: true });
      window.addEventListener('resize', onScroll, { passive: true });
      window.addEventListener('blur', leave);
      document.addEventListener('pointerout', onPointerOut);
      document.addEventListener('visibilitychange', onVisibility);
      root.addEventListener('click', onClick);
    }
    sync();
    return () => {
      alive = false;
      cancelAnimationFrame(raf); cancelAnimationFrame(syncRaf);
      mutations.disconnect(); resize.disconnect(); intersection.disconnect();
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('scroll', onScroll, { capture: true });
      window.removeEventListener('resize', onScroll);
      window.removeEventListener('blur', leave);
      document.removeEventListener('pointerout', onPointerOut);
      document.removeEventListener('visibilitychange', onVisibility);
      root.removeEventListener('click', onClick);
      for (const [card, state] of states) release(card, state);
    };
  }, [disableAnimations]);
  return <div ref={rootRef} className="magic-bento-effects" data-disabled={disableAnimations ? '' : undefined} style={{ '--mb-glow-rgb': parseRgb(glowColor).join(', '), '--mb-spot-size': '300px', '--mb-border-size': '225px', '--mb-glow-alpha': .65, '--mb-spot-alpha': .08, '--mb-edge': 'rgba(255,255,255,.08)', '--mb-highlight': 'rgba(255,255,255,.12)' }}>{children}</div>;
}
