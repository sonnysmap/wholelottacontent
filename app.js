// wholelottacontent — one daily post per TikTok account: video link, caption, hashtags.
(() => {
'use strict';
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, m => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m]));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const pad = n => String(n).padStart(2, '0');
const ymd = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const today = () => ymd(new Date());
const dayOf = ts => ymd(new Date(ts));
const longDate = () => new Date().toLocaleDateString(undefined, {weekday:'long', month:'long', day:'numeric'});
const shortDate = ts => new Date(ts).toLocaleDateString(undefined, {month:'short', day:'numeric'});

/* ---------- state ---------- */
// In follower order. Your main account isn't in here because it doesn't use these videos.
const DEFAULT_ACCTS = ['Account 1', 'Account 2', 'Account 3'].map(n => ({name: n, handle: '', tags: ''})); // your real names come from your account
const IDX = DEFAULT_ACCTS.map((_, i) => i), NA = IDX.length;
const posts = new Map();
let accts = DEFAULT_ACCTS.map(a => ({...a}));
let store = null, view = 'today', loaded = false, showPosted = false, space = 'home'; // the app always opens on HOME
try { const v = localStorage.getItem('cq-view'); if (v) view = v; } catch (e) {}
const paintSpace = () => ['ig', 'yt', 'home'].forEach(sp => document.body.classList.toggle(sp, space === sp));
paintSpace();

/* ---------- local store (no account / offline-only mode) ---------- */
function localStore() {
  const K = 'cq-local-v1';
  let S = {}; try { S = JSON.parse(localStorage.getItem(K) || '{}'); } catch (e) {}
  const L = {};
  const persist = () => { try { localStorage.setItem(K, JSON.stringify(S)); } catch (e) { flash('This device is out of space'); } };
  const snap = c => ({ docs: Object.entries(S[c] || {}).map(([id, d]) => ({ id, data: () => d })), fromCache: false });
  const emit = c => (L[c] || []).forEach(cb => cb(snap(c)));
  const split = p => { const i = p.indexOf('/'); return [p.slice(0, i), p.slice(i + 1)]; };
  return {
    local: true,
    watch: (c, cb) => { (L[c] = L[c] || []).push(cb); setTimeout(() => cb(snap(c)), 0); return () => {}; },
    set: async (p, d) => { const [c, id] = split(p); (S[c] = S[c] || {})[id] = JSON.parse(JSON.stringify(d)); persist(); emit(c); },
    update: async (p, d) => { const [c, id] = split(p); S[c] = S[c] || {}; S[c][id] = {...(S[c][id] || {}), ...JSON.parse(JSON.stringify(d))}; persist(); emit(c); },
    del: async p => { const [c, id] = split(p); if (S[c]) delete S[c][id]; persist(); emit(c); },
  };
}

/* ---------- writes ---------- */
const COL = {posts: 'cq_posts', meta: 'cq_meta'};
function w(promise) { Promise.resolve(promise).catch(e => { console.error(e); flash(e && e.code === 'permission-denied' ? 'Sync blocked by Firebase rules (see ⋯ menu)' : 'Could not save. Try again.'); }); }
const clean = o => { const r = {...o}; delete r.id; return r; };
function savePost(p) { p = {...p, updated: Date.now()}; posts.set(p.id, p); w(store.set(COL.posts + '/' + p.id, clean(p))); render(); return p; }
function patchPost(id, f) { const p = posts.get(id); if (!p) return; savePost({...p, ...f}); }
function deletePost(id) {
  const p = posts.get(id); if (!p) return;
  posts.delete(id); w(store.del(COL.posts + '/' + id)); render();
  flash('Deleted post', () => savePost(p));
}
function saveAccts() { w(store.set(COL.meta + '/accounts', {list: accts, updated: Date.now()})); }

/* ---------- toast ---------- */
let tt, undoFn;
function flash(msg, undo) { $('tmsg').textContent = msg; undoFn = undo; $('tundo').style.display = undo ? '' : 'none'; $('toast').classList.add('on'); clearTimeout(tt); tt = setTimeout(() => $('toast').classList.remove('on'), 5000); }
$('tundo').addEventListener('click', () => { if (undoFn) undoFn(); undoFn = null; $('toast').classList.remove('on'); });

/* ---------- Google Drive links ---------- */
function driveId(url) {
  const s = String(url || '').trim();
  const m = s.match(/\/file\/d\/([\w-]{10,})/) || s.match(/[?&]id=([\w-]{10,})/) || s.match(/\/d\/([\w-]{10,})/);
  if (m) return m[1];
  return /^[\w-]{20,}$/.test(s) ? s : '';
}
const viewUrl = id => 'https://drive.google.com/file/d/' + id + '/view';
const dlUrl = id => 'https://drive.google.com/uc?export=download&id=' + id;
const thumbUrl = id => 'https://drive.google.com/thumbnail?id=' + id + '&sz=w320';
// Prefer our own poster (a frame picked past any black intro); fall back to Drive's first-frame thumbnail.
const POSTERS = new Set(window.CQ_POSTERS || []);
const posterUrl = id => (window.VAULT && window.VAULT.poster(id)) || (POSTERS.has(id) ? 'posters/' + id + '.jpg' : thumbUrl(id));

// The replacement for a video, if it has one (CQ_SWAPS in seed.js). acct is null for IG HUB and YT HUB.
function swapFor(url, acct) {
  const id = driveId(url), l = id ? (window.CQ_SWAPS || []).filter(x => x.old === id) : [];
  return (acct != null && l.find(x => x.acct === acct)) || l.find(x => x.acct == null) || (acct == null ? l[0] : null) || null;
}
// Whether a link is this video, or the one that replaced it.
const isVideo = (url, id) => { const d = driveId(url); return d === id || (window.CQ_SWAPS || []).some(x => x.old === id && x.now === d); };
// What changes on a post or item when its video is swapped.
function swapChange(p, acct) {
  const x = swapFor(p.drive, acct); if (!x) return null;
  const ch = {drive: viewUrl(x.now)};
  if (p.cut) ch.cut = ''; // left over from when new cuts lived next to the app
  if (x.was && p.caption === x.was) { ch.caption = x.caption; if (x.wasTags && normTags(p.tags) === normTags(x.wasTags)) ch.tags = normTags(x.tags); }
  return ch;
}

