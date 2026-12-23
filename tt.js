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
const MAIN = 3, MAIN_DEFAULT = 'alexandertheguy';
let cfg = {}, seed = null, pickAcct = null, sheetAcct = 0;
const stats = new Map(), got = {cq_tt: false, cq_ttstat: false};

/* ---------- data ---------- */
function onSnap(c, snap) {
  if (c === 'cq_tt') { const d = Object.fromEntries(snap.docs.map(x => [x.id, x.data()])); cfg = d.config || {}; seed = d.seed || null; }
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
const FIRST = [
  {acct: MAIN, views: 250, likes: 25, comments: 6, shares: 1, saves: 3, avgWatch: 5.5, full: 5.41, newFollowers: 1, len: 27.13, note: 'Lots of comments, people saying "maybe I\'m just extremely early".'},
  {acct: 0, views: 97, likes: 4, comments: 0, shares: 1, saves: 2, avgWatch: 2.4, full: 0, newFollowers: 0, len: 21.3, note: 'Under 1,000 for the first time in a while.'},
  {acct: 2, label: 'Workin Out (J.I.D. cover)', views: 155, likes: 19, comments: 0, shares: 1, saves: 1, avgWatch: 4.5, full: 6.06, newFollowers: 1, len: 14.91, note: 'Workin Out. Up from 0 views the day before.'},
  {acct: 1, views: 828, likes: 118, comments: 1, shares: 1, saves: 2, avgWatch: 4.9, full: 2.36, newFollowers: 1, len: 26.08, note: 'First post on this account.'},
];
const SEED_V = 2;
// Stats saved while that cover was called Work Song.
let renamed = false;
function fixNames() {
  if (renamed || !got.cq_ttstat || !W().store) return; renamed = true;
  stats.forEach(s => { if (/^work song by hozier/i.test(s.label || '')) saveStat({...s, label: 'sunday morning by maroon 5'}, true); });
}
function maybeSeed() {
  fixNames();
  if (!got.cq_tt || !got.cq_ttstat || (seed && seed.v >= SEED_V) || !W().store) return;
  seed = {v: SEED_V, at: Date.now()};
  w(W().store.set('cq_tt/seed', seed));
  const day = '2026-12-22', at = Date.parse('2026-12-22T19:21:00Z');
  FIRST.forEach(f => {
    const had = stats.get('first-' + f.acct);
    if (had && had.src !== 'chat') return; // you've edited it since
    const p = f.acct === MAIN ? null : [...W().posts.values()].filter(x => x.acct === f.acct && x.posted && W().ymd(new Date(x.posted)) === day).sort((a, b) => b.posted - a.posted)[0];
    saveStat({id: 'first-' + f.acct, kind: 'post', acct: f.acct, postId: p ? p.id : null, day, at, hrs: 2, ...f, label: p ? vlabel(p) : f.label || 'Dec 22 post', src: 'chat'}, true);
  });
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
function postsOf(a) {
  const by = new Map();
  [...stats.values()].filter(s => s.acct === a && s.kind === 'post').forEach(s => {
    const k = s.postId || s.link || (s.label + '|' + s.day); const o = by.get(k);
    if (!o || (s.hrs || 1e9) >= (o.hrs || 1e9) && (s.at || 0) >= (o.at || 0)) by.set(k, s);
  });
  return [...by.values()].sort((x, y) => (x.day || '').localeCompare(y.day || '') || (x.at || 0) - (y.at || 0));
}
const daysOf = a => [...stats.values()].filter(s => s.acct === a && s.kind === 'day').sort((x, y) => x.day.localeCompare(y.day));
const readsOf = a => [...stats.values()].filter(s => s.acct === a);
const lastFollowers = a => { const d = [...readsOf(a)].filter(s => s.followers != null).sort((x, y) => (x.day || '').localeCompare(y.day || '') || (x.at || 0) - (y.at || 0)); return d.length ? d[d.length - 1].followers : null; };

/* ---------- tips ---------- */
// Each tip: {k, t, b, lvl?}. Built from what's actually in the numbers; nothing generic unless there's no data.
function tipsFor(a) {
  const P = postsOf(a), out = [], settled = P.filter(s => !early(s)), last = P[P.length - 1];
  if (!P.length) {
    out.push({k: 'DATA', t: 'No numbers yet', b: a === MAIN ? 'Open TikTok Studio → Analytics on this account and add the numbers for your last few posts.' : 'Once a video has been up a day, add its views and likes, or import the file from TikTok Studio.'});
    return out;
  }
  if (last && early(last)) out.push({k: 'EARLY', t: `${hrsTag(last)}: too soon to judge`, b: `${fmt(last.views)} views so far. TikTok tests a video in small batches over the first day or two, so add the numbers again at 24 hours and at 7 days. Only compare early reads with other early reads.`});
  const lr = rate(last.likes, last.views), cr = rate(last.comments, last.views), sr = rate(last.shares, last.views);
  if (lr != null && last.views >= 80) {
    if (lr >= 0.1) out.push({k: 'STRONG', t: `${pct(lr)} of viewers liked "${last.label}"`, b: 'That\'s a high like rate. The video works for the people who see it, so the issue is reach, not quality. Keep posting this kind of video and give it time to be pushed further.'});
    else if (lr < 0.04 && last.views >= 300) out.push({k: 'HOOK', t: `Only ${pct(lr)} liked "${last.label}"`, b: 'People saw it but didn\'t react. Open with the best two seconds (the chorus or the drop), and put a line of text on the first frame that says why to keep watching.', lvl: 'warn'});
  }
  if ((cr != null && cr >= 0.02) || /comment/i.test(last.note || '')) out.push({k: 'TALK', t: 'People are commenting: answer them', b: 'Reply to every comment in the first hour, and make a video reply to the best one. Pinning a comment that asks a question ("which song should I flip next?") keeps the thread going. Comments push a video further than likes.'});
  if (sr != null && sr >= 0.01 && last.shares >= 3) out.push({k: 'SHARE', t: `${pct(sr)} shared it`, b: 'Shares are the strongest signal TikTok counts. Make more like this one.'});
  if (last.avgWatch && last.len) {
    const wr = last.avgWatch / last.len;
    if (wr < 0.35) out.push({k: 'WATCH', t: `People watch ${pct(wr)} of it on average`, b: `Average watch time is ${Math.round(last.avgWatch)}s of ${Math.round(last.len)}s. Cut the intro, start on the hook, and try a shorter cut (under 20 seconds) of the same idea.`, lvl: 'warn'});
    else if (wr >= 0.7) out.push({k: 'WATCH', t: `People stay for ${pct(wr)} of it`, b: 'Great retention. If the video is short, a version that loops cleanly will rack up even more watch time.'});
  }
  if (last.full != null && last.full < 10) out.push({k: 'FULL', t: `Only ${last.full}% watched to the end`, b: 'Trim the ending, or end on a hard cut back to the start so it loops.', lvl: 'warn'});
  if (last.fyp != null && last.fyp < 60) out.push({k: 'FYP', t: `${last.fyp}% of views came from For You`, b: 'TikTok isn\'t recommending it much yet. Use 3 to 5 specific hashtags (the artist, the song, what you\'re doing), and say what it is in the caption\'s first line.', lvl: 'warn'});
  // A dip against the account's own normal, comparing like with like (early vs settled).
  const same = P.slice(0, -1).filter(s => early(s) === early(last)), med = median(same.map(s => s.views));
  if (same.length >= 3 && med && last.views < med * 0.35) out.push({k: 'DIP', t: `"${last.label}" is well under this account's usual`, b: `${fmt(last.views)} views against a usual ${fmt(med)}. Check three things: was this video already posted on another of your accounts, did it go out at a different time than normal, and does it open slowly? Don't delete it; deleting doesn't help the next post.`, lvl: 'warn'});
  if (a === 0 && last.views < 1000 && /under 1,000/i.test(last.note || '')) out.push({k: 'DIP', t: 'Unusually low for iamsonnywright', b: 'This account normally clears 1,000. One quiet post is normal, so judge it at 24 hours. If the next two are low too, look at whether those videos were also queued on the other accounts.', lvl: 'warn'});
  const tot = P.length, avgV = avg(settled.map(s => s.views));
  if (a !== 0 && a !== MAIN && tot <= 10 && (avgV == null || avgV < 500)) out.push({k: 'NEW', t: 'New account: consistency beats everything', b: 'Post once a day at about the same time, and keep each account to one lane (covers, beats or promo) so TikTok learns who to show it to.'});
  const best = [...P].sort((x, y) => (y.views || 0) - (x.views || 0))[0];
  if (tot >= 4 && best && best !== last) out.push({k: 'BEST', t: `Best so far: "${best.label}" (${fmt(best.views)})`, b: 'Make another video in the same style, length and opening.'});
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
  if (dup) out.push({k: 'DUPES', t: `${dup} video${dup > 1 ? 's are' : ' is'} queued on more than one account`, b: 'TikTok can mark a video it has already seen on another account as unoriginal and show it to fewer people. Space the copies at least a week apart, and change something each time: a different crop or first frame, a new caption, or trim the length.', lvl: 'warn'});
  const lastBy = ACCTS().map(a => ({a, p: postsOf(a).slice(-1)[0]})).filter(x => x.p && early(x.p) && x.p.likes);
  if (lastBy.length >= 2) {
    const top = lastBy.sort((x, y) => rate(y.p.likes, y.p.views) - rate(x.p.likes, x.p.views))[0];
    out.push({k: 'COPY', t: `${name(top.a)} had the best start today`, b: `${fmt(top.p.views)} views and ${pct(rate(top.p.likes, top.p.views))} liked it within ${Math.round(top.p.hrs)} hours. Look at what that post did differently (the opening, the length, the caption) and try it on the others.`});
  }
  return out;
}
const warnCount = () => ACCTS().reduce((n, a) => n + tipsFor(a).filter(t => t.lvl === 'warn').length, 0) + crossTips().filter(t => t.lvl === 'warn').length;

/* ---------- STATS view ---------- */
const kpi = (v, l, s) => `<div class="kpi"><b>${v}</b><span>${l}</span>${s ? `<small>${e_(s)}</small>` : ''}</div>`;
const chips = (cur, act) => `<div class="chips">${[null, ...ACCTS()].map(a => `<button class="chip tt${a === cur ? ' on' : ''}" data-act="${act}" data-acct="${a == null ? '' : a}">${a == null ? 'All' : e_(name(a))}</button>`).join('')}</div>`;
function vStats(m) {
  let h = `<div class="row acct-head"><div class="grow"><div class="chno">TIKTOK ANALYTICS</div><h1>${pickAcct == null ? 'All accounts' : '@' + e_(name(pickAcct))}</h1></div></div>`;
  h += chips(pickAcct, 'tt-acct');
  h += `<div class="row" style="gap:8px;margin:6px 0 4px"><button class="btn sm hot grow" data-act="tt-add" data-acct="${pickAcct == null ? '' : pickAcct}">+ Add numbers</button><button class="btn sm plain grow" data-act="tt-import" data-acct="${pickAcct == null ? '' : pickAcct}">Import from TikTok Studio</button></div>`;
  if (pickAcct == null) {
    h += `<div class="board">${ACCTS().map(a => { const P = postsOf(a), l = P[P.length - 1];
      return `<button class="brow" data-act="tt-acct" data-acct="${a}"><span class="rk">${a === MAIN ? 'M' : a + 1}</span><span class="grow"><b>@${e_(name(a))}</b><span class="s">${l ? `Last: ${e_(l.label)} · ${hrsTag(l)}${l.likes != null ? ' · ' + pct(rate(l.likes, l.views)) + ' liked' : ''}` : 'No numbers yet'}</span></span><span class="v">${l ? fmt(l.views) : '—'}<small>views</small></span></button>`; }).join('')}</div>`;
    h += `<p class="small muted" style="margin-top:14px">Early reads (a few hours after posting) are marked, and are only compared with other early reads.</p>`;
    m.innerHTML = h; return;
  }
  const a = pickAcct, P = postsOf(a), S = P.filter(s => !early(s)), D = daysOf(a), base = S.length ? S : P;
  const last10 = base.slice(-10), f = lastFollowers(a);
  h += `<div class="kpis">
   ${kpi(fmt(avg(last10.map(s => s.views))), 'avg views', S.length ? `last ${last10.length} settled` : P.length ? 'early reads only' : '')}
   ${kpi(pct(avg(last10.map(s => rate(s.likes, s.views)))), 'like rate', 'likes ÷ views')}
   ${kpi(pct(avg(last10.map(s => rate(s.comments, s.views)))), 'comments', 'per view')}
   ${kpi(pct(avg(last10.map(s => s.avgWatch && s.len ? s.avgWatch / s.len : null))), 'watched', 'avg, of length')}
   ${kpi(fmt(f), 'followers', f == null ? 'add it with your numbers' : '')}
   ${kpi(String(P.length), 'videos', 'with numbers')}
  </div>`;
  if (D.length >= 2) h += `<h2>Daily views</h2>${lineChart(D)}`;
  h += `<h2>Views per video</h2>${P.length ? barChart(P.slice(-20)) : '<p class="small muted">Add numbers for a few videos and they line up here.</p>'}`;
  if (P.length) h += `<h2>Videos</h2><div class="board">${[...P].reverse().map(s => `<button class="brow" data-act="tt-edit" data-id="${e_(s.id)}">${thumb(s)}<span class="grow"><b>${e_(s.label || 'Video')}</b><span class="s">${s.day ? dayLab(s.day) + ' · ' : ''}${hrsTag(s)}${s.likes != null ? ' · ' + fmt(s.likes) + ' likes' : ''}${s.comments != null ? ' · ' + fmt(s.comments) + ' comments' : ''}${s.avgWatch ? ' · ' + Math.round(s.avgWatch) + 's watch' : ''}</span></span><span class="v">${fmt(s.views)}<small>views</small></span></button>`).join('')}</div>`;
  m.innerHTML = h;
}
function thumb(s) { const A = W(), p = s.postId && A.posts.get(s.postId), d = p && A.driveId(p.drive); return d ? `<img alt="" loading="lazy" src="${A.posterUrl(d)}" data-thumb="${d}">` : '<i class="nothumb"></i>'; }

// Charts: one series each, so one colour and no legend. Tap a bar or point to read it.
function barChart(R) {
  const W_ = 600, H = 170, pt = 14, pb = 22, n = R.length, gap = 3, bw = Math.min(40, (W_ - gap * (n - 1)) / n);
  const hi = Math.max(1, ...R.map(r => r.views || 0)), av = avg(R.map(r => r.views));
  const Y = x => pt + (H - pt - pb) * (1 - x / hi), x0 = (W_ - (bw * n + gap * (n - 1))) / 2;
  const tip = r => `${fmt(r.views)} views · ${r.label || 'Video'} · ${hrsTag(r)}`;
  return `<div class="chart"><div class="readout" aria-live="polite">Average ${fmt(av)} views · tap a bar</div><svg viewBox="0 0 ${W_} ${H}" role="img" aria-label="Views for the last ${n} videos">
   <line x1="0" x2="${W_}" y1="${Y(0)}" y2="${Y(0)}" class="grid"/><line x1="0" x2="${W_}" y1="${Y(av)}" y2="${Y(av)}" class="grid avg"/><text x="${W_ - 2}" y="${Y(av) - 4}" class="ax" text-anchor="end">avg ${fmt(av)}</text>
   ${R.map((r, i) => { const x = x0 + i * (bw + gap), y = Y(r.views || 0), hh = Math.max(2, Y(0) - y), rr = Math.min(4, bw / 2, hh);
     return `<g data-act="tt-tip" data-tip="${e_(tip(r))}"${early(r) ? ' class="early"' : ''}><path class="bar" d="M${x} ${Y(0)}V${y + rr}Q${x} ${y} ${x + rr} ${y}H${x + bw - rr}Q${x + bw} ${y} ${x + bw} ${y + rr}V${Y(0)}Z"/><rect class="hit" x="${x - gap / 2}" y="0" width="${bw + gap}" height="${H}"><title>${e_(tip(r))}</title></rect></g>`; }).join('')}
   </svg></div>${R.some(early) ? '<p class="small muted">Faded bars are early reads.</p>' : ''}`;
}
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
function vNotes(m) {
  const X = crossTips();
  let h = `<div class="row acct-head"><div class="grow"><div class="chno">TIKTOK NOTES</div><h1>Fix + tips</h1></div></div>`;
  const card = (title, T) => `<div class="receipt"><div class="rhead">${e_(title)} · ${new Date().toLocaleDateString()}</div>${T.map(t => `<div class="tip"><span class="k${t.lvl === 'warn' ? ' warn' : ''}">${t.k}</span><b>${e_(t.t)}</b><p>${e_(t.b)}</p></div>`).join('')}<div class="rfoot">*** THANK YOU ***</div></div>`;
  if (X.length) h += `<h2>All accounts</h2>` + card('ALL ACCOUNTS', X);
  ACCTS().forEach(a => { h += `<h2>@${e_(name(a))}</h2>` + card('@' + name(a).toUpperCase(), tipsFor(a)); });
  h += `<p class="small muted">Tips update every time you add numbers. They're best with reads at 24 hours and 7 days, plus watch time from each video's analytics page.</p>`;
  m.innerHTML = h;
}

/* ---------- add / edit numbers ---------- */
const FIELDS = [['views', 'Views'], ['likes', 'Likes'], ['comments', 'Comments'], ['shares', 'Shares'], ['saves', 'Saves'], ['avgWatch', 'Avg watch time (s)'], ['len', 'Video length (s)'], ['full', 'Watched full video (%)'], ['fyp', 'From For You (%)'], ['newFollowers', 'New followers'], ['followers', 'Total followers']];
function editStat(id, acct) {
  const A = W(), s = id ? stats.get(id) : {acct: acct == null ? 0 : acct, kind: 'post', hrs: 24, day: A.today()}; if (!s) return;
  const vids = a => a === MAIN ? [] : [...A.posts.values()].filter(p => p.acct === a && p.posted).sort((x, y) => y.posted - x.posted).slice(0, 30);
  const vidOpts = a => `<option value="">${a === MAIN ? 'Not in the app (main account)' : 'Pick a posted video, or type a label below'}</option>` + vids(a).map(p => `<option value="${p.id}" ${s.postId === p.id ? 'selected' : ''}>${e_(A.shortDate(p.posted))} · ${e_(A.label(p).slice(0, 50))}</option>`).join('');
  A.openSheet(`<div class="row"><h2 class="grow" style="margin:0">${id ? 'Edit numbers' : 'Add numbers'}</h2><button class="icon" data-act="close">✕</button></div>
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
      pickAcct = d.acct; A.closeSheet(); A.flash('Saved. Check NOTES for tips.');
    });
  });
}

/* ---------- import a TikTok Studio file (CSV or XLSX) ---------- */
function importSheet(acct) {
  const A = W(); sheetAcct = acct == null ? 0 : acct;
  A.openSheet(`<div class="row"><h2 class="grow" style="margin:0">Import from TikTok Studio</h2><button class="icon" data-act="close">✕</button></div>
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
function toDay(v) {
  if (v == null || v === '') return null; const s = String(v).trim();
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
        const pd = toDay(get(r, 'posted') || get(r, 'date')), key = 'v-' + a + '-' + (link || title + pd).replace(/[^\w-]/g, '').slice(-60);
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
window.TTSTATS = {onSnap, render, act, warnCount, mainName: () => name(MAIN), tipsFor, crossTips, _ingest: ingest, _parseCsv: parseCsv, _readXlsx: readXlsx};
})();
