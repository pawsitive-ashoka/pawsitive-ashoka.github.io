/* ─── app.js ─── shared utilities + page navigation, menu bar, profiles ─── */

/* ── Shared: frontmatter parser (used by dogs.js, team.js, memoriam.js) ── */
function parseFrontmatter(raw) {
  const lines = raw.trim().split('\n');
  const meta = {};
  let i = 0;
  if (lines[0] && lines[0].trim() === '---') i++;
  while (i < lines.length && lines[i].trim() !== '---') {
    const colon = lines[i].indexOf(':');
    if (colon !== -1) {
      meta[lines[i].slice(0, colon).trim()] = lines[i].slice(colon + 1).trim();
    }
    i++;
  }
  const body = lines.slice(i + 1).join('\n').trim();
  return { meta, body };
}

/* ── Shared: HTML attribute escaper ── */
function esc(s) {
  return (s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/\n/g, ' ');
}

/* ── Shared: text without its emoji ── */
function plain(s) {
  return (s || '').replace(/[\p{Extended_Pictographic}\u{FE0F}\u{200D}\u{1F3FB}-\u{1F3FF}]/gu, '').trim();
}

/* ── Shared: "📍 Tapri · ♂ · 9 yrs · Black & White" → [['Where','Tapri'], …] for a dog's profile ── */
function dogFacts(breed) {
  return (breed || '').split('·').map(s => s.trim()).filter(Boolean).flatMap(s => {
    if (s.includes('📍')) return [['Where', plain(s)]];
    if (s.includes('♂')) return [['Sex', 'Male']];
    if (s.includes('♀')) return [['Sex', 'Female']];
    if (s === 'Unknown') return [];
    if (/\d.*(yr|month)|< 1 month/.test(s)) return [['Age', s.replace('~', 'About ').replace(/\byr(s?)\b/, 'year$1')]];
    return [['Coat', s]];
  });
}

/* ── Shared: what to show when there is no photo ── */
function initials(name) {
  const letters = (name || '').split(/\s+/).map(w => w[0]).filter(Boolean);
  return `<span class="initials" aria-hidden="true">${esc(letters.length > 1 ? letters[0] + letters.at(-1) : letters[0])}</span>`;
}

/* ── Shared: movement ── all of it is skipped for visitors with Reduce Motion on ── */
const calmMotion = matchMedia('(prefers-reduced-motion: reduce)');
const EASE_OUT = 'cubic-bezier(.2,.8,.2,1)';   // same as --out in main.css
const onScreen = el => {
  const r = el?.getBoundingClientRect();
  return !!r && r.width > 0 && r.bottom > 0 && r.top < innerHeight;
};

/** Change the page as one movement (a view transition). kind picks the styles under "movement" in
    main.css. from and to() are the same picture before and after; it travels between the two places. */
let _glide = null;
async function glide(kind, update, from, to) {
  if (!document.startViewTransition || calmMotion.matches || document.hidden) return update();
  const root = document.documentElement;
  let dest = null;
  root.dataset.glide = kind;
  if (from) from.style.viewTransitionName = 'glide';
  const t = _glide = document.startViewTransition(async () => {
    if (from) from.style.viewTransitionName = '';
    await update();
    dest = from ? to() : null;
    if (dest) dest.style.viewTransitionName = 'glide';
  });
  t.ready.catch(() => {});   // skipped, because another one started
  t.finished.catch(() => {}).then(() => {
    if (dest) dest.style.viewTransitionName = '';
    if (_glide === t) { _glide = null; delete root.dataset.glide; }
  });
  await t.updateCallbackDone;
}

/** Things that have just loaded come up one after another, only those on screen */
function arrive(els) {
  if (calmMotion.matches) return;
  [...els].filter(onScreen).forEach((el, i) => el.animate(
    [{ translate: '0 44px', opacity: 0 }, { translate: '0 0', opacity: 1 }],
    { duration: 520, delay: Math.min(i * 45, 450), easing: EASE_OUT, fill: 'backwards' }));
}

const within = (promise, ms) => Promise.race([promise, new Promise(r => setTimeout(r, ms))]);