/* ---------- text helpers ---------- */
function normTags(s) {
  return String(s || '').split(/[\s,]+/).map(t => t.trim()).filter(Boolean).map(t => t[0] === '#' ? t : '#' + t)
    .filter((t, i, a) => t.length > 1 && a.findIndex(x => x.toLowerCase() === t.toLowerCase()) === i).join(' ');
}
const fullText = p => [p.caption || '', p.tags || ''].map(s => s.trim()).filter(Boolean).join('\n\n');
const acctName = i => (accts[i] || DEFAULT_ACCTS[i]).name || 'Account ' + (i + 1);
const queueOf = a => [...posts.values()].filter(p => p.acct === a && !p.posted).sort((x, y) => (x.order || 0) - (y.order || 0));
const postedOf = a => [...posts.values()].filter(p => p.acct === a && p.posted).sort((x, y) => y.posted - x.posted);
const totalOf = a => [...posts.values()].filter(p => p.acct === a).length;
const postedToday = a => postedOf(a).filter(p => dayOf(p.posted) === today());
// "Beat #12" is just the order it came out of Drive, so those go by the first line of their caption: the song, or what you wrote.
const NUMBERED = /^(songwriting\/cover|starter cover|beat|promo clip) #\d+$/i;
const videoName = p => { const t = (p.title || '').trim(), c = (p.caption || '').split('\n')[0].replace(/#\S+/g, '').trim(), song = c.match(/^[^.?!]+ by .+?(?=[.,?!] |[.,?!]?$)/i);
  return t && !(c && NUMBERED.test(t)) ? t : (song ? song[0] : c).slice(0, 60); };
const label = p => videoName(p) || 'Untitled post';

async function copyText(text, btn) {
  let ok = false;
  try { await navigator.clipboard.writeText(text); ok = true; } catch (e) {
    const ta = document.createElement('textarea'); ta.value = text; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.appendChild(ta); ta.select(); try { ok = document.execCommand('copy'); } catch (e2) {} ta.remove();
  }
  if (!ok) { flash('Could not copy. Press and hold the text to copy it.'); return; }
  if (btn) { const was = btn.textContent; btn.textContent = 'Copied ✓'; btn.classList.add('ok'); setTimeout(() => { btn.textContent = was; btn.classList.remove('ok'); }, 1500); }
  else flash('Copied');
}

/* ---------- sheet ---------- */
function openSheet(html, after) { const s = $('sheet'), c = s.querySelector('.sheet-card'); c.innerHTML = html; s.hidden = false; c.scrollTop = 0; if (after) after(c); }
function closeSheet() { $('sheet').hidden = true; $('sheet').querySelector('.sheet-card').innerHTML = ''; }
$('sheet').addEventListener('click', e => { if (e.target.id === 'sheet') closeSheet(); });
document.addEventListener('keydown', e => { if (e.key === 'Escape' && !$('sheet').hidden) closeSheet(); });

/* ---------- render ---------- */
const TV_STYLES = ['wood', 'silver', 'black', 'beige'];
const DEVICES = ['iphone', 'nokia', 'camera', 'flip', 'cordless', 'slab'];
const clock = () => { const d = new Date(); return `${pad(d.getMonth() + 1)}/${pad(d.getDate())}/${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`; };
setInterval(() => document.querySelectorAll('[data-clock]').forEach(el => el.textContent = clock()), 1000);

// A screen: the video's thumbnail, or a green screen until there is one. CCTV-style overlay on top.
function screen(p, a, opts = {}) {
  const id = p && driveId(p.drive);
  let osd = '';
  if (opts.osd !== false) {
    const st = opts.state === 'posted' ? '<span class="osd tr ok">POSTED ✓</span>' : opts.state === 'empty' ? '<span class="osd tr">NO SIGNAL</span>' : '<span class="osd tr rec">● REC</span>';
    osd = `<span class="osd tl">CAM 0${a + 1} ${esc(acctName(a))}</span>${st}<span class="osd bl" data-clock>${clock()}</span>${opts.play && id ? `<span class="osd br">▶ PLAY</span>` : opts.count ? `<span class="osd br">${opts.count}</span>` : ''}`;
  }
  return `<div class="scr${id ? '' : ' green'}${opts.state === 'posted' ? ' off' : ''}" ${opts.play && id ? `data-act="play" data-id="${p.id}" role="button" aria-label="Play video"` : ''}>${id ? `<img alt="" loading="lazy" src="${posterUrl(id)}" data-thumb="${id}">` : ''}${osd}<i class="lines"></i><i class="glare"></i></div>`;
}
function tv(a, inner) {
  return `<div class="tv tv-${TV_STYLES[a % TV_STYLES.length]}"><div class="bezel">${inner}</div><div class="side"><i class="knob"></i><i class="knob sm"></i><i class="grille"></i></div></div>`;
}
function device(p, i, a) {
  const kind = DEVICES[i % DEVICES.length];
  return `<div class="dev dev-${kind}"><div class="body">${kind === 'camera' ? '<i class="lens"></i>' : ''}${screen(p, a, {osd: false})}${kind === 'nokia' || kind === 'cordless' || kind === 'flip' ? '<i class="keys"></i>' : ''}${kind === 'iphone' ? '<i class="home"></i>' : ''}</div></div>`;
}

// All three names start the same, so the tabs show the part that differs.
const shortName = i => acctName(i).replace(new RegExp('^@?(' + (accts.length > 1 ? commonStart() : '') + ')(?=.)', 'i'), '');
// What the account names share at the start, like a first name, so the tabs can show the part that differs.
function commonStart() { const n = accts.map(a => String(a.name || '').toLowerCase().replace(/^iam/, '')); let p = n[0] || ''; n.forEach(x => { while (p && !x.startsWith(p)) p = p.slice(0, -1); }); return p.length >= 3 ? '(iam)?' + p.replace(/[^\w]/g, '') : ''; }
function tabs() {
  const items = [{v: 'today', html: '<span class="ch">TV</span><span class="lbl">Today</span>'}]
    .concat(IDX.map(i => ({v: 'a' + i, html: `<span class="ch">CH${i + 1}</span><span class="lbl">${esc(shortName(i))}</span>`})));
  if (window.TTSTATS) { const n = window.TTSTATS.warnCount(); items.push({v: 'stats', html: '<span class="ch">STATS</span><span class="lbl">Crowd</span>'}, {v: 'notes', html: `<span class="ch">NOTES${n ? `<i class="badge">${n}</i>` : ''}</span><span class="lbl">Next one</span>`}); }
  $('tabs').innerHTML = items.map(t => `<button data-go="${t.v}" class="${view === t.v ? 'on' : ''}">${t.html}</button>`).join('');
}
function go(v) { view = v; try { localStorage.setItem('cq-view', v); } catch (e) {} showPosted = false; render(); window.scrollTo(0, 0); }
let rt;
function softRender() { clearTimeout(rt); rt = setTimeout(() => { if ($('sheet').hidden && !document.activeElement.matches('input:not([type=checkbox]),textarea,select') && !document.querySelector('main iframe')) render(); else if (!$('sheet').hidden && space === 'ig' && window.IGHUB) window.IGHUB.sheetRefresh(); }, 60); }
function render() {
  if (!store) return;
  const m = $('main');
  if (space === 'home' && window.HOMEHUB) { window.HOMEHUB.render(m, $('tabs')); return; }
  if (space === 'ig' && window.IGHUB) { window.IGHUB.render(m, $('tabs')); return; }
  if (space === 'yt' && window.YTHUB) { window.YTHUB.render(m, $('tabs')); return; }
  tabs();
  if (!loaded) { m.innerHTML = '<p class="empty">TUNING IN…</p>'; return; }
  if ((view === 'stats' || view === 'notes') && window.TTSTATS) window.TTSTATS.render(m, view);
  else if (view === 'today') vToday(m); else vAcct(m, +view.slice(1) || 0);
}

// Download through the Drive API (Drive's own download links don't work from inside the app).
// Phone: first tap loads the video, second tap opens the share sheet (Save Video, or straight into TikTok).
// Computer: loads it, then saves the file.
const dls = new Map();
function saveFile(file) { const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = file.name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); }
async function ttDownload(btn) {
  const did = btn.dataset.did, I = window.IGHUB, st = dls.get(did);
  if (st && st.busy) return;
  if (st && st.file) {
    if (I.touch && navigator.share && (!navigator.canShare || navigator.canShare({files: [st.file]}))) navigator.share({files: [st.file]}).catch(e => { if (e && e.name !== 'AbortError') saveFile(st.file); });
    else saveFile(st.file);
    return;
  }
  dls.set(did, {busy: true}); btn.textContent = 'Loading… 0%';
  try {
    const file = await I.fetchDrive(did, btn.dataset.name, p => { btn.textContent = `Loading… ${p}%`; });
    dls.set(did, {file});
    if (I.touch && navigator.share) { btn.textContent = '↓ Save video'; btn.classList.add('ready'); flash(`Video ready. Tap Save video, then Save Video or ${space === 'yt' ? 'YouTube' : 'TikTok'}.`); }
    else { btn.textContent = '↓ Download'; saveFile(file); }
  } catch (err) {
    dls.delete(did); btn.textContent = '↓ Download';
    openSheet(`<div class="row"><h2 class="grow" style="margin:0">Couldn't download</h2><button class="icon" data-act="close">✕</button></div><p class="small">${err && err.kind ? I.prepHelp(err) : esc(String(err && err.message || err))}</p><a class="btn wide plain" href="${viewUrl(did)}" target="_blank" rel="noopener">Open in Drive instead</a>`);
  }
}
const dlLabel = id => dls.get(id) && dls.get(id).file && window.IGHUB && window.IGHUB.touch ? '↓ Save video' : '↓ Download';
function videoButtons(p) {
  const id = driveId(p.drive);
  if (!id) return `<div class="row vbtns"><span class="warn small">No video link yet</span><button class="btn sm" data-act="edit" data-id="${p.id}">Add Drive link</button></div>`;
  return `<div class="vbtns"><a class="btn sm hot" href="${dlUrl(id)}" target="_blank" rel="noopener" data-act="dl" data-did="${id}" data-name="${esc(label(p))}">${dlLabel(id)}</a><a class="btn sm plain" href="${viewUrl(id)}" target="_blank" rel="noopener">Open in Drive</a></div>`;
}
// The post details, lit up like a film projection on a dark wall.
function postCard(p, opts = {}) {
  const posted = !!p.posted;
  return `<div class="proj${posted ? ' done' : ''}">
  <div class="head"><div class="grow"><b>CH${p.acct + 1} · ${esc(acctName(p.acct))}</b><div class="small">${esc(label(p))}${opts.left != null ? ` · ${opts.left} in queue` : ''}</div></div>
  <button class="icon" data-act="edit" data-id="${p.id}" aria-label="Edit">✎</button></div>
  ${videoButtons(p)}
  <div class="field${p.caption ? '' : ' missing'}"><div class="lab">CAPTION<button class="copy" data-act="copy" data-what="caption" data-id="${p.id}">COPY</button></div>${p.caption ? esc(p.caption) : 'No caption yet'}</div>
  <div class="field tags${p.tags ? '' : ' missing'}"><div class="lab">HASHTAGS<button class="copy" data-act="copy" data-what="tags" data-id="${p.id}">COPY</button></div>${p.tags ? esc(p.tags) : 'No hashtags yet'}</div>
  <button class="btn wide hot" data-act="copy" data-what="all" data-id="${p.id}">Copy caption + hashtags</button>
  ${igBtn(p)}${ytBtn(p)}
  <label class="check"><input type="checkbox" data-posted="${p.id}" ${posted ? 'checked' : ''}> ${posted ? 'Posted ' + esc(shortDate(p.posted)) : 'Mark as posted'}</label>
  </div>`;
}
// "Send to IG HUB": copies the video, caption and hashtags into the Instagram queue.
function igBtn(p, cls = '') { if (!window.IGHUB) return ''; const it = window.IGHUB.itemFor(p.id);
  return it ? `<button type="button" class="btn sm plain igsend in ${cls}" data-act="ig-open" data-id="${it.id}">✓ In IG HUB · ${esc(window.IGHUB.statusWord(it))}</button>` : `<button type="button" class="btn sm igsend ${cls}" data-act="ig-send" data-id="${p.id}"><i class="igdot"></i>Send to IG HUB</button>`; }
