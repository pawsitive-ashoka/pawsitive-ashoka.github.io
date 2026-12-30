/* ─── dogs.js ─── load & render dog cards from public/dogs/*.md ─── */
/* Shared utilities (parseFrontmatter, esc, plain, openProfile) are in app.js. */

/**
 * Calculate a dog's age from a birth year (YYYY).
 * Assumes July 1 of the birth year as a mid-year estimate.
 * Returns "~X yrs", "X months", or "age unknown".
 */
function calcAge(born) {
  if (!born) return 'age unknown';
  const year = parseInt(born, 10);
  if (isNaN(year)) return 'age unknown';
  const now = new Date();
  const birthDate = new Date(year, 6, 1); // July 1 of birth year
  if (birthDate > now) return '< 1 month';
  const totalMonths =
    (now.getFullYear() - birthDate.getFullYear()) * 12 +
    (now.getMonth() - birthDate.getMonth());
  if (totalMonths < 1) return '< 1 month';
  if (totalMonths < 12) return totalMonths === 1 ? '1 month' : `${totalMonths} months`;
  const years = Math.floor(totalMonths / 12);
  return years === 1 ? '~1 yr' : `~${years} yrs`;
}

/** Extract location from breed string (text after 📍 and before first ·) */
function parseLocation(breed) {
  if (!breed) return '';
  const m = breed.match(/📍\s*(.+?)\s*·/);
  return m ? m[1].trim() : '';
}

/** Map specific campus locations to general area groups for filtering */
const LOCATION_GROUP_MAP = {
  'Gate 1': 'Gate 1',
  'Gate 1/Gate 2': 'Gate 1',
  'Gate 2': 'Gate 2',
  'Gate 2/Antil Dhaba': 'Gate 2',
  'Gate 2/WUD': 'Gate 2',
  'Opposite Gate 2': 'Gate 2',
  'Gate 3': 'Gate 3',
  'Gate 3 Construction': 'Gate 3',
  'Around Gate 3': 'Gate 3',
  'ASG': 'ASG',
  'Morriko/ASG': 'ASG',
  'Beyond Morriko/ASG': 'ASG',
  'Police Station/ASG': 'Police Station',
  'Tapri': 'Tapri',
  'Next to Roti Boti': 'Tapri',
  'Next to WUD': 'WUD',
  'Near WUD': 'WUD',
  'Commissioner\'s Office': 'Commissioner\'s Office',
  'Police Station': 'Police Station',
  'Shelter': 'Shelter',
};

function toGeneralLocation(specific) {
  if (!specific) return '';
  return LOCATION_GROUP_MAP[specific] || specific;
}

/** Extract gender from breed string: ♀ → 'female', ♂ → 'male' */
function parseGender(breed) {
  if (!breed) return '';
  if (breed.includes('♀')) return 'female';
  if (breed.includes('♂')) return 'male';
  return '';
}

/** Calculate age in total months (same logic as calcAge). Returns -1 if unknown. */
function calcAgeMonths(born) {
  if (!born) return -1;
  const year = parseInt(born, 10);
  if (isNaN(year)) return -1;
  const now = new Date();
  const birthDate = new Date(year, 6, 1);
  if (birthDate > now) return 0;
  const total =
    (now.getFullYear() - birthDate.getFullYear()) * 12 +
    (now.getMonth() - birthDate.getMonth());
  return Math.max(0, total);
}

/** Active filter state — updated by initDogFilters, read by applyFilters */
const filterState = {
  gender: 'all',
  sterilized: 'all',
  vaccinated: 'all',
  locations: new Set(),
  ageMin: 0,
  ageMax: 9999
};