/* ── Shared: full-screen profile, used for dogs, memorials and the team ──
   items: anything; describe(item) returns { name, photos, facts, text, tags, night, card }.
   tags may be a string or a DOM node. card is the item's card on the page: its photo grows into
   the profile and shrinks back on closing. Arrow keys and the buttons move between items. */
function openProfile(items, at, describe) {
  const opener = document.activeElement;
  const box = document.createElement('dialog');
  box.innerHTML = `
    <div class="profile-photo"></div>
    <div class="profile-side">
      <div class="profile-bar">
        ${items.length > 1 ? '<button data-step="-1">Previous</button><button data-step="1">Next</button>' : ''}
        <button class="close">Close</button>
      </div>
      <div class="profile-text"></div>
    </div>`;
  document.body.appendChild(box);
  const frame = box.querySelector('.profile-photo'), side = box.querySelector('.profile-text');
  const cardPhoto = () => {
    const el = describe(items[at]).card?.querySelector('.card-photo');
    return onScreen(el) ? el : null;
  };

  // The new photo wipes over the old one from the side you are moving towards (dir: 1, -1 or 0 for no movement).
  // Resolves once it can be seen.
  const setPhoto = (src, name, dir) => new Promise(done => {
    const old = [...frame.querySelectorAll('.shot')];
    const moving = dir && !calmMotion.matches;
    let shot;
    const reveal = () => {
      done();
      if (!shot.isConnected) return;
      shot.style.visibility = '';
      const clear = () => old.forEach(o => o.remove());
      if (!moving) return clear();
      shot.animate([{ clipPath: dir > 0 ? 'inset(0 0 0 100%)' : 'inset(0 100% 0 0)' }, { clipPath: 'inset(0)' }],
        { duration: 420, easing: EASE_OUT }).finished.then(clear, clear);
    };
    const useInitials = () => {
      const t = document.createElement('template');
      t.innerHTML = initials(name);
      const el = t.content.firstChild;
      el.classList.add('shot');
      if (shot) shot.replaceWith(el); else frame.append(el);
      shot = el;
      reveal();
    };
    if (!src) return useInitials();
    shot = new Image();
    shot.className = 'shot';
    shot.alt = name;
    shot.style.visibility = 'hidden';
    shot.onload = () => {
      shot.classList.toggle('wide', shot.naturalWidth > shot.naturalHeight * 1.12);   // shown whole instead of cropped
      shot.decode().catch(() => {}).then(reveal);
    };
    shot.onerror = () => { shot.onerror = useInitials; _cldImgFallback(shot); };
    shot.src = src;
    frame.append(shot);
    // on a slow connection, don't leave the last photo up beside the new name
    old.forEach(o => o.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 200, delay: 250, fill: 'forwards' }));
  });

  const show = (i, dir) => {
    at = (i + items.length) % items.length;
    const { name, photos = [], facts = [], text = '', tags, night } = describe(items[at]);
    box.className = 'profile' + (night ? ' night' : '') + (box.classList.contains('glided') ? ' glided' : '');
    box.setAttribute('aria-label', name);
    box.style.setProperty('--dir', dir);
    frame.querySelector('.profile-thumbs')?.remove();
    const shown = setPhoto(photos[0], name, dir);
    if (photos.length > 1) frame.insertAdjacentHTML('beforeend', `<div class="profile-thumbs">${photos.map((src, n) =>
      `<button aria-label="Photo ${n + 1}" aria-pressed="${!n}"><img src="${esc(src)}" alt=""></button>`).join('')}</div>`);
    // --n sizes the name so that its longest word fits the column
    side.innerHTML = `
      <h2 class="big" style="--n:${Math.max(...name.split(/\s+/).map(w => w.length))}">${esc(name)}</h2>
      ${facts.length ? `<dl>${facts.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>` : ''}
      ${text.split(/\n\s*\n/).filter(s => s.trim()).map(s => `<p>${esc(s)}</p>`).join('')}`;
    if (tags) {
      const line = document.createElement('div');
      line.className = 'tags';
      line.append(tags);
      side.append(line);
    }
    side.scrollTop = box.scrollTop = 0;
    // have the neighbours ready, so Next and Previous are instant
    [1, -1].forEach(d => {
      const src = describe(items[(at + d + items.length) % items.length]).photos?.[0];
      if (src) new Image().src = src;
    });
    return shown;
  };

  let leaving = false;
  const leave = async () => {
    if (leaving) return;
    leaving = true;
    const card = cardPhoto();
    if (card && onScreen(frame)) await glide('photo', () => box.close(), frame, () => card);
    else {
      if (!calmMotion.matches) {
        box.classList.add('leaving');
        await within(Promise.allSettled(box.getAnimations().map(a => a.finished)), 400);
      }
      box.close();
    }
  };

  box.addEventListener('click', e => {
    const step = e.target.closest('[data-step]'), thumb = e.target.closest('.profile-thumbs button');
    if (e.target === box || e.target.closest('.close')) leave();
    else if (step) show(at + Number(step.dataset.step), Number(step.dataset.step));
    else if (thumb && thumb.getAttribute('aria-pressed') !== 'true') {
      const all = [...thumb.parentNode.children], from = all.findIndex(b => b.getAttribute('aria-pressed') === 'true');
      setPhoto(thumb.firstChild.src, box.getAttribute('aria-label'), all.indexOf(thumb) > from ? 1 : -1);
      all.forEach(b => b.setAttribute('aria-pressed', b === thumb));
    }
  });
  box.addEventListener('keydown', e => {
    if (items.length < 2 || (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft')) return;
    const dir = e.key === 'ArrowRight' ? 1 : -1;
    show(at + dir, e.repeat ? 0 : dir);   // holding the key down flicks through without the movement
  });
  box.addEventListener('cancel', e => { e.preventDefault(); leave(); });   // Escape
  box.addEventListener('close', () => { box.remove(); unlockScroll(); opener?.focus?.({ preventScroll: true }); });

  const shown = show(at, 0), from = cardPhoto();
  const open = () => {
    lockScroll();
    box.showModal();
    box.querySelector('.close').focus({ focusVisible: false });
  };
  if (from) {
    box.classList.add('glided');
    glide('photo', () => { open(); return within(shown, 400); }, from, () => frame);
  } else open();
  return box;
}

/* ── Cloudinary image fallback — falls back to local /public/... copy ── */
function _cldImgError(img) {
  img.onerror = null; // prevent infinite loop
  _cldImgFallback(img);
}
function _cldImgFallback(img) {
  const src = img.src;
  const m = src.match(/\/public\/.+/);
  if (m) { img.src = m[0]; return; }
  if (img.dataset.fallback) { img.src = img.dataset.fallback; delete img.dataset.fallback; }
}

/* ── Favicon fallback — <link rel="icon"> has no onerror, so probe via Image ── */
(function () {
  const link = document.querySelector('link[rel="icon"]');
  if (!link) return;
  const probe = new Image();
  probe.onerror = function () { link.href = '/public/logo/Paws Logo.jpg'; };
  probe.src = link.href;
}());

/* ── Shared scroll-lock utility (used by all modals) ── */
function lockScroll() {
  // .locked puts a border where the scroll bar was, so nothing shifts sideways
  const bar = innerWidth - document.documentElement.clientWidth;
  if (bar) document.documentElement.style.setProperty('--bar', bar + 'px');
  document.body.classList.add('locked');
  document.body.style.overflow = 'hidden';
}
function unlockScroll() {
  document.body.classList.remove('locked');
  document.documentElement.style.removeProperty('--bar');
  document.body.style.overflow = '';
  document.body.classList.add('scroll-unlocked');
  setTimeout(() => document.body.classList.remove('scroll-unlocked'), 200);
}

const PAGES = ['home','about','dogs','memoriam','departments','team','gallery','donate','contact','privacy','terms'];
// Each department's colour and dog, as on pages/departments.html
const DEPT_LOOK = {
  ground:  { tone: 'sun',   dog: 'tigger', w: 900, h: 650 },
  events:  { tone: 'coral', dog: 'grumpy', w: 900, h: 883 },
  finance: { tone: 'blue',  dog: 'buzo',   w: 592, h: 900 },
  social:  { tone: 'night', dog: 'boop',   w: 900, h: 662 }
};
const _loaded = {};
let _currentDept = null;

/* ── Dept content — loaded from public/departments/{slug}.json ── */
const DEPT_CACHE = {};

/** Minimal markdown → HTML renderer for dept entry content */
function renderMd(text) {
  if (!text) return '';
  // Inline: bold then italic
  const inlined = text
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/\*(.+?)\*/g, '<em>$1</em>')
    .replace(/_(.+?)_/g, '<em>$1</em>');

  return inlined.split(/\n\n+/).map(block => {
    block = block.trim();
    if (!block) return '';
    const lines = block.split('\n').map(l => l.trim()).filter(Boolean);
    // Unordered list
    if (lines.length && lines.every(l => /^[-*] /.test(l))) {
      return '<ul>' + lines.map(l => `<li>${l.replace(/^[-*] /, '')}</li>`).join('') + '</ul>';
    }
    // Ordered list
    if (lines.length && lines.every(l => /^\d+\. /.test(l))) {
      return '<ol>' + lines.map(l => `<li>${l.replace(/^\d+\. /, '')}</li>`).join('') + '</ol>';
    }
    return '<p>' + lines.join(' ') + '</p>';
  }).join('');
}

/** Build the HTML for one highlight (with an inline <template> for the full write-up) */
function buildEntryCard(entry) {
  const photos = entry.photos || [];
  const list = esc(JSON.stringify(photos));
  const hasPhoto = entry.thumbnail && !entry.thumbnail.includes('/logo/');   // the logo stands in for "no photo"

  return `
    <button class="entry${hasPhoto ? '' : ' plain'}" onclick="openEntryModal(this)">
      ${hasPhoto ? `<span class="entry-photo"><img src="${esc(entry.thumbnail)}" alt="" loading="lazy" onerror="_cldImgError(this)"></span>` : ''}
      <span class="entry-title big">${entry.title}</span>
      <span class="entry-text">${entry.preview || ''}</span>
      <span class="link">Read more</span>
      <template>
        <h3 class="big">${entry.title}</h3>
        ${renderMd(entry.content)}
        ${entry.amountRaised ? `<p class="raised"><b class="big">${entry.amountRaised.replace(/^Rs\.?\s*/, '₹').replace('/-', '')}</b>raised</p>` : ''}
        ${photos.length ? `<div class="dept-event-photos">${photos.map((url, i) =>
          `<button aria-label="Open photo ${i + 1}" data-photos="${list}" onclick="openDeptLightbox(JSON.parse(this.dataset.photos),${i})"><img src="${esc(url)}" alt="" onerror="_cldImgError(this)"></button>`).join('')}</div>` : ''}
      </template>
    </button>`;
}

/** Department extras: Finance asks for donations, Social links out */
function buildExtraSection(slug, d) {
  if (slug === 'finance' && d.donateText) {
    return `
      <section class="join sun">
        <h2 class="big">Support our work</h2>
        <div><p>${d.donateText}</p><button class="btn" onclick="showPage('donate')">Donate</button></div>
      </section>`;
  }
  if (slug === 'social' && d.socialLinks) {
    const sl = d.socialLinks;
    return `
      <section class="wrap" style="padding-top:96px">
        <h2 class="big">Connect with us</h2>
        <p style="margin-top:16px">${d.connectText || ''}</p>
        <div class="socials">
          <a href="mailto:${sl.email}"><b class="big">Email</b>${sl.email}</a>
          <a href="${sl.instagram}" target="_blank" rel="noopener noreferrer"><b class="big">Instagram</b>${sl.instagramHandle || ''}${sl.instagramStatus ? `<br>${plain(sl.instagramStatus)}` : ''}</a>
          <a href="${sl.linkedin}" target="_blank" rel="noopener noreferrer"><b class="big">LinkedIn</b>${sl.linkedinHandle || ''}</a>
        </div>
      </section>`;
  }
  return '';
}

const PAGE_ERROR = '<p class="page-error" role="alert">This page couldn\'t load right now. Try refreshing.</p>';

async function loadPage(name) {
  // Environment detection: only cache in production
  const isDevelopment = window.location.hostname === 'localhost' || 
                       window.location.hostname === '127.0.0.1' || 
                       window.location.hostname.includes('localhost');
  
  // Skip cache check in development mode
  if (!isDevelopment && _loaded[name]) {
    if (name === 'memoriam') loadMemorial();
    if (name === 'donate') loadFundraiser();
    return;
  }
  
  const container = document.getElementById('page-' + name);
  if (!container) return;
  try {
    // Add cache busting in development
    const url = isDevelopment ? 
      `pages/${name}.html?v=${Date.now()}` : 
      `pages/${name}.html`;
    
    const res = await fetch(url);
    if (!res.ok) throw new Error(res.status);
    const html = await res.text();
    container.innerHTML = html;
    
    // Only mark as loaded in production
    if (!isDevelopment) {
      _loaded[name] = true;
    }
    
    if (name === 'dogs') loadDogs();
    if (name === 'memoriam') loadMemorial();
    if (name === 'gallery') renderMediaGrid();
    if (name === 'team') loadTeam();
    if (name === 'donate') loadFundraiser();
  } catch (e) {
    container.innerHTML = PAGE_ERROR;
  }
}

/* Mark one menu item as current. The old page stays up until the new one is ready */
let _turn = 0;   // counts page changes, so a slow page can't replace one picked after it
function leavePage(navName) {
  document.querySelectorAll('.nav-links button').forEach(b => {
    b.classList.toggle('active', b.id === 'nav-' + navName);
    b.toggleAttribute('aria-current', b.id === 'nav-' + navName);
  });
  return ++_turn;
}

/* Show a filled page from the top. The URL keeps up so any page can be linked to, e.g. /#privacy.
   from and to() are optional: a picture that is on both pages and travels across */
async function enterPage(el, hash, from, to) {
  const swap = () => {
    closeNav();
    stopStory();
    document.querySelectorAll('.page.active').forEach(p => p.classList.remove('active'));
    el.classList.add('active');
    history.replaceState(null, '', hash ? '#' + hash : location.pathname);
    window.scrollTo({ top: 0, behavior: 'instant' });
    updateMenu();
    if (el.id === 'page-home') startStory();
  };
  const old = document.querySelector('.page.active');
  if (old && old !== el) await glide('page', swap, from, to); else swap();
}

async function showPage(name) {
  const turn = leavePage(name);
  if (name === 'home') stopStory();
  await loadPage(name);
  if (turn === _turn) await enterPage(document.getElementById('page-' + name), name === 'home' ? '' : name);
}

async function showDeptDetail(slug) {
  const turn = leavePage('departments');
  const page = document.getElementById('page-dept-detail');
  const isDev = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1';

  try {
    // Fetch JSON (skip cache in dev so edits show immediately)
    if (isDev || !DEPT_CACHE[slug]) {
      const res = await fetch(`public/departments/${slug}.json${isDev ? '?v=' + Date.now() : ''}`);
      if (!res.ok) throw new Error(res.status);
      DEPT_CACHE[slug] = await res.json();
    }

    const d = DEPT_CACHE[slug], look = DEPT_LOOK[slug];
    page.innerHTML = `
      <div class="dept">
        <header class="top ${look.tone}${look.tone === 'night' ? ' dark-top' : ''}">
          ${look.tone === 'night' ? '<i class="beam" aria-hidden="true"></i>' : ''}
          <a class="link back" href="#departments" onclick="showPage('departments');return false">All departments</a>
          <h1>${d.title}</h1>
          <p class="top-text">${d.tagline}</p>
          <img class="pup" src="public/home/${look.dog}.webp" alt="" width="${look.w}" height="${look.h}">
        </header>
        <p class="statement">${d.what}</p>
        <section class="wrap">
          <h2 class="big">What they handle</h2>
          <ul class="jobs">${(d.resp || []).map(r => `<li>${r}</li>`).join('')}</ul>
        </section>
        <section class="wrap">
          <h2 class="big">Past highlights</h2>
          <div class="entries">${(d.entries || []).map(buildEntryCard).join('')}</div>
        </section>
        <section class="who ink">
          <h2 class="big">Who thrives here</h2>
          <div><p>${d.who}</p><button class="btn on-dark" onclick="showPage('contact')">Get in touch</button></div>
        </section>
        ${buildExtraSection(slug, d)}
      </div>`;
  } catch (e) {
    page.innerHTML = PAGE_ERROR;
  }
  if (turn !== _turn) return;
  // the dog on the band you clicked walks over to its place on the department's page
  const dog = document.querySelector(`.page.active .band[href="#${slug}"] .pup`), next = page.querySelector('.pup');
  const walks = next && onScreen(dog);
  if (next) next.style.animation = walks ? 'none' : '';
  await enterPage(page, slug, walks ? dog : null, () => next);
}

/* ── Menu bar ── clear at the very top of a page, out of the way while scrolling
   down, and back on a solid bar as soon as you scroll up ── */
let _menuY = 0;
function updateMenu() {
  const { classList } = document.querySelector('body > nav');
  const moved = scrollY - _menuY;
  if (scrollY < 8) classList.remove('away', 'solid');
  else if (moved > 4) classList.add('away');
  else if (moved < -4) { classList.remove('away'); classList.add('solid'); }
  if (Math.abs(moved) > 4 || scrollY < 8) _menuY = scrollY;
}
addEventListener('scroll', updateMenu, { passive: true });

function toggleNav() {
  const links = document.getElementById('nav-links');
  const btn = document.getElementById('hamburger');
  const open = links.classList.toggle('open');
  btn.classList.toggle('open', open);
  btn.setAttribute('aria-expanded', open);
  if (open) lockScroll(); else unlockScroll();
}

function closeNav() {
  const links = document.getElementById('nav-links');
  const btn = document.getElementById('hamburger');
  links.classList.remove('open');
  btn.classList.remove('open');
  btn.setAttribute('aria-expanded', 'false');
  unlockScroll();
}

/* Close hamburger on outside click or Escape */
document.addEventListener('click', e => {
  const links = document.getElementById('nav-links');
  if (!links || !links.classList.contains('open')) return;
  const nav = document.querySelector('nav');
  if (!nav.contains(e.target)) closeNav();
});
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') {
    const links = document.getElementById('nav-links');
    if (links && links.classList.contains('open')) closeNav();
    const entryModal = document.getElementById('deptEntryModal');
    const viewer = document.getElementById('imgLightbox');
    if (entryModal?.classList.contains('open') && !viewer.classList.contains('open')) closeDeptEntryModal({ closeForced: true });
  }
});

/* Dept entry detail modal */
function openEntryModal(card) {
  const tpl = card.querySelector('template');
  if (!tpl) return;
  const content = document.getElementById('deptEntryModalContent');
  content.innerHTML = '';
  content.appendChild(tpl.content.cloneNode(true));
  const modal = document.getElementById('deptEntryModal');
  modal.classList.add('open');
  modal.opener = card;
  modal.querySelector('.dept-entry-modal-box').scrollTop = 0;
  modal.querySelector('.dept-entry-modal-close').focus({ focusVisible: false });
  lockScroll();
}

function closeDeptEntryModal(e) {
  const modal = document.getElementById('deptEntryModal');
  if (!modal) return;
  if (e && (e.target === modal || e.closeForced)) {
    modal.classList.remove('open');
    modal.opener?.focus({ preventScroll: true });
    unlockScroll();
  }
}

/* Open the page named in the URL hash, or home */
function showPageFromHash() {
  const name = location.hash.slice(1);
  if (DEPT_LOOK[name]) showDeptDetail(name);
  else showPage(PAGES.includes(name) ? name : 'home');
}
document.addEventListener('DOMContentLoaded', showPageFromHash);
window.addEventListener('hashchange', showPageFromHash);