const ytBtn = (p, cls = '') => window.YTHUB ? window.YTHUB.sendBtn(p, cls) : '';
function todayState(a) {
  const q = queueOf(a), done = postedToday(a);
  if (done.length) return {state: 'posted', p: done[0], next: q[0]};
  if (q.length) return {state: 'live', p: q[0], left: q.length};
  return {state: 'empty'};
}

function vToday(m) {
  const doneCount = IDX.filter(a => postedToday(a).length).length;
  const total = IDX.reduce((n, a) => n + queueOf(a).length, 0);
  let html = `<div class="stack">`;
  IDX.forEach(a => {
    const s = todayState(a);
    html += `<button class="tvbtn w${a}" data-act="channel" data-acct="${a}" aria-label="${esc(acctName(a))}: ${s.state === 'posted' ? 'posted today' : s.state === 'empty' ? 'nothing queued' : 'ready to post'}">${tv(a, screen(s.p, a, {state: s.state, count: `${queueOf(a).length}/${totalOf(a)} LEFT`}))}</button>`;
  });
  html += `<div class="vcr"><span class="led">${doneCount}/${NA} POSTED</span><span class="slot"></span><span class="led">${total} QUEUED</span></div></div>`;
  html += `<p class="hint">${posts.size ? 'Tap a screen to post it' : 'Green screens fill up with your videos once you add them'}</p>`;
  if (!posts.size) html += `<button class="btn wide hot" data-act="new" data-acct="0">Add your first post</button><p class="hint small">Account names and default hashtags are in ⋯.</p>`;
  m.innerHTML = html;
}
// Tapping a TV on the home screen: that account's post for today.
function openChannel(a) {
  const s = todayState(a);
  let body = `<div class="row"><h2 class="grow">CH${a + 1} · ${esc(acctName(a))}</h2><button class="icon" data-act="close">✕</button></div>`;
  body += `<div class="sheet-tv">${tv(a, screen(s.p, a, {state: s.state, play: true}))}</div>`;
  if (s.state === 'live') body += postCard(s.p, {left: s.left});
  else if (s.state === 'posted') body += `<div class="proj done"><b>This one's out ✓</b><p class="small">${esc(label(s.p))}</p>
    <div class="row"><button class="btn sm plain" data-act="unpost" data-id="${s.p.id}">Undo posted</button>${s.next ? `<button class="btn sm" data-go="a${a}">Up next: ${esc(label(s.next).slice(0, 24))}</button>` : '<span class="warn small">Queue is empty</span>'}</div></div>`;
  else body += `<div class="proj"><b>Nothing to post</b><p class="small">This account's queue is empty.</p><button class="btn hot wide" data-act="new" data-acct="${a}">Add a post</button></div>`;
  openSheet(body);
}

