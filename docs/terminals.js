'use strict';

// Asset version 20261212-p07-r1.
window.phantomMountTerminals = (site, signal) => {
  const on = (element, event, handler, options) => element.addEventListener(event, handler, { ...options, signal });
  const clamp = (value, max) => Math.min(max, Math.max(0, value));

  function mountTabs(terminal, onChange) {
    const tabList = terminal.querySelector('[data-terminal-tabs]');
    const tabs = [...tabList.querySelectorAll('[role="tab"]')];
    const panels = [...terminal.querySelectorAll('[data-terminal-panel]')];
    const controls = terminal.querySelector('[data-terminal-controls]');
    const previous = controls?.querySelector('[data-terminal-prev]');
    const next = controls?.querySelector('[data-terminal-next]');
    let current = 0;

    function select(index, focus = false) {
      current = clamp(index, tabs.length - 1);
      tabs.forEach((tab, i) => {
        const active = i === current;
        tab.setAttribute('aria-selected', String(active));
        tab.tabIndex = active ? 0 : -1;
        panels[i].hidden = !active;
      });
      if (controls) {
        previous.disabled = current === 0;
        next.disabled = current === tabs.length - 1;
        controls.querySelector('[data-terminal-position]').textContent = `${current + 1} / ${tabs.length}`;
        controls.querySelector('progress').value = current + 1;
      }
      if (focus) {
        const tab = tabs[current];
        tab.focus({ preventScroll: true });
        const track = tabList.getBoundingClientRect();
        const tile = tab.getBoundingClientRect();
        if (tile.left < track.left) tabList.scrollLeft += tile.left - track.left - 6;
        if (tile.right > track.right) tabList.scrollLeft += tile.right - track.right + 6;
      }
      onChange?.(current);
    }

    tabList.hidden = false;
    tabs.forEach((tab, i) => on(tab, 'click', () => select(i)));
    on(tabList, 'keydown', event => {
      if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      const keys = { ArrowLeft: current - 1, ArrowUp: current - 1, ArrowRight: current + 1, ArrowDown: current + 1, Home: 0, End: tabs.length - 1 };
      const index = keys[event.key];
      if (!Number.isInteger(index)) return;
      event.preventDefault();
      select((index + tabs.length) % tabs.length, true);
    });
    if (controls) {
      controls.hidden = false;
      const move = step => {
        select(current + step, true);
        const heading = panels[current].querySelector('h2');
        if (heading?.getBoundingClientRect().top < 92) heading.scrollIntoView({ block: 'start', behavior: 'instant' });
      };
      on(previous, 'click', () => move(-1));
      on(next, 'click', () => move(1));
    }
    select(0);
  }

  function mountSlides(terminal) {
    const slides = terminal.querySelector('[data-slides]');
    if (!slides) return () => {};
    const thumbs = slides.querySelector('.slide-thumbs');
    const buttons = [...thumbs.querySelectorAll('[data-slide-index]')];
    const stage = slides.querySelector('[data-slide-stage]');
    const image = stage.querySelector('img');
    const error = stage.querySelector('[data-slide-error]');
    const output = slides.querySelector('[data-slide-position]');
    const previous = slides.querySelector('[data-slide-prev]');
    const next = slides.querySelector('[data-slide-next]');
    let current = -1;
    let start;

    function show(index) {
      const target = clamp(index, buttons.length - 1);
      if (target === current) return;
      buttons[current]?.removeAttribute('aria-current');
      current = target;
      const selected = buttons[current];
      selected.setAttribute('aria-current', 'true');
      image.hidden = true;
      error.hidden = true;
      image.alt = `${current + 1}ページ目のスライド`;
      image.src = `${slides.dataset.slides}/page-${current + 1}.jpg`;
      previous.disabled = current === 0;
      next.disabled = current === buttons.length - 1;
      output.textContent = `${current + 1} / ${buttons.length}`;
      const track = thumbs.getBoundingClientRect();
      const tile = selected.getBoundingClientRect();
      if (tile.bottom > track.bottom || tile.top < track.top) thumbs.scrollTop = selected.offsetTop;
      if (tile.right > track.right || tile.left < track.left) thumbs.scrollLeft = selected.offsetLeft;
    }

    on(image, 'load', () => { image.hidden = false; });
    on(image, 'error', () => { image.hidden = true; error.hidden = false; });
    on(previous, 'click', () => show(current - 1));
    on(next, 'click', () => show(current + 1));
    buttons.forEach((button, i) => {
      on(button, 'click', () => show(i));
      const thumb = button.querySelector('img');
      on(thumb, 'error', () => { thumb.hidden = true; });
    });
    on(slides, 'keydown', event => {
      if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
      event.preventDefault();
      show(current + (event.key === 'ArrowRight' ? 1 : -1));
      if (event.target.closest('[data-slide-index]')) buttons[current].focus({ preventScroll: true });
    });
    on(stage, 'touchstart', event => {
      start = event.touches.length === 1 ? event.touches[0] : null;
    }, { passive: true });
    on(stage, 'touchcancel', () => { start = null; });
    on(stage, 'touchend', event => {
      if (!start || event.touches.length) return;
      const dx = event.changedTouches[0].clientX - start.clientX;
      const dy = event.changedTouches[0].clientY - start.clientY;
      start = null;
      if (Math.abs(dx) > 48 && Math.abs(dx) > 1.5 * Math.abs(dy)) show(current + (dx < 0 ? 1 : -1));
    }, { passive: true });
    return () => {
      if (current !== -1) return;
      for (const thumb of thumbs.querySelectorAll('img[data-src]')) thumb.src = thumb.dataset.src;
      show(0);
    };
  }

  async function loadPdf(terminal) {
    const link = terminal.querySelector('[data-pdf-link]');
    const root = terminal.querySelector('[data-pdf-frame]');
    const status = terminal.querySelector('[data-pdf-status]');
    if (!link || !root || root.firstElementChild) return;
    if (navigator.pdfViewerEnabled === false) {
      status.textContent = 'このブラウザーでは埋め込み表示を利用できません。PDF原本を別タブで開いてください。';
      return;
    }
    const source = new URL(link.href);
    status.setAttribute('aria-busy', 'true');
    try {
      if (/^https?:$/.test(source.protocol)) {
        const response = await fetch(source.href, { signal: AbortSignal.any([signal, AbortSignal.timeout(3500)]) });
        response.body?.cancel().catch(() => {});
        if (!response.ok || !/^application\/pdf\b/i.test(response.headers.get('content-type') || '')) throw new Error('pdf-unavailable');
      }
      if (signal.aborted) return;
      const frame = document.createElement('iframe');
      frame.className = 'document-pdf';
      frame.title = '企画書のPDF原本';
      frame.src = source.href;
      root.append(frame);
    } catch {
      if (!signal.aborted) status.textContent = 'PDF原本を読み込めません。別タブで開くか、PDFの登録状態を確認してください。';
    } finally {
      status.removeAttribute('aria-busy');
    }
  }

  const rights = site.querySelector('.lic-terminal');
  if (rights) {
    const body = rights.querySelector('tbody');
    const rows = Array.from(body.rows);
    const headers = rights.querySelectorAll('[data-order]');
    const collator = new Intl.Collator('ja', { numeric:true, sensitivity:'base' });
    for (const button of headers) {
      on(button, 'click', () => {
        const column = Number(button.dataset.order);
        const asc = button.parentElement.getAttribute('aria-sort') !== 'ascending';
        for (const header of headers) {
          header.parentElement.removeAttribute('aria-sort');
          header.setAttribute('aria-label', header.textContent + 'を昇順に並べ替え');
        }
        button.parentElement.setAttribute('aria-sort', asc ? 'ascending' : 'descending');
        if (asc) button.setAttribute('aria-label', button.textContent + 'を降順に並べ替え');
        const sorted = rows.slice().sort((a, b) => (asc ? 1 : -1) *
          collator.compare(a.cells[column].textContent, b.cells[column].textContent));
        body.append(...sorted);
        rights.querySelector('.lic-scroll').scrollTop = 0;
      });
    }
    for (const row of rows) {
      const button = row.querySelector('.lic-open');
      const dialog = row.querySelector('dialog');
      on(button, 'click', () => {
        body.querySelector('[data-current]')?.removeAttribute('data-current');
        row.setAttribute('data-current', '');
        dialog.showModal();
        dialog.querySelector('.lic-body').scrollTop = 0;
      });
      on(dialog, 'close', () => button.focus({ preventScroll:true }));
    }
  }

  const research = site.querySelector('[data-research-terminal]');
  if (research) mountTabs(research);

  const terminal = site.querySelector('[data-document-terminal]');
  if (terminal) {
    const showSlides = mountSlides(terminal);
    mountTabs(terminal, index => {
      if (index === 1) showSlides();
      if (index === 2 && !terminal.querySelector('[data-pdf-status][aria-busy]')) loadPdf(terminal);
    });
  }
};
