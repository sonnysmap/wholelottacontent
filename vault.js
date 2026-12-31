// Moves what used to ship inside the app's code (video list, captions, poster frames, stats, notes) into your own
// account, and brings in data files you import, so none of it has to live in the public code.
// Firestore: users/<uid>/cq_meta/vault, users/<uid>/cq_posters/<drive id> = {d: data URL}.
(() => {
const W = () => window.WLC;
const VAULT_V = 2; // 2: also the account names and handles
const posters = new Map();
let gotPosters = false, gotMeta = false, vault = null, running = false, note = '', failed = '', justDone = false;

function onSnap(c, snap) {
  if (c === 'cq_posters') { snap.docs.forEach(d => { const x = d.data(); if (x && x.d) posters.set(d.id, x.d); }); if (!snap.fromCache) gotPosters = true; }
  if (c === 'cq_meta') { const v = snap.docs.find(d => d.id === 'vault'); if (v) vault = v.data(); if (!snap.fromCache) gotMeta = true; }
  setTimeout(maybeRun, 0);
}

// Each part of the app says whether its first load has gone into your account.
function parts() {
  const A = W(), on = x => !x || !x.seeded || x.seeded();
  return [['Videos and captions', !!(A && A.seeded && A.seeded())], ['TikTok stats and notes', on(window.TTSTATS)], ['HOME', on(window.HOMEHUB)],
    ['IG HUB', on(window.IGHUB)], ['YT HUB', on(window.YTHUB)], ['Poster frames', (window.CQ_POSTERS || []).every(id => posters.has(id))]];
}
const allIn = () => parts().every(p => p[1]);

const toDataUrl = blob => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = no; r.readAsDataURL(blob); });
async function maybeRun() {
  const A = W(); if (running || !A || !A.store || A.store.local || !gotPosters || !gotMeta) { bar(); return; }
  if (vault && vault.v >= VAULT_V && vault.ok) { bar(); return; }
  if (!navigator.onLine) { note = 'Waiting for internet to save your stuff to your account'; bar(); return; }
  running = true; failed = '';
  try {
    const miss = (window.CQ_POSTERS || []).filter(id => !posters.has(id)), total = (window.CQ_POSTERS || []).length;
    for (let i = 0; i < miss.length; i += 6) { // a few at a time; each waits until Firebase has it
      await Promise.all(miss.slice(i, i + 6).map(async id => {
        const r = await fetch('posters/' + id + '.jpg'); if (!r.ok) throw new Error('poster ' + id + ' didn\'t load (' + r.status + ')');
        const d = await toDataUrl(await r.blob());
        await A.store.set('cq_posters/' + id, {d, at: Date.now()}); posters.set(id, d);
      }));
      note = `Saving poster frames: ${posters.size} of ${total}`; bar();
    }
    [A, window.TTSTATS, window.YTHUB, window.HOMEHUB].forEach(x => { if (x && x.keep) x.keep(); });
    const left = parts().filter(p => !p[1]).map(p => p[0]);
    if (left.length) { note = 'Waiting on ' + left.join(', '); running = false; bar(); setTimeout(maybeRun, 4000); return; }
    note = 'Finishing up'; bar();
    const v = {v: VAULT_V, ok: true, at: Date.now(), posters: posters.size};
    await A.store.set('cq_meta/vault', v); // resolves once Firebase has it, after everything written before it
    vault = v; justDone = true; note = '';
  } catch (e) { console.error(e); failed = (e && (e.code || e.message)) || String(e); }
  running = false; bar(); if (A.softRender) A.softRender();
}

/* ---------- the bar along the top, on every side of the app, until it's done and you've seen it ---------- */
const SEEN = 'wlc-vault-seen';
function bar() {
  const A = W(); if (!A || !A.store) return;
  let el = document.getElementById('vaultBar');
  const done = vault && vault.ok, seen = (() => { try { return localStorage.getItem(SEEN) === String(VAULT_V); } catch (e) { return false; } })();
  let t = '', tone = '';
  if (A.store.local) t = 'You\u2019re not signed in, so this is only saved on this device. Tap to sign in.', tone = 'bad';
  else if (done) { if (seen && !justDone) t = ''; else t = '\u2713 Everything is saved in your account. Tap to close.', tone = 'good'; }
  else if (failed) t = 'Couldn\u2019t save everything to your account (' + failed + '). Tap to try again.', tone = 'bad';
  else t = (note || 'Saving your stuff to your account') + '\u2026 Keep the app open.';
  if (!t) { if (el) el.remove(); return; }
  if (!el) {
    el = document.createElement('button'); el.id = 'vaultBar'; el.type = 'button';
    el.style.cssText = 'position:fixed;left:10px;right:10px;bottom:calc(86px + env(safe-area-inset-bottom));z-index:60;border:0;border-radius:12px;padding:12px 14px;font:600 14px/1.3 Figtree,system-ui,sans-serif;text-align:left;color:#111;box-shadow:0 6px 24px rgba(0,0,0,.45)';
    el.addEventListener('click', () => {
      const B = W();
      if (B.store.local) { B.setSpace('tt'); document.getElementById('menuBtn').click(); return; }
      if (vault && vault.ok) { try { localStorage.setItem(SEEN, String(VAULT_V)); } catch (e) {} justDone = false; bar(); return; }
      if (failed) { failed = ''; maybeRun(); }
    });
    document.body.appendChild(el);
  }
  el.textContent = t; el.style.background = tone === 'good' ? 'var(--good,#3ee06f)' : tone === 'bad' ? '#ffb4a8' : '#f3e7c9';
}
window.addEventListener('online', () => setTimeout(maybeRun, 500));

