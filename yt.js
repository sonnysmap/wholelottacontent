// YT HUB — the YouTube Shorts side of wholelottacontent. Hold the logo to switch to it.
// Nothing here talks to YouTube: you upload and schedule in YouTube Studio, and this keeps the queue,
// the titles and descriptions to copy, and which day each Short goes out.
// Firestore: users/<uid>/cq_yt/{config,seed}, users/<uid>/cq_ytq/<item>.
(() => {
'use strict';
const W = () => window.WLC;
const e_ = s => W().esc(s);
const STUDIO = 'https://studio.youtube.com';
const TITLE_MAX = 100, DESC_MAX = 5000;
const TRIAL_WEEKS = 4;
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const DEFAULTS = {days: [1, 3, 5, 0], time: '18:00', footer: 'more music on TikTok: @iamsonnywright', channel: ''};

// The covers the queue starts with, in order: Drive id, title, description, hashtags.
const COVERS = [
  ['1eWk3JxBb7Dc6I1E03qHvtiG1W7WcBt7U', 'Sunday Morning (Maroon 5 cover)', 'come and rest your bones with me\n\ncover of "Sunday Morning" by Maroon 5', '#maroon5 #sundaymorning #cover'],
  ['1SMJe1CLoUwe--S_Hv65NIxvNeDLltkX5', 'lovely (Billie Eilish & Khalid cover)', 'duet cover of "lovely" by Billie Eilish & Khalid', '#billieeilish #khalid #cover'],
  ['1jorqLz2OYcYy9hTTz8ptzVqqBg-t__F4', 'Turning Tables (Adele cover) on a grand piano', 'close enough to start a war\n\ncover of "Turning Tables" by Adele', '#adele #turningtables #pianocover'],
  ['1d06ZRCFATPO0zjMr08A0bhKa1vthkhqu', 'A Couple Minutes (Olivia Dean cover)', 'back on your sofa\n\ncover of "A Couple Minutes" by Olivia Dean', '#oliviadean #acoupleminutes #cover'],
  ['1M4r-EFZ2o0q8VUFl9O83muru-QGYJw8l', 'PRIDE. (Kendrick Lamar cover) acoustic guitar', 'me, i wasn\'t taught to share\n\nacoustic cover of "PRIDE." by Kendrick Lamar', '#kendricklamar #pride #acousticcover'],
  ['1zT1tdYYdre0xeuRS39Hd7t_R9XReLBgs', 'The Bygone Days (Joe Hisaishi piano cover) from Porco Rosso', 'piano cover of "The Bygone Days" by Joe Hisaishi, from Porco Rosso', '#joehisaishi #studioghibli #pianocover'],
  ['173uh8IzAWVnyIji3jaQMz7BrofHSuf1K', 'I flipped Message in a Bottle by The Police', 'my flip of "Message in a Bottle" by The Police', '#thepolice #messageinabottle #producer'],
  ['1wOqx2upv-ZK1qZR014f7rQCWNLm8m_hU', 'Congratulations (Mac Miller piano cover)', 'piano cover of "Congratulations" by Mac Miller', '#macmiller #congratulations #pianocover'],
  ['1I2uhhFfEhMFvHr4yS7KoAJFg5vksSrB0', 'I Wonder (Kanye West piano cover)', 'piano cover of "I Wonder" by Kanye West', '#kanyewest #iwonder #pianocover'],
  ['1wt4JyeYDZowMDLsI7AFERCxD6Zcu2ovB', 'Dreams and Nightmares (Meek Mill piano cover)', 'piano cover of "Dreams and Nightmares" by Meek Mill', '#meekmill #dreamsandnightmares #pianocover'],
  ['1DLDi_mbvdCikipRBavFmkKRoyifWR-pr', 'AUATC (Bon Iver cover)', 'and your head\'s down low\n\ncover of "AUATC" by Bon Iver', '#boniver #auatc #cover'],
  ['1SOvIrxgQYmm_hkZ23TkKgIhxNSNpyCzO', 'Rapp Snitch Knishes (MF DOOM piano cover)', 'piano cover of "Rapp Snitch Knishes" by MF DOOM', '#mfdoom #hiphop #pianocover'],
  ['1T7F-1gQJIzfcPwVxr8GhvvsxRqpz69A9', 'Candy (Mk.gee cover)', 'did not look at the lyrics before recording this\n\ncover of "Candy" by Mk.gee', '#mkgee #candy #cover'],
  ['1n3n8jxJOzku_MapYp53FKyIRNXJWqh__', 'Hi Grace (Dominic Fike cover)', 'cover of "Hi Grace" by Dominic Fike', '#dominicfike #higrace #cover'],
  ['15HayxbMQQt9wt0-KuSYcDg-zMG2Em5Cf', 'Workin Out (JID piano cover)', 'piano cover of "Workin Out" by JID', '#jid #workinout #pianocover'],
  ['1ZFCvPItcFxoElPzwgNjFXVpep5qtrMN-', 'Why I Do Em Like That (Westside Gunn piano cover)', 'piano version of "Why I Do Em Like That" by Westside Gunn', '#westsidegunn #hiphop #pianocover'],
];
// The same cover can sit in another TikTok queue as a separate Drive copy, so also match on the song name opening the caption.
const coverFor = p => COVERS.find(c => W().isVideo(p.drive, c[0])) || COVERS.find(c => String(p.caption || '').toLowerCase().startsWith(c[1].split(' (')[0].toLowerCase().replace(/\.$/, '')));
const noAngles = s => String(s || '').replace(/[ \t]*[<>]+/g, ''); // YouTube refuses < and >

let cfg = {}, seed = null, view = 'next', pickAcct = 0;
const items = new Map(), got = {cq_yt: false, cq_ytq: false};
try { const v = localStorage.getItem('yt-view'); if (v) view = v; } catch (e) {}

/* ---------- data ---------- */
function onSnap(c, snap) {
  if (c === 'cq_yt') {
    const d = Object.fromEntries(snap.docs.map(x => [x.id, x.data()]));
    cfg = d.config || {}; seed = d.seed || null;
  } else { items.clear(); snap.docs.forEach(x => items.set(x.id, {id: x.id, ...x.data()})); }
  if (!snap.fromCache) got[c] = true;
  maybeSeed();
}
const w = p => Promise.resolve(p).catch(err => { console.error(err); W().flash('Could not save. Try again.'); });
const clean = o => { const r = {...o}; delete r.id; return r; };
function saveItem(it, quiet) { it = {...it, updated: Date.now()}; items.set(it.id, it); w(W().store.set('cq_ytq/' + it.id, clean(it))); if (!quiet) W().render(); return it; }
const patchItem = (id, f) => { const it = items.get(id); if (it) saveItem({...it, ...f}); };
function saveCfg(f) { cfg = {...cfg, ...f, updated: Date.now()}; w(W().store.set('cq_yt/config', cfg)); W().render(); }
const opt = k => cfg[k] != null ? cfg[k] : DEFAULTS[k];

// queued → scheduled (has a time in "at"). Once that time passes, it counts as live.
const queue = () => [...items.values()].filter(x => x.status !== 'scheduled').sort((a, b) => (a.order || 0) - (b.order || 0));
const scheduled = () => [...items.values()].filter(x => x.status === 'scheduled' && x.at > Date.now()).sort((a, b) => a.at - b.at);
const live = () => [...items.values()].filter(x => x.status === 'scheduled' && x.at <= Date.now()).sort((a, b) => b.at - a.at);
const lastOrder = () => { const q = queue(); return q.length ? Math.max(...q.map(x => x.order || 0)) + 1 : Date.now(); };
const firstOrder = () => Math.min(Date.now(), ...queue().map(x => x.order || 0)) - 1;
const itemFor = postId => { const p = W().posts.get(postId), d = p && W().driveId(p.drive);
  return [...items.values()].find(x => (x.src && x.src.id === postId) || (d && W().driveId(x.drive) === d)); };
const statusWord = it => it.status === 'scheduled' ? (it.at > Date.now() ? shortWhen(it.at) : 'posted') : `#${queue().findIndex(x => x.id === it.id) + 1} in line`;

/* ---------- titles and descriptions ---------- */
const cap1 = s => s ? s[0].toUpperCase() + s.slice(1) : s;
// A searchable first draft from a TikTok caption: "Song (Artist cover)", "Writing a song a day, day 3: …", "… (original song)".
function draftTitle(p) {
  const known = coverFor(p); if (known) return known[1];
  const c = noAngles(p.caption).split('\n')[0].trim(), tags = p.tags || '';
  let t = '';
  const day = c.match(/\bday (\d+)\b(?: of writing every day)?[\s.:,]*(.*)$/i), by = c.match(/^(.+?) by (.+?)(?:[,.]\s.*)?$/i);
  if (day && /song|day \d+/i.test(c) && p.acct === 0) t = `Writing a song a day, day ${day[1]}${day[2] ? ': ' + day[2] : ''}`;
  else if (by && /cover/i.test(tags)) t = `${cap1(by[1])} (${by[2]} ${/piano/i.test(c + tags) ? 'piano ' : ''}cover)`;
  else if (c) t = cap1(c) + (/#original(music|song)\b/i.test(tags) && c.length < 80 ? ' (original song)' : '');
  if (t && /^bedstuy/i.test(p.title || '') && !/bedstuy/i.test(t)) t += ' | Bedstuy';
  return t.slice(0, TITLE_MAX);
}
function itemFromPost(p, order) {
  const did = W().driveId(p.drive), c = coverFor(p);
  return {id: did ? 'y-' + did : W().uid(), src: {acct: p.acct, id: p.id}, drive: p.drive || '', title: draftTitle(p), desc: c ? c[2] : noAngles(p.caption), tags: c ? c[3] : p.tags || '',
    status: 'queued', order, created: Date.now()};
}
const isCover = it => /\bcover\b|flipped/i.test(it.title || '') || /cover/i.test(it.tags || '');
const fullDesc = it => [it.desc, it.tags, opt('footer')].map(s => String(s || '').trim()).filter(Boolean).join('\n\n');
const name = it => it.title || String(it.desc || '').split('\n')[0].slice(0, 40) || 'Untitled Short';
// YouTube refuses titles over 100 characters, and < or > anywhere.
function issues(it) {
  const out = [];
  if (!W().driveId(it.drive)) out.push('no video');
  if (!it.title) out.push('no title'); else if (it.title.length > TITLE_MAX) out.push('title too long');
  if (/[<>]/.test(it.title + fullDesc(it))) out.push('remove < and >');
  if (fullDesc(it).length > DESC_MAX) out.push('description too long');
  return out;
}
function sendPosts(ids) {
  let ord = lastOrder(), n = 0;
  ids.forEach(id => { const p = W().posts.get(id); if (!p || itemFor(id)) return; saveItem(itemFromPost(p, ord++), true); n++; });
  if (n) W().render();
  return n;
}
// First time in: the covers above, using whichever TikTok queue holds each video. Item ids come from the video,
// so opening the app on two devices at once can't load them twice.
// This cover was first loaded under the wrong song name. Fixes whichever parts still have the old wording.
const RENAME = {title: ['Work Song (Hozier cover)', 'Sunday Morning (Maroon 5 cover)'], desc: ['come and rest your bones with me\n\ncover of "Work Song" by Hozier', 'come and rest your bones with me\n\ncover of "Sunday Morning" by Maroon 5'], tags: ['#hozier #worksong #cover', '#maroon5 #sundaymorning #cover']};
let renamed = false;
function fixNames() {
  const A = W(); if (renamed || !A || !A.store || !got.cq_ytq) return; renamed = true;
  items.forEach(it => { const ch = {}; Object.entries(RENAME).forEach(([k, [a, b]]) => { if (it[k] === a) ch[k] = b; });
    if (Object.keys(ch).length) patchItem(it.id, ch); });
}
// Use the video that replaced an item's own (CQ_SWAPS in seed.js).
function swapVideos() {
  const A = W(); if (!A || !A.store || !got.cq_ytq) return;
  [...items.values()].forEach(it => {
    const ch = A.swapChange(it, null); if (!ch) return;
    // A Short's words come from the TikTok caption, so a corrected song credit goes in here too.
    const x = (window.CQ_SWAPS || []).find(s => s.was && s.old === A.driveId(it.drive));
    if (x && it.desc === x.was) {
      const p = {...it, caption: x.was}, tags = A.normTags(it.tags) === A.normTags(x.wasTags) ? x.tags : it.tags;
      if (it.title === draftTitle(p)) ch.title = draftTitle({...p, caption: x.caption, tags});
      ch.desc = x.caption; ch.tags = tags;
    }
    patchItem(it.id, ch);
  });
}
function maybeSeed() {
  fixNames(); swapVideos();
  const A = W(); if (!A || !A.store || !A.loaded || !got.cq_yt || !got.cq_ytq || seed || !A.posts.size) return;
  seed = {v: 1};
  const ps = [...A.posts.values()].sort((a, b) => a.acct - b.acct);
  const ids = COVERS.map(c => ps.find(p => A.isVideo(p.drive, c[0]))).filter(Boolean).map(p => p.id);
  const n = sendPosts(ids);
  w(A.store.set('cq_yt/seed', {v: 1, at: Date.now(), added: n}));
}

/* ---------- posting days ---------- */
const fmtTime = d => { const h = d.getHours(), m = d.getMinutes(); return `${(h % 12) || 12}${m ? ':' + String(m).padStart(2, '0') : ''} ${h < 12 ? 'AM' : 'PM'}`; };
const longWhen = ts => { const d = new Date(ts); return `${d.toLocaleDateString(undefined, {weekday: 'short', month: 'short', day: 'numeric'})} at ${fmtTime(d)}`; };
const shortWhen = ts => { const d = new Date(ts); return `${DAYS[d.getDay()]} ${d.getMonth() + 1}/${d.getDate()} ${fmtTime(d)}`; };
const localInput = ts => { const d = new Date(ts); return W().ymd(d) + 'T' + d.toTimeString().slice(0, 5); };
// The next n free posting slots: your days, at your time, skipping days that already have a Short.
function slots(n) {
  const [h, m] = String(opt('time')).split(':').map(Number), days = opt('days').length ? opt('days') : DEFAULTS.days;
  const taken = new Set([...items.values()].filter(x => x.status === 'scheduled').map(x => W().ymd(new Date(x.at)))), out = [];
  for (let i = 0; out.length < n && i < 7 * (n + taken.size + 2); i++) {
    const d = new Date(); d.setDate(d.getDate() + i); d.setHours(h, m || 0, 0, 0);
    if (days.includes(d.getDay()) && d.getTime() > Date.now() + 15 * 60000 && !taken.has(W().ymd(d))) out.push(d.getTime());
  }
  return out;
}

/* ---------- pieces ---------- */
const fmt = n => n >= 1e6 ? (n / 1e6).toFixed(1).replace(/\.0$/, '') + 'M' : n >= 1e4 ? Math.round(n / 1e3) + 'K' : n >= 1e3 ? (n / 1e3).toFixed(1).replace(/\.0$/, '') + 'K' : String(Math.round(n));
function ytScreen(it, o = {}) {
  const A = W(), id = it && A.driveId(it.drive);
  const st = o.state === 'live' ? '<span class="osd tr ok">LIVE ✓</span>' : o.state === 'set' ? '<span class="osd tr ok">SCHEDULED</span>' : it ? '<span class="osd tr rec">● NEXT</span>' : '<span class="osd tr">NO SIGNAL</span>';
  return `<div class="scr${id ? '' : ' green'}" ${id ? `data-act="yt-play" data-id="${it.id}" role="button" aria-label="Play video"` : ''}>${id ? `<img alt="" loading="lazy" src="${A.posterUrl(id)}" data-thumb="${id}">` : ''}<span class="osd tl">SHORTS</span>${st}<span class="osd bl" data-clock>${A.clock()}</span>${id ? '<span class="osd br">▶ PLAY</span>' : ''}<i class="lines"></i><i class="glare"></i></div>`;
}
const monitor = inner => `<div class="tv tv-yt"><div class="bezel">${inner}</div><div class="side"><i class="ytplay"></i><i class="knob"></i><i class="knob sm"></i><i class="grille"></i></div></div>`;
const thumb = it => { const id = W().driveId(it.drive); return id ? `<img alt="" loading="lazy" src="${W().posterUrl(id)}" data-thumb="${id}">` : '<i class="nothumb"></i>'; };
const srcTag = it => it.src ? `<span class="src a${it.src.acct}">${e_(W().acctName(it.src.acct))}</span>` : '<span class="src">added here</span>';

function tabs(el) {
  const T = [['next', 'NEXT', 'Ready to copy'], ['queue', 'QUEUE', 'Up next'], ['live', 'LIVE', 'Posted'], ['how', 'HOW', 'Steps + tips']];
  el.innerHTML = T.map(([v, ch, l]) => `<button data-go="yt:${v}" class="${view === v ? 'on' : ''}"><span class="ch">${ch}</span><span class="lbl">${l}</span></button>`).join('');
}
function go(v) { view = v; try { localStorage.setItem('yt-view', v); } catch (e) {} W().render(); window.scrollTo(0, 0); }
function render(m, tabsEl) {
  tabs(tabsEl); tabsEl.hidden = false;
  if (!W().loaded) { m.innerHTML = '<p class="empty">TUNING IN…</p>'; return; }
  m.innerHTML = ({next: vNext, queue: vQueue, live: vLive, how: vHow}[view] || vNext)();
}

/* ---------- NEXT ---------- */
function card(it, slot) {
  const A = W(), id = A.driveId(it.drive), bad = issues(it), text = fullDesc(it);
  return `<div class="proj yt">
  <div class="head"><div class="grow"><b>${e_(longWhen(slot))}</b><div class="small">suggested day · ${srcTag(it)}</div></div><button class="icon" data-act="yt-edit" data-id="${it.id}" aria-label="Edit">✎</button></div>
  ${bad.length ? `<p class="small warnline">⚠ ${e_(bad.join(', '))}. Tap ✎ to fix it.</p>` : ''}
  <div class="vbtns">${id ? `<a class="btn sm hot" href="${A.dlUrl(id)}" target="_blank" rel="noopener" data-act="dl" data-did="${id}" data-name="${e_(name(it))}">${A.dlLabel(id)}</a>` : `<button class="btn sm" data-act="yt-edit" data-id="${it.id}">Add Drive link</button>`}<a class="btn sm plain" href="${STUDIO}" target="_blank" rel="noopener">Open Studio ↗</a></div>
  <div class="field${it.title ? '' : ' missing'}"><div class="lab">TITLE<button class="copy" data-act="yt-copy" data-what="title" data-id="${it.id}">COPY</button></div>${it.title ? e_(it.title) : 'No title yet'}</div>
  <div class="field${text ? '' : ' missing'}"><div class="lab">DESCRIPTION<button class="copy" data-act="yt-copy" data-what="desc" data-id="${it.id}">COPY</button></div>${text ? e_(text) : 'No description yet'}</div>
  ${isCover(it) ? '<p class="small ytnote">A copyright claim on a cover is normal, and it isn\'t a strike.</p>' : ''}
  <button class="btn wide hot" data-act="yt-set" data-at="${slot}" data-id="${it.id}">✓ Scheduled for ${e_(shortWhen(slot))}</button>
  <div class="ytalt"><button class="btn sm plain" data-act="yt-when" data-id="${it.id}">Other time</button><button class="btn sm plain" data-act="yt-now" data-id="${it.id}">Posted now</button><button class="btn sm plain" data-act="yt-later" data-id="${it.id}">Skip</button></div>
  </div>`;
}
function vNext() {
  const q = queue(), s = scheduled(), it = q[0], slot = slots(1)[0], ch = opt('channel');
  const wk = s.filter(x => x.at < Date.now() + 7 * 86400e3).length, goal = opt('days').length || DEFAULTS.days.length;
  let h = `<div class="ig-head"><div class="grow"><div class="chno">YT HUB</div><h1>${ch ? e_(ch) : 'YouTube Shorts'}</h1></div></div>
  <div class="air-tv">${monitor(ytScreen(it))}</div>
  <div class="vcr ig"><span class="led">${Math.min(wk, goal)}/${goal} THIS WEEK</span><span class="slot"></span><span class="led">${q.length} QUEUED</span></div>`;
  if (wk >= goal) h += '<div class="allclear ytclear"><b>WEEK\'S SET</b><p class="small">Your Shorts are scheduled for the next 7 days. Keep going if you want to get ahead.</p></div>';
  h += it ? card(it, slot) : '<div class="standby"><b>QUEUE\'S EMPTY</b><p>Pick more videos from your TikTok queues.</p><button class="btn hot wide" data-act="yt-pick">Add videos</button></div>';
  if (s.length) h += `<h2>Scheduled in YouTube</h2><div class="board">${s.map(x => `<button class="brow" data-act="yt-edit" data-id="${x.id}">${thumb(x)}<span class="grow"><b>${e_(name(x))}</b><span class="s">${e_(longWhen(x.at))}</span></span></button>`).join('')}</div>`;
  if (!live().length && !s.length) h += '<p class="hint small"><button class="link" data-go="yt:how">First time? Here are the steps</button></p>';
  return h;
}

/* ---------- QUEUE ---------- */
function vQueue() {
  const q = queue(), sl = slots(q.length);
  let h = `<div class="row acct-head"><div class="grow"><div class="chno">YT QUEUE</div><h1>Up next</h1></div></div>
  <div class="counts"><div><b>${q.length}</b><span>queued</span></div><div><b>${scheduled().length}</b><span>scheduled</span></div><div><b>${live().length}</b><span>posted</span></div></div>
  <div class="row"><button class="btn sm hot" data-act="yt-pick">+ From TikTok</button><button class="btn sm plain" data-act="yt-new">New Short</button></div>`;
  if (!q.length) return h + '<p class="empty">Nothing queued</p>';
  h += `<div class="board ytq">${q.map((it, i) => { const bad = issues(it); return `<div class="brow"><span class="rk">${i + 1}</span><button class="brow-main" data-act="yt-edit" data-id="${it.id}">${thumb(it)}<span class="grow"><b>${e_(name(it))}</b><span class="s">${sl[i] ? e_(shortWhen(sl[i])) + ' · ' : ''}${srcTag(it)}</span>${bad.length ? `<span class="s warn">${e_(bad.join(', '))}</span>` : ''}</span></button>
    <span class="ytmv"><button data-act="yt-up" data-id="${it.id}" ${i ? '' : 'disabled'} aria-label="Move earlier">▲</button><button data-act="yt-down" data-id="${it.id}" ${i === q.length - 1 ? 'disabled' : ''} aria-label="Move later">▼</button></span></div>`; }).join('')}</div>`;
  return h + `<p class="small muted">Days are suggestions from your posting days. Change them in ⋯.</p>`;
}
function move(id, dir) {
  const q = queue(), i = q.findIndex(x => x.id === id), j = i + dir; if (i < 0 || j < 0 || j >= q.length) return;
  const oa = q[i].order || 0, ob = q[j].order || 0;
  saveItem({...q[j], order: oa}, true); saveItem({...q[i], order: ob === oa ? ob + dir : ob});
}

/* ---------- LIVE ---------- */
function vLive() {
  const L = live(), V = L.filter(x => x.views != null), sum = V.reduce((n, x) => n + x.views, 0);
  let h = `<div class="row acct-head"><div class="grow"><div class="chno">YT LIVE</div><h1>Posted Shorts</h1></div></div>`;
  if (!L.length) return h + '<div class="standby"><b>NOTHING LIVE YET</b><p>Shorts land here by themselves once their scheduled time passes.</p></div>';
  h += `<div class="counts"><div><b>${L.length}</b><span>posted</span></div><div><b>${V.length ? fmt(sum) : '—'}</b><span>views</span></div><div><b>${V.length ? fmt(sum / V.length) : '—'}</b><span>avg views</span></div></div>`;
  const wk = Math.floor((Date.now() - L[L.length - 1].at) / (7 * 86400e3)) + 1, best = V.length > 1 ? V.reduce((a, b) => b.views > a.views ? b : a) : null;
  h += `<div class="standby"><b>${wk <= TRIAL_WEEKS ? `WEEK ${wk} OF ${TRIAL_WEEKS}` : 'TIME TO DECIDE'}</b><p>${wk <= TRIAL_WEEKS ? 'Give it the full 4 weeks before judging it. Type in views from YouTube Studio whenever you check.' : 'You\'ve run Shorts for 4 weeks. If the views are worth it, the next step is getting YouTube\'s approval to post automatically.'}${best ? ` Best so far: <strong>${e_(name(best))}</strong> with ${fmt(best.views)}.` : ''}</p></div>`;
  return h + `<div class="board">${L.map(x => `<button class="brow" data-act="yt-edit" data-id="${x.id}">${thumb(x)}<span class="grow"><b>${e_(name(x))}</b><span class="s">${W().shortDate(x.at)} · ${srcTag(x)}</span></span><span class="v">${x.views != null ? fmt(x.views) : '+'}<small>${x.views != null ? 'views' : 'add views'}</small></span></button>`).join('')}</div>`;
}

/* ---------- HOW ---------- */
function vHow() {
  const step = (n, t, b) => `<div class="step"><span class="sn">${n}</span><div class="grow"><b>${t}</b><p class="small">${b}</p></div></div>`;
  const tip = (k, t, b) => `<div class="tip"><span class="k">${k}</span><b>${t}</b><p>${b}</p></div>`;
  return `<div class="row acct-head"><div class="grow"><div class="chno">YT HOW-TO</div><h1>Once a week</h1></div></div>
  <p class="small muted">Sit down once, schedule the week's Shorts, and YouTube posts them for you. It's easiest on your laptop.</p>
  ${step(1, 'Download the video', 'On the NEXT tab, press Download.')}
  ${step(2, 'Upload it', `Open <a class="link" href="${STUDIO}" target="_blank" rel="noopener">YouTube Studio</a>, then Create → Upload videos. Vertical videos up to 3 minutes become Shorts on their own.`)}
  ${step(3, 'Paste the title and description', 'Copy each one from the NEXT tab. For audience, pick "No, it\'s not made for kids".')}
  ${step(4, 'Schedule it', 'On the Visibility page pick Schedule, then set the day and time from the card.')}
  ${step(5, 'Press "Scheduled" here', 'The next video comes up. Repeat until the week is full.')}
  <h2>Good to know</h2><div class="receipt"><div class="rhead">YT HUB · SHORTS</div>
  ${tip('TITLE', 'Song and artist go in the title', 'People search YouTube for songs, so "Sunday Morning (Maroon 5 cover)" is easier to find than a lyric.')}
  ${tip('CLAIMS', 'Claims on covers are normal', 'A claim usually sends the ad money to the song\'s owner or blocks the video in some places. It isn\'t a strike.')}
  ${tip('1 MIN', 'Keep covers under a minute', 'YouTube blocks a Short over 1 minute if it gets a copyright claim. Every cover in the starting queue is under a minute.')}
  ${tip('TAGS', 'Three hashtags is enough', 'YouTube shows up to three by the title.')}
  <div class="rfoot">*** THANK YOU ***</div></div>`;
}

/* ---------- sheets ---------- */
const head = t => `<div class="row"><h2 class="grow" style="margin:0">${t}</h2><button class="icon" data-act="close">✕</button></div>`;
function editItem(id) {
  const A = W(), it = id ? items.get(id) : {drive: '', title: '', desc: '', tags: '', status: 'queued'}; if (!it) return;
  const set = it.status === 'scheduled', isLive = set && it.at <= Date.now();
  A.openSheet(`${head(id ? (isLive ? 'Posted Short' : set ? 'Scheduled Short' : 'Short') : 'New Short')}
  ${id && A.driveId(it.drive) ? `<div class="pv">${ytScreen(it, {state: isLive ? 'live' : set ? 'set' : ''})}</div>` : ''}
  ${id ? `<p class="small center">${srcTag(it)} · ${e_(set ? longWhen(it.at) : statusWord(it))}</p>` : ''}
  <form id="ytf">
  ${isLive ? `<label class="f">Views so far</label><input type="number" name="views" min="0" inputmode="numeric" value="${it.views != null ? it.views : ''}" placeholder="From YouTube Studio">` : ''}
  ${set ? `<label class="f">${isLive ? 'Went out' : 'Scheduled for'}</label><input type="datetime-local" name="at" value="${localInput(it.at)}">` : ''}
  <label class="f">Title</label><input type="text" name="title" maxlength="${TITLE_MAX}" value="${e_(it.title)}" placeholder="Song (Artist cover)">
  <p class="small muted" id="ytcnt" style="margin:4px 0 0"></p>
  <label class="f">Description</label><textarea name="desc">${e_(it.desc)}</textarea>
  <label class="f">Hashtags</label><input type="text" name="tags" value="${e_(it.tags)}" placeholder="#cover #maroon5">
  <label class="f">Google Drive video link</label><input type="text" name="drive" value="${e_(it.drive)}" placeholder="https://drive.google.com/file/d/…" autocomplete="off">
  ${it.src ? '<p class="small muted">Editing here only changes the YouTube version.</p>' : ''}
  <button class="btn wide" style="margin-top:12px">${id ? 'Save' : 'Add to YouTube queue'}</button>
  ${id ? `<div class="row" style="margin-top:10px;justify-content:space-between">${set ? `<button type="button" class="btn sm plain" data-act="yt-unset" data-id="${id}">Back to queue</button>` : `<button type="button" class="btn sm plain" data-act="yt-first" data-id="${id}">Move to the front</button>`}<button type="button" class="btn sm plain" style="color:var(--bad)" data-act="yt-remove" data-id="${id}">Remove from YouTube</button></div>` : ''}
  </form>`, el => {
    const f = el.querySelector('#ytf'), cnt = () => { el.querySelector('#ytcnt').textContent = `${f.title.value.length} / ${TITLE_MAX} characters`; };
    // "title" is also a plain property of every form, so read the fields by name.
    f.elements.title.addEventListener('input', cnt); cnt();
    f.addEventListener('submit', ev => {
      ev.preventDefault();
      const F = f.elements, d = {title: F.title.value.trim(), desc: F.desc.value.trim(), tags: A.normTags(F.tags.value), drive: F.drive.value.trim()};
      if (F.at && F.at.value) d.at = new Date(F.at.value).getTime();
      if (F.views) d.views = F.views.value === '' ? null : Math.max(0, Math.round(+F.views.value));
      if (id) saveItem({...(items.get(id) || it), ...d}); else saveItem({id: A.uid(), ...d, src: null, status: 'queued', order: lastOrder(), created: Date.now()});
      A.flash(id ? 'Saved' : 'Added to the YouTube queue'); A.closeSheet();
    });
  });
}
function setAt(id, at) {
  const it = items.get(id); if (!it) return;
  patchItem(id, {status: 'scheduled', at});
  W().flash(at <= Date.now() ? 'Marked as posted' : `Set for ${shortWhen(at)}`, () => patchItem(id, {status: 'queued', at: null}));
}
function whenSheet(id) {
  const it = items.get(id); if (!it) return;
  W().openSheet(`${head('When does it go out?')}<p class="small muted">Match the day and time you picked in YouTube Studio for "${e_(name(it))}".</p>
  <form id="ytw"><input type="datetime-local" name="at" required value="${localInput(slots(1)[0])}"><button class="btn hot wide" style="margin-top:12px">Mark as scheduled</button></form>`, el => {
    el.querySelector('#ytw').addEventListener('submit', ev => { ev.preventDefault(); const at = new Date(ev.target.elements.at.value).getTime(); if (isNaN(at)) return; W().closeSheet(); setAt(id, at); });
  });
}
function picker(keep) {
  const A = W(), sel = new Set(keep || []);
  const ps = [...A.posts.values()].filter(p => p.acct === pickAcct).sort((a, b) => (a.order || 0) - (b.order || 0));
  A.openSheet(`${head('Send to YT HUB')}
  <p class="small muted">Pick videos from your TikTok queues. Each gets a first-draft title you can edit, and TikTok isn't touched.</p>
  <div class="chips">${A.IDX.map(i => `<button class="chip${i === pickAcct ? ' on' : ''}" data-act="yt-pick-acct" data-acct="${i}">${e_(A.acctName(i))}</button>`).join('')}</div>
  <div id="ytpk" class="pick">${ps.length ? ps.map(p => { const has = itemFor(p.id);
    return `<label class="prow${has ? ' in' : ''}">${thumb(p)}<span class="grow"><b>${e_(draftTitle(p) || A.label(p))}</b><span class="s">${e_(A.label(p))}${p.posted ? ' · posted on TikTok' : ''}</span></span>${has ? '<span class="small">✓ in YT</span>' : `<input type="checkbox" value="${p.id}" ${sel.has(p.id) ? 'checked' : ''}>`}</label>`; }).join('') : '<p class="empty">No videos in this account</p>'}</div>
  <button class="btn hot wide pick-go" data-act="yt-pick-do" disabled>Send to YT HUB</button>`, el => {
    const btn = el.querySelector('.pick-go');
    const upd = () => { const n = el.querySelectorAll('#ytpk input:checked').length; btn.disabled = !n; btn.textContent = n ? `Send ${n} to YT HUB` : 'Send to YT HUB'; };
    el.querySelector('#ytpk').addEventListener('change', upd); upd();
  });
}
function menu() {
  const A = W(), on = opt('days');
  A.openSheet(`${head('YT HUB settings')}
  <form id="yts" style="margin-top:14px"><label class="f">Posting days</label><div class="chips ytdays">${DAYS.map((d, i) => `<label class="chip"><input type="checkbox" name="d" value="${i}" ${on.includes(i) ? 'checked' : ''}>${d}</label>`).join('')}</div>
  <label class="f">Time</label><input type="time" name="time" required value="${e_(opt('time'))}">
  <p class="small muted">These only suggest a day for each Short. YouTube posts at the time you set in Studio.</p>
  <label class="f">Channel name</label><input type="text" name="channel" value="${e_(opt('channel'))}" placeholder="@yourchannel" maxlength="40">
  <label class="f">Goes at the end of every description</label><textarea name="footer" style="min-height:60px">${e_(opt('footer'))}</textarea>
  <button class="btn wide hot" style="margin-top:12px">Save</button></form>
  <button class="btn sm plain" data-act="app-menu" style="margin-top:16px">App settings (login, lock, backup)</button>`, el => {
    el.querySelector('#yts').addEventListener('submit', ev => {
      ev.preventDefault(); const F = ev.target.elements, days = [...ev.target.querySelectorAll('[name=d]:checked')].map(x => +x.value);
      if (!days.length) { A.flash('Pick at least one day'); return; }
      saveCfg({days, time: F.time.value, channel: F.channel.value.trim(), footer: F.footer.value.trim()}); A.closeSheet(); A.flash('Saved');
    });
  });
}

/* ---------- actions ---------- */
function act(a, t, ev) {
  const A = W(), id = t.dataset.id;
  switch (a) {
    case 'yt-send': { ev.preventDefault(); const n = sendPosts([id]), it = itemFor(id); if (n && it) { A.flash(`Sent to YT HUB · ${statusWord(it)}`); if (t.isConnected) t.outerHTML = sendBtn({id}, t.classList.contains('wide') ? 'wide' : ''); } break; }
    case 'yt-open': A.setSpace('yt'); go(items.get(id) && items.get(id).status === 'scheduled' ? 'next' : 'queue'); editItem(id); break;
    case 'yt-copy': { const it = items.get(id), txt = it && (t.dataset.what === 'title' ? it.title : fullDesc(it)); if (!txt) A.flash('Nothing to copy yet'); else A.copyText(txt, t); break; }
    case 'yt-edit': editItem(id); break;
    case 'yt-new': editItem(null); break;
    case 'yt-set': setAt(id, +t.dataset.at); window.scrollTo(0, 0); break;
    case 'yt-now': setAt(id, Date.now()); window.scrollTo(0, 0); break;
    case 'yt-when': whenSheet(id); break;
    case 'yt-later': { const it = items.get(id), was = it && it.order; if (!it) break; patchItem(id, {order: lastOrder()}); A.flash('Moved to the end of the queue', () => patchItem(id, {order: was})); break; }
    case 'yt-up': move(id, -1); break;
    case 'yt-down': move(id, 1); break;
    case 'yt-first': patchItem(id, {order: firstOrder()}); A.closeSheet(); A.flash('Up next on YouTube'); break;
    case 'yt-unset': patchItem(id, {status: 'queued', at: null, order: firstOrder()}); A.closeSheet(); A.flash('Back at the front of the queue. Remove it in YouTube Studio too.'); break;
    case 'yt-remove': { const it = items.get(id); if (!it) break; items.delete(id); w(A.store.del('cq_ytq/' + id)); A.closeSheet(); A.render(); A.flash('Removed from YT HUB', () => saveItem(it)); break; }
    case 'yt-pick': picker(); break;
    case 'yt-pick-acct': pickAcct = +t.dataset.acct; picker(); break;
    case 'yt-pick-do': { const n = sendPosts([...document.querySelectorAll('#ytpk input:checked')].map(x => x.value)); A.closeSheet(); go('queue'); A.flash(`Sent ${n} video${n === 1 ? '' : 's'} to YT HUB`); break; }
    case 'yt-play': { const it = items.get(id), did = it && A.driveId(it.drive); if (!did) break; t.innerHTML = `<iframe src="https://drive.google.com/file/d/${did}/preview" allow="autoplay; fullscreen" allowfullscreen title="Video"></iframe><i class="lines"></i>`; t.removeAttribute('data-act'); break; }
  }
}
// The button on every TikTok post.
function sendBtn(p, cls = '') { const it = itemFor(p.id);
  return it ? `<button type="button" class="btn sm plain igsend in ${cls}" data-act="yt-open" data-id="${it.id}">✓ In YT HUB · ${e_(statusWord(it))}</button>` : `<button type="button" class="btn sm igsend ytsend ${cls}" data-act="yt-send" data-id="${p.id}"><i class="ytdot"></i>Send to YT HUB</button>`; }
const summary = () => ({sub: `YouTube Shorts · ${queue().length} queued${scheduled().length ? ` · ${scheduled().length} scheduled` : ''}`});

window.YTHUB = {onSnap, render, go, act, menu, sendBtn, summary, maybeSeed};
})();
