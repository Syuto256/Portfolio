'use strict';

(() => {
  const version = '20261212-p07-r1';
  const root = document.documentElement;
  const motion = window.phantomMotionControl;
  const pagePattern = /^(?:index|rom|works|profile|analyses|proposals|(?:game|analysis|proposal)-[a-z0-9-]+)\.html$/;
  const fallbackKey = 'phantom-transition-fallback';
  const http = /^https?:$/.test(location.protocol);
  const models = new Set(['home', 'works', 'profile', 'detail', 'analysis', 'proposal', 'article']);
  const styles = new Map();
  const hasView = typeof document.startViewTransition === 'function';
  const clock = () => performance.timeOrigin + performance.now();
  const pageStyle = link => /\/(?:phantom|style)\.css$/.test(new URL(link.href).pathname);
  let activeStyle = [...document.querySelectorAll('link[rel="stylesheet"]')].find(pageStyle);
  if (activeStyle) styles.set(activeStyle.href, Promise.resolve(activeStyle));
  let active;
  let trace;
  let scrollTimer;
  let pageAddress = location.href;
  try {
    const saved = JSON.parse(sessionStorage.getItem(fallbackKey));
    if (saved?.to === location.href) {
      sessionStorage.removeItem(fallbackKey);
      if (saved.version === version && clock() - saved.clickedAt < 12000) trace = saved;
    }
  } catch { /* Navigation still works without session storage. */ }

  function mark(state, extra = {}) {
    trace.state = state;
    trace.events.push({ state, at: clock(), ...extra });
    Object.assign(trace, extra);
  }

  function keepFallback() {
    try { sessionStorage.setItem(fallbackKey, JSON.stringify(trace)); }
    catch { /* The in-page trace remains available. */ }
  }

  function allowed(url) {
    const page = url.pathname.split('/').at(-1);
    return url.origin === location.origin && new URL('.', url).href === new URL('.', location.href).href &&
      (!page || pagePattern.test(page));
  }

  function unavailable() {
    if (!http) return 'file-protocol';
    if (!hasView) return 'view-transition-unsupported';
    if (!motion?.enabled) return 'motion-preference';
    return null;
  }

  function wait(ms, reason, work, signal) {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error(reason)), ms);
      const abort = () => reject(new Error('cancelled'));
      signal?.addEventListener('abort', abort, { once: true });
      Promise.resolve().then(work).then(resolve, reject).finally(() => {
        clearTimeout(timer);
        signal?.removeEventListener('abort', abort);
      });
    });
  }

  function loadStyle(url) {
    if (!styles.has(url.href)) {
      const link = document.createElement('link');
      link.rel = 'stylesheet';
      link.href = url.href;
      link.media = 'not all';
      const pending = new Promise((resolve, reject) => {
        link.onload = () => resolve(link);
        link.onerror = () => { link.remove(); styles.delete(url.href); reject(new Error('stylesheet-unavailable')); };
      });
      styles.set(url.href, pending);
      document.head.append(link);
    }
    return styles.get(url.href);
  }

  async function prepare(url, signal) {
    const response = await fetch(url, { signal, mode: 'same-origin', redirect: 'error' }).catch(error => {
      if (signal.aborted) throw error;
      throw new Error('document-fetch-failed', { cause: error });
    });
    if (response.status === 404 || response.status === 410) throw new Error('document-not-found');
    if (!response.ok) throw new Error('document-unavailable');
    const parsed = new DOMParser().parseFromString(await response.text(), 'text/html');
    const page = parsed.body.dataset.page;
    const stylesheet = parsed.querySelector('link[rel="stylesheet"]:is([href^="phantom.css"],[href^="style.css"])');
    const styleURL = stylesheet && new URL(stylesheet.getAttribute('href'), url);
    if (!models.has(page) || !parsed.querySelector('#site main') || !styleURL || styleURL.searchParams.get('v') !== version) {
      throw new Error('page-version-or-markup');
    }
    for (const script of parsed.body.querySelectorAll('script')) script.remove();
    const image = parsed.querySelector('[data-world-image] img, .proposal-pdf-preview img, .doc figure img');
    const preload = image && (async () => {
      const asset = new Image();
      for (const a of image.attributes) if (a.name !== 'src') asset.setAttribute(a.name, a.value);
      asset.src = new URL(image.getAttribute('src'), url).href;
      await asset.decode().catch(error => { throw new Error('image-decode-failed', { cause: error }); });
      image.replaceWith(asset);
    })();
    const [link] = await Promise.all([loadStyle(styleURL), preload]);
    return { parsed, page, link };
  }

  function saveScroll() {
    if (!http) return;
    history.replaceState({ ...history.state, phase03: true, scroll: scrollY }, '');
  }

  function selectTarget(id) {
    if (!id) return null;
    return [...document.querySelectorAll('[data-module], [data-article-card]')].find(node =>
      (node.dataset.module === id || node.dataset.articleCard === id) && !node.hidden && node.getClientRects().length);
  }

  async function activate(prepared, url, stage, options, operation) {
    const { parsed, page, link } = prepared;
    if (operation.controller.signal.aborted) throw new Error('cancelled');
    if (!options.history) history.pushState({ phase03: true }, '', url.href);
    pageAddress = url.href;
    operation.activePage = true;
    window.phantomUnmount?.();
    window.phantomUnmountLegacy?.();
    // Keep inactive stylesheets loaded for the next soft navigation.
    if (activeStyle && activeStyle !== link) activeStyle.media = 'not all';
    link.media = 'all';
    activeStyle = link;
    root.classList.remove('scan-on', 'hc');
    root.dataset.theme = url.searchParams.get('theme') === 'white' || parsed.body.hasAttribute('data-rom') ? 'white' : 'black';
    for (const key of ['bootPending', 'bootState', 'bootMode', 'detailHandoff']) delete root.dataset[key];
    for (const attr of [...document.body.attributes]) document.body.removeAttribute(attr.name);
    for (const attr of parsed.body.attributes) document.body.setAttribute(attr.name, attr.value);
    for (const overlay of parsed.body.querySelectorAll('.detail-handoff, .phase03-stage')) overlay.remove();
    const nativeLayer = parsed.body.querySelector(':scope > .transition-layer');
    if (nativeLayer) {
      nativeLayer.className = 'transition-layer';
      nativeLayer.hidden = true;
      nativeLayer.replaceChildren();
    }
    const nodes = [...parsed.body.childNodes];
    if (stage) nodes.push(stage);
    document.body.replaceChildren(...nodes);
    document.title = parsed.title;
    motion.refresh();
    window.phantomMountLegacy();
    window.phantomMount({ soft: true });
    const site = document.querySelector('#site');
    site.inert = true;
    const y = Number(options.history ? history.state?.scroll : url.searchParams.get('scroll'));
    scrollTo({ top: Number.isFinite(y) ? Math.max(0, y) : 0, behavior: 'instant' });
    const id = options.id || url.searchParams.get('module') || history.state?.module;
    const target = selectTarget(id);
    if (target && options.kind !== 'insert') {
      const rect = target.getBoundingClientRect();
      const center = rect.top + rect.height / 2;
      if (center > innerHeight || center < 0) target.scrollIntoView({ block: 'center', behavior: 'instant' });
    }
    // Force the prepared destination layout while the browser still holds the old rendering.
    site.getBoundingClientRect();
    const cssVersion = getComputedStyle(root).getPropertyValue('--phantom-version').trim().replaceAll('"', '');
    if (cssVersion !== version) throw new Error('computed-stylesheet-version');
    await Promise.all([
      wait(200, 'font-timeout', () => document.fonts?.ready, operation.controller.signal).catch(error => {
        if (operation.controller.signal.aborted) throw error;
        trace.fonts = 'current-font-fallback';
      }),
      wait(220, 'visible-images-timeout', async () => {
        const visible = [...site.querySelectorAll('main img')].filter(img => {
          const box = img.getBoundingClientRect();
          return box.width && box.bottom > 0 && box.top < innerHeight;
        });
        const results = await Promise.allSettled(visible.map(img => { img.loading = 'eager'; return img.decode(); }));
        if (results.some(item => item.status === 'rejected')) trace.secondaryImages = 'image-unavailable';
      }, operation.controller.signal).catch(error => {
        if (operation.controller.signal.aborted) throw error;
        trace.secondaryImages = 'visible-images-timeout';
      })
    ]);
    trace.stylesheetVersion = cssVersion;
    operation.pageReady = true;
    trace.page = page;
    return { site, target };
  }

  function release() {
    const site = document.querySelector('#site');
    if (site) {
      site.inert = false;
      site.removeAttribute('aria-busy');
    }
    const main = site?.querySelector('main');
    if (main) { main.tabIndex = -1; main.focus({ preventScroll: true }); }
  }

  function isDrawn(element) {
    const { width, height } = element.getBoundingClientRect();
    if (!width || !height || getComputedStyle(element).visibility !== 'visible') return false;
    for (let parent = element; parent; parent = parent.parentElement) {
      const style = getComputedStyle(parent);
      if (style.display === 'none' || style.contentVisibility === 'hidden' || Number(style.opacity) === 0) return false;
    }
    return true;
  }

  function cleanupStatus() {
    const count = selector => document.querySelectorAll(selector).length;
    const visible = selector => [...document.querySelectorAll(selector)].filter(isDrawn).length;
    const snapshot = {
      cleanupPending: Boolean(active || root.dataset.detailHandoff || root.hasAttribute('data-boot-pending')),
      remainingStageCount: count('.phase03-stage'),
      visibleHandoffCount: visible('.detail-handoff'),
      visibleSlotCount: visible('.phase03-slot, .transfer-slot'),
      visibleTransitionLayerCount: visible('.transition-layer'),
      remainingCardCount: count('.phase03-card, .phase03-moving-card, .transition-layer > .module'),
      remainingParticleCanvasCount: count('.phase03-stage canvas'),
      remainingAnimationCount: document.getAnimations().filter(({ effect }) =>
        effect?.pseudoElement?.startsWith('::view-transition') ||
        effect?.target?.closest?.('.phase03-stage, .detail-handoff, .transition-layer')).length,
      interactionLocked: Boolean(document.querySelector('#site:is([inert], [aria-busy="true"])'))
    };
    return { ...snapshot, cleanupCompleted: Object.values(snapshot).every(value => !value) };
  }

  function cleanup(operation, { stage, sourceCard, returningCard, navigates }) {
    operation.controller.abort();
    operation.transition?.skipTransition();
    cancelAnimationFrame(operation.raf);
    clearTimeout(operation.revealTimer);
    for (const effect of operation.effects) effect.cancel();
    sourceCard?.classList.remove('phase03-moving-card');
    returningCard?.classList.remove('phase03-moving-card');
    stage?.remove();
    delete root.dataset.phase03;
    root.style.removeProperty('--phase03-background');
    release();
    if (active === operation) active = null;
    const settled = cleanupStatus();
    trace.cleanup = settled;
    if (!settled.cleanupCompleted) trace.cleanupWarning = 'transition-residue';
    if (!navigates) trace.unlockedAt = clock();
  }

  function safeCard(node) {
    if (!node) return null;
    const copy = node.cloneNode(true);
    for (const attr of ['href', 'id', 'style', 'inert', 'hidden', 'aria-current']) copy.removeAttribute(attr);
    copy.removeAttribute('data-article-card');
    copy.classList.remove('phase03-moving-card');
    copy.classList.add('phase03-card');
    for (const image of copy.querySelectorAll('img')) image.loading = 'eager';
    copy.tabIndex = -1;
    return copy;
  }

  function stageFor(kind) {
    const stage = document.createElement('div');
    stage.className = 'phase03-stage';
    stage.setAttribute('aria-hidden', 'true');
    if (kind === 'particle-return') {
      const canvas = document.createElement('canvas');
      canvas.width = innerWidth;
      canvas.height = innerHeight;
      stage.append(canvas);
    } else {
      const slot = document.createElement('div');
      slot.className = 'phase03-slot';
      slot.innerHTML = '<span>MODULE / ONLINE</span>';
      stage.append(slot);
    }
    document.body.append(stage);
    return stage;
  }

  function geometry(slot) {
    const box = slot.getBoundingClientRect();
    const x = box.x + box.width / 2;
    const y = box.y + box.height / 2;
    return { x, y, width: box.width, height: box.height,
      radius: Math.ceil(Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y))) + 4 };
  }

  function keyframes(steps, reverse) {
    return reverse ? [...steps].reverse().map(step => ({ ...step, offset: 1 - step.offset })) : steps;
  }

  function playTransfer(operation, stage, card, rect, reverse) {
    const slot = stage.querySelector('.phase03-slot');
    const { x, y, width, radius } = geometry(slot);
    trace.origin = { x, y };
    trace.slot = { width, height: slot.offsetHeight };
    trace.finalRadius = radius;
    const duration = 1600;
    const play = (element, frames, pseudoElement) => {
      const animation = element.animate(keyframes(frames, reverse), { duration, fill: 'both', pseudoElement });
      operation.effects.push(animation);
      return animation;
    };
    const circle = value => `circle(${value}px at ${x}px ${y}px)`;
    play(root, [
      { clipPath: circle(0), offset: 0 },
      { clipPath: circle(0), offset: .66, easing: 'ease-in' },
      { clipPath: circle(radius), offset: 1 }
    ], reverse ? '::view-transition-old(root)' : '::view-transition-new(root)');
    const secondary = root.animate(reverse ? [
      { opacity: 1, offset: 0 }, { opacity: 0, offset: .34 }, { opacity: 1, offset: .66 }, { opacity: 1, offset: 1 }
    ] : [
      { opacity: 1, offset: 0 }, { opacity: 1, offset: .5 }, { opacity: 0, offset: .66 }, { opacity: 0, offset: 1 }
    ], { duration, fill: 'both', pseudoElement: reverse ? '::view-transition-new(root)' : '::view-transition-old(root)' });
    operation.effects.push(secondary);
    play(slot, [
      { opacity: 0, transform: 'translate(-50%, 25vh)', offset: 0 },
      { opacity: 1, transform: 'translate(-50%, -50%)', offset: .34 },
      { opacity: 1, transform: 'translate(-50%, -50%)', offset: .85 },
      { opacity: 0, transform: 'translate(-50%, -50%)', offset: 1 }
    ]);
    if (!card || !rect) return;
    stage.prepend(card);
    const cardWidth = Math.min(width * .68, 142);
    const cardHeight = cardWidth * rect.height / rect.width;
    const dimensions = (left, top, w, h) => ({ left: `${left}px`, top: `${top}px`, width: `${w}px`, height: `${h}px` });
    play(card, [
      { ...dimensions(rect.left, rect.top, rect.width, rect.height), opacity: 1, clipPath: 'inset(0)', offset: 0 },
      { ...dimensions(x - cardWidth / 2, y - cardHeight - 22, cardWidth, cardHeight), opacity: 1, clipPath: 'inset(0)', offset: .34 },
      { ...dimensions(x - cardWidth / 2, y - cardHeight, cardWidth, cardHeight), opacity: 1, clipPath: 'inset(0)', offset: .48 },
      { ...dimensions(x - cardWidth / 2, y, cardWidth, cardHeight), opacity: 1, clipPath: 'inset(0 0 100% 0)', offset: .66 },
      { ...dimensions(x - cardWidth / 2, y, cardWidth, cardHeight), opacity: 0, clipPath: 'inset(0 0 100% 0)', offset: 1 }
    ]);
  }

  function playParticles(operation, stage, target, points) {
    const bounds = target?.getBoundingClientRect();
    if (!bounds) throw new Error('particle-target-missing');
    const sink = { x: bounds.x + bounds.width / 2, y: bounds.y + bounds.height / 2 };
    const canvas = stage.querySelector('canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('canvas-unavailable');
    const base = innerWidth < 768 ? 300 : 420;
    const count = Math.round(base * .7);
    const stretch = .65;
    Object.assign(trace, { sink, particleBase: base, particles: count, stretch });
    const light = root.dataset.theme === 'white' || document.body.hasAttribute('data-legacy-system');
    const colors = light ? ['#222', '#555', '#888'] : ['#fff', '#aaa', '#777'];
    const particles = Array.from({ length: count }, (_, i) => {
      const box = points[i % points.length];
      const chooseBox = box && i % 3 !== 0;
      return {
        x: chooseBox ? box.x + Math.random() * box.width : Math.random() * canvas.width,
        y: chooseBox ? box.y + Math.random() * box.height : Math.random() * canvas.height,
        size: 1 + Math.random() * 2, color: colors[i % colors.length], drift: Math.random() * 14 - 7
      };
    });
    const dissolve = root.animate([{ opacity: 1, offset: 0 }, { opacity: 0, offset: .23 }, { opacity: 0, offset: 1 }],
      { duration: 300, fill: 'both', pseudoElement: '::view-transition-old(root)' });
    operation.effects.push(dissolve);
    function draw() {
      const elapsed = Number(dissolve.currentTime) || 0;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      const t = Math.max(0, Math.min(1, (elapsed - 69) / 180));
      const pull = t * t;
      ctx.globalAlpha = Math.max(0, Math.min(1, elapsed / 69, (300 - elapsed) / 51));
      for (const p of particles) {
        const x = p.x + (sink.x - p.x) * pull;
        const y = p.y + (sink.y - p.y) * pull + p.drift * Math.sin(t * Math.PI);
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(Math.atan2(sink.y - y, sink.x - x));
        ctx.fillStyle = p.color;
        ctx.fillRect(0, 0, p.size + 18 * stretch * t, p.size);
        ctx.restore();
      }
      if (elapsed >= 249) target.classList.add('phase03-absorbed');
      if (elapsed < 300) operation.raf = requestAnimationFrame(draw);
    }
    draw();
  }

  function cancel(reason) {
    if (!active) return;
    active.cancelled = reason;
    active.transition?.skipTransition();
    active.controller.abort();
  }

  async function route(options, operation) {
    const { url, kind } = options;
    const staged = kind !== 'history';
    const { controller } = operation;
    const currentSite = document.querySelector('#site');
    let stage;
    let finish;
    let returningCard;
    let navigateAfterCleanup;
    try {
      if (staged) {
        currentSite.inert = true;
        currentSite.setAttribute('aria-busy', 'true');
      }
      mark('PREPARING', { prepareStart: clock() });
      const prepared = await wait(2000, 'prepare-timeout', () => prepare(url, controller.signal), controller.signal);
      if (!staged) {
        await activate(prepared, url, null, options, operation);
        mark('COMPLETED');
        return;
      }
      const rect = options.card?.getBoundingClientRect();
      const originalCard = safeCard(options.card);
      if (rect?.width) options.card.classList.add('phase03-moving-card');
      const points = kind === 'particle-return' ? [...currentSite.querySelectorAll('nav, h1, h2, p, img, figure')]
        .map(node => node.getBoundingClientRect()).filter(box => box.bottom > 0 && box.top < innerHeight) : [];
      stage = stageFor(kind);
      root.dataset.phase03 = kind;
      const style = getComputedStyle(root);
      root.style.setProperty('--phase03-background', style.getPropertyValue('--bg').trim() || style.getPropertyValue('--paper').trim() ||
        (root.dataset.theme === 'white' ? '#f7f7f7' : '#080808'));
      let result;
      operation.transition = document.startViewTransition(async () => {
        result = await activate(prepared, url, stage, options, operation);
        if (kind === 'eject' && result.target) {
          returningCard = result.target;
          returningCard.classList.add('phase03-moving-card');
        }
      });
      operation.transition.updateCallbackDone.catch(() => {});
      operation.transition.finished.catch(() => {});
      await wait(850, 'render-timeout', () => operation.transition.ready, controller.signal);
      if (kind === 'particle-return' && !result.target) throw new Error('particle-target-missing');
      const duration = kind === 'particle-return' ? 300 : 1600;
      finish = motion.start(kind, duration);
      mark('TRANSFERRING', { preparedAt: clock(), startedAt: clock(), duration });
      if (kind === 'particle-return') {
        mark('REVEALING', { revealedAt: clock() });
        playParticles(operation, stage, result.target, points);
      } else if (kind === 'eject') {
        mark('REVEALING', { revealedAt: clock() });
        playTransfer(operation, stage, safeCard(result.target), result.target?.getBoundingClientRect(), true);
      } else {
        playTransfer(operation, stage, originalCard, rect, false);
        operation.revealTimer = setTimeout(() => mark('REVEALING', { revealedAt: clock() }), 1056);
      }
      await wait(duration + 800, 'animation-timeout', () => Promise.all(operation.effects.map(effect => effect.finished)), controller.signal);
      finish();
      if (kind === 'particle-return') result.target.classList.add('phase03-absorbed');
      mark('COMPLETED', { endedAt: clock() });
    } catch (error) {
      finish?.(`fallback:${error.message}`);
      const cancelled = operation.cancelled || controller.signal.aborted;
      const missing = !options.history && error.message === 'document-not-found';
      const offline = !options.history && !cancelled && !operation.pageReady &&
        error.message === 'document-fetch-failed' && navigator.onLine === false;
      mark(cancelled ? 'CANCELLED' : 'FALLBACK', {
        reason: operation.cancelled || error.message,
        recovery: operation.pageReady ? 'destination-ready' : cancelled ? 'operation-interrupted' : (missing || offline) ? 'source-ready' : 'native-navigation'
      });
      if (missing || offline) {
        currentSite.querySelector('[data-transition-error]')?.remove();
        const notice = document.createElement('p');
        notice.dataset.transitionError = '';
        notice.setAttribute('role', 'alert');
        notice.textContent = offline ? 'オフラインです。接続を確認してからもう一度お試しください。' : '移動先のページが見つかりませんでした。';
        currentSite.querySelector('main')?.prepend(notice);
      } else if (!cancelled && !operation.pageReady) {
        navigateAfterCleanup = (!operation.activePage && options.fallback) || (() => location.reload());
      }
    } finally {
      cleanup(operation, { stage, sourceCard: options.card, returningCard, navigates: Boolean(navigateAfterCleanup) });
      if (navigateAfterCleanup) {
        keepFallback();
        navigateAfterCleanup();
      }
    }
  }

  function run(options) {
    if (active) return true;
    const { url, kind, id } = options;
    const reason = unavailable() || (!allowed(url) ? 'page-not-eligible' : null);
    const method = reason ? 'native-r4' : 'view-transition';
    trace = { version, from: location.href, to: url.href, kind, id, method, state: 'IDLE', clickedAt: clock(), events: [] };
    if (method !== 'view-transition') {
      mark('FALLBACK', { reason });
      keepFallback();
      return false;
    }
    clearTimeout(scrollTimer);
    saveScroll();
    const operation = { controller: new AbortController(), effects: [] };
    active = operation;
    operation.promise = route(options, operation);
    return true;
  }

  window.phantomTransition = {
    run,
    get busy() { return Boolean(active); },
    environment: () => ({ version, supported: hasView, reason: unavailable() }),
    cleanup: cleanupStatus,
    diagnostic: () => trace ? structuredClone(trace) : null
  };
  if (!http || !hasView) return;
  history.scrollRestoration = 'manual';
  history.replaceState({ ...history.state, phase03: true }, '');
  addEventListener('scroll', () => {
    if (active) return;
    clearTimeout(scrollTimer);
    scrollTimer = setTimeout(() => { if (!active) saveScroll(); }, 120);
  }, { passive: true });
  addEventListener('popstate', async event => {
    clearTimeout(scrollTimer);
    const url = new URL(location.href);
    if (!event.state?.phase03 || !allowed(url)) return;
    const current = new URL(pageAddress);
    if (!active && current.pathname === url.pathname && current.search === url.search) {
      pageAddress = url.href;
      return;
    }
    if (active) {
      const previous = active;
      cancel('history');
      await previous.promise;
    }
    if (location.href !== url.href || active) return;
    trace = { version, to: url.href, kind: 'history', method: 'same-document', state: 'IDLE', events: [] };
    active = { controller: new AbortController(), effects: [] };
    active.promise = route({ url, kind: 'history', history: true }, active);
  });
  addEventListener('resize', () => { if (active?.transition) cancel('resize'); });
  document.addEventListener('visibilitychange', () => { if (document.hidden && active) cancel('tab-hidden'); });
  document.addEventListener('phantom-motion-change', () => { if (active && !motion.enabled) cancel('site-motion-change'); });
})();
