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
    title: settings.title || 'Current fundraiser',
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
  if (d.backers !== null) stats.push(`${d.backers.toLocaleString('en-IN')} ${d.backers === 1 ? 'backer' : 'backers'}`);
  if (ended) stats.push('ended, thank you');
  else if (d.daysLeft === 0) stats.push('last day today');
  else if (d.daysLeft !== null) stats.push(`${d.daysLeft} ${d.daysLeft === 1 ? 'day' : 'days'} to go`);

  return `
    <section class="fund coral">
      ${isSample ? '<p class="fund-sample">Sample data, only visible on localhost</p>' : ''}
      <h2 class="fund-title">${esc(d.title)}</h2>
      <strong class="fund-raised big">${rupees(d.raised)}</strong>
      <p class="fund-figures"><span>raised of ${rupees(d.goal)}</span>${stats.map(s => `<span>${s}</span>`).join('')}</p>
      <div class="fund-bar" role="progressbar" aria-label="Fundraiser progress"
        aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.min(pct, 100)}" aria-valuetext="${pct}% of goal">
        <div class="fund-bar-fill" style="width:${Math.min(pct, 100)}%"></div>
      </div>
      <p class="fund-pct">${pct}% of the goal</p>
    </section>`;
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
    <section class="fund blue">
      <h2 class="sub big">Top volunteers</h2>
      <p class="fund-note">${ended ? 'Final totals for this fundraiser.' : "Add a volunteer's name to your UPI note to count towards their total."}</p>
      ${rows ? `<ol class="fund-board">${rows}</ol>` : '<p class="fund-note">No volunteer totals yet. The first donation starts the board.</p>'}
      ${d.volunteers.length > FUNDRAISER_TOP
        ? `<button class="btn fund-more" onclick="showAllVolunteers(this)">Show all ${d.volunteers.length} volunteers</button>` : ''}
    </section>`;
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
  let html = '';
  try {
    const { sheetCsvUrl } = JSON.parse(await fetchFundraiserFile('public/fundraiser/config.json'));
    if (!sheetCsvUrl && !isLocal) return;
    const data = parseFundraiser(await fetchFundraiserFile(sheetCsvUrl || 'public/fundraiser/sample.csv'));
    html = fundraiserProgressHtml(data, !sheetCsvUrl) + fundraiserBoardHtml(data);
  } catch (e) {
    console.error('fundraiser:', e);
    html = '<p class="fund coral">The fundraiser totals couldn\'t load right now. You can still donate above.</p>';
  }

  const spot = document.getElementById('fundraiser');
  if (spot) spot.innerHTML = html;
}
