/* ─── donate.js ─── copy the UPI ID ─── */

function copyUPI() {
  const text = document.getElementById('upiIdText').textContent;
  navigator.clipboard.writeText(text).then(() => {
    const btn = document.getElementById('copyBtn');
    btn.textContent = 'Copied';
    setTimeout(() => { btn.textContent = 'Copy ID'; }, 2000);
  });
}
