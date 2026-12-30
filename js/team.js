/* ─── team.js ─── who's who, one year at a time ─── */
/* Shared utilities (parseFrontmatter, esc, openProfile) are in app.js.
   Each year is a folder in public/team/ with leadership/, core/ and optionally members/. */

const NO_BIO = /^bio coming soon/i;
const teamFile = (year, path) => fetch(`public/team/${year}/${path}`, { cache: 'no-cache' }).then(res => {
  if (!res.ok) throw new Error(`${path}: ${res.status}`);
  return res;
});

/** Load one .md file per person; people whose file is missing are left out */
async function loadPeople(year, folder, files) {
  const results = await Promise.allSettled(files.map(async file =>
    parseFrontmatter(await (await teamFile(year, `${folder}/content/${file}`)).text())));
  return results.filter(r => r.status === 'fulfilled').map(({ value: { meta, body } }) => ({
    name: meta.name,
    role: meta.role || '',
    batch: meta.batch === 'Core' ? '' : meta.batch || '',
    photos: [meta.image, meta.image2, meta.image3, meta.image4].filter(s => s?.trim()),
    bio: NO_BIO.test(body) ? '' : body,
    dogs: (meta.spirit_dog || '').split('/').map(s => s.trim()).filter(Boolean)
  }));
}

const hasProfile = p => p.bio || p.dogs.length;

function personCard(p) {
  const tag = hasProfile(p) ? 'button' : 'div';
  return `<${tag} class="card" data-person="${esc(p.name)}">
    <span class="card-photo">${p.photos.length ? `<img src="${esc(p.photos[0])}" alt="" loading="lazy" onerror="this.outerHTML=initials(this.closest('.card').dataset.person)">` : initials(p.name)}</span>
    <span class="card-name">${esc(p.name)}</span>
    ${p.role ? `<span class="card-note">${esc(p.role.replace('HoD', 'Head').replace(' · ', ', '))}</span>` : ''}
  </${tag}>`;
}

/** "Spirit dogs: Kaddu, Boop", each opening that dog's profile */
function spiritDogs(p, close) {
  if (!p.dogs.length) return null;
  const line = document.createElement('span');
  line.append(p.dogs.length > 1 ? 'Spirit dogs: ' : 'Spirit dog: ');
  p.dogs.forEach((name, i) => {
    const a = document.createElement('a');
    a.href = '#dogs';
    a.textContent = name;
    a.onclick = e => { e.preventDefault(); close(); showDog(name); };
    line.append(i ? ', ' : '', a);
  });
  return line;
}

let _teamYear = null;
async function showTeamYear(year) {
  _teamYear = year;
  const box = document.getElementById('team-content');
  box.classList.add('changing');
  document.querySelectorAll('#team-years .year').forEach(b => b.setAttribute('aria-pressed', b.dataset.year === year));

  const groups = [];
  try {
    const { sections } = await (await teamFile(year, 'leadership/manifest.json')).json();
    for (const s of sections) groups.push({ label: s.label, people: await loadPeople(year, 'leadership', s.members) });
    const { members } = await (await teamFile(year, 'core/manifest.json')).json();
    const core = await loadPeople(year, 'core', members);
    core.sort((a, b) => !!hasProfile(b) - !!hasProfile(a));   // people with something to read come first
    groups.push({ label: 'core team', people: core, core: true });
  } catch (e) {
    console.error('[team]', e);
  }
  // a plain list of names, for years that have one
  const names = await teamFile(year, 'members/members.md').then(r => r.text()).catch(() => '');
  if (_teamYear !== year) return;   // another year was picked while this one loaded
  box.classList.remove('changing');

  const members = names.split('\n').map(l => l.replace(/^\d+\.\s*/, '').trim()).filter(Boolean);
  const people = groups.flatMap(g => g.people);
  if (!people.length && !members.length) {
    box.innerHTML = '<p class="team-group status" role="alert">The team couldn\'t load right now. Try refreshing.</p>';
    return;
  }
  box.innerHTML = groups.filter(g => g.people.length).map(g => `
    <section class="team-group${g.core ? ' core' : ''}">
      <h2>${esc(g.label)}</h2>
      <div class="cards">${g.people.map(personCard).join('')}</div>
    </section>`).join('') + (members.length ? `
    <section class="team-group">
      <h2>Members</h2>
      <p class="members">${members.map((n, i) => `<span>${esc(n)}${i < members.length - 1 ? ',' : '.'}</span>`).join(' ')}</p>
    </section>` : '');

  arrive(box.querySelectorAll('.card, .members'));

  const readable = people.filter(hasProfile);
  box.onclick = e => {
    const card = e.target.closest('button.card');
    if (!card) return;
    const cards = [...box.querySelectorAll('button.card')];   // same order as readable
    const dialog = openProfile(readable, cards.indexOf(card), p => ({
      card: cards[readable.indexOf(p)],
      name: p.name,
      photos: p.photos,
      facts: [['Role', p.role.replace('HoD', 'Head').replace(' · ', ', ')], ['Batch', p.batch]].filter(f => f[1]),
      text: p.bio,
      tags: spiritDogs(p, () => dialog.close())
    }));
  };
}

async function loadTeam() {
  const years = document.getElementById('team-years');
  try {
    const data = await (await fetch('public/team/years.json', { cache: 'no-cache' })).json();
    years.innerHTML = data.years.map(y => `<button class="year big" data-year="${esc(y.id)}">${esc(y.label)}</button>`).join('');
    years.onclick = e => {
      const btn = e.target.closest('.year');
      if (btn && btn.dataset.year !== _teamYear) showTeamYear(btn.dataset.year);
    };
    await showTeamYear(data.current);
  } catch (e) {
    console.error('[team]', e);
    document.getElementById('team-content').innerHTML = '<p class="team-group status" role="alert">The team couldn\'t load right now. Try refreshing.</p>';
  }
}
