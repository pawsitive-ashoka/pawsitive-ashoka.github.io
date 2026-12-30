/* ─── gallery.js ─── media grid & lightbox ─── */

const _CLD = 'https://res.cloudinary.com/duij1lw6u';
const _bare = filename => filename.replace(/\.[^.]+$/, '');

/** A photo no wider than width. Every new width is one more version Cloudinary has to make, so keep to these */
const TILE_WIDTHS = [320, 480, 640];
const VIEWER_WIDTH = 1600;
function _imgUrl(filename, width) {
  return `${_CLD}/image/upload/c_limit,w_${width},q_auto,f_auto/gallery/${_bare(filename)}`;
}
function _vidUrl(filename) {
  return `${_CLD}/video/upload/q_auto,f_auto/gallery/${_bare(filename)}`;
}
/** The first frame of a video, as a photo */
function _posterUrl(filename) {
  return `${_CLD}/video/upload/so_0,c_limit,w_480,q_auto,f_auto/gallery/${_bare(filename)}.jpg`;
}

/* ── Media lists ── from public/gallery/manifest.json, which .github/scripts/rebuild-manifests.js
   makes at deploy time. To add a photo: drop it in public/gallery/ and push. */
let mediaImages = [];
let mediaVideos = [];
let _mediaSizes = {};   // filename → [width, height], so each tile has its shape before it loads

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
    _mediaSizes = manifest.sizes || {};
  } catch (e) {
    console.warn('[gallery] Could not load manifest:', e.message);
    grid.innerHTML = '<p class="status" role="alert" style="padding-left:24px">The gallery couldn\'t load right now. Try refreshing.</p>';
    return;
  }

  let _activeTileVideo = null;

  const videoTiles = mediaVideos.map(filename => {
    const src = _vidUrl(filename), size = _mediaSizes[filename];
    const tile = document.createElement('div');
    tile.className = 'media-tile video-tile' + (size ? '' : ' vt-loading');
    tile.ratio = size ? size[1] / size[0] : 1;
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
    if (size) video.style.aspectRatio = size[0] + '/' + size[1];
    tile.load = () => { video.poster = _posterUrl(filename); };
    const playBtn = tile.querySelector('.vt-play-btn');
    const enlargeBtn = tile.querySelector('.vt-enlarge-btn');

    playBtn.addEventListener('click', e => {
      e.stopPropagation();
      // Nothing of the video itself is fetched until now
      if (!video.getAttribute('src')) {
        video.src = src;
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

  const photoTile = (filename, i) => {
    const size = _mediaSizes[filename];
    const tile = document.createElement('button');
    tile.className = 'media-tile' + (size ? '' : ' media-tile-loading');
    tile.dataset.photo = i;
    tile.ratio = size ? size[1] / size[0] : 1;
    tile.setAttribute('aria-label', `Open photo ${i + 1} of ${mediaImages.length}`);
    const img = document.createElement('img');
    img.alt = '';
    img.decoding = 'async';
    if (size) [img.width, img.height] = size;
    img.onload = () => {
      img.classList.add('loaded');
      tile.classList.remove('media-tile-loading');
    };
    img.onerror = () => {
      img.onerror = () => tile.classList.remove('media-tile-loading');
      img.removeAttribute('srcset');
      img.src = '/public/gallery/' + filename;
    };
    tile.load = () => {
      // 1.6 image pixels per screen pixel still looks sharp on a small tile. Left alone,
      // phones ask for 3, at several times the download
      img.sizes = Math.round(tile.offsetWidth * Math.min(1, 1.6 / devicePixelRatio)) + 'px';
      img.srcset = TILE_WIDTHS.map(w => `${_imgUrl(filename, w)} ${w}w`).join(', ');
    };
    tile.appendChild(img);
    tile.addEventListener('click', () => openLightbox(i));
    return tile;
  };

  // one video first, the rest spread evenly among the photos
  const every = Math.ceil(mediaImages.length / (mediaVideos.length || 1)) || 1;
  const queue = [];
  mediaImages.forEach((filename, i) => {
    if (i % every === 0 && videoTiles[i / every]) queue.push(videoTiles[i / every]);
    queue.push(() => photoTile(filename, i));
  });
  queue.push(...videoTiles.filter(tile => !queue.includes(tile)));

  /* Only fetch what is about to come into view */
  const near = new IntersectionObserver(entries => entries.forEach(e => {
    if (!e.isIntersecting) return;
    near.unobserve(e.target);
    e.target.load();
  }), { rootMargin: '400px' });

  /* Columns: each tile goes to the shortest one, so adding more never moves what is already there */
  const placed = [];
  let columns = [];
  const place = tile => {
    const col = columns.reduce((a, b) => b.tall < a.tall - .01 ? b : a);
    col.tall += tile.ratio + .021;   // heights are in tile widths; .021 is the gap below each tile
    col.appendChild(tile);
  };
  const columnCount = () => innerWidth <= 560 ? 2 : Math.max(1, Math.min(5, Math.floor(innerWidth / 246)));
  _layGallery = () => {
    if (columns.length === columnCount()) return;
    columns = Array.from({ length: columnCount() }, () => {
      const col = document.createElement('div');
      col.className = 'media-col';
      col.tall = 0;
      return col;
    });
    placed.forEach(place);
    grid.replaceChildren(...columns);
  };

  const BATCH = 30;
  const addBatch = () => {
    const last = queue.length < BATCH * 2;
    const tiles = queue.splice(0, last ? queue.length : BATCH).map(item => typeof item === 'function' ? item() : item);
    if (last) tiles.sort((a, b) => b.ratio - a.ratio);   // tallest first, so the columns end about level
    tiles.forEach(tile => {
      placed.push(tile);
      place(tile);
      near.observe(tile);
    });
  };
  _layGallery();
  addBatch();

  /* Add the next batch well before the end of the last one is reached */
  const end = document.createElement('div');
  grid.after(end);
  const more = new IntersectionObserver(([e]) => {
    if (!e.isIntersecting) return;
    addBatch();
    more.unobserve(end);
    if (queue.length) more.observe(end);   // observing again checks again, in case one batch wasn't enough
  }, { rootMargin: '1500px' });
  more.observe(end);
}

/** Lay the tiles out again if the window now fits a different number of columns */
let _layGallery = () => {};
addEventListener('resize', () => _layGallery());

/* ── Image lightbox ── */
let _lbIndex = 0;
let _lbImages = null; // null = gallery mode; array = dept entry mode

const _lbPool = () => _lbImages || mediaImages;
const _lbSrc = i => _lbImages ? _lbImages[i] : _imgUrl(mediaImages[i], VIEWER_WIDTH);

/** The small version of the photo being viewed, if it is on screen: the photo grows out of it and back into it */
function _lbTile() {
  const tile = _lbImages
    ? document.querySelectorAll('#deptEntryModalContent .dept-event-photos button')[_lbIndex]
    : document.querySelector(`#mediaGrid [data-photo="${_lbIndex}"]`);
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
