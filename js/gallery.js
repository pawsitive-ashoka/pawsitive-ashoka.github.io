/* ─── gallery.js ─── media grid & lightbox ─── */

/* ── CDN base — read from config.js (generated at deploy/dev time) ── */
const _CLD = 'https://res.cloudinary.com/duij1lw6u';
function _imgUrl(filename) {
  return _CLD + '/image/upload/q_auto,f_auto/gallery/' + filename.replace(/\.[^.]+$/, '');
}
function _vidUrl(filename) {
  return _CLD + '/video/upload/q_auto,f_auto/gallery/' + filename.replace(/\.[^.]+$/, '');
}

/* ── Media lists — populated from public/gallery/manifest.json at render time ── */
let mediaImages = [];
let mediaVideos = [];

/* Generated at deploy time by .github/scripts/rebuild-manifests.js.
   To add a photo: drop it in public/gallery/ and push. */

/* ── Media grid renderer ── */
async function renderMediaGrid() {
  const grid = document.getElementById('mediaGrid');
  if (!grid || grid.dataset.rendered) return;
  grid.dataset.rendered = '1';

  // Load manifest — generated at deploy time from public/gallery/ directory
  try {
    const res = await fetch('public/gallery/manifest.json');
    if (!res.ok) throw new Error('manifest not found');
    const manifest = await res.json();
    mediaImages = manifest.images || [];
    mediaVideos = manifest.videos || [];
  } catch (e) {
    console.warn('[gallery] Could not load manifest:', e.message);
    grid.innerHTML = '<p class="status" role="alert" style="padding-left:24px">The gallery couldn\'t load right now. Try refreshing.</p>';
    return;
  }

  let _activeTileVideo = null;

  /* ── Video lazy-load queue: max 2 concurrent metadata fetches ── */
  const _vtQueue = [];
  let _vtActive = 0;
  const VT_CONCURRENT = 2;

  function vtDequeue() {
    while (_vtActive < VT_CONCURRENT && _vtQueue.length) {
      _vtQueue.shift()();
    }
  }

  function vtLoadMeta(tile) {
    const video = tile.querySelector('.vt-video');
    if (video.getAttribute('src')) { return; } // already assigned
    _vtActive++;
    video.src = tile.dataset.vsrc;
    video.preload = 'metadata';
    const done = () => {
      tile.classList.remove('vt-loading');
      _vtActive--;
      vtDequeue();
    };
    video.addEventListener('loadedmetadata', done, { once: true });
    video.addEventListener('error', done, { once: true });
  }

  const _vtObserver = new IntersectionObserver(entries => {
    entries.forEach(e => {
      if (!e.isIntersecting) return;
      _vtQueue.push(() => vtLoadMeta(e.target));
      vtDequeue();
      _vtObserver.unobserve(e.target);
    });
  }, { rootMargin: '300px' });

  const videoTiles = mediaVideos.map(filename => {
    const src = _vidUrl(filename);
    const tile = document.createElement('div');
    tile.className = 'media-tile video-tile vt-loading';
    tile.dataset.vsrc = src;
    tile.innerHTML = `
      <video class="vt-video" preload="none" playsinline></video>
      <div class="vt-overlay">
        <button class="vt-play-btn" aria-label="Play video"><svg width="24" height="26" viewBox="0 0 24 26" fill="currentColor" aria-hidden="true"><path d="M3 1l20 12L3 25z"/></svg></button>
      </div>
      <button class="vt-enlarge-btn" title="Open fullscreen" aria-label="Open fullscreen">
        <svg width="14" height="14" viewBox="0 0 14 14" fill="none" xmlns="http://www.w3.org/2000/svg">
          <path d="M1 5V1H5M9 1H13V5M13 9V13H9M5 13H1V9" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>
        </svg>
      </button>
    `;

    const video = tile.querySelector('.vt-video');
    const playBtn = tile.querySelector('.vt-play-btn');
    const enlargeBtn = tile.querySelector('.vt-enlarge-btn');

    playBtn.addEventListener('click', e => {
      e.stopPropagation();
      // Force-load immediately if metadata hasn't been fetched yet
      if (!video.getAttribute('src')) {
        video.src = src;
        video.preload = 'auto';
        tile.classList.remove('vt-loading');
      }
      if (_activeTileVideo && _activeTileVideo !== video) {
        _activeTileVideo.pause();
        _activeTileVideo.closest('.video-tile').classList.remove('playing');
      }
      video.play().catch(() => {});
      tile.classList.add('playing');
      _activeTileVideo = video;
    });

    video.addEventListener('click', () => {
      if (!video.paused) {
        video.pause();
        tile.classList.remove('playing');
      }
    });

    video.addEventListener('ended', () => {
      tile.classList.remove('playing');
      _activeTileVideo = null;
    });

    enlargeBtn.addEventListener('click', e => {
      e.stopPropagation();
      openVideoModal(src, video.currentTime);
    });

    return tile;
  });

  const frag = document.createDocumentFragment();
  // one video first, the rest spread evenly among the photos
  const every = Math.ceil(mediaImages.length / (videoTiles.length || 1));
  mediaImages.forEach((filename, i) => {
    if (i % every === 0 && videoTiles[i / every]) frag.appendChild(videoTiles[i / every]);
    const tile = document.createElement('button');
    tile.className = 'media-tile media-tile-loading';
    tile.setAttribute('aria-label', `Open photo ${i + 1} of ${mediaImages.length}`);
    const img = document.createElement('img');
    img.dataset.src = _imgUrl(filename);
    img.dataset.fallback = '/public/gallery/' + filename;
    img.alt = '';
    img.onload = () => {
      img.classList.add('loaded');
      tile.classList.remove('media-tile-loading');
    };
    img.onerror = () => {
      if (img.dataset.fallback) { const fb = img.dataset.fallback; delete img.dataset.fallback; img.src = fb; }
      else { tile.classList.remove('media-tile-loading'); }
    };
    tile.appendChild(img);
    tile.addEventListener('click', () => openLightbox(i));
    frag.appendChild(tile);
  });
  grid.appendChild(frag);
  videoTiles.forEach(tile => {
    if (!tile.isConnected) grid.appendChild(tile);
    _vtObserver.observe(tile);
  });

  /* Lazy-load: only fetch images as they approach the viewport */
  const _imgObserver = new IntersectionObserver((entries) => {
    entries.forEach(entry => {
      if (!entry.isIntersecting) return;
      const img = entry.target.querySelector('img[data-src]');
      if (img) { img.src = img.dataset.src; delete img.dataset.src; }
      _imgObserver.unobserve(entry.target);
    });
  }, { rootMargin: '400px' });

  grid.querySelectorAll('.media-tile:not(.video-tile)').forEach(t => _imgObserver.observe(t));
}