/** Photo card for one dog; its data-* feed the filters and the profile */
function buildDogCard(meta, body) {
  // Auto-update age in the breed field using the born: year from frontmatter
  if (meta.breed) {
    meta.breed = meta.breed.replace(/~?\d+\s*(?:yrs?|months?)/, calcAge(meta.born));
  }
  const name = plain((meta.name || 'Dog').replace(meta.nameEmoji || '', ''));
  const place = parseLocation(meta.breed);

  return `<button class="card dog-card"
      data-search="${esc([meta.name, meta.breed, meta.tags].join(' ').toLowerCase())}"
      data-name="${esc(name)}"
      data-breed="${esc(meta.breed)}"
      data-body="${esc(body).replace(/ {2,}/g, '\n\n')}"
      data-tags="${esc(meta.tags)}"
      data-image="${esc(meta.image)}"
      data-sterilized="${esc(meta.sterilized || '')}"
      data-vaccinated="${esc(meta.vaccinated || '')}"
      data-location="${esc(toGeneralLocation(place))}"
      data-gender="${esc(parseGender(meta.breed))}"
      data-age-months="${calcAgeMonths(meta.born)}">
    <span class="card-photo">${meta.image ? `<img src="${esc(meta.image)}" alt="" loading="lazy" onerror="_cldImgError(this)">` : initials(name)}</span>
    <span class="card-name">${esc(name)}</span>
    <span class="card-note">${esc(place)}</span>
  </button>`;
}

/** Fetch a single dog markdown file and return parsed data */
async function fetchDog(filename) {
  const res = await fetch('public/dogs/content/' + filename);
  if (!res.ok) throw new Error('Could not load ' + filename);
  return parseFrontmatter(await res.text());
}

/** Returns true if a card should be visible given the current query + filterState */
function computeVisibility(card, query) {
  if (query && !card.dataset.search.includes(query)) return false;
  if (filterState.locations.size > 0 && !filterState.locations.has(card.dataset.location)) return false;
  if (filterState.gender !== 'all' && card.dataset.gender !== filterState.gender) return false;
  const ageMonths = parseInt(card.dataset.ageMonths, 10);
  if (ageMonths >= 0 && (ageMonths < filterState.ageMin || ageMonths > filterState.ageMax)) return false;
  if (filterState.sterilized !== 'all') {
    const s = card.dataset.sterilized === 'true';
    if (filterState.sterilized === 'yes' && !s) return false;
    if (filterState.sterilized === 'no' && s) return false;
  }
  if (filterState.vaccinated !== 'all') {
    const v = card.dataset.vaccinated === 'true';
    if (filterState.vaccinated === 'yes' && !v) return false;
    if (filterState.vaccinated === 'no' && v) return false;
  }
  return true;
}

/** Apply search text + all active filters; update card visibility and count */
function applyFilters() {
  const input = document.getElementById('dogs-search');
  const countEl = document.getElementById('dogs-count');
  const grid = document.getElementById('dogs-grid');
  if (!grid) return;
  const q = input ? input.value.trim().toLowerCase() : '';
  const prev = grid.querySelector('.dogs-no-results');
  if (prev) prev.remove();
  let visible = 0;
  const total = grid.querySelectorAll('.dog-card').length;
  grid.querySelectorAll('.dog-card').forEach(card => {
    const show = computeVisibility(card, q);
    card.hidden = !show;
    if (show) visible++;
  });
  if (visible === 0) {
    const msg = document.createElement('p');
    msg.className = 'dogs-no-results status';
    msg.textContent = 'No dogs match. Try another name, or clear the filters.';
    grid.appendChild(msg);
  }
  if (countEl) countEl.textContent = visible === total ? `${total} dogs` : `${visible} of ${total}`;
}

/** Wire up the search input to call the unified applyFilters */
function initDogSearch() {
  const input = document.getElementById('dogs-search');
  const countEl = document.getElementById('dogs-count');
  const grid = document.getElementById('dogs-grid');
  if (!input || !grid) return;
  const total = grid.querySelectorAll('.dog-card').length;
  if (countEl) countEl.textContent = `${total} dogs`;
  input.addEventListener('input', applyFilters);
  input.addEventListener('search', applyFilters); // Chrome fires 'search' when × is clicked
}

/** "⚡ energetic, 👑 pack leader" → "Energetic, pack leader" */
function tagLine(tags) {
  const s = (tags || '').split(',').map(plain).filter(Boolean).join(', ');
  return s && s[0].toUpperCase() + s.slice(1);
}

