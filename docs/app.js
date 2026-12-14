/* ===========================================================
   Poro 共通スクリプト
   - 設定パネル（走査線／タイプライター／高コントラスト）
   - システム時刻
   動き軽減はサイト共通設定を使用
   =========================================================== */
window.phantomMountLegacy = function mountLegacy() {
  const controller = new AbortController();
  const signal = controller.signal;
  const on = (target, type, handler) => target.addEventListener(type, handler, { signal });
  window.phantomUnmountLegacy = () => controller.abort();
  if (!document.body.matches('[data-legacy-page]')) return;
  var root = document.documentElement;
  var motion = window.phantomMotionControl;
  motion?.describe(() => ({
    pageVersion: '20261212-p07-r1',
    orbit: null,
    cassetteTransition: null,
    available: { insert: false, eject: false, navigation: false },
    typewriter: Boolean(motion.enabled && innerWidth >= 768 && document.querySelector('[data-typewriter]'))
  }));

  // 企画書などからPHANTOM ENGINEへ戻るときも入口の配色を引き継ぐ。
  var portalSettings = new URLSearchParams(location.search);
  var whiteEntrance = portalSettings.get('theme') === 'white';
  document.querySelectorAll('a[href]').forEach(function (link) {
    var href = link.getAttribute('href');
    if (!/^[a-z0-9-]+\.html(?:[?#]|$)/i.test(href)) return;
    var url = new URL(href, location.href);
    if (url.pathname.endsWith('/index.html')) url.searchParams.set('view', 'home');
    if (whiteEntrance) url.searchParams.set('theme', 'white');
    motion?.route(url);
    link.href = url.href;
  });
  // file: navigation can omit the referrer even when leaving a site page.
  on(document, 'click', function (event) {
    if (event.defaultPrevented || event.button !== 0 || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    var link = event.target.closest('a[href]');
    if (!link || link.target || link.hasAttribute('download')) return;
    var url = new URL(link.href);
    if (!url.pathname.endsWith('/index.html') || url.searchParams.get('view') !== 'home' ||
        new URL('.', url).href !== new URL('.', location.href).href) return;
    try {
      sessionStorage.setItem('phantom-home-return', JSON.stringify({ href: url.href, at: Date.now() }));
    } catch {
      // The destination can still check the referrer.
    }
  });

  /* ---- システム時刻 ---- */
  var hm = document.getElementById('hm');
  var ymd = document.getElementById('ymd');
  if (hm && ymd) {
    var p = function (n) { return String(n).padStart(2, '0'); };
    var tick = function () {
      var d = new Date();
      var w = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'][d.getDay()];
      hm.textContent = p(d.getHours()) + ':' + p(d.getMinutes());
      ymd.textContent = d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + ' ' + w;
    };
    tick();
    const clock = setInterval(tick, 15000);
    signal.addEventListener('abort', () => clearInterval(clock));
  }

  /* ---- 設定パネル ---- */
  var btn = document.getElementById('cfgBtn');
  var cfg = document.getElementById('cfg');
  if (btn && cfg) {
    btn.addEventListener('click', function () {
      var open = cfg.classList.toggle('open');
      cfg.hidden = !open;
      btn.setAttribute('aria-expanded', open ? 'true' : 'false');
    });
  }

  var optScan = document.getElementById('optScan');
  if (optScan) {
    optScan.addEventListener('change', function () {
      root.classList.toggle('scan-on', this.checked);
    });
  }

  var optHc = document.getElementById('optHc');
  if (optHc) {
    optHc.addEventListener('change', function () {
      root.classList.toggle('hc', this.checked);
    });
  }

  /* ---- タイプライター（デフォルトOFF） ---- */
  var say = document.querySelector('[data-typewriter]');
  var optTw = document.getElementById('optTw');
  if (say && optTw) {
    var lines = [].map.call(say.children, function (el) { return el.textContent; });
    var typewriterTimer = null;

    var stop = function () {
      if (typewriterTimer) { clearInterval(typewriterTimer); typewriterTimer = null; }
      [].forEach.call(say.children, function (el, i) {
        el.textContent = lines[i];
        el.classList.remove('tw');
      });
    };

    signal.addEventListener('abort', stop);
    optTw.addEventListener('change', function () {
      if (!this.checked) { stop(); return; }
      if (!motion?.enabled || window.innerWidth < 768) { this.checked = false; return; }

      [].forEach.call(say.children, function (el) {
        el.textContent = '';
        el.classList.add('tw', 'done');
      });

      var li = 0, ci = 0;
      typewriterTimer = setInterval(function () {
        if (li >= lines.length) { stop(); return; }
        say.children[li].textContent = lines[li].slice(0, ++ci);
        if (ci >= lines[li].length) { li++; ci = 0; }
      }, 28);
    });

    /* 画面のどこをクリックしても全文を即座に表示する */
    on(document, 'click', function () { if (typewriterTimer) stop(); });
    on(document, 'phantom-motion-change', function () {
      if (!motion.enabled) { optTw.checked = false; stop(); }
    });
  }

  /* ---- ホームの展示ケース ---- */
  var showcase = document.getElementById('showcase');
  if (showcase) {
    var slides = [].slice.call(showcase.querySelectorAll('[data-showcase-slide]'));
    var selectors = [].slice.call(showcase.querySelectorAll('[data-showcase-select]'));
    var count = document.getElementById('showcase-count');
    var status = document.getElementById('showcase-status');
    var pause = document.getElementById('showcase-pause');
    var current = 0;
    var showcaseTimer = null;
    var stopped = false;

    function renderShowcase(announce) {
      slides.forEach(function (slide, index) {
        var active = index === current;
        slide.classList.toggle('is-active', active);
        slide.setAttribute('aria-hidden', active ? 'false' : 'true');
        if ('inert' in slide) slide.inert = !active;
      });
      selectors.forEach(function (button, index) {
        button.setAttribute('aria-pressed', index === current ? 'true' : 'false');
      });
      count.textContent = String(current + 1).padStart(2, '0') + ' / ' + String(slides.length).padStart(2, '0');
      if (announce) status.textContent = '展示を選択しました';
    }

    function scheduleShowcase() {
      if (showcaseTimer) { clearTimeout(showcaseTimer); showcaseTimer = null; }
      pause.disabled = !motion?.enabled;
      var inactive = stopped || pause.disabled;
      pause.textContent = inactive ? '自動切替を開始' : '自動切替を停止';
      status.textContent = inactive ? '自動切替は停止中' : '12秒ごとに切り替え';
      if (inactive || document.hidden || slides.length < 2) return;
      showcaseTimer = setTimeout(function () {
        current = (current + 1) % slides.length;
        renderShowcase(false);
        scheduleShowcase();
      }, 12000);
    }

    function selectShowcase(index) {
      current = (index + slides.length) % slides.length;
      renderShowcase(true);
      scheduleShowcase();
    }

    selectors.forEach(function (button, index) {
      button.addEventListener('click', function () { selectShowcase(index); });
    });
    document.getElementById('showcase-prev').addEventListener('click', function () { selectShowcase(current - 1); });
    document.getElementById('showcase-next').addEventListener('click', function () { selectShowcase(current + 1); });
    pause.addEventListener('click', function () { stopped = !stopped; scheduleShowcase(); });
    on(document, 'visibilitychange', scheduleShowcase);
    on(document, 'phantom-motion-change', scheduleShowcase);
    on(window, 'pagehide', function () { if (showcaseTimer) clearTimeout(showcaseTimer); });
    signal.addEventListener('abort', () => clearTimeout(showcaseTimer));
    renderShowcase(false);
    scheduleShowcase();
  }
};
window.phantomMountLegacy();