/* ---------- ⋯ menu ---------- */
function box() {
  const A = W(), e = A.esc;
  if (!A.store || A.store.local) return `<div class="box"><b>Saved on this device only</b><p class="small muted" style="margin:4px 0 0">Sign in to keep everything in your account.</p></div>`;
  if (vault && vault.ok) return `<div class="box"><b>✓ Everything is saved in your account</b><p class="small muted" style="margin:4px 0 8px">Since ${e(A.shortDate(vault.at))}. Your videos, captions, posters, stats and notes come from your account, not the app's code.</p><button class="btn sm plain" data-act="vault-import">Import a data file</button></div>`;
  const P = parts();
  return `<div class="box"><b>Moving your stuff into your account…</b><p class="small muted" style="margin:4px 0 8px">${e(failed ? 'Couldn\'t finish: ' + failed : note || 'Keep the app open for a minute.')}</p>
    ${P.map(([t, ok]) => `<div class="small">${ok ? '✓' : '…'} ${e(t)}</div>`).join('')}
    <button class="btn sm plain" data-act="vault-import" style="margin-top:8px">Import a data file</button></div>`;
}

/* ---------- importing a data file (.json) ---------- */
// {"wlc": "data", "docs": {"cq_ttstat/<id>": {...}, ...}}. Each doc is written whole into your account.
function importFile() {
  const A = W();
  if (!A.store) return;
  A.openSheet(`<div class="row"><h2 class="grow" style="margin:0">Import a data file</h2><button class="icon" data-act="close">✕</button></div>
  <p class="small muted">For .json files with new data, like TikTok stats. Everything in it goes straight into your account.</p>
  <label class="btn hot wide" style="margin-top:14px;text-align:center">Choose file<input type="file" id="vaultFile" accept=".json,application/json" hidden></label>
  <p class="small" id="vaultOut" style="margin-top:10px"></p>`, el => {
    el.querySelector('#vaultFile').addEventListener('change', async ev => {
      const out = el.querySelector('#vaultOut'), f = ev.target.files[0]; if (!f) return;
      try {
        const j = JSON.parse(await f.text());
        if (j && j.wlc === 'ops') { out.innerHTML = await runOps(j); A.render(); return; }
        if (!j || j.wlc !== 'data' || typeof j.docs !== 'object') throw new Error('This isn\'t a wholelottacontent data file.');
        const ok = Object.entries(j.docs).filter(([p, d]) => /^cq_[a-z]+\/[\w.-]+$/.test(p) && d && typeof d === 'object');
        out.textContent = `Saving ${ok.length}…`;
        await Promise.all(ok.map(([p, d]) => A.store.set(p, d)));
        out.textContent = `Saved ${ok.length} item${ok.length === 1 ? '' : 's'} to your account.${j.what ? ' ' + j.what : ''}`;
        A.render();
      } catch (e) { out.textContent = 'Couldn\'t import it: ' + (e && e.message || e); }
    });
  });
}

// {"wlc": "ops", "ops": [{"acct": 0, "drive": "<Drive id>", "to": "end", "why": "..."}]}: changes run against your
// queue as it is right now. Only unposted videos move, nothing is deleted, and a video it can't find is skipped.
async function runOps(j) {
  const A = W(), e = A.esc, moved = [], skipped = [], by = {};
  (j.ops || []).forEach(o => {
    if (o.to !== 'end') return;
    const p = [...A.posts.values()].find(x => x.acct === o.acct && !x.posted && A.isVideo(x.drive, o.drive));
    if (!p) { skipped.push(o); return; }
    (by[o.acct] = by[o.acct] || []).push({p, o});
  });
  const writes = [];
  Object.keys(by).forEach(k => {
    const a = +k, list = by[k].sort((x, y) => (x.p.order || 0) - (y.p.order || 0)), ids = new Set(list.map(x => x.p.id));
    let top = Math.max(0, ...[...A.posts.values()].filter(x => x.acct === a && !x.posted && !ids.has(x.id)).map(x => x.order || 0));
    list.forEach(({p, o}) => { const ch = {order: ++top, updated: Date.now()}; A.posts.set(p.id, {...p, ...ch}); writes.push(A.store.update('cq_posts/' + p.id, ch)); moved.push({a, t: A.label(p), why: o.why}); });
  });
  await Promise.all(writes);
  const next = A.IDX.map(a => { const q = [...A.posts.values()].filter(x => x.acct === a && !x.posted).sort((x, y) => (x.order || 0) - (y.order || 0)); return `<div>${e(A.acctName(a))}: <b>${q[0] ? e(A.label(q[0])) : 'queue is empty'}</b></div>`; }).join('');
  return `<b>Moved ${moved.length} to the end of their queue.</b> Nothing was deleted.${j.what ? ' ' + e(j.what) : ''}` +
    moved.map(m => `<div class="small">${e(A.acctName(m.a))} · ${e(m.t)}${m.why ? ' <span class="muted">(' + e(m.why) + ')</span>' : ''}</div>`).join('') +
    (skipped.length ? `<p class="small muted">${skipped.length} already posted or not in a queue, so left alone.</p>` : '') + `<p class="small" style="margin-top:8px">Up next now:</p>${next}`;
}

window.VAULT = {onSnap, box, importFile, poster: id => posters.get(id) || null, ok: () => !!(vault && vault.ok)};
})();