/** Clicking a card opens that dog's profile; Next and Previous follow the current filters */
function initDogProfiles() {
  const grid = document.getElementById('dogs-grid');
  grid.onclick = e => {
    const card = e.target.closest('.dog-card');
    if (!card) return;
    let cards = [...grid.querySelectorAll('.dog-card:not([hidden])')];
    if (!cards.includes(card)) cards = [...grid.querySelectorAll('.dog-card')];
    openProfile(cards, cards.indexOf(card), card => {
      const d = card.dataset;
      const health = [d.sterilized === 'true' && 'Sterilised', d.vaccinated === 'true' && 'Vaccinated'].filter(Boolean);
      return {
        name: d.name,
        photos: d.image ? [d.image] : [],
        facts: [...dogFacts(d.breed), ...(health.length ? [['Health', health.join(', ').replace(', V', ', v')]] : [])],
        text: d.body,
        tags: tagLine(d.tags),
        card
      };
    });
  };
}

/** Open one dog's profile by name from anywhere on the site */
let _pendingDog = null;
async function showDog(name) {
  _pendingDog = name;
  await showPage('dogs');
  openPendingDog();
}

/** Runs once the page is showing and again once the cards exist, whichever is later does the work */
async function openPendingDog() {
  await _glide?.finished.catch(() => {});   // let the page finish turning first
  if (!_pendingDog || !document.getElementById('page-dogs').classList.contains('active')) return;
  const cards = [...document.querySelectorAll('#dogs-grid .dog-card')];
  if (!cards.length) return;
  const want = _pendingDog.trim().toLowerCase(), name = c => c.dataset.name.toLowerCase();
  _pendingDog = null;
  // team bios sometimes use a short form of a dog's name
  (cards.find(c => name(c) === want) || cards.find(c => name(c).startsWith(want)) || cards.find(c => name(c).includes(want)))?.click();
}

