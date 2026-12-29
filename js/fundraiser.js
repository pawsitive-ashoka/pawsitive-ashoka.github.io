/* ─── fundraiser.js ─── campaign progress + volunteer leaderboard on the donate page ───
   Totals come from a Google Sheet tab published as CSV (see MAINTAINING.md → Fundraiser).
   With no sheet set, nothing shows on the live site; localhost shows sample data. */

const FUNDRAISER_TOP = 10;

/** CSV text → array of rows. Handles quoted cells such as "1,05,842". */
function parseCsv(text) {
  const rows = [];
  let row = [], cell = '', quoted = false;
  const src = text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (quoted) {
      if (c === '"' && src[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') { row.push(cell.trim()); cell = ''; }
    else if (c === '\n') { row.push(cell.trim()); rows.push(row); row = []; cell = ''; }
    else cell += c;
  }
  row.push(cell.trim());
  rows.push(row);
  return rows;
}

/** "₹1,05,842" / "Rs. 500/-" → number. Anything else (blank, "1 lakh") → null. */
function parseAmount(s) {
  const n = (s || '').replace(/₹|rs\.?|inr|\/-|,|\s/gi, '');
  return /^\d+(\.\d+)?$/.test(n) ? Number(n) : null;
}

/** Days from today (India time) to a YYYY-MM-DD date; negative once past, null if unreadable. */
function daysUntil(dateStr, now = new Date()) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr || '')) return null;
  const today = new Date(now.getTime() + 5.5 * 3600e3).toISOString().slice(0, 10);
  const days = Math.round((Date.parse(dateStr) - Date.parse(today)) / 864e5);
  return Number.isNaN(days) ? null : days;
}

/** Sheet layout: setting rows (goal, raised, …), a "volunteer" header row, then one row per volunteer. */
function parseFundraiser(csv) {
  const settings = {};
  const volunteers = [];
  let inVolunteers = false;
  parseCsv(csv).forEach(([label = '', value = '']) => {
    if (!label) return;
    if (inVolunteers) {
      const amount = parseAmount(value);
      if (amount > 0) volunteers.push({ name: label, amount });
    } else if (label.toLowerCase() === 'volunteer') inVolunteers = true;
    else settings[label.toLowerCase()] = value;
  });

  volunteers.sort((a, b) => b.amount - a.amount || a.name.localeCompare(b.name));
  // Equal amounts share a rank
  volunteers.forEach((v, i) => {
    v.rank = i && volunteers[i - 1].amount === v.amount ? volunteers[i - 1].rank : i + 1;
  });

  const goal = parseAmount(settings.goal);
  const raised = parseAmount(settings.raised);
  if (!goal || raised === null) throw new Error('fundraiser sheet needs a numeric "goal" and "raised"');
  return {
    title: settings.title || 'current fundraiser',
    goal, raised, volunteers,
    backers: parseAmount(settings.backers),
    daysLeft: daysUntil(settings.ends)
  };
}

const rupees = n => '₹' + Math.round(n).toLocaleString('en-IN');

function fundraiserProgressHtml(d, isSample) {
  const pct = Math.floor(d.raised / d.goal * 100);
  const ended = d.daysLeft !== null && d.daysLeft < 0;
  const stats = [];
  if (d.backers !== null) stats.push([d.backers.toLocaleString('en-IN'), d.backers === 1 ? 'backer' : 'backers']);
  if (ended) stats.push(['ended', 'thank you!']);
  else if (d.daysLeft === 0) stats.push(['today', 'last day']);
  else if (d.daysLeft !== null) stats.push([d.daysLeft, d.daysLeft === 1 ? 'day to go' : 'days to go']);

  return `
    <div class="fund-card">
      ${isSample ? '<p class="fund-sample">sample data, only visible on localhost</p>' : ''}
      <h2>${esc(d.title)}</h2>
      <div class="fund-figures">
        <div class="fund-raised"><strong>${rupees(d.raised)}</strong><span>raised of ${rupees(d.goal)}</span></div>
        ${stats.map(([n, label]) => `<div class="fund-stat"><strong>${n}</strong><span>${label}</span></div>`).join('')}
      </div>
      <div class="fund-bar" role="progressbar" aria-label="fundraiser progress"
        aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.min(pct, 100)}" aria-valuetext="${pct}% of goal">
        <div class="fund-bar-fill" style="width:${Math.min(pct, 100)}%"></div>
      </div>
      <p class="fund-pct">${pct}% of the goal</p>
    </div>`;
}

function fundraiserBoardHtml(d) {
  const rows = d.volunteers.map((v, i) => `
    <li class="fund-row${v.rank <= 3 ? ' fund-row--top' : ''}"${i >= FUNDRAISER_TOP ? ' hidden' : ''}>
      <span class="fund-rank">${v.rank}</span>
      <span class="fund-name">${esc(v.name)}</span>
      <span class="fund-amount">${rupees(v.amount)}</span>
    </li>`).join('');
  const ended = d.daysLeft !== null && d.daysLeft < 0;

  return `
    <div class="donate-card-head">
      <h3>🏆 top volunteers</h3>
      <p>${ended ? 'final totals for this fundraiser.' : "add a volunteer's name to your UPI note to count towards their total."}</p>
    </div>
    <div class="donate-card-body">
      ${rows ? `<ol class="fund-board">${rows}</ol>` : '<p class="fund-empty">no volunteer totals yet. the first donation starts the board!</p>'}
      ${d.volunteers.length > FUNDRAISER_TOP
        ? `<button class="fund-more" onclick="showAllVolunteers(this)">show all ${d.volunteers.length} volunteers</button>` : ''}
    </div>`;
}

function showAllVolunteers(btn) {
  document.querySelectorAll('.fund-row[hidden]').forEach(row => { row.hidden = false; });
  btn.remove();
}

async function fetchFundraiserFile(url) {
  const res = await fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(10000) });
  if (!res.ok) throw new Error(`${url}: ${res.status}`);
  return res.text();
}

async function loadFundraiser() {
  const isLocal = ['localhost', '127.0.0.1'].includes(window.location.hostname);
  let html = '', board = '';
  try {
    const { sheetCsvUrl } = JSON.parse(await fetchFundraiserFile('public/fundraiser/config.json'));
    if (!sheetCsvUrl && !isLocal) return;
    const data = parseFundraiser(await fetchFundraiserFile(sheetCsvUrl || 'public/fundraiser/sample.csv'));
    html = fundraiserProgressHtml(data, !sheetCsvUrl);
    board = fundraiserBoardHtml(data);
  } catch (e) {
    console.error('fundraiser:', e);
    html = '<p class="fund-error">couldn\'t load the fundraiser totals right now. you can still donate below.</p>';
  }

  const progress = document.getElementById('fundraiserProgress');
  const grid = document.querySelector('#page-donate .donate-grid');
  if (!progress || !grid) return;
  progress.innerHTML = html;
  document.getElementById('fundraiserBoard')?.remove();
  if (board) {
    const card = document.createElement('div');
    card.className = 'donate-card';
    card.id = 'fundraiserBoard';
    card.innerHTML = board;
    grid.appendChild(card);
  }
}