function vAcct(m, a) {
  const q = queueOf(a), done = postedOf(a), A = accts[a] || DEFAULT_ACCTS[a];
  let html = `<div class="row acct-head"><div class="grow"><div class="chno">CHANNEL ${a + 1}</div><h1>${esc(acctName(a))}</h1>${A.handle ? `<div class="small muted">${esc(A.handle)}</div>` : ''}</div><button class="btn sm plain" data-act="acct-edit" data-acct="${a}">Edit</button></div>
  ${window.LOOK.tape(q.length, done.length, q.length ? `one a day, lasts to ${window.LOOK.runsOut(q.length, postedToday(a).length)}` : 'add a video to keep going')}
  <div class="row"><button class="btn sm hot" data-act="new" data-acct="${a}">+ Add post</button><button class="btn sm plain" data-act="bulk" data-acct="${a}">Add several links</button></div>`;
  if (q.length) {
    html += `<div class="acct-tv">${tv(a, screen(q[0], a, {play: true}))}</div>` + postCard(q[0], {left: q.length});
    if (q.length > 1) html += `<h2>Up next</h2><div class="devices">${q.slice(1).map((p, i) => devCell(p, i + 1, q.length, a)).join('')}</div>`;
  } else html += `<div class="acct-tv">${tv(a, screen(null, a, {state: 'empty'}))}</div><p class="hint">Nothing queued. Paste a few Drive links</p>`;
  if (done.length) html += `<p class="hint small"><button class="link" data-act="archive" data-acct="${a}">${done.length} posted video${done.length === 1 ? '' : 's'} in the archive</button></p>`;
  m.innerHTML = html;
}
function devCell(p, i, n, a) {
  const issues = [!driveId(p.drive) && 'no video', !p.caption && 'no caption'].filter(Boolean);
  return `<div class="cell"><button class="devbtn" data-act="edit" data-id="${p.id}" aria-label="Edit ${esc(label(p))}">${device(p, i - 1, a)}</button>
  <div class="cap"><span class="n">#${i + 1}</span> ${esc(label(p))}${issues.length ? `<br><span class="warn">${issues.join(', ')}</span>` : ''}</div>
  <div class="mv"><button data-act="up" data-id="${p.id}" aria-label="Move earlier">◀</button><input type="checkbox" data-posted="${p.id}" aria-label="Mark posted"><button data-act="down" data-id="${p.id}" ${i === n - 1 ? 'disabled' : ''} aria-label="Move later">▶</button></div>
  <button class="nextbtn" data-act="post-next" data-id="${p.id}">▲ POST NEXT</button></div>`;
}

/* ---------- actions ---------- */
function setPosted(id, on) {
  const p = posts.get(id); if (!p) return;
  if (on) {
    patchPost(id, {posted: Date.now()});
    flash('Marked posted on ' + acctName(p.acct), () => patchPost(id, {posted: null}));
  } else patchPost(id, {posted: null});
}
// Jump a video to the front of its account's queue, so it's the one to post today.
function postNext(id) {
  const p = posts.get(id); if (!p || p.posted) return;
  const q = queueOf(p.acct), was = p.order; if (!q.length || q[0].id === id) { flash('Already up next'); return; }
  patchPost(id, {order: (q[0].order || 0) - 1}); flash('Moved to the front: post this one next', () => patchPost(id, {order: was}));
}
function move(id, dir) {
  const p = posts.get(id); if (!p) return;
  const q = queueOf(p.acct), i = q.findIndex(x => x.id === id), j = i + dir;
  if (i < 0 || j < 0 || j >= q.length) return;
  const o = q[j].order || 0; patchPost(q[j].id, {order: p.order || 0}); patchPost(id, {order: o === (p.order || 0) ? o + dir : o});
}
function nextOrder(a) { const q = queueOf(a); return q.length ? Math.max(...q.map(p => p.order || 0)) + 1 : Date.now(); }

function editPost(id, acct) {
  const p = id ? posts.get(id) : {acct: acct || 0, drive: '', title: '', caption: '', tags: (accts[acct || 0] || {}).tags || ''};
  if (!p) return;
  openSheet(`<div class="row"><h2 class="grow" style="margin:0">${id ? 'Edit post' : 'New post'}</h2><button class="icon" data-act="close">✕</button></div>
  ${id && driveId(p.drive) ? `<div class="pv">${screen(p, p.acct, {play: true, state: p.posted ? 'posted' : ''})}</div>` : ''}
  <form id="pf">
  <label class="f">Account</label><select name="acct">${IDX.map(i => `<option value="${i}" ${p.acct === i ? 'selected' : ''}>${esc(acctName(i))}</option>`).join('')}</select>
  <label class="f">Google Drive video link</label><input type="text" name="drive" value="${esc(p.drive)}" placeholder="https://drive.google.com/file/d/…" autocomplete="off">
  <p class="small muted" id="dhint" style="margin:4px 0 0"></p>
  <label class="f">Label (only you see this)</label><input type="text" name="title" value="${esc(p.title)}" placeholder="e.g. Chorus snippet, studio clip">
  <label class="f">Caption</label><textarea name="caption" placeholder="What you'd type in TikTok's caption box">${esc(p.caption)}</textarea>
  <label class="f">Hashtags</label><textarea name="tags" style="min-height:60px" placeholder="#newmusic #rnb #fyp">${esc(p.tags)}</textarea>
  <p class="small muted" id="cnt" style="margin:4px 0 0"></p>
  <button class="btn wide" style="margin-top:14px">${id ? 'Save' : 'Add to queue'}</button>
  ${id ? igBtn(p, 'wide') + ytBtn(p, 'wide') : ''}
  ${id && !p.posted && queueOf(p.acct)[0] && queueOf(p.acct)[0].id !== id ? `<button type="button" class="btn sm wide" style="margin-top:10px" data-act="post-next" data-id="${id}">▲ Post this next</button>` : ''}
  ${id ? `<div class="row" style="margin-top:10px;justify-content:space-between"><button type="button" class="btn sm plain" data-act="dup" data-id="${id}">Duplicate</button><button type="button" class="btn sm plain" style="color:var(--bad)" data-act="del" data-id="${id}">Delete</button></div>` : ''}
  </form>`, el => {
    const f = el.querySelector('#pf');
    const hint = () => { const v = f.drive.value.trim(); el.querySelector('#dhint').innerHTML = !v ? 'In Drive: ⋮ on the video → Share → Copy link.' : driveId(v) ? '<span style="color:var(--good)">✓ Drive video found</span>' : '<span class="warn">That doesn\'t look like a Drive file link</span>'; };
    const cnt = () => { el.querySelector('#cnt').textContent = fullText({caption: f.caption.value, tags: normTags(f.tags.value)}).length + ' characters with hashtags'; };
    f.drive.addEventListener('input', hint); f.caption.addEventListener('input', cnt); f.tags.addEventListener('input', cnt); hint(); cnt();
    f.acct.addEventListener('change', () => { if (!id && !f.tags.value.trim()) f.tags.value = (accts[+f.acct.value] || {}).tags || ''; });
    f.addEventListener('submit', e => {
      e.preventDefault();
      const a = +f.acct.value;
      const data = {acct: a, drive: f.drive.value.trim(), title: f.title.value.trim(), caption: f.caption.value.trim(), tags: normTags(f.tags.value)};
      if (id) { const moved = a !== p.acct && !p.posted; savePost({...p, ...data, ...(moved ? {order: nextOrder(a)} : {})}); flash('Saved'); }
      else { savePost({id: uid(), ...data, posted: null, order: nextOrder(a), created: Date.now()}); flash('Added to ' + acctName(a)); }
      closeSheet(); render();
    });
  });
}
function bulkAdd(a) {
  openSheet(`<div class="row"><h2 class="grow" style="margin:0">Add several videos</h2><button class="icon" data-act="close">✕</button></div>
  <p class="small muted">Paste Drive links, one per line. Each becomes a post in the queue with this account's default hashtags. You can fill in the captions after.</p>
  <select id="bAcct">${IDX.map(i => `<option value="${i}" ${a === i ? 'selected' : ''}>Into ${esc(acctName(i))}</option>`).join('')}</select>
  <textarea id="bText" style="margin-top:8px;min-height:160px" placeholder="https://drive.google.com/file/d/…&#10;https://drive.google.com/file/d/…"></textarea>
  <button class="btn wide" style="margin-top:8px" data-act="bulk-do">Add to queue</button>`);
}
function doBulk() {
  const a = +$('bAcct').value, lines = $('bText').value.split(/\s+/).map(s => s.trim()).filter(Boolean);
  const have = new Set([...posts.values()].map(p => driveId(p.drive)).filter(Boolean));
  let n = 0, bad = 0, dup = 0, ord = nextOrder(a);
  lines.forEach(l => { const id = driveId(l); if (!id) { bad++; return; } if (have.has(id)) { dup++; return; } have.add(id);
    savePost({id: uid(), acct: a, drive: l, title: '', caption: '', tags: normTags((accts[a] || {}).tags), posted: null, order: ord++, created: Date.now()}); n++; });
  flash(`Added ${n} video${n === 1 ? '' : 's'}${dup ? `, skipped ${dup} already in a queue` : ''}${bad ? `, ${bad} ${bad === 1 ? "wasn't a Drive link" : "weren't Drive links"}` : ''}`);
  if (n) { closeSheet(); go('a' + a); }
}
function editAcct(a) {
  const A = accts[a] || DEFAULT_ACCTS[a];
  openSheet(`<div class="row"><h2 class="grow" style="margin:0">Account ${a + 1}</h2><button class="icon" data-act="close">✕</button></div>
  <form id="af"><label class="f">Name (shows on the tab)</label><input type="text" name="name" value="${esc(A.name)}" maxlength="24">
  <label class="f">TikTok handle</label><input type="text" name="handle" value="${esc(A.handle)}" placeholder="@yourname">
  <label class="f">Default hashtags for new posts</label><textarea name="tags" style="min-height:60px" placeholder="#newmusic #fyp">${esc(A.tags)}</textarea>
  <button class="btn wide" style="margin-top:12px">Save</button></form>`, el => {
    const f = el.querySelector('#af');
    f.addEventListener('submit', e => { e.preventDefault(); accts[a] = {name: f.name.value.trim() || DEFAULT_ACCTS[a].name, handle: f.handle.value.trim(), tags: normTags(f.tags.value)}; saveAccts(); closeSheet(); render(); flash('Saved'); });
  });
}

