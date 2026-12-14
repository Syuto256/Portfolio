'use strict';

(() => {
  const root = document.documentElement;
  const version = '20261212-p07-r1';
  const preferenceKey = root.hasAttribute('data-editor-preview') ? 'phantom-preview-motion' : 'phantom-motion';
  const legacyKey = 'phantom-boot-motion';
  const os = matchMedia('(prefers-reduced-motion: reduce)');
  const query = new URLSearchParams(location.search);
  const editing = root.dataset.mode === 'edit' || query.get('mode') === 'edit';
  const recent = [];
  const errors = [];
  let describePage = () => ({});
  let selection;

  function savePreference(value) {
    localStorage.setItem(preferenceKey, value);
    if (!root.hasAttribute('data-editor-preview')) localStorage.removeItem(legacyKey);
  }

  function read() {
    if (editing) return { mode: 'edit', reason: 'edit-mode' };
    try {
      const saved = localStorage.getItem(preferenceKey);
      if (saved === 'reduced' || saved === 'full') return { mode: saved, reason: 'viewer-preference' };
      if (!root.hasAttribute('data-editor-preview') && localStorage.getItem(legacyKey) === 'reduced') {
        try { savePreference('reduced'); } catch { /* The old value still applies. */ }
        return { mode: 'reduced', reason: 'legacy-boot-preference' };
      }
    } catch { /* Default when storage is unavailable. */ }
    return { mode: 'full', reason: 'full-default' };
  }

  function apply(next) {
    const changed = selection?.mode !== next.mode;
    selection = next;
    root.dataset.motion = next.mode;
    for (const control of document.querySelectorAll('[data-motion-reduced]')) {
      control.checked = next.mode === 'reduced';
      control.closest('label').hidden = editing;
    }
    if (changed) document.dispatchEvent(new Event('phantom-motion-change'));
  }
  apply(read());
  if (!editing) {
      document.addEventListener('change', event => {
        const control = event.target.closest('[data-motion-reduced]');
        if (!control) return;
        const mode = control.checked ? 'reduced' : 'full';
        try {
          savePreference(mode);
          control.setCustomValidity('');
          apply({ mode, reason: 'viewer-preference' });
        } catch {
          control.checked = selection.mode === 'reduced';
          control.setCustomValidity('このブラウザーでは設定を保存できません。');
          control.reportValidity();
          fault('preference', 'storage-unavailable');
        }
      });
    addEventListener('storage', event => {
      if (event.key === null || event.key === preferenceKey || event.key === legacyKey) apply(read());
    });
    addEventListener('pageshow', event => { if (event.persisted) apply(read()); });
  }

  function fault(kind, reason) {
    errors.push({ kind, reason, at: performance.now() });
    if (errors.length > 16) errors.shift();
  }

  function start(kind, duration, details = {}) {
    const entry = { ...details, kind, mode: selection.mode, duration, timeOrigin: performance.timeOrigin, startAt: performance.now(), endAt: null, ending: null };
    recent.push(entry);
    if (recent.length > 16) recent.shift();
    return (ending = 'complete') => {
      if (entry.endAt !== null) return;
      entry.endAt = performance.now();
      entry.ending = ending;
      if (ending.startsWith('fallback:')) fault(kind, ending.slice(9));
      if (['insert', 'eject', 'particle-return', 'data-shift'].includes(kind)) {
        try { sessionStorage.setItem('phantom-last-transition', JSON.stringify(entry)); } catch { /* Optional diagnostics. */ }
      }
    };
  }

  window.phantomMotion = () => {
    const style = getComputedStyle(root);
    let lastTransition = null;
    try { lastTransition = JSON.parse(sessionStorage.getItem('phantom-last-transition')); } catch { /* Optional diagnostics. */ }
    return {
      ...selection,
      version,
      stylesheetVersion: style.getPropertyValue('--phantom-version').trim().replaceAll('"', ''),
      osReducedMotion: os.matches,
      enabled: selection.mode === 'full',
      url: location.href,
      ...describePage(),
      recent: recent.map(entry => ({ ...entry })),
      lastTransition,
      errors: [...errors]
    };
  };
  window.phantomMotionControl = Object.freeze({
    get mode() { return selection.mode; },
    get reason() { return selection.reason; },
    get enabled() { return selection.mode === 'full'; },
    get osReducedMotion() { return os.matches; },
    route(url) {
      if (editing) url.searchParams.set('mode', 'edit');
      if (new URLSearchParams(location.search).get('debug') === '1' || root.hasAttribute('data-diagnostics-open')) {
        url.searchParams.set('debug', '1');
      }
      return url;
    },
    refresh() { apply(selection); },
    describe(callback) { describePage = callback; },
    start,
    fault
  });
})();
