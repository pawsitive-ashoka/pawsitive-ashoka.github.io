/* ─── memoriam.js ─── dogs who are no longer with us ─── */
/* Shared utilities (parseFrontmatter, esc, plain, openProfile) are in app.js. */

// Shown in their own section, with the note about how we knew them
const ASAWARPUR_PUPPIES = new Set(['chocolate.md', 'moon.md', 'iris.md', 'gypsy.md', 'chikku.md']);

const CANDLE = `<svg class="candle" viewBox="0 0 30 74" aria-hidden="true">
  <path class="flame" fill="#FFE9C4" d="M15 4c5 7 8 11 8 16a8 8 0 0 1-16 0c0-5 3-9 8-16z"/>
  <path d="M15 26q1.5 6 0 13" fill="none" stroke="#F3EDF0" stroke-width="2.4" stroke-linecap="round"/><path fill="#F3EDF0" d="M7 40q8-5 16 0v34H7z"/></svg>`;

/** Ages here are the age at passing, exactly as written in the .md file, so they are never recalculated */
function buildMemorialCard({ meta, body }) {
  const name = plain((meta.name || 'Dog').replace(meta.nameEmoji || '', ''));
  return `<button class="card" aria-label="${esc(name)}, ${esc(meta.dates)}"
      data-name="${esc(name)}"
      data-breed="${esc(meta.breed)}"
      data-body="${esc(body).replace(/ {2,}/g, '\n\n')}"
      data-tags="${esc(meta.tags)}"
      data-image="${esc(meta.image)}"
      data-dates="${esc(meta.dates)}">
    <span class="card-photo">${meta.image ? `<img src="${esc(meta.image)}" alt="" loading="lazy" onerror="_cldImgError(this)">` : initials(name)}${CANDLE}</span>
    <span class="card-name">${esc(name)}</span>
    <span class="card-note">${esc(meta.dates)}</span>
  </button>`;
}

function openMemorial(card) {
  const cards = [...document.querySelectorAll('.memorial-grid .card')];
  openProfile(cards, cards.indexOf(card), card => {
    const d = card.dataset;
    return {
      name: d.name,
      photos: d.image ? [d.image] : [],
      facts: [...(d.dates ? [['With us', d.dates]] : []), ...dogFacts(d.breed)],
      text: d.body,
      tags: tagLine(d.tags),
      night: true,
      card
    };
  });
}

/** Click opens the memorial. Hovering lights the candle; on a touch screen, holding a photo does. */
function initMemorialGrid(grid) {
  if (grid.dataset.ready) return;
  grid.dataset.ready = '1';
  let timer = 0, held = false;

  grid.addEventListener('pointerdown', e => {
    const card = e.target.closest('.card');
    held = false;
    if (!card || e.pointerType === 'mouse') return;
    timer = setTimeout(() => {
      held = true;
      card.classList.toggle('lit');
      navigator.vibrate?.(50);
    }, 500);
  });
  // pointercancel is what a scroll looks like
  ['pointerup', 'pointercancel', 'pointerleave'].forEach(type => grid.addEventListener(type, () => clearTimeout(timer)));
  grid.addEventListener('contextmenu', e => { if (held) e.preventDefault(); });
  grid.addEventListener('click', e => {
    const card = e.target.closest('.card');
    if (card && !held) openMemorial(card);
    held = false;
  });
}

/** Say once per visit that photos can be held */
function showCandleHint() {
  const key = 'pawsitive-memoriam-hint-shown';
  if (!matchMedia('(hover: none)').matches || sessionStorage.getItem(key)) return;
  sessionStorage.setItem(key, '1');
  const hint = document.createElement('div');
  hint.className = 'memoriam-hint';
  hint.textContent = 'Hold a photo to light a candle';
  document.body.appendChild(hint);
  setTimeout(() => hint.classList.add('show'), 600);
  setTimeout(() => hint.classList.remove('show'), 4600);
  setTimeout(() => hint.remove(), 5200);
}

async function loadMemorial() {
  const grid = document.getElementById('memoriam-grid');
  const puppyGrid = document.getElementById('memoriam-grid-asawarpur');
  if (!grid) return;

  try {
    const bust = `?v=${Date.now()}`;
    const res = await fetch('public/memorial/manifest.json' + bust);
    if (!res.ok) throw new Error('memorial manifest not found');
    const { dogs: files } = await res.json();

    const results = await Promise.allSettled(files.map(async file => {
      const r = await fetch('public/memorial/content/' + file + bust);
      if (!r.ok) throw new Error('Could not load ' + file);
      return { file, card: buildMemorialCard(parseFrontmatter(await r.text())) };
    }));
    const cards = results.filter(r => r.status === 'fulfilled').map(r => r.value);
    const puppies = cards.filter(c => ASAWARPUR_PUPPIES.has(c.file));

    grid.innerHTML = cards.filter(c => !puppies.includes(c)).map(c => c.card).join('');
    puppyGrid.innerHTML = puppies.map(c => c.card).join('');
    document.getElementById('memoriam-asawarpur-section').hidden = !puppies.length;
    [grid, puppyGrid].forEach(initMemorialGrid);
    arrive(grid.children);
    showCandleHint();
  } catch (err) {
    console.error('[memoriam]', err);
    grid.innerHTML = '<p class="status" role="alert">This page couldn\'t load right now. Try refreshing.</p>';
  }
}