/* ---------- archive ---------- */
function openArchive(only) {
  const list = IDX.filter(a => only == null || a === only);
  const any = list.some(a => postedOf(a).length);
  openSheet(`<div class="row"><h2 class="grow">Archive</h2><button class="icon" data-act="close">✕</button></div>
  <p class="small muted">Everything that's gone out. Tap one to see it, or send it round again.</p>
  ${only != null ? `<button class="link small" data-act="archive">Show all accounts</button>` : ''}
  ${any ? list.map(a => { const d = postedOf(a); return d.length ? `<h2>CH${a + 1} · ${esc(acctName(a))} <span class="muted">(${d.length})</span></h2><div class="devices arch">${d.map((p, i) => `<div class="cell"><button class="devbtn" data-act="edit" data-id="${p.id}" aria-label="${esc(label(p))}">${device(p, i, a)}</button><div class="cap">${esc(label(p))}<br><span class="muted">Posted ${esc(shortDate(p.posted))}</span></div><span class="rq"><span>RUN IT BACK</span><button class="copy" data-act="unarchive" data-where="front" data-id="${p.id}">FRONT</button><button class="copy" data-act="unarchive" data-where="back" data-id="${p.id}">BACK</button></span></div>`).join('')}</div>` : ''; }).join('') : '<p class="empty">Nothing has gone out yet</p>'}`);
}

/* ---------- settings ---------- */
function openMenu(force) {
  if (space === 'home' && window.HOMEHUB && !force) { window.HOMEHUB.menu(); return; }
  if (space === 'ig' && window.IGHUB && !force) { window.IGHUB.menu(); return; }
  if (space === 'yt' && window.YTHUB && !force) { window.YTHUB.menu(); return; }
  const cloud = store && !store.local;
  openSheet(`<div class="row"><h2 class="grow" style="margin:0">Settings</h2><button class="icon" data-act="close">✕</button></div>
  <div class="box"><b>${cloud ? 'Syncing as ' + esc(window.CQ_USER && window.CQ_USER.email || '') : 'Saved on this device only'}</b>
  <p class="small muted" style="margin:4px 0 8px">${cloud ? 'Captions and hashtags work offline and sync when you\'re back online. Downloading videos needs internet.' : 'Sign in with your MAP account to sync between your phone and laptop.'}</p>
  ${cloud ? '<button class="btn sm plain" data-act="signout">Sign out</button>' : (window.PBFB ? '<button class="btn sm" data-act="to-login">Sign in to sync</button>' : '')}</div>
  <h2>Accounts</h2>${IDX.map(i => `<button class="item" data-act="acct-edit" data-acct="${i}" style="margin-bottom:6px"><div class="row"><span class="av a${i}">${i + 1}</span><div class="grow"><div class="t">${esc(acctName(i))}</div><div class="s">${esc(accts[i].handle || 'No handle')} · ${esc(accts[i].tags || 'no default hashtags')}</div></div></div></button>`).join('')}
  <h2>Archive</h2><button class="item" data-act="archive"><div class="t">Posted videos (${IDX.reduce((n, a) => n + postedOf(a).length, 0)})</div><div class="s">${IDX.map(a => `${esc(acctName(a))} ${postedOf(a).length}/${totalOf(a)}`).join(' · ')}</div></button>
  <h2>Lock</h2><div class="box" id="lockBox"><p class="small muted" style="margin:0">Checking this device…</p></div>
  <h2>Getting a video onto your phone</h2><p class="small muted">Tap Download once to load it and again to open the share sheet. Save Video puts it in Photos, and TikTok goes straight there. A computer just saves the file. If it won't load, check that the Drive folder is shared as "Anyone with the link can view".</p>
  <h2>Your data</h2>${window.VAULT ? window.VAULT.box() : ''}
  <h2>Backup</h2><button class="btn sm plain" data-act="export">Download everything (JSON)</button>
  ${window.CQ_RULES_BLOCKED ? rulesHelp() : ''}
  <p class="small muted" style="margin-top:20px">wholelottacontent · data lives in your Firebase under users/&lt;you&gt;/cq_*</p>`, lockBox);
}
async function lockBox(el) {
  const box = el.querySelector('#lockBox'), L = window.WLC_LOCK; if (!box) return;
  if (!L || !(await L.available())) { box.innerHTML = '<p class="small muted" style="margin:0">This device doesn\'t support Face ID or passkeys in the browser.</p>'; return; }
  const draw = () => { box.innerHTML = `<b>${L.isOn() ? '🔒 ' + (L.name === 'Face ID' ? 'Face ID' : 'Passkey') + ' lock is on' : '🔓 No lock on this device'}</b>
    <p class="small muted" style="margin:4px 0 10px">${L.isOn() ? 'The app asks for it when you open it, and again after 5 minutes away.' : L.name === 'Face ID' ? 'Ask for Face ID every time you open the app on this phone.' : 'Ask for Touch ID, Windows Hello or your passkey when you open the app on this computer.'}</p>
    <button class="btn sm ${L.isOn() ? 'plain' : 'hot'}" id="lockTgl">${L.isOn() ? 'Turn off' : 'Turn on ' + (L.name === 'Face ID' ? 'Face ID' : 'passkey lock')}</button>`;
    box.querySelector('#lockTgl').addEventListener('click', async () => {
      try { if (L.isOn()) { if (await L.disable()) flash('Lock turned off'); } else if (await L.enable()) flash('Locked. You\'ll need ' + (L.name === 'Face ID' ? 'Face ID' : 'your passkey') + ' to open it.'); }
      catch (e) { if (!e || e.name !== 'NotAllowedError') flash('Couldn\'t change the lock: ' + (e && e.name || e)); }
      draw();
    }); };
  draw();
}
function rulesHelp() { return `<h2>Sync is blocked</h2><p class="small">Your Firestore rules don't allow these collections yet. In the Firebase console → Firestore → Rules, make sure you have:</p><pre class="box small" style="white-space:pre-wrap">match /users/{uid}/{doc=**} {\n  allow read, write: if request.auth != null && request.auth.uid == uid;\n}</pre>`; }
function doExport() {
  const data = {exported: new Date().toISOString(), accounts: accts, posts: [...posts.values()], home: window.HOMEHUB ? window.HOMEHUB.data() : null};
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 1)], {type: 'application/json'})); a.download = 'wholelottacontent-' + today() + '.json'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
$('menuBtn').addEventListener('click', () => openMenu());

