// TikTok STATS + NOTES. Nothing here talks to TikTok: you bring the numbers in from TikTok Studio
// (type them in, or drop in the file from Analytics → Download data) and this turns them into charts and tips.
// Covers the three queue accounts plus your main account, which has no queue (you record straight into TikTok).
// Firestore: users/<uid>/cq_tt/{config,seed}, users/<uid>/cq_ttstat/<entry>.
//   entry: {acct, kind:'post'|'day', postId?, label, day, at, hrs, views, likes, comments, shares, saves,
//           avgWatch, len, full, fyp, newFollowers, followers, profileViews, note, src}
(() => {
'use strict';
const W = () => window.WLC;
const e_ = s => W().esc(s);
const MAIN = 3, MAIN_DEFAULT = 'Main account';
let cfg = {}, seed = null, coach = {}, pickAcct = null, sheetAcct = 0;
const stats = new Map(), got = {cq_tt: false, cq_ttstat: false};

/* ---------- data ---------- */
function onSnap(c, snap) {
  if (c === 'cq_tt') { const d = Object.fromEntries(snap.docs.map(x => [x.id, x.data()])); cfg = d.config || {}; seed = d.seed || null; coach = (d.coach || {}).notes || {}; }
  else { stats.clear(); snap.docs.forEach(x => stats.set(x.id, {id: x.id, ...x.data()})); }
  if (!snap.fromCache) got[c] = true;
  maybeSeed();
}
const w = p => Promise.resolve(p).catch(err => { console.error(err); W().flash('Could not save. Try again.'); });
const clean = o => { const r = {...o}; delete r.id; Object.keys(r).forEach(k => r[k] === undefined && delete r[k]); return r; };
function saveStat(s, quiet) { s = {...s, updated: Date.now()}; stats.set(s.id, s); w(W().store.set('cq_ttstat/' + s.id, clean(s))); if (!quiet) W().render(); return s; }
const mergeStat = s => { const o = stats.get(s.id) || {}; const n = {...o, ...clean(s), id: s.id, updated: Date.now()}; stats.set(s.id, n); w(W().store.update('cq_ttstat/' + s.id, clean(n))); };
function saveCfg(f) { cfg = {...cfg, ...f, updated: Date.now()}; w(W().store.set('cq_tt/config', cfg)); W().render(); }

const ACCTS = () => [...W().IDX, MAIN];
const vlabel = p => ((p.caption || '').split('\n')[0].trim() || W().label(p)).slice(0, 48);
const name = a => a === MAIN ? (cfg.mainName || MAIN_DEFAULT) : W().acctName(a);

// The first numbers Alex sent: read a couple of hours after posting on Dec 22, so they only compare with other early reads.
const SEED_V = 7; // the last version that shipped stats in the code; they're in your account now
function maybeSeed() {
  if (!got.cq_tt || !got.cq_ttstat || (seed && seed.v >= SEED_V) || !W().store) return;
  seed = {v: SEED_V, at: Date.now()}; w(W().store.set('cq_tt/seed', seed));
}

/* ---------- maths ---------- */
const num = v => v == null || v === '' || isNaN(v) ? null : +v;
const fmt = n => n == null ? '—' : n >= 1e6 ? (n / 1e6).toFixed(1).replace(/\.0$/, '') + 'M' : n >= 1e4 ? Math.round(n / 1e3) + 'K' : n >= 1e3 ? (n / 1e3).toFixed(1).replace(/\.0$/, '') + 'K' : String(Math.round(n));
const pct = x => x == null || !isFinite(x) ? '—' : (x * 100 >= 10 ? Math.round(x * 100) : (x * 100).toFixed(1)) + '%';
const avg = a => { a = a.filter(x => x != null && isFinite(x)); return a.length ? a.reduce((s, x) => s + x, 0) / a.length : null; };
const median = a => { a = a.filter(x => x != null).sort((x, y) => x - y); return a.length ? a[Math.floor(a.length / 2)] : null; };
const rate = (x, v) => x != null && v ? x / v : null;
const early = s => s.hrs != null && s.hrs < 20;
const hrsTag = s => s.hrs == null ? 'from Studio' : s.hrs < 20 ? `${Math.round(s.hrs)}h read` : s.hrs < 48 ? '1 day' : s.hrs < 24 * 6 ? `${Math.round(s.hrs / 24)} days` : 'settled';
const dayLab = d => new Date(d + 'T12:00').toLocaleDateString(undefined, {month: 'short', day: 'numeric'});

// One line per video: its latest read. Day entries (from an Overview file) stay separate.
const vkey = s => String(s.label || '').split('#')[0].toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim().slice(0, 24) + '|' + (s.day || '');
function postsOf(a) {
  const by = new Map();
  [...stats.values()].filter(s => s.acct === a && s.kind === 'post').forEach(s => {
    const k = s.postId || vkey(s); const o = by.get(k);
    if (!o) by.set(k, s);
    else { const [old, nu] = (s.hrs || 1e9) >= (o.hrs || 1e9) && (s.at || 0) >= (o.at || 0) ? [o, s] : [s, o];
      const near = Math.abs((nu.hrs || 0) - (old.hrs || 0)) < 48, m = {...nu};
      if (near) Object.keys(old).forEach(f => { if (m[f] == null) m[f] = old[f]; });
      by.set(k, m); }
  });
  return [...by.values()].sort((x, y) => (x.day || '').localeCompare(y.day || '') || (x.at || 0) - (y.at || 0));
}
const daysOf = a => [...stats.values()].filter(s => s.acct === a && s.kind === 'day').sort((x, y) => x.day.localeCompare(y.day));
const readsOf = a => [...stats.values()].filter(s => s.acct === a);
const lastFollowers = a => { const d = [...readsOf(a)].filter(s => s.followers != null).sort((x, y) => (x.day || '').localeCompare(y.day || '') || (x.at || 0) - (y.at || 0)); return d.length ? d[d.length - 1].followers : null; };

/* ---------- tips ---------- */
// Each tip: {t, b, c?, lvl?}. [Brackets] open the title with the part to highlight, c picks the colour (LOOK.notes).
// Built from what's actually in the numbers; nothing generic unless there's no data.
// Labels are cut at 48 characters when they're saved, often mid-word.
const title = s => { const n = W().videoName({caption: s.label}) || 'Video'; return n.length > 45 ? n.replace(/\s+\S*$/, '') + '…' : n; };
const q = s => `“${title(s)}”`;
function tipsFor(a) {
  const P = postsOf(a), out = [], settled = P.filter(s => !early(s)), last = P[P.length - 1];
  if (!P.length) return [{t: '[Add the last few posts] to start this page', b: a === MAIN ? 'Open TikTok Studio → Analytics on this account and copy the numbers in.' : 'Wait until a video has been up a day, then type its numbers in or import the file from TikTok Studio.'}];
  if (early(last)) out.push({t: `[Check back at 24 hours] on ${q(last)}`, b: `${fmt(last.views)} views is only a ${hrsTag(last)}. Add the numbers again tomorrow and at 7 days.`});
  const lr = rate(last.likes, last.views), cr = rate(last.comments, last.views), sr = rate(last.shares, last.views);
  if (lr != null && last.views >= 80) {
    if (lr >= 0.1) out.push({c: 'more', t: `[Make another] like ${q(last)}`, b: `${Math.round(lr * 100)} of every 100 people who saw it liked it. Same kind of song, same setup.`});
    else if (lr < 0.04 && last.views >= 300) out.push({c: 'open', t: `[Open on the chorus or the drop]`, b: `${fmt(last.views)} people saw ${q(last)} and ${pct(lr)} liked it. Put the best two seconds first, with the song name on the first frame.`, lvl: 'warn'});
  }
  if ((cr != null && cr >= 0.02) || /comment/i.test(last.note || '')) out.push({c: 'talk', t: `[Answer the comments] on ${q(last)}`, b: `${last.comments ? fmt(last.comments) + ' people wrote something. ' : ''}Reply to the best one with a video, and pin a question like "which song should I flip next?"`});
  if (sr != null && sr >= 0.01 && last.shares >= 3) out.push({c: 'more', t: `[Look at why people sent ${q(last)}]`, b: `${fmt(last.shares)} shares from ${fmt(last.views)} views. Work out what part they'd send a friend and build the next one around it.`});
  if (last.avgWatch && last.len) {
    const wr = last.avgWatch / last.len;
    if (wr < 0.35) out.push({c: 'open', t: `[Get to the good part sooner] than ${q(last)} did`, b: `People leave around second ${Math.round(last.avgWatch)} of ${Math.round(last.len)}. Whatever happens after that, open with it, and try a cut under 20 seconds.`, lvl: 'warn'});
    else if (wr >= 0.7) out.push({c: 'more', t: `[Loop the ending] on the next one`, b: `People stay for ${pct(wr)} of ${q(last)}. If the last second runs into the first, some will watch it twice.`});
  }
  if (last.full != null && last.full < 10) out.push({c: 'open', t: `[Cut the last few seconds]`, b: `${last.full}% reached the end of ${q(last)}. Stop on the last good line.`, lvl: 'warn'});
  if (last.fyp != null && last.fyp < 60) out.push({c: 'out', t: `[Name the song and artist] in the first line`, b: `${last.fyp}% of views on ${q(last)} came from For You. Use hashtags for the artist, the song and what you're playing.`, lvl: 'warn'});
  // A dip against the account's own normal, comparing like with like (early vs settled).
  const same = P.slice(0, -1).filter(s => early(s) === early(last)), med = median(same.map(s => s.views));
  if (same.length >= 3 && med && last.views < med * 0.35) out.push({c: 'out', t: `[Find out what was different] about ${q(last)}`, b: `${fmt(last.views)} views, and this account usually gets ${fmt(med)}. Was it already up on another account? Did it go out at an odd time? Does it open slow?`, lvl: 'warn'});
  if (a === 0 && last.views < 1000 && /under 1,000/i.test(last.note || '')) out.push({c: 'out', t: '[Watch the next two posts]', b: `${name(0)} normally clears 1,000. One quiet post happens. If the next two are quiet too, check whether they were also queued on the other accounts.`, lvl: 'warn'});
  const tot = P.length, avgV = avg(settled.map(s => s.views));
  if (a !== 0 && a !== MAIN && tot <= 10 && (avgV == null || avgV < 500)) out.push({c: 'out', t: '[Same time every day] while this account is new', b: `It has ${tot} video${tot > 1 ? 's' : ''} with numbers. Keep it to one kind of video so the next ten are easy to compare.`});
  const best = [...P].sort((x, y) => (y.views || 0) - (x.views || 0))[0];
  if (tot >= 4 && best && best !== last) out.push({c: 'more', t: `[Do a part two] of ${q(best)}`, b: `${fmt(best.views)} views, the most on this account. Keep the length and the way it opens.`});
  return out;
}
// Things that cut across accounts.
function crossTips() {
  const out = [], A = W(), map = new Map();
  [...A.posts.values()].forEach(p => {
    const key = (p.caption || '').toLowerCase().replace(/[^a-z0-9 ]/g, '').split(' ').slice(0, 6).join(' ');
    if (key.length < 10) return; const s = map.get(key) || new Set(); s.add(p.acct); map.set(key, s);
  });
  const dup = [...map.values()].filter(s => s.size > 1).length;
  if (dup) out.push({c: 'out', t: `[Space out the ${dup > 1 ? dup + ' videos' : 'video'}] you queued twice`, b: `${dup > 1 ? 'They sit' : 'It sits'} on more than one account. Leave a week between copies and change the first frame, the caption or the length.`, lvl: 'warn'});
  const lastBy = ACCTS().map(a => ({a, p: postsOf(a).slice(-1)[0]})).filter(x => x.p && early(x.p) && x.p.likes);
  if (lastBy.length >= 2) {
    const top = lastBy.sort((x, y) => rate(y.p.likes, y.p.views) - rate(x.p.likes, x.p.views))[0];
    out.push({c: 'more', t: `[Copy how ${q(top.p)} opens]`, b: `It had the best start of the latest posts: ${pct(rate(top.p.likes, top.p.views))} liked it within ${Math.round(top.p.hrs)} hours on ${name(top.a)}. Try that opening on the other accounts.`});
  }
  return out;
}
const warnCount = () => ACCTS().reduce((n, a) => n + tipsFor(a).filter(t => t.lvl === 'warn').length, 0) + crossTips().filter(t => t.lvl === 'warn').length;

/* ---------- STATS view ---------- */
const chans = cur => `<div class="chans">${[null, ...ACCTS()].map(a => `<button class="${a === cur ? 'on' : ''}" data-act="tt-acct" data-acct="${a == null ? '' : a}" aria-label="${a == null ? 'All accounts' : e_(name(a))}">${a == null ? 'ALL' : a === MAIN ? 'MAIN' : 'CH' + (a + 1)}</button>`).join('')}</div>`;
const poster = s => { const A = W(), p = s.postId && A.posts.get(s.postId), d = p && A.driveId(p.drive); return d ? A.posterUrl(d) : ''; };
const outOf = x => x == null ? null : x > 0 && x < 0.01 ? 'under 1' : String(Math.round(x * 100));
function vStats(m) {
  const a = pickAcct, L = window.LOOK;
  let h = `<div class="row acct-head"><div class="grow"><h1>${a == null ? 'Who showed up' : e_(name(a))}</h1></div></div>` + chans(a);
  const add = `<div class="row addnum"><button class="btn sm hot grow" data-act="tt-add" data-acct="${a == null ? '' : a}">+ Add numbers</button><button class="btn sm plain grow" data-act="tt-import" data-acct="${a == null ? '' : a}">Import a file</button></div>`;
  if (a == null) {
    const R = ACCTS().map(x => ({a: x, l: postsOf(x).slice(-1)[0]})), u = L.unit(Math.max(1, ...R.map(r => r.l ? r.l.views || 0 : 0)), 50);
    h += `<p class="small muted">The latest video on each account. One person is ${fmt(u)} view${u > 1 ? 's' : ''}, and the lit ones liked it.</p>`;
    h += `<div class="doors">${R.map(({a: x, l}) => `<button class="door" data-act="tt-acct" data-acct="${x}"><span class="st"><b>${e_(name(x))}</b><span class="v">${l ? fmt(l.views) : '—'}<small>views</small></span></span>${l ? L.queueUp(l.views, u, rate(l.likes, l.views)) + `<span class="s">${e_(title(l))} · ${hrsTag(l)}</span>` : '<span class="s">No numbers yet</span>'}</button>`).join('')}</div>`;
    m.innerHTML = h + add; return;
  }
  const P = postsOf(a), S = P.filter(s => !early(s)), D = daysOf(a), base = (S.length ? S : P).slice(-10), f = lastFollowers(a), last = P[P.length - 1];
  if (!last) h += `${L.house('', null, 'empty' + a, 'An empty screen')}<p class="say">Nobody counted yet</p><p class="small muted">Type in the numbers for one video and the crowd shows who liked it.</p>`;
  else {
    const lr = rate(last.likes, last.views), cr = rate(last.comments, last.views), n = outOf(lr);
    h += L.house(poster(last), lr, last.id, n == null ? 'Likes not added yet' : `${n} of 100 viewers liked it`);
    h += `<p class="say">${n == null ? `${fmt(last.views)} views` : `<b>${n}</b> of every 100 liked it`}</p><p class="small muted center">${e_(title(last))} · ${fmt(last.views)} views, ${hrsTag(last)}${last.full != null ? ` · ${last.full}% saw the end` : ''}${cr ? ` · ${pct(cr)} commented` : ''}</p>`;
  }
  h += add;
  const w = avg(base.map(s => s.avgWatch && s.len ? s.avgWatch / s.len : null)), bits = [[fmt(avg(base.map(s => s.views))), 'views each'], [pct(avg(base.map(s => rate(s.likes, s.views)))), 'liked'], [pct(avg(base.map(s => rate(s.comments, s.views)))), 'commented'], [pct(w), 'of the length watched']].filter(x => x[0] !== '—');
  if (P.length > 1) h += `<p class="usual">Usually, over ${base.length === 1 ? '1 video' : base.length + ' videos'}${S.length ? '' : ' (early reads)'}: ${bits.map(([v, l]) => `<b>${v}</b> ${l}`).join(', ')}.${f != null ? ` <b>${fmt(f)}</b> followers.` : ''}</p>`;
  if (P.length) h += `<h2>Where they left</h2><p class="small muted">Each strip is a video. The colour stops at the second people left, on average.</p>` + L.strips([...P].reverse().map(s => ({id: s.id, act: 'tt-edit', img: poster(s), label: title(s), len: s.len, watched: s.avgWatch, views: s.views,
    sub: [s.day && dayLab(s.day), hrsTag(s), s.likes != null && fmt(s.likes) + ' likes', s.comments != null && fmt(s.comments) + (s.comments === 1 ? ' comment' : ' comments'), !(s.avgWatch && s.len) && 'add watch time to light it up'].filter(Boolean).join(' · ')})));
  if (P.length > 1) h += `<h2>Turnout</h2>${L.turnout(P.slice(-20).map(s => ({views: s.views, early: early(s), tip: `${fmt(s.views)} views · ${s.label || 'Video'} · ${hrsTag(s)}`})), 'tt-tip', 'column')}${P.slice(-20).some(early) ? '<p class="small muted">Faded columns are early reads.</p>' : ''}`;
  if (D.length >= 2) h += `<h2>Views by day</h2>${lineChart(D)}`;
  m.innerHTML = h;
}

// Charts: one series each, so one colour and no legend. Tap a point to read it.
function lineChart(D) {
  const W_ = 600, H = 150, pl = 6, pr = 6, pt = 14, pb = 22, v = D.map(d => d.views || 0);
  let lo = 0, hi = Math.max(1, ...v);
  const X = i => pl + (W_ - pl - pr) * (D.length === 1 ? 0.5 : i / (D.length - 1)), Y = x => pt + (H - pt - pb) * (1 - (x - lo) / (hi - lo));
  const d = v.map((x, i) => (i ? 'L' : 'M') + X(i).toFixed(1) + ' ' + Y(x).toFixed(1)).join(' ');
  return `<div class="chart"><div class="readout" aria-live="polite">${fmt(v[v.length - 1])} views · ${dayLab(D[D.length - 1].day)}</div><svg viewBox="0 0 ${W_} ${H}" role="img" aria-label="Daily video views">
   <line x1="0" x2="${W_}" y1="${Y(hi)}" y2="${Y(hi)}" class="grid"/><line x1="0" x2="${W_}" y1="${Y(0)}" y2="${Y(0)}" class="grid"/>
   <text x="${W_ - 2}" y="${Y(hi) - 3}" class="ax" text-anchor="end">${fmt(hi)}</text>
   <path d="${d}" class="ln"/><circle cx="${X(v.length - 1)}" cy="${Y(v[v.length - 1])}" r="4.5" class="dot"/>
   ${D.map((x, i) => `<rect x="${X(i) - (W_ / D.length) / 2}" y="0" width="${W_ / D.length}" height="${H}" class="hit" data-act="tt-tip" data-tip="${fmt(x.views)} views · ${dayLab(x.day)}${x.likes != null ? ' · ' + fmt(x.likes) + ' likes' : ''}"><title>${fmt(x.views)} views · ${dayLab(x.day)}</title></rect>`).join('')}
   <text x="${pl}" y="${H - 6}" class="ax">${dayLab(D[0].day)}</text><text x="${W_ - pr}" y="${H - 6}" class="ax" text-anchor="end">${dayLab(D[D.length - 1].day)}</text></svg></div>`;
}

/* ---------- NOTES view ---------- */
function coachOf(a) {
  const c = coach[a]; if (!c) return '';
  const L = window.LOOK, d = dayLab(c.day);
  return `<p class="small muted">What's working · ${d}</p>` + L.notes(c.working || []) + `<p class="small muted">Post next · ${d}</p>` + L.notes(c.next || []);
}
function vNotes(m) {
  const X = crossTips(), G = ACCTS().map(a => [a, tipsFor(a)]), L = window.LOOK;
  let h = `<div class="row acct-head"><div class="grow"><h1>For the next one</h1></div></div>${L.key([...X, ...G.flatMap(g => g[1])])}`;
  if (X.length) h += `<h2>Every account</h2>` + L.notes(X);
  G.forEach(([a, T]) => { h += `<h2>${a === MAIN ? 'Main' : 'CH' + (a + 1)} · ${e_(name(a))}</h2>` + coachOf(a) + (coach[a] ? `<p class="small muted">From the numbers</p>` : '') + L.notes(T); });
  m.innerHTML = h + `<p class="small muted">This page rewrites itself when you add numbers. Watch time from each video's analytics page helps it most.</p>`;
}

/* ---------- add / edit numbers ---------- */
const FIELDS = [['views', 'Views'], ['likes', 'Likes'], ['comments', 'Comments'], ['shares', 'Shares'], ['saves', 'Saves'], ['avgWatch', 'Avg watch time (s)'], ['len', 'Video length (s)'], ['full', 'Watched full video (%)'], ['fyp', 'From For You (%)'], ['newFollowers', 'New followers'], ['followers', 'Total followers']];
function editStat(id, acct) {
  const A = W(), s = id ? stats.get(id) : {acct: acct == null ? 0 : acct, kind: 'post', hrs: 24, day: A.today()}; if (!s) return;
  const vids = a => a === MAIN ? [] : [...A.posts.values()].filter(p => p.acct === a && p.posted).sort((x, y) => y.posted - x.posted).slice(0, 30);
  const vidOpts = a => `<option value="">${a === MAIN ? 'Not in the app (main account)' : 'Pick a posted video, or type a label below'}</option>` + vids(a).map(p => `<option value="${p.id}" ${s.postId === p.id ? 'selected' : ''}>${e_(A.shortDate(p.posted))} · ${e_(A.label(p).slice(0, 50))}</option>`).join('');
  A.openSheet(`<div class="row"><h2 class="grow" style="margin:0">${id ? 'Edit numbers' : 'How did it do?'}</h2><button class="icon" data-act="close">✕</button></div>
  <p class="small muted">From TikTok Studio → Analytics, or a video's own analytics page. Leave anything blank you don't have.</p>
  <form id="ttf">
  <label class="f">Account</label><select name="acct">${ACCTS().map(a => `<option value="${a}" ${s.acct === a ? 'selected' : ''}>@${e_(name(a))}</option>`).join('')}</select>
  <label class="f">Video</label><select name="postId">${vidOpts(s.acct)}</select>
  <input type="text" name="label" value="${e_(s.label || '')}" placeholder="Label, e.g. Sunday Morning cover" style="margin-top:8px">
  <div class="row" style="gap:8px"><div class="grow"><label class="f">Posted on</label><input type="date" name="day" value="${e_(s.day || '')}"></div>
  <div class="grow"><label class="f">Read after</label><select name="hrs">${[[2, 'a couple of hours'], [6, '6 hours'], [24, '1 day'], [48, '2 days'], [168, '7 days'], [720, '30 days']].map(([v, l]) => `<option value="${v}" ${Math.abs((s.hrs || 24) - v) < 1 ? 'selected' : ''}>${l}</option>`).join('')}</select></div></div>
  <div class="numgrid">${FIELDS.map(([k, l]) => `<label><span>${l}</span><input type="number" inputmode="decimal" min="0" step="any" name="${k}" value="${s[k] == null ? '' : s[k]}"></label>`).join('')}</div>
  <label class="f">Note</label><textarea name="note" style="min-height:60px" placeholder="What people said in the comments, what was different">${e_(s.note || '')}</textarea>
  <button class="btn wide hot" style="margin-top:12px">${id ? 'Save' : 'Add'}</button>
  ${id ? `<button type="button" class="btn sm plain wide" style="margin-top:8px;color:var(--bad)" data-act="tt-del" data-id="${e_(id)}">Delete these numbers</button>` : ''}
  </form>`, el => {
    const f = el.querySelector('#ttf');
    f.acct.addEventListener('change', () => { f.postId.innerHTML = vidOpts(+f.acct.value); });
    f.postId.addEventListener('change', () => { const p = A.posts.get(f.postId.value); if (p) { f.label.value = vlabel(p); f.day.value = A.ymd(new Date(p.posted)); } });
    f.addEventListener('submit', ev => {
      ev.preventDefault();
      const d = {acct: +f.acct.value, postId: f.postId.value || null, label: f.label.value.trim() || 'Video', day: f.day.value || A.today(), hrs: +f.hrs.value, note: f.note.value.trim(), kind: 'post'};
      FIELDS.forEach(([k]) => d[k] = num(f[k].value));
      if (d.views == null) { A.flash('Add the views at least'); return; }
      saveStat({...(id ? s : {}), ...d, id: id || A.uid(), at: id ? s.at : Date.now(), src: 'typed'});
      pickAcct = d.acct; A.closeSheet(); A.flash('Saved. NOTES is updated.');
    });
  });
}

/* ---------- import a TikTok Studio file (CSV or XLSX) ---------- */
function importSheet(acct) {
  const A = W(); sheetAcct = acct == null ? 0 : acct;
  A.openSheet(`<div class="row"><h2 class="grow" style="margin:0">Import a TikTok Studio file</h2><button class="icon" data-act="close">✕</button></div>
  <ol class="small steps"><li>On a computer, open <b>TikTok Studio</b> → <b>Analytics</b> on the account.</li><li>Pick a date range (28 days is good), then <b>Download data</b>. CSV or XLSX both work.</li><li>Pick the account here and choose the file. You can import several files: Overview, Content and Followers all add to the same account.</li></ol>
  <label class="f">Account</label><select id="ttiAcct">${ACCTS().map(a => `<option value="${a}" ${sheetAcct === a ? 'selected' : ''}>@${e_(name(a))}</option>`).join('')}</select>
  <label class="btn hot wide" style="margin-top:14px;text-align:center">Choose file<input type="file" id="ttiFile" accept=".csv,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" multiple hidden></label>
  <p class="small muted" id="ttiOut" style="margin-top:10px"></p>`, el => {
    el.querySelector('#ttiFile').addEventListener('change', async ev => {
      const out = el.querySelector('#ttiOut'), a = +el.querySelector('#ttiAcct').value; let msg = [];
      for (const file of ev.target.files) {
        try { const tables = /\.xlsx$/i.test(file.name) ? await readXlsx(await file.arrayBuffer()) : [parseCsv(await file.text())]; const r = ingest(tables, a); msg.push(`${file.name}: ${r}`); }
        catch (e) { console.error(e); msg.push(`${file.name}: couldn't read it (${e.message || e})`); }
      }
      out.textContent = msg.join(' · '); pickAcct = a; W().render();
    });
  });
}
function parseCsv(t) {
  t = t.replace(/^\uFEFF/, ''); const rows = []; let row = [], cell = '', q = false;
  for (let i = 0; i < t.length; i++) { const c = t[i];
    if (q) { if (c === '"') { if (t[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c; }
    else if (c === '"') q = true; else if (c === ',' || c === '\t' || c === ';' && !t.includes(',')) { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && t[i + 1] === '\n') i++; row.push(cell); rows.push(row); row = []; cell = ''; }
    else cell += c; }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows.filter(r => r.some(x => String(x).trim()));
}
// A tiny XLSX reader: unzip (the browser's DecompressionStream does the inflating), then read every sheet's cells.
async function readXlsx(buf) {
  const dv = new DataView(buf), u8 = new Uint8Array(buf), files = {};
  let e = buf.byteLength - 22; while (e >= 0 && dv.getUint32(e, true) !== 0x06054b50) e--; if (e < 0) throw new Error('not an XLSX file');
  let p = dv.getUint32(e + 16, true); const n = dv.getUint16(e + 10, true), dec = new TextDecoder();
  for (let i = 0; i < n; i++) {
    const method = dv.getUint16(p + 10, true), size = dv.getUint32(p + 20, true), nl = dv.getUint16(p + 28, true), xl = dv.getUint16(p + 30, true), cl = dv.getUint16(p + 32, true), off = dv.getUint32(p + 42, true);
    const nm = dec.decode(u8.subarray(p + 46, p + 46 + nl)); p += 46 + nl + xl + cl;
    if (!/^xl\/(sharedStrings|worksheets\/sheet\d+)\.xml$/.test(nm)) continue;
    const start = off + 30 + dv.getUint16(off + 26, true) + dv.getUint16(off + 28, true), raw = u8.subarray(start, start + size);
    files[nm] = method === 0 ? dec.decode(raw) : await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text();
  }
  const X = s => new DOMParser().parseFromString(s, 'application/xml');
  const ss = files['xl/sharedStrings.xml'] ? [...X(files['xl/sharedStrings.xml']).getElementsByTagName('si')].map(si => [...si.getElementsByTagName('t')].map(t => t.textContent).join('')) : [];
  return Object.keys(files).filter(k => k.includes('worksheets')).sort().map(k => [...X(files[k]).getElementsByTagName('row')].map(r => {
    const out = [];
    [...r.getElementsByTagName('c')].forEach(c => { const ref = c.getAttribute('r') || '', col = ref.replace(/\d+/g, '').split('').reduce((s, ch) => s * 26 + ch.charCodeAt(0) - 64, 0) - 1;
      const t = c.getAttribute('t'), v = c.getElementsByTagName('v')[0]; let val = t === 'inlineStr' ? [...c.getElementsByTagName('t')].map(x => x.textContent).join('') : v ? v.textContent : '';
      if (t === 's') val = ss[+val] || ''; out[col >= 0 ? col : out.length] = val; });
    return Array.from(out, x => x == null ? '' : x);
  }).filter(r => r.some(x => String(x).trim())));
}
const COLS = [['date', /^(date|day|time)$/], ['posted', /post(ed)? ?(time|date|on)|publish|create/], ['title', /title|caption|description|video$/], ['link', /link|url/],
  ['profileViews', /profile view/], ['views', /video views|^views$|total views|^plays?$|view count/], ['likes', /like/], ['comments', /comment/], ['shares', /share/], ['saves', /favou?rite|saves?$|collect/],
  ['newFollowers', /difference|new followers|net followers|followers gained/], ['followers', /^followers$|total followers|follower count/], ['avgWatch', /average watch|avg\.? ?watch/], ['full', /full video|watched full|completion/], ['fyp', /for you/]];
function mapHeader(row) { const m = {}; row.forEach((h, i) => { const s = String(h).toLowerCase().trim(); const hit = COLS.find(([k, re]) => m[k] == null && re.test(s)); if (hit) m[hit[0]] = i; }); return m; }
// A TikTok video id starts with its upload time in seconds (id >> 32), which tells us the year the file leaves out.
function tiktokTs(link) { const m = String(link || '').match(/video\/(\d{15,20})/); if (!m || typeof BigInt !== 'function') return null; try { return Number(BigInt(m[1]) >> 32n) * 1000; } catch (e) { return null; } }
function toDay(v, hint) {
  if (v == null || v === '') return null; const s = String(v).trim();
  if (hint && !/\d{4}/.test(s)) { const d0 = new Date(s + ' 2000'); if (!isNaN(d0)) { const y = new Date(hint).getFullYear();
    const best = [y - 1, y, y + 1].map(yy => new Date(yy, d0.getMonth(), d0.getDate(), 12)).sort((a, b) => Math.abs(a - hint) - Math.abs(b - hint))[0]; return W().ymd(best); } }
  if (/^\d{5}(\.\d+)?$/.test(s)) return W().ymd(new Date(Date.UTC(1899, 11, 30) + parseFloat(s) * 864e5 + 12 * 36e5));
  let d = new Date(s); if (isNaN(d)) return null;
  if (!/\d{4}/.test(s)) { d.setFullYear(new Date().getFullYear()); if (d > new Date(Date.now() + 864e5)) d.setFullYear(d.getFullYear() - 1); }
  return W().ymd(d);
}
const nval = v => { if (v == null || v === '') return null; const s = String(v).replace(/[, ]/g, '').replace(/%$/, ''); const m = s.match(/^(-?[\d.]+)([kKmM]?)$/); if (!m) return null; return +m[1] * (m[2].toLowerCase() === 'k' ? 1e3 : m[2].toLowerCase() === 'm' ? 1e6 : 1); };
function ingest(tables, a) {
  let days = 0, vids = 0;
  tables.forEach(rows => {
    const hi = rows.findIndex(r => Object.keys(mapHeader(r)).length >= 2); if (hi < 0) return;
    const m = mapHeader(rows[hi]), get = (r, k) => m[k] == null ? null : r[m[k]];
    rows.slice(hi + 1).forEach(r => {
      const rec = {}; ['views', 'likes', 'comments', 'shares', 'saves', 'profileViews', 'newFollowers', 'followers', 'avgWatch', 'full', 'fyp'].forEach(k => { const v = nval(get(r, k)); if (v != null) rec[k] = v; });
      if (m.title != null || m.link != null) {
        const title = String(get(r, 'title') || '').trim(), link = String(get(r, 'link') || '').trim(); if (!title && !link) return;
        const pd = toDay(get(r, 'posted') || get(r, 'date'), tiktokTs(link)), key = 'v-' + a + '-' + (link || title + pd).replace(/[^\w-]/g, '').slice(-60);
        mergeStat({id: key, kind: 'post', acct: a, label: title.slice(0, 70) || 'Video', link: link || null, day: pd, hrs: pd ? Math.max(1, (Date.now() - Date.parse(pd + 'T12:00')) / 36e5) : null, at: Date.now(), src: 'file', ...rec}); vids++;
      } else { const d = toDay(get(r, 'date')); if (!d || !Object.keys(rec).length) return; mergeStat({id: 'd-' + a + '-' + d, kind: 'day', acct: a, day: d, at: Date.now(), src: 'file', ...rec}); days++; }
    });
  });
  if (!days && !vids) throw new Error('no TikTok columns found');
  return [days && `${days} day${days > 1 ? 's' : ''}`, vids && `${vids} video${vids > 1 ? 's' : ''}`].filter(Boolean).join(' and ') + ' added';
}

/* ---------- wiring ---------- */
function render(m, v) { (v === 'notes' ? vNotes : vStats)(m); }
function act(a, t) {
  const A = W();
  switch (a) {
    case 'tt-acct': pickAcct = t.dataset.acct === '' ? null : +t.dataset.acct; A.render(); window.scrollTo(0, 0); break;
    case 'tt-add': editStat(null, t.dataset.acct === '' ? pickAcct : +t.dataset.acct); break;
    case 'tt-edit': editStat(t.dataset.id); break;
    case 'tt-del': { const s = stats.get(t.dataset.id); if (!s) break; stats.delete(s.id); w(A.store.del('cq_ttstat/' + s.id)); A.closeSheet(); A.render(); A.flash('Deleted', () => saveStat(s)); break; }
    case 'tt-import': importSheet(t.dataset.acct === '' ? pickAcct : +t.dataset.acct); break;
    case 'tt-tip': { const c = t.closest('.chart'); if (c) { c.querySelector('.readout').textContent = t.dataset.tip; c.querySelectorAll('.sel').forEach(x => x.classList.remove('sel')); t.classList.add('sel'); } break; }
  }
}
window.TTSTATS = {seeded: () => !!(seed && seed.v >= SEED_V), keep: () => { if (got.cq_tt && !cfg.mainName) saveCfg({mainName: name(MAIN)}); }, onSnap, render, act, warnCount, mainName: () => name(MAIN), tipsFor, crossTips, _ingest: ingest, _parseCsv: parseCsv, _readXlsx: readXlsx};
})();
