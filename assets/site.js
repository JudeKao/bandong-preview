(() => {
  'use strict';
  const items = window.BANDONG_CATALOG || [];
  const cards = [...document.querySelectorAll('.product-card')];
  const tabs = [...document.querySelectorAll('.category-tabs button')];
  const search = document.querySelector('#search');
  const clearSearch = document.querySelector('.clear-search');
  const dialog = document.querySelector('#image-viewer');
  const stage = document.querySelector('#viewer-stage');
  const plane = document.querySelector('#image-plane');
  const placeholder = document.querySelector('#viewer-placeholder');
  const image = document.querySelector('#viewer-image');
  const loading = document.querySelector('#image-loading');
  const error = document.querySelector('#image-error');
  const closeButton = document.querySelector('#close-viewer');
  const previous = document.querySelector('#previous-image');
  const next = document.querySelector('#next-image');
  const zoomIn = document.querySelector('#zoom-in');
  const zoomOut = document.querySelector('#zoom-out');
  const zoomReset = document.querySelector('#zoom-reset');
  const openOriginal = document.querySelector('#open-original');
  const saveImage = document.querySelector('#save-image');
  let category = '全部';
  let visibleItems = [...items];
  let activeIndex = -1;
  let viewerPushed = false;
  let focusBeforeOpen = null;
  let scale = 1, translateX = 0, translateY = 0, fitWidth = 0, fitHeight = 0;
  let startX = 0, startY = 0, baseX = 0, baseY = 0, baseScale = 1, pinchDistance = 0;
  let hadPinch = false;
  let viewGeneration = 0, displayedQuality = 0;
  let originalRequested = false, originalFailed = false;
  const imageRequests = new Set();
  const pointers = new Map();
  const normalize = value => value.replace(/\s+/g, '').toLocaleLowerCase('zh-CN');
  const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
  const productNumber = item => `${item.number}号`;

  function filter() {
    const query = normalize(search.value);
    const numberQuery = query.match(/^(?:#|编号)?([1-9]\d{2})(?:号)?$/);
    visibleItems = items.filter(item => (category === '全部' || item.category === category) && (numberQuery ? item.number === Number(numberQuery[1]) : normalize(item.title).includes(query)));
    const ids = new Set(visibleItems.map(item => item.id));
    cards.forEach(card => { card.hidden = !ids.has(card.dataset.id); });
    document.querySelector('#result-count').textContent = query ? `找到 ${visibleItems.length} 张商品图` : `共 ${visibleItems.length} 张商品图`;
    document.querySelector('#empty-state').hidden = visibleItems.length > 0;
    clearSearch.hidden = search.value.length === 0;
    tabs.forEach(tab => {
      const active = tab.dataset.category === category;
      tab.classList.toggle('is-active', active);
      tab.setAttribute('aria-pressed', String(active));
    });
  }
  tabs.forEach(tab => tab.addEventListener('click', () => { category = tab.dataset.category; filter(); }));
  search.addEventListener('input', filter);
  document.querySelector('.search-box').addEventListener('submit', event => { event.preventDefault(); search.blur(); });
  clearSearch.addEventListener('click', () => { search.value = ''; filter(); search.focus(); });
  document.querySelector('#reset-filters').addEventListener('click', () => { search.value = ''; category = '全部'; filter(); search.focus(); });

  function paint() {
    const rect = stage.getBoundingClientRect();
    const maxX = Math.max(0, (fitWidth * scale - rect.width) / 2 + (scale > 1 ? 12 : 0));
    const maxY = Math.max(0, (fitHeight * scale - rect.height) / 2 + (scale > 1 ? 12 : 0));
    translateX = clamp(translateX, -maxX, maxX);
    translateY = clamp(translateY, -maxY, maxY);
    plane.style.transform = `translate(-50%,-50%) translate(${translateX}px,${translateY}px) scale(${scale})`;
    zoomReset.textContent = scale === 1 ? '适合屏幕' : `${Math.round(scale * 100)}%`;
    zoomIn.disabled = scale >= 4;
    zoomOut.disabled = scale <= 1;
    if (dialog.open && scale > 1) loadOriginal();
  }
  function cancelImageRequests() {
    imageRequests.forEach(request => {
      request.onload = request.onerror = null;
      request.src = '';
    });
    imageRequests.clear();
  }
  function requestImage(item, url, quality, generation) {
    const request = new Image();
    const isCurrent = () => generation === viewGeneration && dialog.open && visibleItems[activeIndex]?.id === item.id;
    imageRequests.add(request);
    request.decoding = 'async';
    request.onload = () => {
      imageRequests.delete(request);
      if (!isCurrent() || quality < displayedQuality) return;
      displayedQuality = quality;
      image.src = url;
      image.style.visibility = 'visible';
      loading.hidden = true;
      if (quality === 2) originalFailed = false;
      error.hidden = !originalFailed;
      fit();
    };
    request.onerror = () => {
      imageRequests.delete(request);
      if (!isCurrent() || quality < displayedQuality) return;
      if (quality === 2) originalFailed = true;
      loading.hidden = true;
      error.hidden = false;
    };
    request.src = url;
  }
  function loadOriginal() {
    const item = visibleItems[activeIndex];
    if (!item || originalRequested || !dialog.open) return;
    originalRequested = true;
    if (!item.preview || item.preview === item.image) return;
    requestImage(item, item.image, 2, viewGeneration);
  }
  function fit() {
    if (!dialog.open) return;
    const rect = stage.getBoundingClientRect();
    const item = visibleItems[activeIndex];
    if (!item) return;
    const ratio = item.width / item.height;
    fitHeight = Math.max(1, rect.height - 16);
    fitWidth = fitHeight * ratio;
    if (fitWidth > rect.width - 16) { fitWidth = rect.width - 16; fitHeight = fitWidth / ratio; }
    plane.style.width = `${fitWidth}px`;
    plane.style.height = `${fitHeight}px`;
    paint();
  }
  function resetZoom() { scale = 1; translateX = translateY = 0; paint(); }
  function show(index, updateHistory = true) {
    if (!visibleItems.length) return;
    activeIndex = clamp(index, 0, visibleItems.length - 1);
    const item = visibleItems[activeIndex];
    const generation = ++viewGeneration;
    cancelImageRequests();
    displayedQuality = 0;
    originalRequested = false;
    originalFailed = false;
    const wasOpen = dialog.open;
    if (!wasOpen) {
      focusBeforeOpen = document.activeElement;
      document.documentElement.classList.add('modal-open');
      dialog.showModal();
      closeButton.focus({ preventScroll: true });
    }
    loading.hidden = false;
    error.hidden = true;
    image.style.visibility = 'hidden';
    image.removeAttribute('src');
    placeholder.style.visibility = 'hidden';
    placeholder.removeAttribute('src');
    placeholder.onload = () => {
      if (generation === viewGeneration && dialog.open && visibleItems[activeIndex]?.id === item.id) placeholder.style.visibility = 'visible';
    };
    placeholder.src = item.thumbnail;
    if (placeholder.complete && placeholder.naturalWidth) placeholder.style.visibility = 'visible';
    image.alt = `伴冬电竞 ${productNumber(item)} ${item.title} 价格与玩法须知`;
    document.querySelector('#viewer-title').textContent = `${productNumber(item)} · ${item.title}`;
    document.querySelector('#viewer-position').textContent = `${item.category} · 第 ${activeIndex + 1} / ${visibleItems.length} 张`;
    openOriginal.href = item.image;
    saveImage.href = item.image;
    saveImage.download = `bandong-${item.number}.webp`;
    previous.disabled = activeIndex === 0;
    next.disabled = activeIndex === visibleItems.length - 1;
    resetZoom();
    fit();
    requestImage(item, item.preview || item.image, 1, generation);
    if (updateHistory) {
      const method = wasOpen ? 'replaceState' : 'pushState';
      if (!wasOpen) viewerPushed = true;
      history[method]({ bandongViewer: viewerPushed }, '', `#${item.number}`);
    }
    // Load only the selected preview. The original is requested when zooming.
  }
  function close(updateHistory = true) {
    if (!dialog.open) return;
    ++viewGeneration;
    cancelImageRequests();
    dialog.close();
    document.documentElement.classList.remove('modal-open');
    pointers.clear();
    if (focusBeforeOpen?.isConnected) focusBeforeOpen.focus({ preventScroll: true });
    if (updateHistory && viewerPushed) { viewerPushed = false; history.back(); }
    else if (updateHistory && /^#(?:\d{3}|p\d{2})$/.test(location.hash)) history.replaceState(null, '', location.pathname + location.search);
  }
  function syncHash() {
    const id = location.hash.slice(1);
    const item = items.find(item => String(item.number) === id || item.id === id);
    if (item) {
      viewerPushed = Boolean(history.state?.bandongViewer);
      if (!visibleItems.some(candidate => candidate.id === item.id)) { category = '全部'; search.value = ''; filter(); }
      show(visibleItems.findIndex(candidate => candidate.id === item.id), false);
    } else close(false);
  }
  document.addEventListener('click', event => {
    const trigger = event.target.closest('[data-open]');
    if (!trigger) return;
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    if (typeof dialog.showModal !== 'function') return;
    event.preventDefault();
    show(visibleItems.findIndex(item => item.id === trigger.dataset.open));
  });
  closeButton.addEventListener('click', () => close());
  dialog.addEventListener('cancel', event => { event.preventDefault(); close(); });
  previous.addEventListener('click', () => show(activeIndex - 1));
  next.addEventListener('click', () => show(activeIndex + 1));
  zoomIn.addEventListener('click', () => { scale = Math.min(4, scale + .5); paint(); });
  zoomOut.addEventListener('click', () => { scale = Math.max(1, scale - .5); paint(); });
  zoomReset.addEventListener('click', resetZoom);
  document.querySelector('#retry-image').addEventListener('click', event => {
    event.preventDefault();
    error.hidden = true;
    if (scale > 1) { originalFailed = false; originalRequested = false; loadOriginal(); }
    else show(activeIndex, false);
  });
  document.addEventListener('keydown', event => {
    if (!dialog.open) return;
    if (event.key === 'ArrowLeft') { event.preventDefault(); if (activeIndex > 0) show(activeIndex - 1); }
    if (event.key === 'ArrowRight') { event.preventDefault(); if (activeIndex < visibleItems.length - 1) show(activeIndex + 1); }
    if (event.key === '+' || event.key === '=') { scale = Math.min(4, scale + .5); paint(); }
    if (event.key === '-') { scale = Math.max(1, scale - .5); paint(); }
    if (event.key === '0') resetZoom();
  });
  const distance = () => { const values = [...pointers.values()]; return Math.hypot(values[0].x - values[1].x, values[0].y - values[1].y); };
  stage.addEventListener('pointerdown', event => {
    if (event.target.closest('button,a')) return;
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    stage.setPointerCapture(event.pointerId);
    if (pointers.size === 1) {
      startX = event.clientX; startY = event.clientY; baseX = translateX; baseY = translateY; hadPinch = false;
      stage.classList.add('is-dragging');
    } else if (pointers.size === 2) { hadPinch = true; pinchDistance = distance(); baseScale = scale; }
  });
  stage.addEventListener('pointermove', event => {
    if (!pointers.has(event.pointerId)) return;
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (pointers.size === 2 && pinchDistance > 0) {
      scale = clamp(baseScale * distance() / pinchDistance, 1, 4); paint();
    } else if (pointers.size === 1 && scale > 1) {
      translateX = baseX + event.clientX - startX; translateY = baseY + event.clientY - startY; paint();
    }
  });
  function endPointer(event) {
    if (!pointers.has(event.pointerId)) return;
    const dx = event.clientX - startX, dy = event.clientY - startY;
    const canSwipe = event.type === 'pointerup' && pointers.size === 1 && !hadPinch && scale === 1 && Math.abs(dx) > 65 && Math.abs(dy) < 70;
    pointers.delete(event.pointerId);
    if (!pointers.size) { stage.classList.remove('is-dragging'); pinchDistance = 0; }
    else if (pointers.size === 1) { const point = [...pointers.values()][0]; startX = point.x; startY = point.y; baseX = translateX; baseY = translateY; }
    if (canSwipe) { if (dx < 0 && activeIndex < visibleItems.length - 1) show(activeIndex + 1); else if (dx > 0 && activeIndex > 0) show(activeIndex - 1); }
  }
  stage.addEventListener('pointerup', endPointer);
  stage.addEventListener('pointercancel', endPointer);
  stage.addEventListener('wheel', event => { if (!dialog.open) return; event.preventDefault(); scale = clamp(scale + (event.deltaY < 0 ? .2 : -.2), 1, 4); paint(); }, { passive: false });
  stage.addEventListener('dblclick', event => { if (event.target.closest('button,a')) return; scale = scale > 1 ? 1 : 2; translateX = translateY = 0; paint(); });
  window.addEventListener('resize', fit);
  window.addEventListener('popstate', syncHash);
  filter();
  if (typeof dialog.showModal === 'function') syncHash();
})();