/* ---------- switching between HOME, TikTok, IG HUB and YT HUB (hold the logo, like Instagram's profile tab) ---------- */
function setSpace(sp) { space = sp; paintSpace(); closeSheet(); render(); window.scrollTo(0, 0); }
function openSwitcher() {
  const ig = window.IGHUB ? window.IGHUB.summary() : {sub: ''}, yt = window.YTHUB ? window.YTHUB.summary() : {sub: ''};
  const tt = IDX.reduce((n, a) => n + queueOf(a).length, 0);
  const row = (sp, name, sub, av) => `<button class="sw-row${space === sp ? ' on' : ''}" data-act="space" data-space="${sp}"><span class="sw-av ${sp}">${av}</span><span class="grow"><b>${name}</b><span class="s">${sub}</span></span><i class="sw-radio"></i></button>`;
  openSheet(`<div class="sw-grab"></div><h2 class="sw-title">Where to?</h2>
  ${row('home', 'HOME', esc(window.HOMEHUB ? window.HOMEHUB.summary().sub : ''), '<span class="wlc hmm"></span>')}
  ${row('tt', 'wholelottacontent', `${tt} TikToks waiting on ${NA} accounts`, '<span class="wlc"></span>')}
  ${row('ig', 'IG HUB', esc(ig.sub), '<span class="wlc igm"></span>')}
  ${row('yt', 'YT HUB', esc(yt.sub), '<span class="wlc ytm"></span>')}
  <p class="small muted" style="text-align:center;margin-top:14px">Hold the logo to get here from anywhere.</p>`);
}
(() => {
  const b = document.querySelector('header .brand'); let tm = 0, held = false;
  const down = e => { held = false; clearTimeout(tm); tm = setTimeout(() => { held = true; if (navigator.vibrate) navigator.vibrate(12); openSwitcher(); }, 420); };
  const up = () => clearTimeout(tm);
  b.addEventListener('pointerdown', down); ['pointerup', 'pointerleave', 'pointercancel'].forEach(ev => b.addEventListener(ev, up));
  b.addEventListener('contextmenu', e => e.preventDefault());
  b.addEventListener('click', () => { if (held) return; if (!store) return; if (space === 'home') window.HOMEHUB && window.HOMEHUB.go('room'); else if (space === 'ig') window.IGHUB && window.IGHUB.go('air'); else if (space === 'yt') window.YTHUB && window.YTHUB.go('next'); else go('today'); });
  $('swBtn').addEventListener('click', openSwitcher);
})();

