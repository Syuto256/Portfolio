'use strict';

window.phantomMount = function mountPhantom(route = {}) {
  const lifecycle = new AbortController();
  const signal = lifecycle.signal;
  const listen = (target, type, handler, options = {}) => {
    target.addEventListener(type, handler, typeof options === "boolean" ? { capture: options, signal } : { ...options, signal });
  };
  window.phantomUnmount = () => lifecycle.abort();
  const root = document.documentElement;
  const { body } = document;
  const assetVersion = '20261212-p07-r1';
  const query = new URLSearchParams(location.search);
  const white = root.dataset.theme === 'white';
  const motion = window.phantomMotionControl;
  if (!motion) return;
  const replayBoot = query.get('boot') === 'replay';
  const page = body.dataset.page;
  const navigation = route.soft ? { type: 'soft' } : performance.getEntriesByType('navigation')[0];
  const site = document.querySelector('#site');
  if (!site) return;
  const layer = document.querySelector('.transition-layer');
  const homeHref = 'index.html?view=home';
  const homeReturnKey = 'phantom-home-return';
  const primaryPages = /^(?:index|rom|works|license|analyses|proposals|profile|game-[a-z0-9-]+|(?:analysis|proposal)-[a-z0-9-]+)\.html$/;
  const ordinaryClick = event => event.button === 0 && !(event.altKey || event.ctrlKey || event.metaKey || event.shiftKey);
  const basename = url => url.pathname.split('/').pop();
  const clamp = (value, low = 0, high = 1) => Math.min(high, Math.max(low, value));
  const number = value => String(value).padStart(2, '0');
  const turnDuration = 560;
  const slotAngle = 40;
  const transferDuration = 1200;
  const shiftDuration = 300;
  const detailTicket = 'phantom-detail-handoff';
  const detailTrace = { url: location.href, events: [] };
  function recordDetail(phase, reason) {
    detailTrace.events.push({ phase, reason, at: performance.timeOrigin + performance.now() });
    if (detailTrace.events.length > 20) detailTrace.events.shift();
  }
  window.phantomHandoff = () => ({ ...detailTrace, events: detailTrace.events.map(event => ({ ...event })), transition: window.phantomTransition?.diagnostic() });
  const bootTrace = {
    version: assetVersion,
    mode: 'pending',
    reason: 'initializing',
    url: location.href,
    query: { view: query.get('view'), module: query.get('module'), boot: query.get('boot') },
    navigation: navigation?.type ?? null,
    reducedMotion: motion.osReducedMotion,
    canAnimate: motion.enabled,
    bootPreference: motion.mode,
    states: [],
    visibility: [{ at: performance.now(), hidden: document.hidden }],
    errors: []
  };
  const bootReport = query.has('boot-debug') ? document.createElement('pre') : null;
  if (bootReport) {
    bootReport.id = 'phantom-boot-report';
    bootReport.hidden = true;
    body.append(bootReport);
  }
  root.dataset.bootVersion = assetVersion;
  window.phantomBoot = () => ({
    ...bootTrace,
    stylesheetVersion: getComputedStyle(root).getPropertyValue('--phantom-version').trim().replaceAll('"', ''),
    assets: performance.getEntriesByType('resource')
      .filter(entry => /\/(?:phantom\.(?:js|css)|motion\.js)(?:\?|$)/.test(entry.name))
      .map(entry => ({ file: entry.name.split('/').pop(), transferSize: entry.transferSize, decodedBodySize: entry.decodedBodySize }))
  });
  function recordBoot(values) {
    if (values.mode) root.dataset.bootMode = values.mode;
    if (values.state && values.state !== bootTrace.state) {
      root.dataset.bootState = values.state;
      bootTrace.states.push({ state: values.state, at: performance.now() });
    }
    Object.assign(bootTrace, values);
    if (bootReport) bootReport.textContent = JSON.stringify(window.phantomBoot());
  }
  listen(window, 'error', event => {
    if (bootTrace.errors.length >= 10) return;
    bootTrace.errors.push(event.message || `${event.target.tagName || 'asset'} load error`);
    recordBoot({});
  }, true);
  recordBoot({});

  let navigating = false;
  let navigationRun = 0;
  const orbit = createHomeOrbit();
  let finishBoot = () => false;
  signal.addEventListener('abort', () => finishBoot());
  motion.describe(() => {
    const card = document.querySelector('.carousel .module.selected');
    return {
      pageVersion: assetVersion,
      orbit: orbit && { ...orbit.state, targetAngle: orbit.targetAngle, selected: card?.dataset.module, plannedDuration: motion.enabled ? turnDuration : 0 },
      orbitMoving: orbit?.moving ?? false,
      cassetteTransition: card ? getComputedStyle(card).transitionDuration : null,
      available: {
        insert: motion.enabled && Boolean(document.querySelector('[data-insert], [data-module]')),
        eject: motion.enabled && page === 'detail',
        navigation: motion.enabled && Boolean(layer)
      },
      boot: { mode: bootTrace.mode, state: bootTrace.state, startAt: bootTrace.startAt ?? null,
        endAt: bootTrace.settledAt ?? null, fallback: bootTrace.fallback ?? null }
    };
  });

  function relative(url) {
    return `${basename(url)}${url.search}${url.hash}`;
  }

  function rememberHomeReturn(to) {
    if (basename(to) !== 'index.html') return;
    try {
      sessionStorage.setItem(homeReturnKey, JSON.stringify({ href: to.href, at: Date.now() }));
    } catch {
      // The referrer can still identify a same-site navigation.
    }
  }

  function homeReturnReason() {
    if (navigation?.type !== 'navigate') return '';
    try {
      const previous = JSON.parse(sessionStorage.getItem(homeReturnKey));
      sessionStorage.removeItem(homeReturnKey);
      if (previous?.href === location.href && Date.now() - previous.at < 20000) return 'internal-link';
    } catch {
      // Some browsers restrict storage for local files.
    }
    if (!document.referrer) return '';
    const previous = new URL(document.referrer);
    const sameDirectory = new URL('.', previous).href === new URL('.', location.href).href;
    const archivePage = /^(?:analyses|proposals|proposal-\d+|analysis-\d+|recovered(?:-\d+)?|faq|license)\.html$/;
    return sameDirectory && (primaryPages.test(basename(previous)) || archivePage.test(basename(previous)))
      ? 'same-site-referrer' : '';
  }

  function themed(href) {
    const url = new URL(href, location.href);
    if (white) url.searchParams.set('theme', 'white');
    url.searchParams.delete('motion');
    return relative(motion.route(url));
  }

  for (const source of document.querySelectorAll('[data-inverse]')) {
    source.media = white ? 'all' : 'not all';
  }
  const systemReturn = query.get('return');
  const systemHome = /^(works|analysis|proposal|profile)$/.test(page) && /^index\.html\?/.test(systemReturn || '')
    ? new URL(systemReturn, location.href) : null;
  if (systemHome?.searchParams.get('module') === `system-${page}` && !site.querySelector('main [data-return]')) {
    const eject = document.createElement('a');
    eject.className = 'back phase03-eject';
    eject.href = themed(systemHome.href);
    eject.setAttribute('data-return', '');
    eject.textContent = '← カセットを排出してHOMEへ';
    site.querySelector('main')?.prepend(eject);
  }
  for (const link of document.querySelectorAll('a[href]')) {
    const url = new URL(link.href);
    if (url.origin === location.origin && /^[a-z0-9-]+\.html$/.test(basename(url)) && !link.getAttribute('href').startsWith('#')) {
      const returnsToSystem = basename(url) === 'index.html' && systemHome?.searchParams.get('module') === `system-${page}`;
      link.href = themed(returnsToSystem ? systemHome.href : link.href);
    }
  }

  function remember(values) {
    try {
      history.replaceState({ ...history.state, ...values }, '');
    } catch {
      // The controls still work when history write access is restricted.
    }
  }

  function restored(key, fallback = '') {
    return history.state?.[key] ?? query.get(key) ?? fallback;
  }

  function returnAddress(id) {
    const url = new URL(page === 'home' ? homeHref : 'works.html', location.href);
    if (id) url.searchParams.set('module', id);
    if (page === 'works') {
      if (systemHome) url.searchParams.set('return', relative(systemHome));
      const form = document.querySelector('.shelf-tools');
      for (const field of form.elements) {
        if (field.value && (field.name !== 'sort' || field.value !== 'asc')) url.searchParams.set(field.name, field.value);
      }
      if (scrollY) url.searchParams.set('scroll', String(Math.round(scrollY)));
    }
    return themed(url.href);
  }

  function detailAddress(href, id) {
    const url = new URL(href, location.href);
    url.searchParams.set('return', returnAddress(id));
    return themed(url.href);
  }

  function createHomeOrbit() {
    const track = document.querySelector('.carousel');
    if (!track) return null;
    const element = track.querySelector('.orbit');
    const anchor = track.querySelector('.orbit-anchor');
    if (!element || !anchor) return null;
    const mobile = matchMedia('(max-width: 767px)');
    const state = { cx: 0, cy: 0, r: 0, angle: 0, angularVelocity: 0 };
    let turning = null;
    let finishTurn = null;
    let paintTurn;
    let targetAngle;
    let forming = false;

    function measure() {
      const box = track.getBoundingClientRect();
      return { cx: root.clientWidth, cy: box.top + box.height / 2, r: anchor.getBoundingClientRect().width / 2, box };
    }

    function layout(home = measure()) {
      track.style.setProperty('--orbit-x', `${home.cx - home.box.left}px`);
      track.style.setProperty('--orbit-controls-right', `${home.box.right - home.cx + (mobile.matches ? 12 : 22)}px`);
      if (!forming) {
        state.cx = home.cx;
        state.cy = home.cy;
        state.r = home.r;
      }
    }

    function spin(angle, angularVelocity) {
      state.angle = angle;
      state.angularVelocity = angularVelocity;
      element.style.setProperty('--orbit-angle', `${angle}deg`);
    }

    function form(cx, cy, r, reveal, home) {
      forming = true;
      state.cx = cx;
      state.cy = cy;
      state.r = r;
      // Keep the forming ring in the carousel's coordinate system through docking.
      element.style.setProperty('--ring-left', `${cx - home.box.left}px`);
      element.style.setProperty('--ring-top', `${cy - home.box.top}px`);
      element.style.setProperty('--ring-size', `${r * 2}px`);
      element.style.setProperty('--ring-reveal', `${reveal * 90}deg`);
    }

    function dock(home = measure()) {
      forming = false;
      layout(home);
      for (const key of ['--ring-left', '--ring-top', '--ring-size']) element.style.removeProperty(key);
      element.style.setProperty('--ring-reveal', '90deg');
    }

    function turn(delta, paint) {
      cancelAnimationFrame(turning);
      finishTurn?.('retargeted');
      finishTurn = motion.start('orbit-turn', turnDuration);
      paintTurn = paint;
      const from = state.angle;
      targetAngle = (targetAngle ?? from) + delta;
      const distance = targetAngle - from;
      const duration = turnDuration / 1000;
      const initialVelocity = state.angularVelocity;
      const start = performance.now();
      function draw(now) {
        const progress = clamp((now - start) / (duration * 1000));
        const [position, slope] = turnCurve(progress);
        // The correction preserves inherited velocity at zero and vanishes at rest.
        const correction = initialVelocity * duration;
        const tail = (1 - progress) ** 4;
        turning = progress < 1 ? requestAnimationFrame(draw) : null;
        if (turning === null) spin(targetAngle, 0);
        else spin(from + distance * position + correction * progress * tail,
          (distance * slope + correction * tail - 4 * correction * progress * (1 - progress) ** 3) / duration);
        paint(state.angle);
        if (turning === null) finishTurn();
      }
      turning = requestAnimationFrame(draw);
    }

    layout();
    if ('ResizeObserver' in window) {
      const observer = new ResizeObserver(() => layout());
      observer.observe(track);
      observer.observe(site);
      signal.addEventListener('abort', () => observer.disconnect());
    }
    listen(window, 'resize', () => layout());
    listen(document, 'phantom-motion-change', () => {
      if (!motion.enabled && turning !== null) {
        cancelAnimationFrame(turning);
        finishTurn('site-preference');
        turning = null;
        spin(targetAngle, 0);
        paintTurn(state.angle);
        targetAngle = null;
      }
    });
    signal.addEventListener('abort', () => cancelAnimationFrame(turning));
    return { state, measure, spin, form, dock, turn, get moving() { return turning !== null; },
      get targetAngle() { return targetAngle ?? null; } };
  }

  function turnCurve(progress) {
    const advancing = progress <= .75;
    const segment = advancing ? .75 : .25;
    const t = (progress - (advancing ? 0 : .75)) / segment;
    const from = advancing ? 0 : 1.04;
    const change = advancing ? 1.04 : -.04;
    return [from + change * t * t * (3 - 2 * t), change * 6 * t * (1 - t) / segment];
  }

  function carousel() {
    const ring = document.querySelector('.carousel');
    if (!ring) return;
    const cards = [...ring.querySelectorAll('[data-module]')];
    const slides = [...document.querySelectorAll('[data-preview]')];
    const output = ring.querySelector('output');
    const count = cards.length;
    let index = Math.max(0, cards.findIndex(card => card.dataset.module === restored('module')));
    let cursor = index;
    let angleBase = 0;
    const wrap = value => ((value % count) + count) % count;

    function paint(position) {
      for (const [i, card] of cards.entries()) {
        const offset = wrap(i - position + count / 2) - count / 2;
        const distance = Math.abs(offset);
        const active = distance <= 1.08;
        if (!active && document.activeElement === card) ring.focus({ preventScroll: true });
        card.hidden = distance >= 2;
        card.tabIndex = active ? 0 : -1;
        card.toggleAttribute('inert', !active);
        if (card.hidden) continue;
        const fraction = clamp(distance);
        const radians = offset * slotAngle * Math.PI / 180;
        card.style.setProperty('--slot-cos', Math.cos(radians));
        card.style.setProperty('--slot-sin', Math.sin(radians));
        card.style.setProperty('--slot-scale', 1 - .36 * fraction);
        card.style.setProperty('--slot-tilt', `${12 * clamp(offset, -1, 1)}deg`);
        card.style.opacity = String(distance > 1 ? clamp(2 - distance) : 1);
      }
    }

    function select(next) {
      const selectedIndex = wrap(next);
      const clockwise = wrap(selectedIndex - index);
      const distance = clockwise > count / 2 || (clockwise === count / 2 && next < index) ? clockwise - count : clockwise;
      cursor += distance;
      if (distance && motion.enabled && orbit) {
        finishBoot(true);
        if (!orbit.moving) angleBase = orbit.state.angle + (cursor - distance) * slotAngle;
        orbit.turn(-distance * slotAngle, angle => paint((angleBase - angle) / slotAngle));
      } else if (!orbit?.moving) {
        paint(cursor);
      }
      index = selectedIndex;
      const selected = cards[index].dataset.module;
      remember({ module: selected });
      for (const [position, card] of cards.entries()) {
        card.classList.toggle('selected', position === index);
        if (position === index) card.setAttribute('aria-current', 'true');
        else card.removeAttribute('aria-current');
        card.href = detailAddress(card.href, card.dataset.module);
        slides[position].hidden = position !== index;
        const detail = slides[position].querySelector('[data-insert]');
        detail.href = card.href;
      }
      output.value = `${number(index + 1)} / ${number(count)}`;
    }

    ring.addEventListener('click', event => {
      if (!ordinaryClick(event)) return;
      const step = event.target.closest('[data-step]');
      const card = event.target.closest('[data-module]');
      if (step) select(index + Number(step.dataset.step));
      if (card && cards[index] !== card) {
        event.preventDefault();
        if (!card.hidden && !card.inert) select(cards.indexOf(card));
      }
    });
    ring.addEventListener('keydown', event => {
      if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
      event.preventDefault();
      select(index + (event.key === 'ArrowUp' ? -1 : 1));
      if (event.target.matches('[data-module]') && !cards[index].inert) cards[index].focus({ preventScroll: true });
    });

    let wheelTotal = 0;
    ring.addEventListener('wheel', event => {
      if (cards.length < 2 || event.ctrlKey || matchMedia('(pointer: coarse)').matches) return;
      if (Math.abs(event.deltaY) < Math.abs(event.deltaX)) return;
      event.preventDefault();
      const direction = Math.sign(event.deltaY);
      if (direction !== Math.sign(wheelTotal)) wheelTotal = 0;
      wheelTotal += event.deltaMode ? event.deltaY * 16 : event.deltaY;
      if (Math.abs(wheelTotal) >= 32) {
        select(index + direction);
        wheelTotal = 0;
      }
    }, { passive: false });

    let touch;
    let swipeSelected = false;
    let suppressClickUntil = 0;
    ring.addEventListener('touchstart', event => {
      swipeSelected = false;
      touch = event.touches.length === 1 && !event.target.closest('button') ? event.touches[0] : null;
    }, { passive: true });
    ring.addEventListener('touchmove', event => {
      if (!touch || event.touches.length !== 1 || cards.length < 2) return;
      // Keep the rest of this gesture on the ring until the finger lifts.
      if (swipeSelected) {
        if (event.cancelable) event.preventDefault();
        return;
      }
      const next = event.touches[0];
      const dy = next.clientY - touch.clientY;
      if (Math.abs(dy) > 14 && Math.abs(dy) > Math.abs(next.clientX - touch.clientX) * 1.35 && event.cancelable) {
        event.preventDefault();
        if (Math.abs(dy) < 36) return;
        select(index + (dy < 0 ? 1 : -1));
        suppressClickUntil = performance.now() + 450;
        swipeSelected = true;
      }
    }, { passive: false });
    for (const name of ['touchend', 'touchcancel']) ring.addEventListener(name, () => { touch = null; });
    ring.addEventListener('click', event => {
      if (performance.now() >= suppressClickUntil || event.detail === 0) return;
      event.preventDefault();
      event.stopImmediatePropagation();
    }, true);
    select(index);
  }

  function shelf() {
    const form = document.querySelector('.shelf-tools');
    const grid = document.querySelector('.shelf');
    const cards = [...grid.querySelectorAll('[data-module]')];
    const count = document.querySelector('.shelf-bar output');
    const empty = document.querySelector('.library .empty');
    const detail = document.querySelector('[data-shelf-detail]');
    const sort = new Intl.Collator('ja', { numeric: true });
    const canonical = text => text.normalize('NFKC').toLocaleLowerCase('ja').trim();
    const records = cards.map(card => ({
      card,
      number: Number(card.querySelector('.module-top strong').textContent),
      title: card.querySelector('.module-title').textContent,
      genre: card.dataset.genre
    }));
    let id = restored('module');

    function setSelection() {
      const selected = cards.find(card => !card.hidden && card.dataset.module === id);
      for (const card of cards) {
        card.classList.toggle('selected', card === selected);
        if (card === selected) card.setAttribute('aria-current', 'true');
        else card.removeAttribute('aria-current');
        card.href = detailAddress(card.href, card.dataset.module);
      }
      detail.hidden = !selected;
      if (selected) detail.href = selected.href;
      else detail.removeAttribute('href');
    }

    function update() {
      const q = form.elements.q.value;
      const genre = form.elements.genre.value;
      const order = form.elements.sort.value;
      const term = canonical(q);
      const ordered = [...records].sort((a, b) => {
        if (order === 'title') return sort.compare(a.title, b.title) || a.number - b.number;
        return order === 'desc' ? b.number - a.number : a.number - b.number;
      });
      let visible = 0;
      for (const record of ordered) {
        const matches = !term || canonical(record.title).includes(term) || (/^\d+$/.test(term) && record.number === Number(term));
        record.card.hidden = !matches || Boolean(genre && genre !== record.genre);
        if (!record.card.hidden) visible++;
        grid.append(record.card);
      }
      if (!cards.some(card => !card.hidden && card.dataset.module === id)) id = '';
      count.value = `${visible} 件`;
      empty.hidden = visible > 0;
      remember({ module: id, q, genre, sort: order });
      setSelection();
    }

    for (const field of form.elements) {
      const value = restored(field.name);
      if (!field.options || [...field.options].some(option => option.value === value)) field.value = value;
    }
    form.hidden = !cards.length;
    form.addEventListener('submit', event => event.preventDefault());
    form.addEventListener('input', update);
    grid.addEventListener('click', event => {
      const card = event.target.closest('[data-module]');
      if (!card || !ordinaryClick(event) || card.dataset.module === id) return;
      event.preventDefault();
      id = card.dataset.module;
      remember({ module: id });
      setSelection();
    });
    update();
    const restoreY = Number(restored('scroll'));
    if (restoreY > 0 && !route.soft) requestAnimationFrame(() => scrollTo(0, restoreY));
    listen(window, 'pagehide', () => remember({ scroll: scrollY }));
  }

  function getReturnLink() {
    const fallback = query.get('from') === 'shelf' ? 'works.html' : homeHref;
    const saved = query.get('return') || fallback;
    if (!/^(?:index|works)\.html(?:\?|$)/.test(saved)) return themed(fallback);
    return themed(saved);
  }

  if (page === 'home') carousel();
  if (page === 'works') shelf();
  if (page === 'detail') {
    for (const link of document.querySelectorAll('[data-return]')) {
      link.href = getReturnLink();
      if (basename(new URL(link.href)) === 'works.html') link.textContent = '← ALL GAMESへ戻る';
    }
  }

  for (const image of document.querySelectorAll('.preview-image img, .module-image img')) {
    const hideBroken = () => { image.hidden = true; };
    image.addEventListener('error', hideBroken);
    if (image.complete && !image.naturalWidth) hideBroken();
  }
  for (const video of document.querySelectorAll('video')) {
    signal.addEventListener('abort', () => video.pause(), { once: true });
    const toggle = video.parentElement.querySelector('.pv-toggle');
    if (!toggle) continue;
    toggle.addEventListener('click', async () => {
      if (!video.paused) return video.pause();
      video.muted = true;
      try { await video.play(); }
      catch { toggle.textContent = 'PVを再生できません'; }
    });
    for (const event of ['play', 'pause', 'ended']) {
      video.addEventListener(event, () => { toggle.textContent = video.paused || video.ended ? 'PVを再生' : 'PVを停止'; });
    }
  }

  async function within(ms, reason, work) {
    const controller = new AbortController();
    let timer;
    try {
      return await Promise.race([work(controller.signal), new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error(reason)), ms);
      })]);
    } finally {
      clearTimeout(timer);
      controller.abort();
    }
  }

  async function prepareDetail(url) {
    if (!location.protocol.startsWith('http')) {
      recordDetail('preparation-skipped', 'local-file');
      return;
    }
    recordDetail('prepare-start');
    try {
      await within(1700, 'prepare-timeout', async signal => {
        const response = await fetch(url, { signal, mode: 'same-origin' });
        if (!response.ok) throw new Error('detail-html-unavailable');
        const next = new DOMParser().parseFromString(await response.text(), 'text/html');
        const css = next.querySelector('link[rel="stylesheet"]:is([href^="phantom.css"], [href^="style.css"])');
        if (!/^(detail|works|analysis|proposal|profile)$/.test(next.body.dataset.page) || !css) throw new Error('detail-markup-unavailable');
        recordDetail('html-loaded');
        const preloadStyle = async () => {
          const stylesheet = await fetch(new URL(css.getAttribute('href'), url), { signal, mode: 'same-origin' });
          if (!stylesheet.ok || !(await stylesheet.text())) throw new Error('detail-css-unavailable');
          recordDetail('css-loaded');
        };
        const preloadImage = async () => {
          const src = next.querySelector('[data-world-image] img')?.getAttribute('src');
          if (!src) return;
          const imageURL = new URL(src, url);
          if (imageURL.origin !== location.origin) return;
          const image = new Image();
          signal.addEventListener('abort', () => image.removeAttribute('src'), { once: true });
          image.src = imageURL.href;
          await image.decode();
          recordDetail('preload-image-decoded');
        };
        await Promise.all([preloadStyle(), preloadImage()]);
      });
      recordDetail('prepared');
    } catch (error) {
      recordDetail('preparation-fallback', error.message);
    }
  }

  function sendDetailHandoff(url) {
    recordDetail('navigation');
    try {
      sessionStorage.setItem(detailTicket, JSON.stringify({ href: url.href, time: Date.now(), events: detailTrace.events }));
    } catch {
      recordDetail('fallback', 'handoff-storage-unavailable');
    }
  }

  async function revealDetail() {
    if (root.dataset.detailHandoff !== 'waiting') return;
    const overlay = document.querySelector('.detail-handoff');
    if (!overlay) return;
    const ticket = window.phantomDetailTicket;
    if (Array.isArray(ticket?.events)) detailTrace.events.unshift(...ticket.events);
    recordDetail('destination-script');
    site.inert = true;
    const image = document.querySelector('[data-world-image] img');
    const nextFrame = () => new Promise(requestAnimationFrame);
    let reveal;
    try {
      await within(2000, 'destination-timeout', async signal => {
        if (getComputedStyle(root).getPropertyValue('--phantom-version').trim().replaceAll('"', '') !== assetVersion) {
          throw new Error('destination-css-unavailable');
        }
        recordDetail('destination-css-ready');
        if (image) await image.decode();
        if (signal.aborted || root.dataset.detailHandoff !== 'waiting') return;
        recordDetail(image ? 'destination-image-decoded' : 'no-main-image');
        root.dataset.detailHandoff = 'revealing';
        await nextFrame();
        await nextFrame();
        if (signal.aborted || root.dataset.detailHandoff !== 'revealing') return;
        recordDetail('destination-frame-ready');
        if (motion.enabled) {
          reveal = overlay.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 140, fill: 'both' });
          await reveal.finished;
        }
      });
    } catch (error) {
      recordDetail('destination-fallback', error.message);
      if (image && (!image.complete || !image.naturalWidth)) image.hidden = true;
    } finally {
      delete root.dataset.detailHandoff;
      reveal?.cancel();
      site.inert = false;
      recordDetail('destination-interactive');
    }
  }

  function transfer(card, image, reverse = false) {
    const width = Math.min(innerWidth * .35, 143);
    const height = width * 1.13;
    const left = (innerWidth - width) / 2;
    const slotY = innerHeight * .78;
    const targetY = innerHeight * .19;
    let box = card?.getBoundingClientRect();
    if (reverse) {
      const geometry = (query.get('card') || '').split(',').map(Number);
      if (geometry.length === 4 && geometry.every(value => Number.isFinite(value) && Math.abs(value) <= 2)) {
        const [x, y, w, h] = geometry;
        if (w > 0 && h > 0) box = { left: x * innerWidth, top: y * innerHeight, width: w * innerWidth, height: h * innerHeight };
      }
    }
    const clone = card?.cloneNode(true) || document.createElement('span');
    if (!card) {
      clone.className = 'module';
      const face = document.createElement('span');
      face.className = 'module-face';
      const thumbnail = image?.cloneNode();
      if (thumbnail) face.append(thumbnail);
      const title = document.createElement('span');
      title.className = 'module-title';
      title.textContent = document.querySelector('main h1').textContent;
      face.append(title);
      clone.append(face);
    }
    clone.removeAttribute('href');
    clone.tabIndex = -1;
    const slot = document.createElement('span');
    slot.className = 'transfer-slot';
    const cover = document.createElement('span');
    cover.className = 'transfer-cover';
    layer.replaceChildren(cover, clone, slot);
    layer.className = 'transition-layer transfer';
    layer.hidden = false;
    body.classList.add('transferring');

    const settings = { duration: transferDuration, fill: 'both', direction: reverse ? 'reverse' : 'normal' };
    const animate = (element, keyframes) => element.animate(keyframes, settings);
    const dimension = value => `${Math.round(value)}px`;
    const origin = box?.width ? {
      left: clamp(box.left, 0, Math.max(0, innerWidth - box.width)),
      top: clamp(box.top, 0, Math.max(0, innerHeight - box.height)), width: box.width, height: box.height
    } : { left: left + innerWidth * .20, top: innerHeight * .46, width, height };
    animate(clone, [
      { left: dimension(origin.left), top: dimension(origin.top), width: dimension(origin.width), height: dimension(origin.height), clipPath: 'inset(0)', offset: 0 },
      { left: dimension(left), top: dimension(targetY), width: dimension(width), height: dimension(height), clipPath: 'inset(0)', offset: .34, easing: 'ease-in' },
      { left: dimension(left), top: dimension(slotY - height), width: dimension(width), height: dimension(height), clipPath: 'inset(0)', offset: .52 },
      { left: dimension(left), top: dimension(slotY), width: dimension(width), height: dimension(height), clipPath: 'inset(0 0 100% 0)', offset: .66 },
      { opacity: 0, offset: 1 }
    ]);
    animate(slot, [
      { transform: 'translate(-50%, 28vh)', offset: 0 },
      { transform: 'translate(-50%, -50%)', offset: .34 },
      { transform: 'translate(-50%, -50%)', offset: .66 },
      { transform: 'translate(-50%, -50%)', offset: 1 }
    ]);
    return animate(cover, [
      { opacity: 0, offset: 0 },
      { opacity: 0, offset: .66, easing: 'ease-in' },
      { opacity: 1, offset: 1 }
    ]).finished;
  }

  function clearTransitionLayer() {
    layer.hidden = true;
    for (const animation of layer.getAnimations({ subtree: true })) animation.cancel();
    layer.replaceChildren();
    layer.className = 'transition-layer';
    body.classList.remove('transferring');
  }

  function resetTransition() {
    navigationRun++;
    if (navigating) site.inert = false;
    navigating = false;
    clearTransitionLayer();
  }

  listen(document, 'click', async event => {
    if (event.defaultPrevented || !ordinaryClick(event)) return;
    const link = event.target.closest('a[href]');
    if (!link || link.target || link.hasAttribute('download')) return;
    const to = new URL(link.href);
    const current = new URL(location.href);
    if (to.origin !== current.origin || new URL('.', to).href !== new URL('.', current).href ||
        !primaryPages.test(basename(to)) || link.getAttribute('href').startsWith('#')) return;
    if (link.hasAttribute('aria-current') && !link.matches('[data-module]')) return;
    if (to.href === current.href) return;
    event.preventDefault();
    if (navigating || window.phantomTransition?.busy) return;
    const inserts = link.matches('[data-insert], [data-module], [data-article-card]');
    if (inserts && orbit?.moving) return;
    navigating = true;
    const run = ++navigationRun;
    finishBoot();
    motion.route(to);

    const returns = link.matches('[data-return]');
    const particle = link.getAttribute('data-particle-return');
    const article = link.getAttribute('data-article-card');
    const card = inserts ? (article ? link : document.querySelector('.module.selected')) : null;
    if (article) {
      to.searchParams.set('listScroll', String(Math.round(scrollY)));
      if (systemHome) to.searchParams.set('listReturn', relative(systemHome));
    } else if (inserts) to.searchParams.set('return', returnAddress(card?.dataset.module));
    if (particle) {
      to.searchParams.set('module', particle);
      const scroll = query.get('listScroll');
      if (scroll !== null) to.searchParams.set('scroll', scroll);
      const returnToHome = query.get('listReturn');
      if (returnToHome) to.searchParams.set('return', returnToHome);
    }
    if (card) {
      const box = card.getBoundingClientRect();
      to.searchParams.set('card', [box.left / innerWidth, box.top / innerHeight, box.width / innerWidth, box.height / innerHeight].map(value => value.toFixed(3)).join(','));
    }
    const previous = document.referrer ? new URL(document.referrer) : null;
    const canGoBack = returns && history.length > 1 && previous?.origin === current.origin &&
      (basename(previous) === basename(to) || (basename(previous) === 'rom.html' && basename(to) === 'index.html') || (!basename(previous) && basename(to) === 'index.html'));

    const kind = inserts ? 'insert' : returns ? 'eject' : 'data-shift';
    if ((inserts || returns || particle) && window.phantomTransition?.run({
      url: to, kind: particle ? 'particle-return' : kind, card,
      id: particle || article || card?.dataset.module || to.searchParams.get('module'),
      fallback: () => {
        rememberHomeReturn(to);
        if (inserts && motion.enabled) sendDetailHandoff(to);
        location.assign(to.href);
      }
    })) {
      navigating = false;
      return;
    }
    const duration = inserts || returns ? transferDuration : shiftDuration;
    const animated = motion.enabled;
    const finishTransition = motion.start(kind, animated ? duration : 0, {
      from: location.href, to: to.href, intent: particle ? 'particle-return' : kind,
      id: particle || article || card?.dataset.module || to.searchParams.get('module'),
      method: animated ? (inserts || returns ? 'native-r4' : 'native-data-shift') : 'native-direct'
    });
    const preparation = animated && inserts ? prepareDetail(to) : null;
    let timer;
    try {
      if (animated) {
        site.inert = true;
        let effect;
        if (inserts || returns) {
          const image = returns ? document.querySelector('[data-world-image] img') : null;
          effect = transfer(card, image, returns);
        } else {
          layer.hidden = false;
          layer.classList.add('shift');
          const animations = layer.getAnimations();
          if (!animations.length) throw new Error('shift-animation-unavailable');
          effect = Promise.all(animations.map(animation => animation.finished));
        }
        await Promise.race([effect, new Promise((_, reject) => {
          timer = setTimeout(() => reject(new Error('transition-timeout')), duration + 900);
        })]);
      }
      finishTransition(animated ? 'complete' : 'site-preference');
      if (preparation) {
        recordDetail('insert-finished');
        await preparation;
      }
    } catch (error) {
      if (navigationRun !== run) return finishTransition('interrupted');
      finishTransition(`fallback:${error.message || 'animation-failed'}`);
      clearTransitionLayer();
      site.inert = false;
    } finally {
      clearTimeout(timer);
    }
    if (navigationRun !== run) return;
    try {
      if (canGoBack) history.back();
      else {
        rememberHomeReturn(to);
        if (inserts && !layer.hidden) sendDetailHandoff(to);
        location.assign(to.href);
      }
    } catch (error) {
      motion.fault(kind, error.message || 'navigation-unavailable');
      resetTransition();
    }
    setTimeout(() => { if (navigationRun === run) resetTransition(); }, 3000);
  });

  // Keep the outgoing frame intact. A cached document resets when it becomes visible again.
  listen(window, 'pagehide', () => { navigationRun++; });
  listen(window, 'pageshow', event => { if (event.persisted) resetTransition(); });

  function animateBoot() {
    let visited = null;
    try { visited = sessionStorage.getItem('phantom-visited'); }
    catch { visited = 'unavailable'; }
    recordBoot({ visited });
    function skipBoot(reason, fallback = null) {
      delete root.dataset.bootPending;
      const now = performance.now();
      recordBoot({
        mode: fallback ? 'fallback' : 'skipped', state: fallback ? 'FALLBACK' : 'SKIPPED',
        reason, fallback, ending: fallback || reason, homeAt: now, settledAt: now
      });
    }
    if (page !== 'home') return skipBoot('non-home-page');
    if (route.soft) return skipBoot('soft-navigation');
    if (motion.mode === 'edit') return skipBoot('edit-mode');
    const rom = body.hasAttribute('data-rom');
    if (navigation?.type === 'back_forward') return skipBoot('history');
    const returnReason = !rom && !replayBoot ? homeReturnReason() : '';
    if (returnReason) return skipBoot(returnReason);
    const overlay = document.querySelector('.boot');
    const canvas = overlay?.querySelector('canvas');
    const context = canvas?.getContext('2d');
    const horse = document.querySelector('.brand-horse img');
    const skip = overlay?.querySelector('.boot-skip');
    const frame = overlay?.querySelector('.rom-frame');
    const bootPreference = motion.mode;
    const simple = bootPreference === 'reduced';
    const duration = 3000;
    const variant = rom ? 'qr' : 'normal';
    const reason = rom ? 'qr-entry' : replayBoot ? 'requested-replay' : navigation?.type === 'reload' ? 'reload' : 'external-entry';
    recordBoot({
      mode: bootPreference, state: 'PREPARING', variant, reason, duration,
      motionReason: motion.reason, preparationAt: performance.now()
    });
    if (!context || !skip || !frame || !horse) return skipBoot(reason, 'missing-boot-assets');
    const fg = getComputedStyle(root).getPropertyValue('--fg').trim();
    const mobile = matchMedia('(max-width: 767px)');
    const coastDuration = 2.2;
    const revealAt = simple ? duration / 1000 - .18 : 2.35;
    const moveAt = 1.90;
    const arriveAt = 2.35;
    const bootAngle = time => {
      const t = Math.max(0, time - 1.02);
      return (1.5 * t - .29 * t * t) * 360;
    };
    const bootVelocity = time => time < 1.02 ? 0 : (1.5 - .58 * (time - 1.02)) * 360;
    const particles = Array.from({ length: 156 }, () => ({
      x: Math.random(), y: Math.random(), drift: Math.random(), speed: Math.random(), size: Math.random()
    }));
    let raf;
    let ready = false;
    let stopped = false;
    let prepared = false;
    let width;
    let height;
    let start = null;
    let elapsed = 0;

    function sizeCanvas() {
      width = innerWidth;
      height = innerHeight;
      const dpi = Math.min(devicePixelRatio || 1, 2);
      canvas.width = Math.round(width * dpi);
      canvas.height = Math.round(height * dpi);
      context.setTransform(dpi, 0, 0, dpi, 0, 0);
    }

    function unlock(focus = false) {
      if (ready) return;
      ready = true;
      const restoreFocus = focus || document.activeElement === skip;
      overlay.hidden = true;
      site.inert = false;
      delete root.dataset.bootPending;
      body.classList.remove('boot-active', 'boot-enter');
      body.style.removeProperty('--home-reveal');
      if (restoreFocus) document.querySelector('main').focus({ preventScroll: true });
      recordBoot({ homeAt: performance.now(), homeElapsed: elapsed });
    }

    function finish(carrySpin = false, focus = false, ending = 'complete') {
      if (stopped) return false;
      stopped = true;
      const keepVelocity = carrySpin && ready;
      const state = bootTrace.fallback ? 'FALLBACK' : focus || (!ready && ending === 'pagehide') ? 'SKIPPED' : 'COMPLETED';
      cancelAnimationFrame(raf);
      orbit?.dock();
      if (!keepVelocity && orbit) orbit.spin(orbit.state.angle, 0);
      unlock(focus);
      removeEventListener('resize', sizeCanvas);
      document.removeEventListener('visibilitychange', visibilityChanged);
      removeEventListener('pagehide', leaving);
      finishBoot = () => false;
      recordBoot({ state, settledAt: performance.now(), settledElapsed: elapsed, ending: focus ? 'skip' : carrySpin ? 'input' : ending });
      return keepVelocity;
    }

    function leaving() {
      finish(false, false, 'pagehide');
    }

    function visibility() {
      if (document.hidden) {
        cancelAnimationFrame(raf);
        start = null;
      } else if (prepared && start === null && !stopped) {
        cancelAnimationFrame(raf);
        raf = requestAnimationFrame(draw);
      }
    }

    function visibilityChanged() {
      bootTrace.visibility.push({ at: performance.now(), hidden: document.hidden });
      recordBoot({});
      visibility();
    }

    function draw(now) {
      try {
        drawFrame(now);
      } catch (error) {
        recordBoot({ mode: 'fallback', fallback: 'draw-error', errors: [...bootTrace.errors, String(error)] });
        finish(false, false, 'draw-error');
      }
    }

    function drawFrame(now) {
      if (document.hidden || stopped) return;
      start ??= now - elapsed;
      if (bootTrace.startAt == null) recordBoot({ state: 'PLAYING', startAt: performance.now() });
      elapsed = now - start;
      const time = elapsed / 1000;
      if (elapsed >= duration) {
        if (simple || !orbit) return finish();
        if (!ready) {
          unlock();
          recordBoot({ state: 'AFTERGLOW' });
        }
        const coast = Math.min(time - 3, coastDuration);
        const speed = bootVelocity(3);
        orbit.spin(bootAngle(3) + speed * coast * (1 - coast / (2 * coastDuration)),
          speed * (1 - coast / coastDuration));
        if (coast === coastDuration) return finish();
        raf = requestAnimationFrame(draw);
        return;
      }

      const progress = clamp((time - revealAt) / (duration / 1000 - revealAt));
      body.style.setProperty('--home-reveal', progress);
      overlay.style.setProperty('--boot-opacity', 1 - progress);
      if (time >= revealAt && bootTrace.state !== 'HOME_REVEAL') {
        if (!simple) body.classList.add('boot-enter');
        const card = document.querySelector('.carousel .module.selected');
        const style = card && getComputedStyle(card);
        recordBoot({
          state: 'HOME_REVEAL', revealElapsed: elapsed,
          cassette: style && { animationName: style.animationName, animationDuration: style.animationDuration,
            transitionDuration: style.transitionDuration }
        });
      }
      const home = orbit?.measure();
      const targetX = width;
      const targetY = mobile.matches && home ? home.cy : height / 2;
      if (orbit) {
        if (simple || time >= arriveAt) {
          orbit.dock(home);
        } else {
          const shift = clamp((time - moveAt) / (arriveAt - moveAt));
          const blend = shift * shift * (3 - 2 * shift);
          const radius = mobile.matches ? home.r * 1.23 : Math.min(width * .29, height * .53);
          const formation = clamp((time - 1.02) / .88);
          const ringY = mobile.matches ? targetY - (radius - home.r) : targetY;
          orbit.form(targetX + (home.cx - targetX) * blend, ringY + (home.cy - ringY) * blend,
            radius + (home.r - radius) * blend, formation, home);
        }
        if (!simple) orbit.spin(bootAngle(time), bootVelocity(time));
      }

      context.clearRect(0, 0, width, height);
      const logoWidth = Math.min(width * .55, height * .56, 330);
      const logoHeight = logoWidth * (210 / 230);
      const x = (width - logoWidth) / 2;
      const y = (height - logoHeight) / 2;
      const heartX = x + logoWidth * 98 / 230;
      const heartY = y + logoHeight * 127 / 210;
      const beat = simple ? 0 : Math.max(0, 1 - Math.abs(time - .65) / .13);
      const loss = simple ? 0 : clamp((time - .8) / 1.1);
      context.fillStyle = fg;
      context.strokeStyle = fg;

      if (loss > 0) {
        for (const p of particles) {
          const flow = clamp((loss - p.x * .55) * (1.2 + p.speed));
          if (!flow) continue;
          const px = x + logoWidth * (1 - p.x * .74);
          const py = y + logoHeight * (.10 + p.y * .76);
          context.globalAlpha = Math.sin(flow * Math.PI) * (.18 + p.drift * .64);
          context.fillRect(px + (targetX - px) * flow, py + (targetY - py) * flow + (p.y - .5) * 37 * flow, 1 + p.size * 2, 1 + p.size * 2);
        }
      }
      context.globalAlpha = 1;
      if (horse.complete && horse.naturalWidth && loss < 1) {
        context.save();
        context.beginPath();
        context.rect(x, y, logoWidth * (1 - loss), logoHeight);
        context.clip();
        context.drawImage(horse, x, y, logoWidth, logoHeight);
        if (beat > 0) {
          context.save();
          context.beginPath();
          context.arc(heartX, heartY, logoWidth * .076, 0, Math.PI * 2);
          context.clip();
          context.translate(heartX, heartY);
          context.scale(1 + beat * .19, 1 + beat * .19);
          context.translate(-heartX, -heartY);
          context.drawImage(horse, x, y, logoWidth, logoHeight);
          context.restore();
          context.globalAlpha = beat * .38;
          context.beginPath();
          context.arc(heartX, heartY, logoWidth * (.095 + .07 * (1 - beat)), 0, Math.PI * 2);
          context.stroke();
        }
        context.restore();
      }

      frame.style.opacity = simple ? '.7' : String(.7 * (1 - clamp((time - .5) / .3)));
      raf = requestAnimationFrame(draw);
    }

    root.dataset.bootPending = 'preparing';
    site.inert = true;
    listen(document, 'visibilitychange', visibilityChanged);
    listen(window, 'pagehide', leaving, { once: true });
    skip.addEventListener('click', () => finish(false, true), { once: true });
    overlay.addEventListener('keydown', event => { if (event.key === 'Escape') skip.click(); });
    finishBoot = finish;

    async function prepare() {
      let timeout;
      try {
        await Promise.race([
          horse.decode(),
          new Promise((_, reject) => { timeout = setTimeout(() => reject(new Error('logo-timeout')), 1800); })
        ]);
        if (stopped) return;
        const home = orbit?.measure();
        if (document.querySelector('.carousel') && (!home || home.r <= 0)) throw new Error('orbit-unavailable');
        if (!horse.naturalWidth) throw new Error('logo-unavailable');
        sizeCanvas();
        prepared = true;
        recordBoot({
          preparedAt: performance.now(),
          logo: { complete: horse.complete, width: horse.naturalWidth, file: horse.currentSrc.split('/').pop() },
          preparedRadius: home?.r ?? null
        });
        overlay.hidden = false;
        body.classList.add('boot-active');
        delete root.dataset.bootPending;
        listen(window, 'resize', sizeCanvas);
        if (document.activeElement === body) skip.focus({ preventScroll: true });
        visibility();
      } catch (error) {
        if (stopped) return;
        const fallback = ['logo-timeout', 'logo-unavailable', 'orbit-unavailable'].includes(error.message)
          ? error.message : !horse.naturalWidth ? 'logo-decode-failed' : 'boot-preparation-failed';
        recordBoot({
          mode: 'fallback',
          fallback,
          logo: { complete: horse.complete, width: horse.naturalWidth, file: horse.currentSrc.split('/').pop() }
        });
        finish(false, false, fallback);
      } finally {
        clearTimeout(timeout);
      }
    }
    prepare();
  }

  function signatureDust() {
    const canvas = document.querySelector('.signature-dust');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const fg = getComputedStyle(root).getPropertyValue('--fg').trim();
    const particles = Array.from({ length: 35 }, () => [Math.random(), Math.random(), Math.random()]);
    let raf;
    function render(time) {
      const width = canvas.clientWidth;
      const height = canvas.clientHeight;
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
      }
      ctx.clearRect(0, 0, width, height);
      ctx.fillStyle = fg;
      for (const [seed, y, speed] of particles) {
        const p = (seed + time * (.00008 + speed * .0002)) % 1;
        ctx.globalAlpha = Math.sin(Math.PI * p) * (.20 + speed * .26);
        ctx.fillRect(width * (.61 + .38 * p), height * (.2 + y * .57), 1 + speed * 2, 1 + speed);
      }
      raf = requestAnimationFrame(render);
    }
    let visible = false;
    const update = () => {
      cancelAnimationFrame(raf);
      if (!motion.enabled) ctx.clearRect(0, 0, canvas.width, canvas.height);
      else if (visible && !document.hidden) raf = requestAnimationFrame(render);
    };
    const observer = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; update(); });
    observer.observe(canvas);
    signal.addEventListener('abort', () => { observer.disconnect(); cancelAnimationFrame(raf); });
    listen(document, 'visibilitychange', update);
    listen(document, 'phantom-motion-change', update);
    listen(window, 'pagehide', () => cancelAnimationFrame(raf));
    listen(window, 'pageshow', update);
  }

  function mountAddressCopy() {
    const button = site.querySelector('[data-address-copy]');
    if (!button) return;
    const address = site.querySelector('[data-address-select]');
    const status = site.querySelector('[data-copy-status]');
    let timer;
    let busy = false;
    button.hidden = false;
    signal.addEventListener('abort', () => clearTimeout(timer), { once: true });
    listen(button, 'click', async () => {
      if (busy) return;
      busy = true;
      clearTimeout(timer);
      button.setAttribute('aria-busy', 'true');
      address.hidden = true;
      status.textContent = 'コピー中…';
      try {
        const clipboard = navigator.clipboard;
        if (!clipboard?.writeText) throw new Error('clipboard-unavailable');
        await clipboard.writeText(address.value);
        if (signal.aborted) return;
        status.textContent = 'コピーしました';
        timer = setTimeout(() => { status.textContent = ''; }, 2500);
      } catch {
        if (signal.aborted) return;
        status.textContent = '自動コピーできません。下のアドレスを選択してコピーしてください。';
        address.hidden = false;
        address.focus({ preventScroll: true });
        address.select();
      } finally {
        busy = false;
        button.removeAttribute('aria-busy');
      }
    });
  }

  mountAddressCopy();
  window.phantomMountTerminals?.(site, signal);
  revealDetail();
  animateBoot();
  signatureDust();
};
window.phantomMount();
