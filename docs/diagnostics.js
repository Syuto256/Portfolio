'use strict';

(() => {
  const version = '20261212-p07-r1';
  const root = document.documentElement;
  const dev = location.protocol === 'file:' || ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);
  const pageName = /^(?:index|rom|works|profile|analyses|proposals|faq|license|recovered(?:-\d+)?|(?:game|analysis|proposal)-[a-z0-9-]+)\.html$/;
  const cassetteId = /^(?:work-[a-z0-9-]+|system-(?:works|analysis|proposal|profile)|(?:analysis|proposal)-\d+)$/;
  const effects = { insert: 'D1', eject: 'E1', 'particle-return': 'Q4', 'data-shift': 'DATA SHIFT', history: '履歴復元' };
  const methods = ['view-transition', 'native-r4', 'native-data-shift', 'native-direct', 'same-document'];
  const states = ['IDLE', 'PREPARING', 'PLAYING', 'HOME_REVEAL', 'AFTERGLOW', 'TRANSFERRING', 'REVEALING', 'COMPLETED', 'FALLBACK', 'CANCELLED', 'SKIPPED'];
  const reasons = {
    'file-protocol': 'HTMLファイルを直接開いているため、D1・E1・Q4は利用できません。サイトを起動.batから起動してください。',
    'view-transition-unsupported': 'このブラウザーは同一ページのView Transitionに対応していません。',
    'motion-preference': 'サイトの演出設定により、正式演出を省略します。',
    'page-not-eligible': 'このページは正式演出の対象外です。',
    'assets-unavailable': '必要なJavaScriptまたはCSSを確認できませんでした。',
    'asset-version-mismatch': '読み込まれたJavaScriptとCSSの版が一致していません。',
    'image-decode-failed': '移動先の画像を読み込めませんでした。',
    'document-not-found': '移動先のHTMLが見つかりませんでした。',
    'document-unavailable': '移動先のHTMLを取得できませんでした。',
    'document-fetch-failed': '移動先のHTMLの取得に失敗しました。',
    'page-version-or-markup': '移動先のHTMLの構造または版を確認できませんでした。',
    'prepare-timeout': '移動先の準備が時間内に完了しませんでした。',
    'render-timeout': '移動先の描画準備が時間内に完了しませんでした。',
    'animation-timeout': '演出が時間内に完了しませんでした。',
    'particle-target-missing': '粒子の吸収先を取得できませんでした。',
    'canvas-unavailable': '粒子描画に必要なCanvasを使えませんでした。',
    'stylesheet-unavailable': '移動先のCSSを読み込めませんでした。',
    'computed-stylesheet-version': '移動先に適用されたCSSの版が一致しません。',
    'missing-boot-assets': '起動に必要な素材が見つかりませんでした。',
    'logo-timeout': 'ロゴの読み込みが時間内に完了しませんでした。',
    'logo-unavailable': '起動ロゴを読み込めませんでした。',
    'orbit-unavailable': '円環の描画領域を取得できませんでした。',
    'draw-error': '起動中の描画処理でエラーが発生しました。',
    'detail-html-unavailable': '詳細ページのHTMLを取得できませんでした。',
    'detail-markup-unavailable': '詳細ページの構造を確認できませんでした。',
    'detail-css-unavailable': '詳細ページのCSSを取得できませんでした。',
    'destination-css-unavailable': '詳細ページに適用されたCSSを確認できませんでした。',
    'destination-timeout': '詳細ページの描画準備が時間内に完了しませんでした。',
    'preparation-timeout': '詳細ページの準備が時間内に完了しませんでした。',
    'transition-timeout': '互換演出が時間内に完了しませんでした。',
    'shift-animation-unavailable': 'DATA SHIFTの描画を開始できませんでした。',
    'site-preference': 'サイトの演出設定により、演出を省略しました。',
    'site-motion-change': '演出設定が変更され、遷移を中断しました。',
    'tab-hidden': 'タブが非表示になり、遷移を中断しました。',
    resize: '表示領域が変わり、遷移を中断しました。',
    history: 'ブラウザーの履歴操作が優先されました。',
    interrupted: '遷移を中断しました。',
    cancelled: '遷移を中断しました。',
    unknown: '詳細な理由は取得できませんでした。'
  };
  const known = (value, values) => values.includes(value) ? value : null;
  const digits = value => Number.isFinite(value) ? Math.round(value * 10) / 10 : null;
  const interval = (start, end) => Number.isFinite(start) && Number.isFinite(end) && end >= start ? digits(end - start) : null;
  const code = value => {
    if (!value) return null;
    const reason = String(value).replace(/^fallback:/, '');
    if (reason === 'The source image cannot be decoded.') return 'image-decode-failed';
    if (reason === 'Failed to fetch') return 'document-fetch-failed';
    return Object.hasOwn(reasons, reason) ? reason : 'unknown';
  };
  const asset = value => typeof value === 'string' && /^\d{8}-(?:p\d{2}(?:-r\d+)?|r\d+)$/.test(value) ? value : null;
  const id = value => typeof value === 'string' && cassetteId.test(value) ? value : null;

  // Share only a site filename and protocol, never a host, filesystem path or query.
  function page(value) {
    if (typeof value !== 'string') return null;
    try {
      const url = new URL(value, location.href);
      const name = url.pathname.split('/').at(-1) || 'index.html';
      const protocol = known(url.protocol.slice(0, -1), ['http', 'https', 'file']);
      return pageName.test(name) && protocol ? { name, protocol } : null;
    } catch { return null; }
  }

  function legacyTransition(last) {
    if (!last?.to) return null;
    const intent = last.intent || last.kind;
    return {
      from: last.from, to: last.to, kind: intent, id: last.id, method: last.method,
      clickedAt: last.timeOrigin + last.startAt,
      startedAt: last.timeOrigin + last.startAt,
      endedAt: Number.isFinite(last.endAt) ? last.timeOrigin + last.endAt : null,
      duration: last.duration,
      state: !last.ending ? 'TRANSFERRING' : last.ending === 'interrupted' ? 'CANCELLED' :
        last.ending === 'complete' && intent === 'data-shift' ? 'COMPLETED' : 'FALLBACK',
      reason: last.ending !== 'complete' ? last.ending : null
    };
  }

  function collect() {
    const boot = window.phantomBoot?.();
    const motion = window.phantomMotion?.();
    const handoff = window.phantomHandoff?.();
    const environment = window.phantomTransition?.environment?.();
    const css = getComputedStyle(root);
    const versions = {
      expected: version,
      javascript: asset(boot?.version),
      css: asset(css.getPropertyValue('--phantom-version').trim().replaceAll('"', '')),
      motion: asset(motion?.version),
      transition: asset(environment?.version),
      transitionCss: asset(css.getPropertyValue('--phantom-transition-version').trim().replaceAll('"', '')),
      diagnosticsCss: asset(css.getPropertyValue('--phantom-diagnostics-version').trim().replaceAll('"', ''))
    };
    const protocol = page(location.href)?.protocol || known(location.protocol.slice(0, -1), ['http', 'https', 'file']);
    const supported = typeof document.startViewTransition === 'function';
    const required = [versions.javascript, versions.css, versions.motion, versions.transition, versions.transitionCss, versions.diagnosticsCss];
    const reason = environment?.reason ||
      (protocol === 'file' ? 'file-protocol' : !supported ? 'view-transition-unsupported' : null) ||
      (!environment && !document.querySelector('script[src^="transition.js"]') ? 'page-not-eligible' : null) ||
      (!required.every(Boolean) ? 'assets-unavailable' : !required.every(item => item === version) ? 'asset-version-mismatch' : null);
    const orbit = motion?.orbit;
    const turn = motion?.recent?.findLast(event => event.kind === 'orbit-turn');
    const last = motion?.recent?.findLast(event => event.to) || motion?.lastTransition;
    const rich = handoff?.transition;
    const native = legacyTransition(last);
    const trace = native?.kind === 'data-shift' && (!rich || native.clickedAt > (rich.clickedAt ?? 0)) ? native : rich || native;
    const handoffEvents = handoff?.events || [];
    const fallback = handoffEvents.findLast(item => item.phase === 'destination-fallback' || item.phase === 'preparation-fallback');
    const destination = handoffEvents.findLast(item => item.phase === 'destination-interactive');
    const isNative = trace && trace.method !== 'view-transition';
    const name = Object.hasOwn(effects, trace?.kind) ? effects[trace.kind] : null;
    const status = known(trace?.state, states);
    const cleanup = window.phantomTransition?.cleanup?.() ?? {};
    const residue = trace?.cleanupWarning === 'transition-residue' ||
      (!cleanup.cleanupPending && cleanup.cleanupCompleted === false);
    const outcome = status === 'COMPLETED' ? (residue ? '後処理の異常' : '成功') : status === 'FALLBACK' ? '互換動作・復旧' :
      status === 'CANCELLED' ? '中断' : status ? '進行中' : null;
    const transition = trace ? {
      from: page(trace.from), to: page(trace.to), cassette: id(trace.id), animation: name,
      method: known(trace.method, methods), state: status, outcome,
      preparationMs: interval(trace.prepareStart, trace.preparedAt),
      plannedMs: digits(trace.duration),
      elapsedMs: interval(trace.startedAt, trace.endedAt),
      unlockMs: interval(trace.clickedAt, trace.unlockedAt ?? (isNative ? destination?.at : null)),
      reason: code(trace.reason || (isNative ? fallback?.reason : null)),
      recoveryReason: isNative ? code(fallback?.reason) : null
    } : {};
    const particles = trace?.kind === 'particle-return' ? {
      count: digits(trace.particles), target: trace.sink ? id(trace.id) : null,
      x: digits(trace.sink?.x), y: digits(trace.sink?.y),
      measuredMs: transition.elapsedMs, result: outcome
    } : {};
    return {
      versions,
      environment: { page: page(location.href)?.name ?? null, protocol, viewTransition: supported,
        theme: root.dataset.theme === 'white' ? 'WHITE DIMENSION' : 'BLACK DIMENSION',
        requiredAssetsMatched: required.every(item => item === version), formalAnimationAvailable: !reason, reason },
      motion: { mode: known(motion?.mode, ['full', 'reduced', 'edit'])?.toUpperCase() ?? null,
        osReducedMotion: typeof motion?.osReducedMotion === 'boolean' ? motion.osReducedMotion : null,
        reason: known(motion?.reason, ['full-default', 'viewer-preference', 'legacy-boot-preference', 'edit-mode']) },
      boot: { state: known(boot?.state, states), variant: known(boot?.variant, ['normal', 'qr']),
        plannedMs: digits(boot?.duration), measuredMs: digits(boot?.homeElapsed),
        afterglowMs: interval(boot?.homeElapsed, boot?.settledElapsed),
        skipped: boot?.state ? boot.state === 'SKIPPED' : null,
        reason: code(boot?.fallback) },
      orbit: { cassette: id(orbit?.selected), angle: digits(orbit?.angle), targetAngle: digits(orbit?.targetAngle),
        moving: orbit ? motion.orbitMoving : null, plannedMs: digits(orbit?.plannedDuration),
        measuredMs: interval(turn?.startAt, turn?.endAt) },
      transition,
      particles,
      cleanup
    };
  }

  let panel;
  let enabled = false;
  let timer;
  let previousFocus;
  const readouts = new Map();

  function format(value, suffix) {
    if (value == null) return '未計測／取得不可';
    if (typeof value === 'boolean') return value ? 'はい' : 'いいえ';
    if (typeof value === 'object') return value.name + ' (' + value.protocol + ')';
    return String(value) + (suffix || '');
  }

  const groups = [
    ['基本情報', 'environment', [['ページ','page'], ['接続','protocol'], ['View Transition','viewTransition'], ['テーマ','theme'], ['必要アセットの版一致','requiredAssetsMatched'], ['正式演出を利用可能','formalAnimationAvailable'], ['利用条件','reason']]],
    ['バージョン', 'versions', [['アセット','expected'], ['JavaScript','javascript'], ['CSS','css'], ['演出制御JS','motion'], ['遷移JS','transition'], ['遷移CSS','transitionCss'], ['診断CSS','diagnosticsCss']]],
    ['演出設定', 'motion', [['モード','mode'], ['OSの動き軽減','osReducedMotion'], ['選択理由','reason']]],
    ['起動演出', 'boot', [['状態','state'], ['入口','variant'], ['設定時間','plannedMs',' ms'], ['起動実測','measuredMs',' ms'], ['余韻実測','afterglowMs',' ms'], ['スキップ','skipped'], ['フォールバック','reason']]],
    ['円環操作', 'orbit', [['選択','cassette'], ['角度','angle','°'], ['目標角度','targetAngle','°'], ['回転中','moving'], ['設定時間','plannedMs',' ms'], ['実測','measuredMs',' ms']]],
    ['ページ遷移', 'transition', [['遷移元','from'], ['遷移先','to'], ['カセット','cassette'], ['演出','animation'], ['方式','method'], ['状態','state'], ['結果','outcome'], ['準備','preparationMs',' ms'], ['設定時間','plannedMs',' ms'], ['演出実測','elapsedMs',' ms'], ['操作解放まで','unlockMs',' ms'], ['フォールバック','reason'], ['復旧の詳細','recoveryReason']]],
    ['粒子還元', 'particles', [['粒子数','count'], ['吸収先','target'], ['吸収先 X','x',' px'], ['吸収先 Y','y',' px'], ['実測','measuredMs',' ms'], ['実行結果','result']]],
    ['遷移の後処理', 'cleanup', [['後処理完了','cleanupCompleted'], ['処理中','cleanupPending'], ['残留ステージ','remainingStageCount'], ['表示中の旧引き継ぎ','visibleHandoffCount'], ['表示中の挿入口','visibleSlotCount'], ['表示中の互換レイヤー','visibleTransitionLayerCount'], ['残留カセット・移動状態','remainingCardCount'], ['残留粒子Canvas','remainingParticleCanvasCount'], ['残留アニメーション','remainingAnimationCount'], ['操作ロック','interactionLocked']]]
  ];

  function update() {
    if (!enabled || root.hasAttribute('data-phase03') || root.hasAttribute('data-detail-handoff')) return;
    if (!panel.isConnected) document.body.append(panel);
    const data = collect();
    const reason = data.environment.reason || data.transition.reason;
    const notice = panel.querySelector('.diagnostics-notice');
    notice.hidden = !reason;
    notice.textContent = reasons[reason] || '';
    for (const [field, output] of readouts) {
      const [section, key] = field.split('.');
      const value = data[section][key];
      const detail = key.toLowerCase().endsWith('reason') && reasons[value] ? value + ' · ' + reasons[value] : null;
      const status = field === 'environment.protocol' && value ? value.toUpperCase() :
        field === 'environment.requiredAssetsMatched' ? (value ? 'MATCHED' : 'UNMATCHED') :
        ['environment.viewTransition', 'environment.formalAnimationAvailable'].includes(field) ? (value ? 'AVAILABLE' : 'UNAVAILABLE') : null;
      const text = detail || status || format(value, output.dataset.suffix);
      if (output.textContent !== text) output.textContent = text;
    }
  }

  function build() {
    const element = document.createElement('aside');
    element.className = 'phantom-diagnostics';
    element.setAttribute('aria-labelledby', 'phantom-diagnostics-title');
    element.innerHTML = '<header><h2 id="phantom-diagnostics-title">PHANTOM DIAGNOSTICS</h2><button type="button" data-close>閉じる</button></header>' +
      '<div class="diagnostics-body"><p class="diagnostics-notice" hidden></p><div data-groups></div>' +
      '<label class="diagnostics-manual" hidden>診断情報<textarea readonly rows="5" spellcheck="false"></textarea></label></div>' +
      '<div class="diagnostics-actions"><button type="button" data-copy>診断情報をコピー</button>' +
      '<button type="button" data-manual>手動コピー</button><span role="status"></span></div>';
    const container = element.querySelector('[data-groups]');
    for (const [title, section, rows] of groups) {
      const group = document.createElement('details');
      group.open = ['environment', 'transition'].includes(section);
      const label = document.createElement('summary');
      label.textContent = title;
      const list = document.createElement('dl');
      for (const [name, key, suffix] of rows) {
        const term = document.createElement('dt');
        term.textContent = name;
        const output = document.createElement('dd');
        if (suffix) output.dataset.suffix = suffix;
        list.append(term, output);
        readouts.set(section + '.' + key, output);
      }
      group.append(label, list);
      container.append(group);
    }
    element.querySelector('[data-close]').addEventListener('click', close);
    const status = element.querySelector('[role="status"]');
    const manual = element.querySelector('.diagnostics-manual');
    function revealManual(report) {
      manual.hidden = false;
      const field = manual.querySelector('textarea');
      field.value = report;
      field.focus();
      field.select();
      status.textContent = '選択したテキストをコピーしてください';
    }
    element.querySelector('[data-manual]').addEventListener('click', () => revealManual(JSON.stringify(collect(), null, 2)));
    element.querySelector('[data-copy]').addEventListener('click', async () => {
      const report = JSON.stringify(collect(), null, 2);
      try {
        await navigator.clipboard.writeText(report);
        manual.hidden = true;
        status.textContent = 'コピーしました';
      } catch {
        revealManual(report);
      }
    });
    return element;
  }

  function open(focus = false) {
    if (enabled) return;
    enabled = true;
    root.setAttribute('data-diagnostics-open', '');
    previousFocus = document.activeElement;
    panel ??= build();
    update();
    timer = setInterval(update, 300);
    if (focus) panel.querySelector('[data-close]').focus();
  }

  function close() {
    enabled = false;
    clearInterval(timer);
    root.removeAttribute('data-diagnostics-open');
    const restore = panel?.contains(document.activeElement);
    panel?.remove();
    if (restore && previousFocus?.isConnected) previousFocus.focus({ preventScroll: true });
  }

  function fileGuide() {
    const key = 'phantom-file-guide-dismissed';
    try { if (sessionStorage.getItem(key) === '1') return; }
    catch { /* Local storage can be unavailable for directly opened files. */ }
    const guide = document.createElement('aside');
    guide.className = 'phantom-file-guide';
    guide.setAttribute('aria-label', 'HTTPで開く方法');
    const message = document.createElement('p');
    message.textContent = 'HTMLファイルを直接開いているため、一部のアニメーションが省略されています。正式な演出を確認する場合は「サイトを起動.bat」から開いてください。';
    const dismiss = document.createElement('button');
    dismiss.type = 'button';
    dismiss.textContent = '閉じる';
    dismiss.addEventListener('click', () => {
      try { sessionStorage.setItem(key, '1'); }
      catch { /* The guide is still dismissed for this document. */ }
      guide.remove();
    });
    guide.append(message, dismiss);
    document.body.append(guide);
  }

  if (location.protocol === 'file:') fileGuide();
  if (new URLSearchParams(location.search).get('debug') === '1') open();
  if (dev) document.addEventListener('keydown', event => {
    if (event.repeat || !event.ctrlKey || !event.altKey || event.metaKey || event.shiftKey || event.code !== 'KeyD') return;
    if (event.target.closest?.('input, textarea, select, [contenteditable="true"]')) return;
    event.preventDefault();
    if (enabled) close();
    else open(true);
  });
})();