/* ---------- events ---------- */
document.addEventListener('click', e => {
  const t = e.target.closest('[data-act],[data-go]'); if (!t) return;
  if (t.dataset.go) { closeSheet(); if (t.dataset.go.startsWith('hm:')) { if (space !== 'home') setSpace('home'); window.HOMEHUB.go(t.dataset.go.slice(3)); } else if (t.dataset.go.startsWith('ig:')) { if (space !== 'ig') setSpace('ig'); window.IGHUB.go(t.dataset.go.slice(3)); } else if (t.dataset.go.startsWith('yt:')) { if (space !== 'yt') setSpace('yt'); window.YTHUB.go(t.dataset.go.slice(3)); } else { if (space !== 'tt') setSpace('tt'); go(t.dataset.go); } return; }
  const a = t.dataset.act, id = t.dataset.id;
  if (a && a.startsWith('hm-') && window.HOMEHUB) { window.HOMEHUB.act(a, t, e); return; }
  if (a && a.startsWith('ig-') && window.IGHUB) { window.IGHUB.act(a, t, e); return; }
  if (a && a.startsWith('yt-') && window.YTHUB) { window.YTHUB.act(a, t, e); return; }
  if (a && a.startsWith('tt-') && window.TTSTATS) { window.TTSTATS.act(a, t, e); return; }
  switch (a) {
    case 'close': closeSheet(); break;
    case 'dl': if (window.IGHUB && t.dataset.did) { e.preventDefault(); ttDownload(t); } break;
    case 'copy': { e.preventDefault(); const p = posts.get(id); if (!p) break; const txt = t.dataset.what === 'caption' ? p.caption : t.dataset.what === 'tags' ? p.tags : fullText(p);
      if (!txt) { flash('Nothing to copy yet'); break; } copyText(txt, t); break; }
    case 'edit': editPost(id); break;
    case 'channel': openChannel(+t.dataset.acct || 0); break;
    case 'play': { const p = posts.get(id), did = p && driveId(p.drive); if (!did) break; t.innerHTML = `<iframe src="https://drive.google.com/file/d/${did}/preview" allow="autoplay; fullscreen" allowfullscreen title="Video"></iframe><i class="lines"></i>`; t.removeAttribute('data-act'); break; }
    case 'new': editPost(null, +t.dataset.acct || 0); break;
    case 'bulk': bulkAdd(+t.dataset.acct || 0); break;
    case 'bulk-do': doBulk(); break;
    case 'acct-edit': editAcct(+t.dataset.acct || 0); break;
    case 'dup': { const p = posts.get(id); if (!p) break; closeSheet(); savePost({...p, id: uid(), posted: null, order: nextOrder(p.acct), created: Date.now()}); flash('Duplicated to the end of the queue'); break; }
    case 'del': closeSheet(); deletePost(id); break;
    case 'post-next': closeSheet(); postNext(id); break;
    case 'up': move(id, -1); break;
    case 'down': move(id, 1); break;
    case 'unpost': setPosted(id, false); break;
    case 'requeue': { const p = posts.get(id); if (!p) break; savePost({...p, id: uid(), posted: null, order: nextOrder(p.acct), created: Date.now()}); flash('Added again to the end of the queue'); break; }
    case 'archive': openArchive(t.dataset.acct != null ? +t.dataset.acct : null); break;
    case 'unarchive': { const p = posts.get(id); if (!p) break; const back = t.dataset.where === 'back';
      patchPost(id, {posted: null, order: back ? nextOrder(p.acct) : Math.min(...queueOf(p.acct).map(x => x.order || 0), Date.now()) - 1}); flash(back ? 'Back in the queue, at the end' : 'Back at the front of the queue'); openArchive(); break; }
    case 'signout': window.PBFB.signOut().then(() => { localStorage.removeItem('cq-mode'); location.reload(); }); break;
    case 'to-login': localStorage.removeItem('cq-mode'); location.reload(); break;
    case 'export': doExport(); break;
    case 'vault-import': if (window.VAULT) window.VAULT.importFile(); break;
    case 'space': setSpace(t.dataset.space); break;
    case 'switch': openSwitcher(); break;
    case 'app-menu': openMenu(true); break;
  }
});
document.addEventListener('change', e => { const t = e.target; if (t.dataset && t.dataset.posted) { if (t.closest('#sheet')) closeSheet(); setPosted(t.dataset.posted, t.checked); } });
document.addEventListener('error', e => { const t = e.target; if (t && t.dataset && 'thumb' in t.dataset) { const id = t.dataset.thumb; if (id && !t.dataset.fb && t.src.indexOf('posters/') >= 0) { t.dataset.fb = 1; t.src = thumbUrl(id); return; } const box = t.parentNode; t.remove(); box.classList.add('green'); } }, true);

/* ---------- boot ---------- */
function loginScreen() {
  const m = $('main'); $('sync').textContent = '';
  $('tabs').hidden = true;
  m.innerHTML = `<div class="login"><div class="wall"><div class="wlc big" role="img" aria-label="wholelottacontent"></div></div><p>Every video you've got lined up for TikTok, Instagram and YouTube, with the words ready to paste. Your MAP login works here.</p>
  <form id="lf"><input type="email" name="e" placeholder="Email" autocomplete="username" required style="margin-top:12px"><input type="password" name="p" placeholder="Password (6+ characters)" autocomplete="current-password" required minlength="6" style="margin-top:10px">
  <button class="btn wide" style="margin-top:12px">Sign in</button>
  <div class="row" style="margin-top:8px;justify-content:space-between"><button type="button" class="link" name="up">Create account</button><button type="button" class="link" name="fg">Forgot password?</button></div>
  <p class="err" id="lerr"></p></form>
  <p class="small" style="margin-top:24px"><button class="link" id="localBtn">Skip the login</button> and keep everything on this device.</p></div>`;
  const f = $('lf'), err = $('lerr');
  const msg = e => ({'auth/invalid-credential': 'Wrong email or password.', 'auth/email-already-in-use': 'That email already has an account. Sign in instead.', 'auth/weak-password': 'Use at least 6 characters.', 'auth/network-request-failed': 'You need internet to sign in the first time.', 'auth/too-many-requests': 'Too many tries. Wait a minute.'})[e.code] || 'Something went wrong: ' + (e.code || e.message);
  const run = fn => { err.textContent = ''; fn().catch(e => err.textContent = msg(e)); };
  f.addEventListener('submit', e => { e.preventDefault(); run(() => window.PBFB.signIn(f.e.value.trim(), f.p.value)); });
  f.up.addEventListener('click', () => { if (f.reportValidity()) run(() => window.PBFB.signUp(f.e.value.trim(), f.p.value)); });
  f.fg.addEventListener('click', () => { if (!f.e.value) { err.textContent = 'Type your email first.'; return; } run(() => window.PBFB.reset(f.e.value.trim()).then(() => { err.style.color = 'var(--good)'; err.textContent = 'Check your email for a reset link.'; })); });
  $('localBtn').addEventListener('click', () => { localStorage.setItem('cq-mode', 'local'); start(localStore()); });
}
function start(s) {
  store = s; $('tabs').hidden = false; render();
  $('sync').textContent = s.local ? 'On this device' : 'Syncing…';
  const onErr = e => { console.error(e); if (e && e.code === 'permission-denied') { window.CQ_RULES_BLOCKED = true; $('sync').textContent = 'Sync blocked'; flash('Sync is blocked by your Firebase rules. Open ⋯ for the fix.'); loaded = true; render(); } else $('sync').textContent = 'Offline'; };
  s.watch(COL.posts, snap => {
    posts.clear(); snap.docs.forEach(d => posts.set(d.id, {id: d.id, ...d.data()}));
    if (!snap.fromCache || snap.docs.length) loaded = true;
    if (!s.local) $('sync').textContent = snap.fromCache ? 'Offline' : 'Synced';
    if (!snap.fromCache) { seedState.posts = true; maybeSeed(); swapVideos(); if (window.YTHUB) window.YTHUB.maybeSeed(); }
    softRender();
  }, onErr);
  s.watch(COL.meta, snap => {
    if (!snap.fromCache) { seedState.meta = true; const sd = snap.docs.find(d => d.id === 'seed'); seedState.v = sd ? (sd.data().v || 1) : 0; seedState.done = seedState.v >= SEED_V; }
    snap.docs.forEach(d => { if (d.id === 'accounts') { const l = d.data().list || []; accts = DEFAULT_ACCTS.map((x, i) => { const y = {...x, ...(l[i] || {})}; if (/^Account \d$/.test(y.name || '')) { y.name = x.name; if (!y.handle) y.handle = x.handle; } return y; }); } });
    maybeSeed(); if (seedState.posts) swapVideos();
    softRender();
  }, () => {});
  if (window.IGHUB) ['cq_ig', 'cq_igq', 'cq_iglog'].forEach(c => s.watch(c, snap => { window.IGHUB.onSnap(c, snap); softRender(); }, () => {}));
  if (window.HOMEHUB) ['cq_home', 'cq_hq', 'cq_find'].forEach(c => s.watch(c, snap => { window.HOMEHUB.onSnap(c, snap); softRender(); }, () => {}));
  if (window.HOMEHUB) s.watch('sys', snap => { window.HOMEHUB.onSnap('sys', snap); softRender(); }, () => {}); // MAP's artist list, only ever read
  if (window.HOMEHUB) s.watch('releases', snap => { window.HOMEHUB.onSnap('releases', snap); softRender(); }, () => { window.HOMEHUB.mapError(); softRender(); }); // MAP's songs, only ever read
  if (window.TTSTATS) ['cq_tt', 'cq_ttstat'].forEach(c => s.watch(c, snap => { window.TTSTATS.onSnap(c, snap); softRender(); }, () => {}));
  if (window.VAULT) ['cq_posters', 'cq_meta'].forEach(c => s.watch(c, snap => { window.VAULT.onSnap(c, snap); softRender(); }, () => {}));
  if (window.YTHUB) ['cq_yt', 'cq_ytq'].forEach(c => s.watch(c, snap => { window.YTHUB.onSnap(c, snap); softRender(); }, () => {}));
  setTimeout(() => { if (!loaded) { loaded = true; render(); } }, 6000);
}