/** Build and wire the filter sidebar (called after dog cards are rendered) */
function initDogFilters() {
  const grid = document.getElementById('dogs-grid');
  const sidebarEl = document.getElementById('dogs-filter-sidebar');
  const filterBtn = document.getElementById('dogs-filter-btn');
  const badgeEl = document.getElementById('dogs-filter-badge');
  if (!grid || !sidebarEl || !filterBtn) return;

  // Collect unique locations and age range from loaded cards
  const cards = [...grid.querySelectorAll('.dog-card')];
  const locations = [...new Set(
    cards.map(c => c.dataset.location).filter(Boolean)
  )].sort((a, b) => a.localeCompare(b));

  const ageMthValues = cards
    .map(c => parseInt(c.dataset.ageMonths, 10))
    .filter(m => m >= 0);
  const dataMin = ageMthValues.length ? Math.min(...ageMthValues) : 0;
  const dataMax = ageMthValues.length ? Math.max(...ageMthValues) : 240;

  // Sync filterState age caps to actual data range
  filterState.ageMin = dataMin;
  filterState.ageMax = dataMax;

  const fmtAge = m => {
    if (m <= 0) return '< 1 month';
    if (m === 1) return '1 month';
    if (m < 12) return `${m} months`;
    const y = Math.floor(m / 12);
    return y === 1 ? '1 yr' : `${y} yrs`;
  };

  const locationChips = locations.map(loc =>
    `<label class="dogs-filter-chip">
      <input type="checkbox" value="${esc(loc)}">
      <span>${esc(loc)}</span>
    </label>`
  ).join('');

  sidebarEl.innerHTML = `
    <div class="dogs-filter-backdrop" id="dogs-filter-backdrop"></div>
    <aside class="dogs-filter-panel" id="dogs-filter-panel" aria-label="Filter dogs">
      <div class="dogs-filter-header">
        <h2 class="dogs-filter-title big">Filter</h2>
        <button class="btn" id="dogs-filter-close">Show dogs</button>
      </div>
      <div class="dogs-filter-body">
        <div class="dogs-filter-section">
          <div class="dogs-filter-label">Where</div>
          <div class="dogs-filter-chips" id="filter-locations">${locationChips}</div>
        </div>
        <div class="dogs-filter-section">
          <div class="dogs-filter-label">Sex</div>
          <div class="dogs-filter-toggle-group" id="filter-gender">
            <button class="dogs-filter-toggle active" data-val="all">All</button>
            <button class="dogs-filter-toggle" data-val="female">Female</button>
            <button class="dogs-filter-toggle" data-val="male">Male</button>
          </div>
        </div>
        <div class="dogs-filter-section">
          <div class="dogs-filter-label">Age</div>
          <div class="dogs-age-slider-wrap">
            <div class="dogs-age-track"><div class="dogs-age-fill" id="dogs-age-fill"></div></div>
            <input type="range" id="age-min" aria-label="Youngest age" class="dogs-age-range" min="${dataMin}" max="${dataMax}" value="${dataMin}" step="1">
            <input type="range" id="age-max" aria-label="Oldest age" class="dogs-age-range" min="${dataMin}" max="${dataMax}" value="${dataMax}" step="1">
          </div>
          <div class="dogs-age-label" id="dogs-age-label">${fmtAge(dataMin)} to ${fmtAge(dataMax)}</div>
        </div>
        <div class="dogs-filter-section">
          <div class="dogs-filter-label">Sterilised</div>
          <div class="dogs-filter-toggle-group" id="filter-sterilized">
            <button class="dogs-filter-toggle active" data-val="all">All</button>
            <button class="dogs-filter-toggle" data-val="yes">Yes</button>
            <button class="dogs-filter-toggle" data-val="no">Not confirmed</button>
          </div>
        </div>
        <div class="dogs-filter-section">
          <div class="dogs-filter-label">Vaccinated</div>
          <div class="dogs-filter-toggle-group" id="filter-vaccinated">
            <button class="dogs-filter-toggle active" data-val="all">All</button>
            <button class="dogs-filter-toggle" data-val="yes">Yes</button>
            <button class="dogs-filter-toggle" data-val="no">Not confirmed</button>
          </div>
        </div>
      </div>
      <div class="dogs-filter-footer">
        <button class="link" id="dogs-filter-clear">Clear all filters</button>
      </div>
    </aside>`;

  // ── helpers ──────────────────────────────────────────────────────────────
  const getPanel    = () => document.getElementById('dogs-filter-panel');
  const getBackdrop = () => document.getElementById('dogs-filter-backdrop');

  const openSidebar = () => {
    getPanel().classList.add('open');
    getBackdrop().classList.add('open');
    document.getElementById('dogs-filter-close').focus({ focusVisible: false });
    lockScroll();
  };

  const closeSidebar = () => {
    getPanel().classList.remove('open');
    getBackdrop().classList.remove('open');
    filterBtn.focus({ preventScroll: true });
    unlockScroll();
  };

  const countActiveFilters = () => {
    let n = 0;
    if (filterState.gender !== 'all') n++;
    if (filterState.sterilized !== 'all') n++;
    if (filterState.vaccinated !== 'all') n++;
    if (filterState.locations.size > 0) n++;
    if (filterState.ageMin > dataMin || filterState.ageMax < dataMax) n++;
    return n;
  };

  const updateBadge = () => {
    const n = countActiveFilters();
    if (badgeEl) { badgeEl.textContent = n || ''; badgeEl.hidden = n === 0; }
    filterBtn.classList.toggle('filters-active', n > 0);
  };

  const updateAgeLabel = () => {
    const el = document.getElementById('dogs-age-label');
    if (el) el.textContent = `${fmtAge(filterState.ageMin)} to ${fmtAge(filterState.ageMax)}`;
  };

  const updateSliderTrack = () => {
    const fill = document.getElementById('dogs-age-fill');
    if (!fill) return;
    const range = dataMax - dataMin || 1;
    const lo = ((filterState.ageMin - dataMin) / range) * 100;
    const hi = ((filterState.ageMax - dataMin) / range) * 100;
    fill.style.left  = lo + '%';
    fill.style.width = (hi - lo) + '%';
  };

  // ── open / close ──────────────────────────────────────────────────────────
  filterBtn.addEventListener('click', openSidebar);
  document.getElementById('dogs-filter-close').addEventListener('click', closeSidebar);
  getBackdrop().addEventListener('click', closeSidebar);
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && getPanel().classList.contains('open')) closeSidebar();
  });

  // ── location checkboxes ───────────────────────────────────────────────────
  document.getElementById('filter-locations').addEventListener('change', e => {
    const cb = e.target;
    if (!cb.matches('input[type="checkbox"]')) return;
    if (cb.checked) filterState.locations.add(cb.value);
    else filterState.locations.delete(cb.value);
    updateBadge();
    applyFilters();
  });

  // ── toggle groups (gender, sterilized, vaccinated) ────────────────────────
  const wireToggle = (groupId, stateKey) => {
    document.getElementById(groupId).addEventListener('click', e => {
      const btn = e.target.closest('.dogs-filter-toggle');
      if (!btn) return;
      document.getElementById(groupId).querySelectorAll('.dogs-filter-toggle')
        .forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      filterState[stateKey] = btn.dataset.val;
      updateBadge();
      applyFilters();
    });
  };
  wireToggle('filter-gender', 'gender');
  wireToggle('filter-sterilized', 'sterilized');
  wireToggle('filter-vaccinated', 'vaccinated');

  // ── age dual range slider ─────────────────────────────────────────────────
  const ageMinEl = document.getElementById('age-min');
  const ageMaxEl = document.getElementById('age-max');

  ageMinEl.addEventListener('input', () => {
    const v = Math.min(parseInt(ageMinEl.value, 10), filterState.ageMax);
    ageMinEl.value = v;
    filterState.ageMin = v;
    updateAgeLabel();
    updateSliderTrack();
    updateBadge();
    applyFilters();
  });

  ageMaxEl.addEventListener('input', () => {
    const v = Math.max(parseInt(ageMaxEl.value, 10), filterState.ageMin);
    ageMaxEl.value = v;
    filterState.ageMax = v;
    updateAgeLabel();
    updateSliderTrack();
    updateBadge();
    applyFilters();
  });

  // ── clear all ─────────────────────────────────────────────────────────────
  document.getElementById('dogs-filter-clear').addEventListener('click', () => {
    filterState.gender    = 'all';
    filterState.sterilized = 'all';
    filterState.vaccinated = 'all';
    filterState.locations  = new Set();
    filterState.ageMin = dataMin;
    filterState.ageMax = dataMax;

    document.getElementById('filter-locations')
      .querySelectorAll('input[type="checkbox"]')
      .forEach(cb => { cb.checked = false; });

    ['filter-gender', 'filter-sterilized', 'filter-vaccinated'].forEach(id => {
      document.getElementById(id).querySelectorAll('.dogs-filter-toggle')
        .forEach(b => b.classList.toggle('active', b.dataset.val === 'all'));
    });

    ageMinEl.value = dataMin;
    ageMaxEl.value = dataMax;
    updateAgeLabel();
    updateSliderTrack();
    updateBadge();
    applyFilters();
  });

  // Initial slider track fill
  updateSliderTrack();
}

/** Main entry: fetch manifest, load all dogs, render to grid */
async function loadDogs() {
  const grid = document.getElementById('dogs-grid');
  if (!grid) return;

  try {
    const manifestRes = await fetch('public/dogs/manifest.json');
    if (!manifestRes.ok) throw new Error('manifest not found');
    const { dogs: files } = await manifestRes.json();

    const results = await Promise.allSettled(files.map(fetchDog));

    const cards = results
      .filter(r => r.status === 'fulfilled')
      .map(r => buildDogCard(r.value.meta, r.value.body));

    const errors = results.filter(r => r.status === 'rejected');

    grid.innerHTML = cards.join('');
    initDogSearch();
    initDogProfiles();
    initDogFilters();
    arrive(grid.children);
    openPendingDog();

    if (errors.length) {
      const errDiv = document.createElement('p');
      errDiv.className = 'status';
      errDiv.textContent = `${errors.length} of the dogs couldn't be loaded. Try refreshing.`;
      grid.appendChild(errDiv);
    }
  } catch (e) {
    console.error('[dogs]', e);
    grid.innerHTML = '<p class="status" role="alert">The dogs couldn\'t load right now. Try refreshing.</p>';
  }
}