/* ── Image lightbox ── */
let _lbIndex = 0;
let _lbImages = null; // null = gallery mode; array = dept entry mode

const _lbPool = () => _lbImages || mediaImages;
const _lbSrc = i => _lbImages ? _lbImages[i] : _imgUrl(mediaImages[i]);

/** The small version of the photo being viewed, if it is on screen: the photo grows out of it and back into it */
function _lbTile() {
  const tile = document.querySelectorAll(_lbImages ? '#deptEntryModalContent .dept-event-photos button' : '#mediaGrid .media-tile:not(.video-tile)')[_lbIndex];
  return onScreen(tile) ? tile : null;
}

function _lbShow() {
  const img = document.getElementById('lbImg'), n = _lbPool().length;
  if (_lbImages) delete img.dataset.fallback;
  else img.dataset.fallback = '/public/gallery/' + mediaImages[_lbIndex];
  img.onerror = () => _cldImgError(img);
  img.src = _lbSrc(_lbIndex);
  document.getElementById('lbCounter').textContent = n > 1 ? (_lbIndex + 1) + ' / ' + n : '';
  if (n > 1) [1, -1].forEach(d => { new Image().src = _lbSrc((_lbIndex + d + n) % n); });   // ready for the arrows
}

function _lbOpen() {
  const img = document.getElementById('lbImg');
  glide('photo', () => {
    _lbShow();
    document.getElementById('imgLightbox').classList.add('open');
    lockScroll();
    return within(img.decode().catch(() => {}), 400);
  }, _lbTile(), () => img);
}

function openLightbox(i) {
  _lbImages = null;
  _lbIndex = i;
  _lbOpen();
}

function openDeptLightbox(imgs, i) {
  _lbImages = imgs;
  _lbIndex = i;
  _lbOpen();
}

function closeLightbox(e) {
  const lb = document.getElementById('imgLightbox');
  if (e.target !== lb && !e.closeForced) return;
  const tile = _lbTile();
  _lbTurn++;
  document.getElementById('lbImg').getAnimations().forEach(a => a.cancel());
  glide('photo', () => {
    lb.classList.remove('open');
    _lbImages = null;
    unlockScroll();
  }, tile && document.getElementById('lbImg'), () => tile);
}

/** The old photo leaves one way and the next follows it in */
let _lbTurn = 0;
async function lightboxNav(dir) {
  const n = _lbPool().length, img = document.getElementById('lbImg'), turn = ++_lbTurn;
  if (n < 2) return;
  _lbIndex = (_lbIndex + dir + n) % n;
  if (!calmMotion.matches) {
    const next = new Image();
    next.src = _lbSrc(_lbIndex);
    const out = img.animate([{ opacity: 0, translate: `${dir * -48}px 0` }], { duration: 130, easing: 'ease-out', fill: 'forwards' });
    await Promise.allSettled([out.finished, within(next.decode(), 3000)]);
    if (turn !== _lbTurn) return;   // pressed again, or closed
  }
  _lbShow();
  await img.decode().catch(() => {});
  if (turn !== _lbTurn) return;
  img.getAnimations().forEach(a => a.cancel());
  if (!calmMotion.matches) img.animate([{ opacity: 0, translate: `${dir * 48}px 0` }, { opacity: 1, translate: '0 0' }], { duration: 260, easing: EASE_OUT });
}

/* ── Video modal ── */
function openVideoModal(src, startTime = 0) {
  const vid = document.getElementById('modalVideo');
  vid.src = src;
  if (startTime > 0) {
    vid.addEventListener('loadedmetadata', () => { vid.currentTime = startTime; }, { once: true });
  }
  document.getElementById('videoModal').classList.add('open');
  lockScroll();
  vid.play().catch(() => {});
}

function closeVideoModal(e) {
  const modal = document.getElementById('videoModal');
  if (e.target === modal || e.closeForced) {
    const vid = document.getElementById('modalVideo');
    vid.pause();
    vid.src = '';
    modal.classList.remove('open');
    unlockScroll();
  }
}

/* ── Keyboard navigation ── */
document.addEventListener('keydown', e => {
  if (document.getElementById('imgLightbox').classList.contains('open')) {
    if (e.key === 'ArrowRight') lightboxNav(1);
    else if (e.key === 'ArrowLeft') lightboxNav(-1);
    else if (e.key === 'Escape') closeLightbox({ closeForced: true });
  }
  if (document.getElementById('videoModal').classList.contains('open')) {
    if (e.key === 'Escape') closeVideoModal({ closeForced: true });
  }
});