// Point posts at the videos that replaced theirs, posted ones too, so the old files can be deleted from Drive.
function swapVideos() {
  if (!seedState.done) return; // the first load has to match videos by their old links
  let n = 0;
  [...posts.values()].forEach(p => { const copy = (swapFor(p.drive, p.acct) || {}).copy, ch = swapChange(p, p.acct); if (!ch) return; ch.updated = Date.now(); posts.set(p.id, {...p, ...ch}); w(store.update(COL.posts + '/' + p.id, ch)); if (!p.posted && !copy) n++; });
  if (n) flash(`${n} new cut${n > 1 ? 's are' : ' is'} in your queues`);
}

// Load the videos from the Drive folder (seed.js) once, skipping any already in a queue.
const SEED_V = 8, seedState = {posts: false, meta: false, done: false, v: 0};
function maybeSeed() {
  if (!seedState.posts || !seedState.meta || seedState.done || !window.CQ_SEED) return;
  seedState.done = true;
  const SEED = window.CQ_SEED, SERIES = window.CQ_SERIES || [];
  const save = (p, ch) => { ch.updated = Date.now(); posts.set(p.id, {...p, ...ch}); w(store.update(COL.posts + '/' + p.id, ch)); };
  const byDrive = new Map(); posts.forEach(p => { const d = driveId(p.drive); if (d) byDrive.set(d + '|' + p.acct, p); });
  const have = new Set([...posts.values()].map(p => driveId(p.drive) + "|" + p.acct));
  const ord = {}; IDX.forEach(a => ord[a] = nextOrder(a));
  let n = 0, filled = 0, moved = 0;
  // Add videos from the Drive folder that aren't in a queue yet. After the first load, only ones newer than
  // the last load, so a video you deleted doesn't come back. "before" slots a video in ahead of another one.
  // "front" videos go ahead of everything still waiting in that account, in the order listed.
  const isNew = x => !have.has(driveId(x.drive) + '|' + x.acct) && !(seedState.v && (x.v || 1) <= seedState.v);
  const front = {}; IDX.forEach(a => { const q = queueOf(a); const k = SEED.filter(x => x.front && x.acct === a && isNew(x)).length; front[a] = q.length ? q[0].order - k : null; });
  SEED.forEach(x => { if (!isNew(x)) return; const d = driveId(x.drive); have.add(d + '|' + x.acct);
    const t = x.before && [...posts.values()].find(p => !p.posted && p.acct === x.acct && driveId(p.drive) === x.before);
    const order = t ? t.order - 0.5 : x.front && front[x.acct] != null ? front[x.acct]++ : ord[x.acct]++;
    const p = {id: uid(), acct: x.acct, drive: x.drive, title: x.title || '', caption: x.caption || '', tags: normTags(x.tags), posted: null, order, created: Date.now()};
    posts.set(p.id, {...p, updated: Date.now()}); w(store.set(COL.posts + '/' + p.id, clean({...p, updated: Date.now()}))); n++; });
  // Fill in drafted captions on videos already loaded, without touching anything you've written.
  SEED.forEach(x => { const p = byDrive.get(driveId(x.drive) + '|' + x.acct); if (!p || !x.caption) return;
    if (!p.caption) { save(p, {caption: x.caption, tags: p.tags ? p.tags : normTags(x.tags)}); filled++; }
    else if (x.was && p.caption === x.was && p.caption !== x.caption) { save(p, {caption: x.caption}); filled++; } });
  // Correct captions that credited the wrong song.
  const fix = (p, x) => { const ch = {}; if (p.caption === x.was) ch.caption = x.caption; if (normTags(p.tags) === normTags(x.wasTags)) ch.tags = normTags(x.tags); return ch.caption ? ch : {}; };
  if (seedState.v < 7) [...posts.values()].forEach(p => {
    const ch = Object.assign({}, ...(window.CQ_FIXES || []).map(x => fix(p, x)));
    if (!Object.keys(ch).length) return;
    save(p, ch); filled++; });
  // Put each "Day N" series in day order, keeping the queue slots they already hold.
  if (seedState.v < 6) SERIES.forEach(ids => {
    const ps = ids.map(d => [...posts.values()].find(p => !p.posted && p.acct === 0 && driveId(p.drive) === d)).filter(Boolean);
    const slots = ps.map(p => p.order).sort((a, b) => a - b);
    ps.forEach((p, i) => { if (p.order !== slots[i]) { save(p, {order: slots[i]}); moved++; } });
  });
  // ...and don't open a queue with one of them: bring the first non-series video to the front.
  const inSeries = new Set([].concat(...SERIES));
  if (seedState.v < 6) IDX.forEach(a => { const q = queueOf(a); if (!q.length || !inSeries.has(driveId(q[0].drive))) return;
    const f = q.find(p => !inSeries.has(driveId(p.drive))); if (!f) return;
    save(f, {order: q[0].order - 1}); moved++; });
  w(store.set(COL.meta + '/seed', {v: SEED_V, at: Date.now(), added: n, filled, moved}));
  if (n || filled || moved) { flash(n ? `Loaded ${n} new video${n > 1 ? 's' : ''} from your Drive folder` : filled ? `Updated captions on ${filled} video${filled > 1 ? "s" : ""}` : 'Put your Day videos in order'); render(); }
}

// What IG HUB (ig.js) and YT HUB (yt.js) borrow from this file.
window.WLC = {
  get store() { return store; }, get loaded() { return loaded; }, posts, IDX, esc, uid, flash, openSheet, closeSheet, render, softRender,
  driveId, isVideo, swapChange, viewUrl, dlUrl, dlLabel, posterUrl, screen, tv, device, normTags, label, videoName, acctName, copyText, fullText, shortDate, today, ymd, clock,
  setSpace, openSwitcher, editTikTok: id => editPost(id), seeded: () => seedState.meta && seedState.v >= SEED_V,
  keep: () => { if (!accts.every(a => a.name)) return; if (!window.__acctSaved) { window.__acctSaved = 1; saveAccts(); } },
};
if (localStorage.getItem('cq-mode') === 'local' || !window.PBFB) start(localStore());
else {
  $('main').innerHTML = '<p class="empty">Opening your queue…</p>';
  let started = false;
  window.PBFB.onUser(u => {
    if (u && !started) { started = true; window.CQ_USER = u; start(window.PBFB.store(u.uid)); }
    else if (!u && !started) loginScreen();
  });
}
})();
