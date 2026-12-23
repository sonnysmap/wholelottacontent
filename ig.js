// IG HUB — the Instagram side of wholelottacontent. Hold the logo to switch to it.
// A queue of Reels that a GitHub Actions job (ig/job.mjs) posts once a day, plus stats, problems and tips.
// Firestore: users/<uid>/cq_ig/{config,job,stats,seed}, users/<uid>/cq_igq/<item>, users/<uid>/cq_iglog/<entry>.
(() => {
'use strict';
const W = () => window.WLC;
const $ = id => document.getElementById(id);
const e_ = s => W().esc(s);
const GV = 'v24.0';
const REPO = 'sonnysmap/wholelottacontent';
const LINKS = {
  meta: 'https://developers.facebook.com/apps/',
  register: 'https://developers.facebook.com/async/registration/',
  biz: 'https://business.facebook.com/settings/system-users',
  sa: 'https://console.firebase.google.com/project/themap-b9c29/settings/serviceaccounts/adminsdk',
  secret: `https://github.com/${REPO}/settings/secrets/actions/new`,
  actions: `https://github.com/${REPO}/actions/workflows/ig-autopost.yml`,
};
const SEED_ACCT = 1; // sonnyevrywhr: every video starts in the IG queue. Others get sent over one by one.

let cfg = {}, job = {}, stats = {}, seed = null, logs = [];
const items = new Map();
const got = {cq_ig: false, cq_igq: false};
let view = 'air', sheetFn = null, pickAcct = 2;
try { const v = localStorage.getItem('ig-view'); if (v) view = v; } catch (e) {}

/* ---------- data ---------- */
function onSnap(c, snap) {
  if (c === 'cq_ig') {
    const d = Object.fromEntries(snap.docs.map(x => [x.id, x.data()]));
    cfg = d.config || {}; job = d.job || {}; stats = d.stats || {}; seed = d.seed || null;
    if (!snap.fromCache) got.cq_ig = true;
  } else if (c === 'cq_igq') {
    items.clear(); snap.docs.forEach(x => items.set(x.id, {id: x.id, ...x.data()}));
    if (!snap.fromCache) got.cq_igq = true;
  } else if (c === 'cq_iglog') logs = snap.docs.map(x => ({id: x.id, ...x.data()})).sort((a, b) => b.at - a.at);
  maybeSeed();
}
const w = p => Promise.resolve(p).catch(err => { console.error(err); W().flash('Could not save. Try again.'); });
const clean = o => { const r = {...o}; delete r.id; return r; };
function saveItem(it) { it = {...it, updated: Date.now()}; items.set(it.id, it); w(W().store.set('cq_igq/' + it.id, clean(it))); W().render(); return it; }
const patchItem = (id, f) => { const it = items.get(id); if (it) saveItem({...it, ...f}); };
function saveCfg(f) { cfg = {...cfg, ...f, updated: Date.now()}; w(W().store.set('cq_ig/config', cfg)); W().render(); }

const queue = () => [...items.values()].filter(x => !x.status || x.status === 'queued').sort((a, b) => (a.order || 0) - (b.order || 0));
const failed = () => [...items.values()].filter(x => x.status === 'failed' || x.status === 'posting').sort((a, b) => (a.order || 0) - (b.order || 0));
const posted = () => [...items.values()].filter(x => x.status === 'posted').sort((a, b) => (b.postedAt || 0) - (a.postedAt || 0));
const nextOrder = () => { const q = queue(); return q.length ? Math.max(...q.map(x => x.order || 0)) + 1 : Date.now(); };
const itemFor = postId => [...items.values()].find(x => x.src && x.src.id === postId && x.status !== 'removed');
const statusWord = it => ({posted: 'posted', failed: 'needs a look', posting: 'posting now', skipped: 'skipped'})[it.status] || (queue().findIndex(x => x.id === it.id) + 1 ? '#' + (queue().findIndex(x => x.id === it.id) + 1) + ' in line' : 'queued');
const connected = () => !!cfg.token;
const handle = () => cfg.username ? '@' + cfg.username : stats.username ? '@' + stats.username : connected() ? 'your IG' : 'HUB';

function itemFromPost(p, order) {
  return {id: W().uid(), src: {acct: p.acct, id: p.id}, drive: p.drive || '', title: p.title || '', caption: p.caption || '', tags: p.tags || '', status: 'queued', order, created: Date.now()};
}
function sendPosts(ids) {
  let ord = nextOrder(), n = 0;
  ids.forEach(id => { const p = W().posts.get(id); if (!p || itemFor(id)) return; saveItem(itemFromPost(p, ord++)); n++; });
  return n;
}
// First time in: all of sonnyevrywhr's videos, in their TikTok order.
// One-off (Dec 22): the Reel posted by hand on Dec 21 was deleted from Instagram, so it goes back to the front.
let fixed = false;
function fixDeleted() {
  const A = W(); if (fixed || !A || !A.store || !got.cq_ig || !got.cq_igq || cfg.fixDec21) return; fixed = true;
  const P = posted();
  let c = P.filter(x => x.postedAt && A.ymd(new Date(x.postedAt)) === '2026-12-21');
  if (!c.length && P.length === 1) c = P;
  if (c.length === 1) { requeue(c[0].id, 'front'); A.flash(`"${c[0].title || 'Yesterday\'s video'}" is back at the front of the IG queue`); }
  saveCfg({fixDec21: c.length === 1 ? c[0].id : 'none:' + P.length});
}
// Captions that named the wrong song (CQ_FIXES in seed.js), on Reels that haven't gone out yet.
let renamed = false;
function fixNames() {
  const A = W(); if (renamed || !A || !A.store || !got.cq_igq) return; renamed = true;
  items.forEach(it => { if (it.status === 'posted' || it.status === 'posting') return;
    const x = (window.CQ_FIXES || []).find(f => f.was === it.caption); if (!x) return;
    patchItem(it.id, {caption: x.caption, ...(A.normTags(it.tags) === x.wasTags ? {tags: x.tags} : {})}); });
}
// Use the video that replaced an item's own (CQ_SWAPS in seed.js).
function swapVideos() {
  const A = W(); if (!A || !A.store || !got.cq_igq) return;
  [...items.values()].forEach(it => { if (it.status === 'posting') return; const ch = A.swapChange(it, null); if (ch) patchItem(it.id, ch); });
}
function maybeSeed() {
  fixDeleted(); fixNames(); swapVideos();
  const A = W(); if (!A || !A.store || !A.loaded || !got.cq_ig || !got.cq_igq || seed || !A.posts.size) return;
  seed = {v: 1};
  const ps = [...A.posts.values()].filter(p => p.acct === SEED_ACCT).sort((a, b) => (!!a.posted - !!b.posted) || (a.order || 0) - (b.order || 0));
  const n = sendPosts(ps.map(p => p.id));
  w(A.store.set('cq_ig/seed', {v: 1, at: Date.now(), added: n}));
  if (n) A.flash(`IG HUB: loaded ${n} ${A.acctName(SEED_ACCT)} videos into the Instagram queue`);
}

/* ---------- time ---------- */
const tz = () => cfg.tz || Intl.DateTimeFormat().resolvedOptions().timeZone || 'America/New_York';
const pad = n => String(n).padStart(2, '0');
function fmtTime(t) { const [h, m] = String(t || '18:00').split(':').map(Number); return `${(h % 12) || 12}:${pad(m || 0)} ${h < 12 ? 'AM' : 'PM'}`; }
function ago(ts) { if (!ts) return 'never'; const s = (Date.now() - ts) / 1000; if (s < 90) return 'just now'; if (s < 3600) return Math.round(s / 60) + ' min ago'; if (s < 86400) return Math.round(s / 3600) + 'h ago'; return Math.round(s / 86400) + 'd ago'; }
const isToday = ts => ts && W().ymd(new Date(ts)) === W().today();
function nextPost() {
  if (!connected()) return null;
  if (cfg.paused) return {label: 'PAUSED', long: 'Auto-posting is paused'};
  const [h, m] = String(cfg.time || '18:00').split(':').map(Number), now = new Date(), at = new Date(); at.setHours(h, m || 0, 0, 0);
  const done = posted().some(x => isToday(x.postedAt));
  if (cfg.postNow && cfg.postNow > (cfg.postNowDone || 0)) return {label: 'NEXT RUN', long: 'Going out on the next run (within the hour)'};
  if (!done && now < at) { const mins = Math.round((at - now) / 60000); return {label: 'TODAY ' + fmtTime(cfg.time), long: `Today around ${fmtTime(cfg.time)}`, inMin: mins}; }
  if (!done) return {label: 'NEXT RUN', long: 'Due now. Goes out on the next hourly run'};
  return {label: 'TMRW ' + fmtTime(cfg.time), long: `Tomorrow around ${fmtTime(cfg.time)}`};
}
const inLabel = m => m == null ? '' : m < 60 ? `IN ${m}M` : `IN ${Math.floor(m / 60)}H ${m % 60}M`;

/* ---------- numbers ---------- */
const fmt = n => n == null || isNaN(n) ? '—' : n >= 1e6 ? (n / 1e6).toFixed(1).replace(/\.0$/, '') + 'M' : n >= 1e4 ? Math.round(n / 1e3) + 'K' : n >= 1e3 ? (n / 1e3).toFixed(1).replace(/\.0$/, '') + 'K' : String(Math.round(n));
const pct = x => x == null || isNaN(x) ? '—' : (x * 100 < 10 ? (x * 100).toFixed(1) : Math.round(x * 100)) + '%';
const secs = ms => ms == null ? '—' : (ms / 1000).toFixed(1) + 's';
const avg = a => { const v = a.filter(x => x != null && !isNaN(x)); return v.length ? v.reduce((s, x) => s + x, 0) / v.length : null; };
const median = a => { const v = a.filter(x => x != null).sort((x, y) => x - y); return v.length ? v[Math.floor(v.length / 2)] : null; };
const tagCount = s => (String(s || '').match(/#[\w\u00c0-\uffff]+/g) || []).length;
const capText = s => String(s || '').replace(/#[\w\u00c0-\uffff]+/g, '').trim();

// Reels with insights, joined with the queue item that posted them (for account, length and so on).
function reels() {
  const byMedia = new Map([...items.values()].filter(x => x.mediaId).map(x => [x.mediaId, x]));
  return (stats.media || []).map(r => ({...r, it: byMedia.get(r.id) || null})).sort((a, b) => (a.ts || 0) - (b.ts || 0));
}
const withViews = () => reels().filter(r => r.m && r.m.views != null && Date.now() - (r.ts || 0) > 20 * 3600e3);
function followerDelta(days) {
  const h = stats.hist || {}, keys = Object.keys(h).sort(); if (keys.length < 2) return null;
  const cut = W().ymd(new Date(Date.now() - days * 86400e3)); const base = keys.find(k => k >= cut) || keys[0];
  return h[keys[keys.length - 1]] - h[base];
}

/* ---------- what went wrong ---------- */
function problems() {
  const out = [], q = queue();
  if (!connected()) { out.push({lvl: 'warn', t: 'Instagram isn\'t connected yet', b: 'Nothing can post until the setup is done.', act: 'ig-setup', btn: 'Open setup'}); return out; }
  const jobAge = job.at ? Date.now() - job.at : null;
  if (!job.at) out.push({lvl: 'warn', t: 'The auto-poster hasn\'t checked in yet', b: 'It runs on GitHub every hour. If it\'s been more than an hour since you finished setup, the FIREBASE_SERVICE_ACCOUNT secret is probably missing.', fix: 'Do step 4 of setup, then press "Run workflow" on GitHub to test it.', link: LINKS.actions, btn: 'Open GitHub Actions'});
  else if (jobAge > 3 * 3600e3) out.push({lvl: 'err', t: 'The auto-poster stopped checking in', b: `Last heard from it ${ago(job.at)}. GitHub may have paused the schedule or the run is failing.`, fix: 'Open GitHub Actions, check the latest "IG autopost" run, and press "Enable workflow" if you see it.', link: LINKS.actions, btn: 'Open GitHub Actions'});
  if (job.at && job.ok === false) out.push({lvl: 'err', t: job.msg || 'The last run failed', b: job.fix || '', link: job.run, btn: job.run ? 'See the run' : ''});
  if (cfg.tokenExp && cfg.tokenExp - Date.now() < 7 * 86400e3) out.push({lvl: cfg.tokenExp < Date.now() ? 'err' : 'warn', t: cfg.tokenExp < Date.now() ? 'The Instagram token expired' : `The Instagram token expires in ${Math.ceil((cfg.tokenExp - Date.now()) / 86400e3)} day${Math.ceil((cfg.tokenExp - Date.now()) / 86400e3) === 1 ? '' : 's'}`, b: 'The job normally refreshes it by itself. If it can\'t, paste a new one.', act: 'ig-conn', btn: 'Update token'});
  failed().forEach(it => out.push({lvl: 'err', t: `Couldn't post "${it.title || capText(it.caption).slice(0, 30) || 'a video'}"`, b: (it.err && it.err.msg) || (it.status === 'posting' ? 'It\'s been posting for a while.' : 'Unknown problem.'), fix: it.err && it.err.fix, item: it.id}));
  [...items.values()].filter(x => x.warn && x.status !== 'posted' && x.status !== 'skipped').forEach(it => out.push({lvl: 'warn', t: `"${it.title || 'A video'}" doesn't fit Reels perfectly`, b: it.warn, item: it.id}));
  q.filter(x => !W().driveId(x.drive)).forEach(it => out.push({lvl: 'err', t: `"${it.title || 'A video'}" has no Drive link`, b: 'The job will skip it until it has one.', item: it.id}));
  q.slice(0, 7).filter(x => W().driveId(x.drive) && !capText(x.caption)).forEach(it => out.push({lvl: 'warn', t: `"${it.title || 'A video'}" has no caption`, b: 'It\'ll post with only hashtags. A line of text gets more comments.', item: it.id}));
  if (!q.length) out.push({lvl: 'err', t: 'The IG queue is empty', b: 'Nothing will post until you send more videos over.', act: 'ig-pick', btn: 'Add videos'});
  else if (q.length < 5) out.push({lvl: 'warn', t: `Only ${q.length} video${q.length > 1 ? 's' : ''} left in the IG queue`, b: `That's about ${q.length} more day${q.length > 1 ? 's' : ''} of posting.`, act: 'ig-pick', btn: 'Add videos'});
  if (cfg.paused) out.push({lvl: 'warn', t: 'Auto-posting is paused', b: 'Turn it back on in ⋯ when you\'re ready.', act: 'ig-pause', btn: 'Resume'});
  const last = posted()[0];
  if (!cfg.paused && last && Date.now() - last.postedAt > 2.5 * 86400e3 && q.length) out.push({lvl: 'warn', t: `Nothing has posted in ${Math.floor((Date.now() - last.postedAt) / 86400e3)} days`, b: 'Posting every day keeps a new account growing. Check the job log below.'});
  return out;
}

/* ---------- what to change ---------- */
function tips() {
  const R = withViews(), out = [];
  const A = W();
  if (R.length < 3) {
    out.push({k: 'START', t: 'Give it two weeks', b: `Stats tips kick in after 3 Reels have been up a day (${R.length} so far). New accounts swing a lot at first, so judge patterns over 10+ posts.`});
    out.push({k: 'HOOK', t: 'Open with the best part', b: 'Most people decide in the first 2 seconds. Start on the drop, the chop or the hardest line, not the setup.'});
    out.push({k: 'TAGS', t: '3 to 5 hashtags is plenty', b: 'Instagram reads your caption more than your hashtags now. Pick a few specific ones (#mpkmini, #sampling) over broad ones.'});
    out.push({k: 'ASK', t: 'Ask for something', b: '"Drop a song for me to sample" gives people a reason to comment, and comments push a Reel to more people.'});
    return out;
  }
  const views = R.map(r => r.m.views), av = avg(views);
  // Best one
  const best = R.reduce((a, b) => (b.m.views || 0) > (a.m.views || 0) ? b : a);
  if (best.m.views > av * 1.3) out.push({k: 'WINNER', t: 'Make more like your best one', b: `"${capText(best.cap).slice(0, 60) || 'Your top Reel'}" got ${fmt(best.m.views)} views, ${(best.m.views / av).toFixed(1)}× your average. Try a part 2 or the same format with a new song.`, reel: best.id});
  // Hook: watch time vs length, and skip rate
  const ret = R.map(r => r.it && r.it.probe && r.it.probe.dur && r.m.avgWatch ? Math.min(1, r.m.avgWatch / 1000 / r.it.probe.dur) : null);
  const ar = avg(ret), skip = avg(R.map(r => r.m.skip != null ? (r.m.skip > 1 ? r.m.skip / 100 : r.m.skip) : null));
  if (skip != null && skip > 0.5) out.push({k: 'HOOK', t: 'People are swiping away early', b: `About ${pct(skip)} skip in the first few seconds. Start on the most interesting moment and put text on screen right away.`});
  else if (ar != null && ar < 0.4) out.push({k: 'HOOK', t: 'Viewers leave before the end', b: `On average people watch ${pct(ar)} of each video. Shorter cuts (under 20s) or a stronger first 2 seconds should help.`});
  else if (ar != null && ar > 0.75) out.push({k: 'LENGTH', t: 'People watch all the way through', b: `Average watch is ${pct(ar)} of the video. You can afford slightly longer cuts, or end on a loop so it replays.`});
  // Which kind of video
  const groups = {};
  R.forEach(r => { if (r.it && r.it.src) (groups[r.it.src.acct] = groups[r.it.src.acct] || []).push(r.m.views); });
  const gk = Object.keys(groups).filter(k => groups[k].length >= 2);
  if (gk.length >= 2) {
    const s = gk.map(k => ({k, a: avg(groups[k])})).sort((x, y) => y.a - x.a);
    if (s[0].a > s[s.length - 1].a * 1.25) out.push({k: 'MIX', t: `${A.acctName(+s[0].k)} videos do better here`, b: `${s.map(x => `${A.acctName(+x.k)} ${fmt(x.a)}`).join(' vs ')} average views. Send a few more of those over.`});
  }
  // Caption length
  const lens = R.map(r => capText(r.cap).length), mid = median(lens);
  if (mid != null) {
    const shortV = avg(R.filter((r, i) => lens[i] <= mid).map(r => r.m.views)), longV = avg(R.filter((r, i) => lens[i] > mid).map(r => r.m.views));
    if (shortV && longV && Math.max(shortV, longV) > 1.3 * Math.min(shortV, longV)) out.push({k: 'CAPTION', t: shortV > longV ? 'Shorter captions are winning' : 'Longer captions are winning', b: `Captions ${shortV > longV ? 'up to' : 'over'} ${mid} characters average ${fmt(Math.max(shortV, longV))} views vs ${fmt(Math.min(shortV, longV))}.`});
  }
  // Hashtags
  const tc = avg(R.map(r => tagCount(r.cap)));
  if (tc != null && tc > 6) out.push({k: 'TAGS', t: 'Trim the hashtags', b: `You're using about ${Math.round(tc)} per post. 3 to 5 specific ones look less spammy and work as well.`});
  // Asking for comments
  const ask = r => /comment|drop|tell me|which|what should/i.test(r.cap || '');
  const askC = avg(R.filter(ask).map(r => r.m.comments)), noC = avg(R.filter(r => !ask(r)).map(r => r.m.comments));
  if (R.filter(ask).length >= 2 && askC != null && noC != null) {
    if (askC > noC * 1.3) out.push({k: 'ASK', t: 'Asking for comments works', b: `Posts that ask ("drop a song…") get ${fmt(askC)} comments on average vs ${fmt(noC)}. Add an ask to more captions.`});
    else out.push({k: 'ASK', t: 'Your asks aren\'t landing yet', b: `Posts that ask for comments average ${fmt(askC)} vs ${fmt(noC)}. Try a more specific ask, like "name a 70s song".`});
  } else if (R.filter(ask).length < 2) out.push({k: 'ASK', t: 'Ask for something', b: 'Almost none of your posts ask viewers to do anything. "Comment a song for me to flip" turns viewers into a series.'});
  // Shares and saves
  const sr = avg(R.map(r => r.m.reach ? ((r.m.shares || 0) + (r.m.saved || 0)) / r.m.reach : null));
  const topShare = R.reduce((a, b) => ((b.m.shares || 0) > (a.m.shares || 0) ? b : a));
  if (topShare.m.shares >= 3) out.push({k: 'SHARE', t: 'This one got shared', b: `"${capText(topShare.cap).slice(0, 50)}" got ${fmt(topShare.m.shares)} shares. Shares bring in the most new followers, so that style is worth repeating.`, reel: topShare.id});
  else if (sr != null && sr < 0.01 && R.length >= 5) out.push({k: 'SHARE', t: 'Hardly anyone is sharing yet', b: `${pct(sr)} of people who saw a Reel shared or saved it. Videos people want to send a friend (a sample they'd recognise, a funny moment) travel further.`});
  // Day of week
  if (R.length >= 8) {
    const D = {}; R.forEach(r => { const d = new Date(r.ts).getDay(); (D[d] = D[d] || []).push(r.m.views); });
    const days = Object.keys(D).filter(k => D[k].length >= 2).map(k => ({k: +k, a: avg(D[k])})).sort((x, y) => y.a - x.a);
    const nm = ['Sundays', 'Mondays', 'Tuesdays', 'Wednesdays', 'Thursdays', 'Fridays', 'Saturdays'];
    if (days.length >= 3 && days[0].a > days[days.length - 1].a * 1.4) out.push({k: 'TIMING', t: `${nm[days[0].k]} do best`, b: `${nm[days[0].k]} average ${fmt(days[0].a)} views, ${nm[days[days.length - 1].k]} ${fmt(days[days.length - 1].a)}. Save your strongest videos for ${nm[days[0].k]}.`});
  }
  // Followers
  const d7 = followerDelta(7);
  if (d7 != null && d7 < 0) out.push({k: 'FOLLOWS', t: 'Lost followers this week', b: `${d7} in the last 7 days. Check whether something off-brand went out, or the posts got repetitive.`});
  else if (d7 != null && d7 > 0 && R.length >= 5) out.push({k: 'FOLLOWS', t: `+${d7} followers this week`, b: `About ${(d7 / Math.min(7, R.length)).toFixed(1)} per post. Keep the daily rhythm going.`});
  const trials = R.filter(r => r.it && r.it.trial).length;
  if (trials) out.push({k: 'TRIALS', t: `${trials} of these were Trial Reels`, b: 'Trials only reach non-followers at first, so their likes and comments come from strangers. A trial with good views and shares is a sign to post more like it to everyone.'});
  if (!out.length) out.push({k: 'STEADY', t: 'Nothing stands out yet', b: 'Your Reels are performing about the same. Try something different this week (a new format, a different time) so there\'s something to compare.'});
  return out;
}

/* ---------- pieces ---------- */
// A screen on the IG monitor: the video's poster with a camcorder overlay, or the sunset "no signal" card.
function igScreen(it, o = {}) {
  const A = W(), id = it && A.driveId(it.drive);
  const st = o.state === 'posted' ? '<span class="osd tr ok">POSTED ✓</span>' : o.state === 'failed' ? '<span class="osd tr rec">● FAILED</span>' : o.state === 'empty' ? '<span class="osd tr">NO SIGNAL</span>' : '<span class="osd tr rec">● NEXT</span>';
  const osd = o.osd === false ? '' : `<span class="osd tl">IG ${e_(handle())}</span>${st}<span class="osd bl" data-clock>${A.clock()}</span>${o.br ? `<span class="osd br">${e_(o.br)}</span>` : ''}`;
  return `<div class="scr${id ? '' : ' green'}${o.state === 'posted' ? ' off' : ''}" ${o.play && id ? `data-act="ig-play" data-id="${it.id}" role="button" aria-label="Play video"` : ''}>${id ? `<img alt="" loading="lazy" src="${A.posterUrl(id)}" data-thumb="${id}">` : ''}${osd}<i class="lines"></i><i class="glare"></i></div>`;
}
const monitor = inner => `<div class="tv tv-ig"><div class="bezel">${inner}</div><div class="side"><i class="stripe"></i><i class="knob"></i><i class="knob sm"></i><i class="grille"></i></div></div>`;
const lamp = (lvl, lbl, val) => `<div class="lamp-cell"><i class="lamp ${lvl}"></i><b>${lbl}</b><span>${val}</span></div>`;

function tabs(el) {
  const n = problems().filter(p => p.lvl === 'err').length;
  const T = [['air', 'LIVE', 'On air'], ['queue', 'QUEUE', 'Up next'], ['stats', 'STATS', 'Analytics'], ['notes', 'NOTES', 'Fix + tips']];
  el.innerHTML = T.map(([v, ch, l]) => `<button data-go="ig:${v}" class="${view === v ? 'on' : ''}"><span class="ch">${ch}${v === 'notes' && n ? `<i class="badge">${n}</i>` : ''}</span><span class="lbl">${l}</span></button>`).join('');
}
function go(v) { view = v; try { localStorage.setItem('ig-view', v); } catch (e) {} W().render(); window.scrollTo(0, 0); }

function render(m, tabsEl) {
  tabs(tabsEl); tabsEl.hidden = false;
  if (!W().loaded) { m.innerHTML = '<p class="empty">TUNING IN…</p>'; return; }
  ({air: vAir, queue: vQueue, stats: vStats, notes: vNotes}[view] || vAir)(m);
}

/* ---------- LIVE ---------- */
function vAir(m) {
  const q = queue(), np = nextPost(), P = problems(), last = posted()[0];
  let h = `<div class="ig-head"><div class="grow"><div class="chno">IG HUB</div><h1>${connected() ? e_(handle()) : 'Instagram'}</h1></div>${stats.pic ? `<img class="ig-pic" alt="" src="${e_(stats.pic)}">` : ''}</div>`;
  if (!connected()) {
    h += `<div class="air-tv">${monitor(igScreen(q[0], {state: q[0] ? '' : 'empty', br: q.length + ' QUEUED'}))}</div>`;
    h += `<div class="standby"><b>PLEASE STAND BY</b><p>Instagram isn't connected yet. It's a one-time setup of about 15 minutes, and then your Reels post themselves every day.</p><button class="btn hot wide" data-act="ig-setup">Start setup</button></div>`;
    h += `<p class="hint">${q.length} video${q.length === 1 ? '' : 's'} already lined up</p>`;
    m.innerHTML = h; return;
  }
  const it = q[0];
  h += `<div class="air-tv">${monitor(igScreen(it, {state: it ? '' : 'empty', play: true, br: np && np.inMin != null ? inLabel(np.inMin) : np ? np.label : ''}))}</div>`;
  h += `<div class="vcr ig"><span class="led">${np ? e_(np.label) : '—'}</span><span class="slot"></span><span class="led">${q.length} QUEUED</span></div>`;
  if (it) h += `<p class="osdline center">NEXT UP: ${e_(it.title || capText(it.caption).slice(0, 40) || 'Untitled')}</p>`;
  const jobLvl = !job.at ? 'warn' : Date.now() - job.at > 3 * 3600e3 || job.ok === false ? 'bad' : 'ok';
  const tokLvl = cfg.tokenExp && cfg.tokenExp - Date.now() < 7 * 86400e3 ? 'bad' : 'ok';
  h += `<div class="lamps">${lamp('ok', 'LINKED', e_(handle()))}${lamp(jobLvl, 'AUTO', job.at ? ago(job.at) : 'not yet')}${lamp(tokLvl, 'TOKEN', cfg.tokenExp ? Math.max(0, Math.ceil((cfg.tokenExp - Date.now()) / 86400e3)) + 'd left' : 'ok')}${lamp(q.length >= 5 ? 'ok' : q.length ? 'warn' : 'bad', 'QUEUE', q.length + ' left')}</div>`;
  const R = withViews(), d7 = followerDelta(7);
  h += `<div class="counts"><div><b>${fmt(stats.followers)}</b><span>followers</span></div><div><b>${d7 == null ? '—' : (d7 >= 0 ? '+' : '') + fmt(d7)}</b><span>this week</span></div><div><b>${fmt(avg(R.slice(-10).map(r => r.m.views)))}</b><span>avg views</span></div></div>`;
  const errs = P.filter(p => p.lvl === 'err');
  if (errs.length) h += `<button class="standby bad" data-go="ig:notes"><b>⚠ ${errs.length} THING${errs.length > 1 ? 'S' : ''} WENT WRONG</b><p>${e_(errs[0].t)}${errs.length > 1 ? ` and ${errs.length - 1} more` : ''}. Tap to see the fix.</p></button>`;
  else if (P.length) h += `<button class="standby" data-go="ig:notes"><b>${P.length} HEADS-UP${P.length > 1 ? 'S' : ''}</b><p>${e_(P[0].t)}. Tap for details.</p></button>`;
  h += `<div class="row" style="margin-top:12px"><button class="btn sm hot grow" data-act="ig-post-now" ${!it || (np && np.label === 'NEXT RUN') ? 'disabled' : ''}>Post next one now</button><button class="btn sm plain grow" data-act="ig-pause">${cfg.paused ? 'Resume auto-post' : 'Pause'}</button></div>`;
  const recent = posted().slice(0, 3);
  if (recent.length) {
    const byId = new Map((stats.media || []).map(r => [r.id, r]));
    h += `<h2>Last on air</h2><div class="devices arch">${recent.map((x, i) => { const r = byId.get(x.mediaId); return `<div class="cell"><button class="devbtn" data-act="${r ? 'ig-reel' : 'ig-edit'}" data-id="${r ? r.id : x.id}" aria-label="${e_(x.title)}">${W().device({drive: x.drive}, i, 0)}</button><div class="cap">${e_(x.title || capText(x.caption).slice(0, 40))}<br><span class="muted">${x.trial ? 'Trial · ' : ''}${W().shortDate(x.postedAt)}${r && r.m && r.m.views != null ? ' · ' + fmt(r.m.views) + ' views' : ''}</span></div></div>`; }).join('')}</div>`;
  }
  if (last && last.permalink) h += `<p class="hint small"><a class="link" href="${e_(last.permalink)}" target="_blank" rel="noopener">Open the latest Reel on Instagram ↗</a></p>`;
  m.innerHTML = h;
}

/* ---------- QUEUE ---------- */
function vQueue(m) {
  const q = queue(), F = failed(), P = posted();
  let h = `<div class="row acct-head"><div class="grow"><div class="chno">IG QUEUE</div><h1>Up next</h1></div></div>
  <div class="counts"><div><b>${items.size - [...items.values()].filter(x => x.status === 'skipped').length}</b><span>in IG HUB</span></div><div><b>${q.length}</b><span>left to post</span></div><div><b>${P.length}</b><span>posted</span></div></div>
  <div class="row"><button class="btn sm hot" data-act="ig-pick">+ From TikTok</button><button class="btn sm plain" data-act="ig-new">+ New video</button></div>`;
  if (F.length) h += `<h2 class="bad-h">Needs a look</h2>${F.map(it => `<div class="failcard"><div class="grow"><b>${e_(it.title || capText(it.caption).slice(0, 40) || 'Untitled')}</b><p class="small">${e_(it.err ? it.err.msg : 'Stuck while posting')}</p>${it.err && it.err.fix ? `<p class="small fix">→ ${e_(it.err.fix)}</p>` : ''}</div><div class="col"><button class="btn sm hot" data-act="ig-retry" data-id="${it.id}">Try again</button><button class="btn sm plain" data-act="ig-skip" data-id="${it.id}">Skip</button></div></div>`).join('')}`;
  if (q.length) {
    h += `<div class="acct-tv">${monitor(igScreen(q[0], {play: true, br: '1/' + q.length}))}</div>` + igCard(q[0]);
    if (q.length > 1) h += `<h2>After that</h2><div class="devices">${q.slice(1).map((it, i) => qCell(it, i + 1, q.length)).join('')}</div>`;
  } else h += `<div class="acct-tv">${monitor(igScreen(null, {state: 'empty'}))}</div><p class="hint">No signal. Send videos over from the TikTok side.</p>`;
  if (P.length) h += `<p class="hint small"><button class="link" data-act="ig-archive">${P.length} posted to Instagram</button></p>`;
  m.innerHTML = h;
}
function srcTag(it) { return it.src ? `<span class="src a${it.src.acct}">${e_(W().acctName(it.src.acct))}</span>` : '<span class="src">IG only</span>'; }
function igCard(it) {
  const A = W(), id = A.driveId(it.drive);
  return `<div class="proj ig">
  <div class="head"><div class="grow"><b>NEXT ON IG</b><div class="small">${e_(it.title || 'Untitled')} · ${srcTag(it)}</div></div><button class="icon" data-act="ig-edit" data-id="${it.id}" aria-label="Edit">✎</button></div>
  ${it.warn ? `<p class="small warnline">⚠ ${e_(it.warn)}</p>` : ''}
  ${id ? `<div class="vbtns"><a class="btn sm plain" href="${A.viewUrl(id)}" target="_blank" rel="noopener">Open in Drive</a><button class="btn sm plain" data-act="ig-edit" data-id="${it.id}">Edit caption</button></div>` : `<p class="warn small">No Drive link yet</p>`}
  <div class="field${it.caption ? '' : ' missing'}"><div class="lab">CAPTION</div>${it.caption ? e_(it.caption) : 'No caption yet'}</div>
  <div class="field tags${it.tags ? '' : ' missing'}"><div class="lab">HASHTAGS <span>${tagCount(it.tags)}</span></div>${it.tags ? e_(it.tags) : 'No hashtags'}</div>
  <button class="btn wide hot" data-act="ig-manual" data-id="${it.id}" style="margin:4px 0 10px">Post to Instagram</button>
  <p class="small" style="margin:0">${cfg.trial !== false ? '<b>Trial Reel</b> · ' : ''}Auto-post: ${e_((nextPost() || {long: 'starts once Instagram is connected'}).long)}.</p>
  </div>`;
}
function qCell(it, i, n) {
  const issues = [!W().driveId(it.drive) && 'no video', !capText(it.caption) && 'no caption', it.warn && 'check format'].filter(Boolean);
  return `<div class="cell"><button class="devbtn" data-act="ig-edit" data-id="${it.id}" aria-label="Edit ${e_(it.title)}">${W().device({drive: it.drive}, i - 1, 0)}</button>
  <div class="cap"><span class="n">#${i + 1}</span> ${e_(it.title || capText(it.caption).slice(0, 30) || 'Untitled')}<br>${srcTag(it)}${issues.length ? `<br><span class="warn">${issues.join(', ')}</span>` : ''}</div>
  <div class="mv"><button data-act="ig-up" data-id="${it.id}" aria-label="Move earlier">◀</button><button data-act="ig-next" data-id="${it.id}" aria-label="Post this one next" title="Post next">⤒</button><button data-act="ig-down" data-id="${it.id}" ${i === n - 1 ? 'disabled' : ''} aria-label="Move later">▶</button></div></div>`;
}
function move(id, dir) {
  const q = queue(), i = q.findIndex(x => x.id === id), j = i + dir; if (i < 0 || j < 0 || j >= q.length) return;
  const a = q[i], b = q[j], oa = a.order || 0, ob = b.order || 0;
  patchItem(b.id, {order: oa}); patchItem(a.id, {order: ob === oa ? ob + dir : ob});
}

/* ---------- STATS ---------- */
function vStats(m) {
  const R = withViews(), all = reels();
  let h = `<div class="row acct-head"><div class="grow"><div class="chno">IG ANALYTICS</div><h1>${e_(handle())}</h1>${stats.at ? `<div class="small muted">Updated ${ago(stats.at)}</div>` : ''}</div>${connected() ? '<button class="btn sm plain" data-act="ig-stats-now">Refresh</button>' : ''}</div>`;
  if (!connected() || !stats.at) { h += `<div class="standby"><b>NO DATA YET</b><p>${connected() ? 'Stats arrive after the auto-poster\'s first run (it checks every hour).' : 'Connect Instagram first and stats show up here: views, watch time, shares, follower growth.'}</p>${connected() ? '' : '<button class="btn hot wide" data-act="ig-setup">Start setup</button>'}</div>`; m.innerHTML = h; return; }
  const last10 = R.slice(-10), d7 = followerDelta(7), d30 = followerDelta(30);
  const eng = avg(last10.map(r => r.m.reach ? (r.m.ti != null ? r.m.ti : (r.m.likes || 0) + (r.m.comments || 0) + (r.m.shares || 0) + (r.m.saved || 0)) / r.m.reach : null));
  h += `<div class="kpis">
   ${kpi(fmt(stats.followers), 'followers', d7 == null ? '' : `${d7 >= 0 ? '+' : ''}${d7} this week`)}
   ${kpi(fmt(avg(last10.map(r => r.m.views))), 'avg views', 'last 10 Reels')}
   ${kpi(secs(avg(last10.map(r => r.m.avgWatch))), 'avg watch', 'per view')}
   ${kpi(pct(eng), 'engagement', 'interactions ÷ reach')}
   ${kpi(fmt(avg(last10.map(r => r.m.shares))), 'shares', 'per Reel')}
   ${kpi(String(all.length), 'reels', d30 == null ? '' : `${d30 >= 0 ? '+' : ''}${d30} followers / 30d`)}
  </div>`;
  h += `<h2>Followers</h2>${followerChart()}`;
  h += `<h2>Views per Reel</h2>${R.length ? viewsChart(R.slice(-20)) : '<p class="small muted">Shows up once Reels have been live a day.</p>'}`;
  if (R.length) {
    const top = [...R].sort((a, b) => (b.m.views || 0) - (a.m.views || 0));
    h += `<h2>Leaderboard</h2><div class="board">${top.slice(0, 10).map((r, i) => `<button class="brow" data-act="ig-reel" data-id="${e_(r.id)}"><span class="rk">${i + 1}</span>${r.thumb ? `<img alt="" src="${e_(r.thumb)}" loading="lazy">` : '<i class="nothumb"></i>'}<span class="grow"><b>${e_(capText(r.cap).slice(0, 48) || 'Reel')}</b><span class="s">${W().shortDate(r.ts)} · ${fmt(r.m.likes)} likes · ${fmt(r.m.comments)} comments · ${fmt(r.m.shares)} shares</span></span><span class="v">${fmt(r.m.views)}<small>views</small></span></button>`).join('')}</div>`;
    const groups = {};
    R.forEach(r => { const k = r.it && r.it.src ? W().acctName(r.it.src.acct) : 'Posted another way'; (groups[k] = groups[k] || []).push(r); });
    if (Object.keys(groups).length > 1) h += `<h2>By kind of video</h2><div class="board">${Object.entries(groups).map(([k, g]) => `<div class="brow static"><span class="grow"><b>${e_(k)}</b><span class="s">${g.length} Reel${g.length > 1 ? 's' : ''}</span></span><span class="v">${fmt(avg(g.map(r => r.m.views)))}<small>avg views</small></span></div>`).join('')}</div>`;
  }
  h += `<p class="small muted" style="margin-top:16px">Instagram can take up to 48 hours to settle a Reel's numbers. "Views" counts every time it starts playing.</p>`;
  m.innerHTML = h;
}
const kpi = (v, l, s) => `<div class="kpi"><b>${v}</b><span>${l}</span>${s ? `<small>${e_(s)}</small>` : ''}</div>`;

// Charts: one series each, so one colour and no legend. Tap a point or bar to read its value.
function followerChart() {
  const h = stats.hist || {}, k = Object.keys(h).sort();
  if (k.length < 2) return `<p class="small muted">${k.length ? `${fmt(h[k[0]])} followers on ${k[0]}. ` : ''}The line starts once there are two days of data.</p>`;
  const W_ = 600, H = 150, pl = 6, pr = 6, pt = 14, pb = 22, v = k.map(x => h[x]);
  let lo = Math.min(...v), hi = Math.max(...v); if (hi === lo) { hi += 1; lo = Math.max(0, lo - 1); }
  const X = i => pl + (W_ - pl - pr) * (k.length === 1 ? 0.5 : i / (k.length - 1)), Y = x => pt + (H - pt - pb) * (1 - (x - lo) / (hi - lo));
  const d = v.map((x, i) => (i ? 'L' : 'M') + X(i).toFixed(1) + ' ' + Y(x).toFixed(1)).join(' ');
  const lab = s => new Date(s + 'T12:00').toLocaleDateString(undefined, {month: 'short', day: 'numeric'});
  return `<div class="chart"><div class="readout" aria-live="polite">${fmt(v[v.length - 1])} followers · ${lab(k[k.length - 1])}</div><svg viewBox="0 0 ${W_} ${H}" role="img" aria-label="Followers over time, from ${v[0]} to ${v[v.length - 1]}">
   <line x1="0" x2="${W_}" y1="${Y(hi)}" y2="${Y(hi)}" class="grid"/><line x1="0" x2="${W_}" y1="${Y(lo)}" y2="${Y(lo)}" class="grid"/>
   <text x="${W_ - 2}" y="${Y(hi) - 3}" class="ax" text-anchor="end">${fmt(hi)}</text><text x="${W_ - 2}" y="${Y(lo) - 3}" class="ax" text-anchor="end">${fmt(lo)}</text>
   <path d="${d}" class="ln"/><circle cx="${X(v.length - 1)}" cy="${Y(v[v.length - 1])}" r="4.5" class="dot"/>
   ${v.map((x, i) => `<rect x="${X(i) - (W_ / k.length) / 2}" y="0" width="${W_ / k.length}" height="${H}" class="hit" data-act="ig-tip" data-tip="${fmt(x)} followers · ${lab(k[i])}"><title>${fmt(x)} followers · ${lab(k[i])}</title></rect>`).join('')}
   <text x="${pl}" y="${H - 6}" class="ax">${lab(k[0])}</text><text x="${W_ - pr}" y="${H - 6}" class="ax" text-anchor="end">${lab(k[k.length - 1])}</text></svg></div>`;
}
function viewsChart(R) {
  const W_ = 600, H = 170, pt = 14, pb = 22, n = R.length, gap = 2, bw = Math.min(34, (W_ - gap * (n - 1)) / n);
  const hi = Math.max(1, ...R.map(r => r.m.views || 0)), av = avg(R.map(r => r.m.views));
  const Y = x => pt + (H - pt - pb) * (1 - x / hi), x0 = (W_ - (bw * n + gap * (n - 1))) / 2;
  const tip = r => `${fmt(r.m.views)} views · ${W().shortDate(r.ts)} · ${capText(r.cap).slice(0, 34)}`;
  return `<div class="chart"><div class="readout" aria-live="polite">Average ${fmt(av)} views · tap a bar</div><svg viewBox="0 0 ${W_} ${H}" role="img" aria-label="Views for the last ${n} Reels">
   <line x1="0" x2="${W_}" y1="${Y(0)}" y2="${Y(0)}" class="grid"/><line x1="0" x2="${W_}" y1="${Y(av)}" y2="${Y(av)}" class="grid avg"/><text x="${W_ - 2}" y="${Y(av) - 4}" class="ax" text-anchor="end">avg ${fmt(av)}</text>
   ${R.map((r, i) => { const x = x0 + i * (bw + gap), y = Y(r.m.views || 0), hh = Math.max(2, Y(0) - y), rr = Math.min(4, bw / 2, hh);
     return `<g data-act="ig-tip" data-tip="${e_(tip(r))}" data-reel="${e_(r.id)}"><path class="bar" d="M${x} ${Y(0)}V${y + rr}Q${x} ${y} ${x + rr} ${y}H${x + bw - rr}Q${x + bw} ${y} ${x + bw} ${y + rr}V${Y(0)}Z"/><rect class="hit" x="${x - gap / 2}" y="0" width="${bw + gap}" height="${H}"><title>${e_(tip(r))}</title></rect></g>`; }).join('')}
   <text x="${x0}" y="${H - 6}" class="ax">${W().shortDate(R[0].ts)}</text><text x="${x0 + n * (bw + gap) - gap}" y="${H - 6}" class="ax" text-anchor="end">${W().shortDate(R[n - 1].ts)}</text></svg></div>`;
}
function reelSheet(id) {
  const r = reels().find(x => x.id === id); if (!r) return;
  const m = r.m || {}, dur = r.it && r.it.probe && r.it.probe.dur;
  const rows = [['Views', fmt(m.views)], ['Accounts reached', fmt(m.reach)], ['Likes', fmt(m.likes)], ['Comments', fmt(m.comments)], ['Shares', fmt(m.shares)], ['Saves', fmt(m.saved)],
    ['Avg watch time', secs(m.avgWatch) + (dur && m.avgWatch ? ` of ${dur}s (${pct(m.avgWatch / 1000 / dur)})` : '')], ['Total watch time', m.totalWatch != null ? Math.round(m.totalWatch / 60000) + ' min' : '—'],
    ['Skip rate', m.skip != null ? pct(m.skip > 1 ? m.skip / 100 : m.skip) : '—'], ['Engagement', m.reach ? pct((m.ti != null ? m.ti : (m.likes || 0) + (m.comments || 0) + (m.shares || 0) + (m.saved || 0)) / m.reach) : '—']];
  W().openSheet(`<div class="row"><h2 class="grow">Reel</h2><button class="icon" data-act="close">✕</button></div>
  <div class="reel-top">${r.thumb ? `<img alt="" src="${e_(r.thumb)}">` : ''}<div class="grow"><p>${e_(capText(r.cap) || 'No caption')}</p><p class="small muted">${new Date(r.ts).toLocaleString()}${r.it && r.it.src ? ' · from ' + e_(W().acctName(r.it.src.acct)) : ''}</p>${r.link ? `<a class="btn sm plain" href="${e_(r.link)}" target="_blank" rel="noopener">Open on Instagram ↗</a>` : ''}</div></div>
  <table class="mtable">${rows.map(([k, v]) => `<tr><th>${k}</th><td>${v}</td></tr>`).join('')}</table>`);
}

/* ---------- NOTES ---------- */
function vNotes(m) {
  const P = problems(), T = tips();
  let h = `<div class="row acct-head"><div class="grow"><div class="chno">IG NOTES</div><h1>Fix + tips</h1></div></div>`;
  h += `<h2>What went wrong</h2>`;
  h += P.length ? P.map(probCard).join('') : `<div class="allclear"><b>ALL CLEAR</b><p class="small">Nothing's broken. The auto-poster last checked in ${ago(job.at)}.</p></div>`;
  h += `<h2>What to change</h2><div class="receipt"><div class="rhead">IG HUB · ${new Date().toLocaleDateString()}<br>BASED ON ${withViews().length} REEL${withViews().length === 1 ? '' : 'S'}</div>${T.map(t => `<div class="tip"><span class="k">${t.k}</span><b>${e_(t.t)}</b><p>${e_(t.b)}</p>${t.reel ? `<button class="link small" data-act="ig-reel" data-id="${e_(t.reel)}">See that Reel</button>` : ''}</div>`).join('')}<div class="rfoot">*** THANK YOU ***</div></div>`;
  h += `<h2>Job log</h2>${logs.length ? `<div class="log">${logs.slice(0, 15).map(logRow).join('')}</div>` : '<p class="small muted">Empty for now. Every post, failure and token refresh shows up here.</p>'}`;
  if (job.run) h += `<p class="small"><a class="link" href="${e_(job.run)}" target="_blank" rel="noopener">Latest run on GitHub ↗</a></p>`;
  m.innerHTML = h;
}
function probCard(p) {
  return `<div class="prob ${p.lvl}"><i class="lamp ${p.lvl === 'err' ? 'bad' : 'warn'}"></i><div class="grow"><b>${e_(p.t)}</b>${p.b ? `<p class="small">${e_(p.b)}</p>` : ''}${p.fix ? `<p class="small fix">→ ${e_(p.fix)}</p>` : ''}
  <div class="row">${p.item ? `<button class="btn sm plain" data-act="ig-edit" data-id="${p.item}">Open it</button>` : ''}${p.item && items.get(p.item) && items.get(p.item).status === 'failed' ? `<button class="btn sm hot" data-act="ig-retry" data-id="${p.item}">Try again</button><button class="btn sm plain" data-act="ig-skip" data-id="${p.item}">Skip</button>` : ''}${p.act ? `<button class="btn sm hot" data-act="${p.act}">${e_(p.btn)}</button>` : ''}${p.link ? `<a class="btn sm plain" href="${e_(p.link)}" target="_blank" rel="noopener">${e_(p.btn || 'Open')}</a>` : ''}</div></div></div>`;
}
const logRow = l => `<div class="lrow lv-${e_(l.lvl)}"><i class="lamp ${l.lvl === 'ok' ? 'ok' : l.lvl === 'err' ? 'bad' : 'warn'}"></i><div class="grow"><span>${e_(l.msg)}</span>${l.fix && l.lvl !== 'ok' ? `<span class="s">→ ${e_(l.fix)}</span>` : ''}${l.link ? `<a class="s link" href="${e_(l.link)}" target="_blank" rel="noopener">Open on Instagram ↗</a>` : ''}</div><time>${ago(l.at)}</time></div>`;

/* ---------- sheets ---------- */
function sheet(fn) { sheetFn = fn; fn(); }
function sheetRefresh() { if (sheetFn && !document.activeElement.matches('input,textarea,select')) sheetFn(); }
document.addEventListener('click', e => { if (e.target.id === 'sheet' || e.target.closest('[data-act="close"]')) sheetFn = null; }, true);

function editItem(id) {
  sheetFn = null;
  const A = W(), it = id ? items.get(id) : {drive: '', title: '', caption: '', tags: ''}; if (!it) return;
  A.openSheet(`<div class="row"><h2 class="grow" style="margin:0">${id ? 'IG post' : 'New IG post'}</h2><button class="icon" data-act="close">✕</button></div>
  ${id && A.driveId(it.drive) ? `<div class="pv">${igScreen(it, {play: true, state: it.status === 'posted' ? 'posted' : it.status === 'failed' ? 'failed' : ''})}</div>` : ''}
  ${id ? `<p class="small center">${srcTag(it)} · ${e_(statusWord(it))}${it.probe && it.probe.dur ? ` · ${it.probe.dur}s · ${it.probe.w}×${it.probe.h}` : ''}</p>` : ''}
  ${it.err && it.status === 'failed' ? `<div class="prob err"><div class="grow"><b>${e_(it.err.msg)}</b>${it.err.fix ? `<p class="small fix">→ ${e_(it.err.fix)}</p>` : ''}</div></div>` : ''}
  ${id && it.status !== 'posted' ? `<button type="button" class="btn hot wide" data-act="ig-manual" data-id="${id}" style="margin:8px 0">Post to Instagram</button>` : ''}
  ${it.permalink ? `<a class="btn sm plain wide" href="${e_(it.permalink)}" target="_blank" rel="noopener">Open on Instagram ↗</a>` : ''}
  <form id="igf">
  <label class="f">Google Drive video link</label><input type="text" name="drive" value="${e_(it.drive)}" placeholder="https://drive.google.com/file/d/…" autocomplete="off">
  <label class="f">Label (only you see this)</label><input type="text" name="title" value="${e_(it.title)}">
  <label class="f">Instagram caption</label><textarea name="caption" placeholder="What goes under the Reel">${e_(it.caption)}</textarea>
  <label class="f">Hashtags</label><textarea name="tags" style="min-height:60px" placeholder="#beatmaking #sampling #producer">${e_(it.tags)}</textarea>
  <p class="small muted" id="igcnt" style="margin:4px 0 0"></p>
  ${it.src ? '<p class="small muted">Editing here only changes the Instagram version. TikTok keeps its own caption.</p>' : ''}
  <button class="btn wide" style="margin-top:12px">${id ? 'Save' : 'Add to IG queue'}</button>
  ${id ? `<div class="row" style="margin-top:10px;justify-content:space-between">${it.status === 'posted' ? '' : `<button type="button" class="btn sm plain" data-act="ig-next" data-id="${id}">Post this next</button>`}${it.status === 'failed' ? `<button type="button" class="btn sm hot" data-act="ig-retry" data-id="${id}">Try again</button>` : ''}${it.src ? `<button type="button" class="btn sm plain" data-act="ig-tt" data-id="${it.src.id}">TikTok version</button>` : ''}<button type="button" class="btn sm plain" style="color:var(--bad)" data-act="ig-remove" data-id="${id}">Remove from IG</button></div>` : ''}
  </form>`, el => {
    const f = el.querySelector('#igf');
    const cnt = () => { const n = tagCount(f.tags.value), len = (f.caption.value.trim() + '\n\n' + A.normTags(f.tags.value)).trim().length; el.querySelector('#igcnt').innerHTML = `${len} / 2200 characters · ${n} hashtag${n === 1 ? '' : 's'}${n > 30 ? ' <span class="warn">(Instagram allows 30)</span>' : n > 6 ? ' (3 to 5 is the sweet spot)' : ''}`; };
    f.caption.addEventListener('input', cnt); f.tags.addEventListener('input', cnt); cnt();
    f.addEventListener('submit', ev => {
      ev.preventDefault();
      const d = {drive: f.drive.value.trim(), title: f.title.value.trim(), caption: f.caption.value.trim(), tags: A.normTags(f.tags.value)};
      if (id) { const ch = {...d}; if (d.drive !== it.drive) { ch.probe = null; ch.warn = null; } saveItem({...it, ...ch}); A.flash('Saved'); }
      else { saveItem({id: A.uid(), ...d, src: null, status: 'queued', order: nextOrder(), created: Date.now()}); A.flash('Added to the IG queue'); }
      A.closeSheet();
    });
  });
}

function picker() {
  const A = W();
  sheet(() => {
    const sel = new Set([...document.querySelectorAll('#pk input:checked')].map(x => x.value));
    const ps = [...A.posts.values()].filter(p => p.acct === pickAcct).sort((a, b) => (!!a.posted - !!b.posted) || (a.order || 0) - (b.order || 0));
    A.openSheet(`<div class="row"><h2 class="grow" style="margin:0">Send to IG HUB</h2><button class="icon" data-act="close">✕</button></div>
    <p class="small muted">Pick videos from your TikTok queues. They're copied with their caption and hashtags, and TikTok isn't touched.</p>
    <div class="chips">${A.IDX.map(i => `<button class="chip${i === pickAcct ? ' on' : ''}" data-act="ig-pick-acct" data-acct="${i}">${e_(A.acctName(i))}</button>`).join('')}</div>
    <div id="pk" class="pick">${ps.length ? ps.map(p => { const inIg = itemFor(p.id), did = A.driveId(p.drive);
      return `<label class="prow${inIg ? ' in' : ''}">${did ? `<img alt="" loading="lazy" src="${A.posterUrl(did)}" data-thumb="${did}">` : '<i class="nothumb"></i>'}<span class="grow"><b>${e_(A.label(p))}</b><span class="s">${e_((p.caption || '').slice(0, 70))}</span>${p.posted ? '<span class="s">posted on TikTok</span>' : ''}</span>${inIg ? `<span class="small">✓ in IG</span>` : `<input type="checkbox" value="${p.id}" ${sel.has(p.id) ? 'checked' : ''}>`}</label>`; }).join('') : '<p class="empty">No videos in this account</p>'}</div>
    <button class="btn hot wide pick-go" data-act="ig-pick-do" disabled>Send to IG HUB</button>`, el => {
      const go = el.querySelector('.pick-go');
      const upd = () => { const n = el.querySelectorAll('#pk input:checked').length; go.disabled = !n; go.textContent = n ? `Send ${n} to IG HUB` : 'Send to IG HUB'; };
      el.querySelector('#pk').addEventListener('change', upd); upd();
    });
  });
}

const requeueBtns = id => `<span class="rq"><span>BACK TO QUEUE</span><button class="copy" data-act="ig-requeue" data-where="front" data-id="${id}">FRONT</button><button class="copy" data-act="ig-requeue" data-where="back" data-id="${id}">BACK</button></span>`;
function requeue(id, where) {
  const q = queue(), o = q.map(x => x.order || 0);
  patchItem(id, {status: 'queued', postedAt: null, mediaId: null, permalink: null, thumb: null, container: null, trial: null, manual: null, err: null, startedAt: null,
    order: where === 'back' ? (o.length ? Math.max(...o) + 1 : Date.now()) : Math.min(Date.now(), ...o) - 1});
}
function archive() {
  sheetFn = null;
  const P = posted(), byId = new Map((stats.media || []).map(r => [r.id, r])), S = [...items.values()].filter(x => x.status === 'skipped');
  W().openSheet(`<div class="row"><h2 class="grow">Posted to Instagram</h2><button class="icon" data-act="close">✕</button></div>
  ${P.length ? `<div class="board">${P.map(x => { const r = byId.get(x.mediaId); return `<div class="brow"><button class="brow-main" data-act="${r ? 'ig-reel' : 'ig-edit'}" data-id="${r ? e_(r.id) : x.id}">${x.thumb || (r && r.thumb) ? `<img alt="" src="${e_(x.thumb || r.thumb)}" loading="lazy">` : '<i class="nothumb"></i>'}<span class="grow"><b>${e_(x.title || capText(x.caption).slice(0, 40))}</b><span class="s">${W().shortDate(x.postedAt)} · ${srcTag(x)}${x.trial ? ' <span class="src trial">TRIAL</span>' : ''}</span></span><span class="v">${r && r.m ? fmt(r.m.views) : '—'}<small>views</small></span></button>${requeueBtns(x.id)}</div>`; }).join('')}</div>` : '<p class="empty">Nothing posted yet</p>'}
  ${S.length ? `<h2>Skipped</h2><div class="board">${S.map(x => `<div class="brow static"><span class="grow"><b>${e_(x.title || capText(x.caption).slice(0, 40))}</b></span>${requeueBtns(x.id)}</div>`).join('')}</div>` : ''}`);
}

// Posting by hand. Instagram can't take a caption from a link, so: fetch the video into the app, then hand it to
// Instagram through the phone's share sheet (Instagram → Reels) with the caption already on the clipboard.
// Fetching needs the Google Drive API switched on for the Firebase project (Drive's normal links block apps).
const prepared = new Map(); // item id -> {file} or {err} or {pct}
const touch = matchMedia('(pointer:coarse)').matches;
const DRIVE_API = 'https://console.cloud.google.com/apis/library/drive.googleapis.com?project=themap-b9c29';
const KEYS = 'https://console.cloud.google.com/apis/credentials?project=themap-b9c29';
// Fetch a Drive video into a File. onPct gets 0-100. Throws {kind, msg}; prepHelp(err) explains it.
async function fetchDrive(did, name, onPct) {
    const key = (window.FIREBASE_CONFIG || {}).apiKey, own = did.startsWith('cuts/'); // a re-edited video that lives with the app
    const r = await fetch(own ? did : `https://www.googleapis.com/drive/v3/files/${did}?alt=media&key=${key}`);
    if (own && !r.ok) throw new Error('the video didn\'t load (HTTP ' + r.status + ')');
    if (!r.ok) {
      const j = await r.json().catch(() => ({})), msg = (j.error && j.error.message) || 'HTTP ' + r.status;
      throw {kind: /has not been used|is disabled/i.test(msg) ? 'api' : /blocked|API_KEY_SERVICE_BLOCKED|referer/i.test(msg) ? 'key' : r.status === 404 || r.status === 403 ? 'share' : 'other', msg};
    }
    const total = +r.headers.get('content-length') || 0, rd = r.body.getReader(), parts = []; let got = 0, last = 0;
    for (;;) { const {done, value} = await rd.read(); if (done) break; parts.push(value); got += value.length;
      if (total && onPct && Date.now() - last > 250) { last = Date.now(); onPct(Math.round(got / total * 100)); } }
    const type = r.headers.get('content-type') && r.headers.get('content-type').startsWith('video/') ? r.headers.get('content-type') : 'video/mp4';
    return new File(parts, (name || 'video').replace(/[^\w-]+/g, '-').slice(0, 40) + (type.includes('quicktime') ? '.mov' : '.mp4'), {type});
}
async function prepVideo(id) {
  const A = W(), it = items.get(id), did = it && A.driveId(it.drive); if (!did) return;
  prepared.set(id, {pct: 0}); manualSheet(id);
  try {
    const file = await fetchDrive(did, it.title || 'reel', p => { prepared.set(id, {pct: p}); const el = document.getElementById('igpct'); if (el) el.textContent = p + '%'; });
    if (navigator.canShare && !navigator.canShare({files: [file]})) throw {kind: 'noshare', msg: 'This browser can\'t share video files.'};
    prepared.set(id, {file});
  } catch (e) { console.error(e); prepared.set(id, {err: e.kind ? e : {kind: 'other', msg: String(e.message || e)}}); }
  if (!$('sheet').hidden && document.querySelector('[data-igman="' + id + '"]')) manualSheet(id);
}
function prepHelp(err) {
  if (err.kind === 'api') return `The app needs Google's Drive API switched on to grab videos (it's free). Open <a class="link" href="${DRIVE_API}" target="_blank" rel="noopener">Drive API in Google Cloud</a>, check the project is <strong>themap</strong>, press <strong>Enable</strong>, wait a minute, then try again.`;
  if (err.kind === 'key') return `Almost there: your Firebase key just needs permission for Drive. Your Firebase project already is a Google Cloud project, so sign in with the same Google account and open <a class="link" href="${KEYS}" target="_blank" rel="noopener">the themap project's API keys</a>. Under <strong>API Keys</strong> click <strong>Browser key (auto created by Firebase)</strong> → scroll to <strong>API restrictions</strong> → open the <strong>Select APIs</strong> list → tick <strong>Google Drive API</strong> → <strong>OK</strong> → <strong>Save</strong>. Wait about 5 minutes, then try again.`;
  if (err.kind === 'share') return 'Drive wouldn\'t share this file. Make sure the video (or its folder) is shared as "Anyone with the link can view".';
  if (err.kind === 'noshare') return 'This browser can\'t pass videos to other apps. Use Safari on iPhone or Chrome on Android, or download it below.';
  return 'Couldn\'t grab the video: ' + e_(err.msg) + '.';
}
function manualSheet(id) {
  sheetFn = null;
  const A = W(), it = items.get(id); if (!it) return;
  const did = A.driveId(it.drive), text = A.fullText(it), pr = prepared.get(id) || {};
  const who = connected() ? '<b>' + e_(handle()) + '</b>' : 'the new account';
  let share;
  if (!did) share = '<p class="warn small">No Drive link on this one yet.</p>';
  else if (!navigator.share || !touch) share = `<p class="small muted">On your phone this button hands the video straight to Instagram. On a computer, download it and post from instagram.com.</p><div class="row"><a class="btn sm" href="${A.dlUrl(did)}" target="_blank" rel="noopener" data-act="dl" data-did="${did}" data-name="${e_(it.title || 'reel')}">↓ Download</a><button class="btn sm plain" data-act="ig-copy-open" data-id="${id}">Copy caption + open Instagram</button></div>`;
  else if (pr.file) share = `<button class="btn hot wide" data-act="ig-share" data-id="${id}">Copy caption + share to Instagram</button><p class="small muted" style="margin-top:6px">In the share sheet pick <b>Instagram</b> (scroll the app row or tap More) → <b>Reels</b>. Then paste the caption. It's already copied.${cfg.trial !== false ? ' To make it a trial, turn on <b>Trial</b> on the share screen.' : ''}</p>`;
  else if (pr.pct != null) share = `<button class="btn wide" disabled>Getting the video… <span id="igpct">${pr.pct}%</span></button>`;
  else share = `${pr.err ? `<div class="prob err"><div class="grow"><p class="small" style="margin:0">${prepHelp(pr.err)}</p></div></div>` : ''}<button class="btn hot wide" data-act="ig-prep" data-id="${id}">${pr.err ? 'Try again' : 'Get the video ready'}</button><p class="small muted" style="margin-top:6px">Loads it into the app, so the next tap can hand it to Instagram.</p>`;
  A.openSheet(`<div class="row" data-igman="${id}"><h2 class="grow" style="margin:0">Post to Instagram</h2><button class="icon" data-act="close">✕</button></div>
  <p class="small muted">${e_(it.title || 'This video')}. Instagram doesn't let apps fill in the caption, so it gets copied for you to paste.</p>
  <div class="field" style="background:#0d0d10;border-color:#3a3a42;color:var(--text)">${e_(text) || '<i>No caption</i>'}</div>
  <div class="step"><span class="sn">1</span><div class="grow"><b>Send the video to Instagram</b>${share}</div></div>
  <div class="step"><span class="sn">2</span><div class="grow"><b>Check the account, then share</b><p class="small acctcheck">⚠ Instagram opens on whichever account you used last. Before you share, check that ${who} is selected at the top of the post screen (tap the name there to switch).</p></div></div>
  <div class="step"><span class="sn">3</span><div class="grow"><b>Done?</b><p class="small muted">Marking it posted moves it out of the queue and counts as today's post, so the auto-poster won't post again today.</p><button class="btn wide" data-act="ig-mark-posted" data-id="${id}">Mark as posted on Instagram</button></div></div>
  ${did ? `<p class="small muted center" style="margin-top:12px">Other ways: <a class="link" href="${A.dlUrl(did)}" target="_blank" rel="noopener" data-act="dl" data-did="${did}" data-name="${e_(it.title || 'reel')}">save to this phone</a> · <a class="link" href="${A.viewUrl(did)}" target="_blank" rel="noopener">open in Drive</a> · <button class="link" data-act="ig-copy-open" data-id="${id}">copy caption + open Instagram camera</button></p>` : ''}`);
}

/* ---------- setup + settings ---------- */
function setup() {
  sheet(() => {
    const A = W(), has = connected(), jobOk = !!job.at;
    const step = (n, done, title, body) => `<div class="step${done ? ' done' : ''}"><span class="sn">${done ? '✓' : n}</span><div class="grow"><b>${title}</b>${body}</div></div>`;
    A.openSheet(`<div class="row"><h2 class="grow" style="margin:0">Connect Instagram</h2><button class="icon" data-act="close">✕</button></div>
    <p class="small muted">One-time setup, about 15 minutes. Do it on your laptop: the Meta and Firebase pages are easier there.</p>
    ${step(1, has, 'Make the new account a Creator account', `<p class="small">In Instagram: Profile → ☰ → <i>Account type and tools</i> → <i>Switch to professional account</i> → pick <b>Creator</b>. It's free and changes nothing people see, apart from a category label you can hide.</p>`)}
    ${step(2, has, 'Set up the Meta app', `<p class="small">In your app (<a class="link" href="${LINKS.meta}" target="_blank" rel="noopener">My Apps</a>) → <b>Use cases</b> → <b>Customize</b> next to the Instagram use case → <b>Permissions and features</b>. Press <b>Add</b> on <code>instagram_basic</code>, <code>instagram_content_publish</code> and <code>instagram_manage_insights</code> (use the search box if you can't see them).</p>
      <p class="small">The app needs a <b>business portfolio</b>. If you skipped it: <b>App settings → Basic</b> → <i>Business portfolio</i> → connect or create one (free, it's just a container for your accounts).</p>`)}
    ${step(3, has, 'Make a token for your IG account', `<p class="small">This uses a "system user", a robot login inside your business portfolio. Its token never expires, so you only do this once.</p>
      <ol class="small steps">
      <li>Open <a class="link" href="${LINKS.biz}" target="_blank" rel="noopener">Business settings</a> (pick your portfolio if it asks).</li>
      <li><b>Accounts → Instagram accounts → Add</b> → log in to the new IG account.</li>
      <li><b>Accounts → Apps → Add → Connect an app ID</b> → paste your App ID (it's at the top of your app's dashboard).</li>
      <li><b>Users → System users → Add</b> → name it <i>wlc-poster</i>, role <b>Admin</b>.</li>
      <li>On that system user: <b>Assign assets</b> → <b>Instagram accounts</b> → your account → turn on <b>Full control</b> → Assign. Do the same under <b>Apps</b> for your app.</li>
      <li><b>Generate token</b> → pick your app → expiry <b>Never</b> → tick <code>instagram_basic</code>, <code>instagram_content_publish</code>, <code>instagram_manage_insights</code> → Generate → copy it.</li>
      </ol>
      <details class="small planb"><summary><b>Plan B:</b> "Unable to add Instagram account"? Use a Facebook Page instead</summary>
      <ol class="steps">
      <li>Make a Facebook Page for the account at <a class="link" href="https://www.facebook.com/pages/create" target="_blank" rel="noopener">facebook.com/pages/create</a> (any name, it can stay empty).</li>
      <li>Link the IG account to it: on the Page, <b>Settings → Linked accounts → Instagram → Connect</b>, and log in to the new IG account.</li>
      <li>In your app's <b>Permissions and features</b>, also <b>Add</b> <code>pages_show_list</code>, <code>pages_read_engagement</code> and <code>business_management</code>.</li>
      <li>Open the <a class="link" href="https://developers.facebook.com/tools/explorer/" target="_blank" rel="noopener">Graph API Explorer</a> → pick your app → <b>Get User Access Token</b> → add the 3 instagram permissions and the 3 above → <b>Generate Access Token</b> → in the popup, tick your Page and IG account.</li>
      <li>Make it last: copy that token into the <a class="link" href="https://developers.facebook.com/tools/debug/accesstoken/" target="_blank" rel="noopener">Access Token Debugger</a> → <b>Debug</b> → <b>Extend Access Token</b> → copy the new one.</li>
      <li>Back in the Explorer, paste the extended token in the token box, change the request to <code>me/accounts</code> and press <b>Submit</b>. Copy the <code>access_token</code> next to your Page. That Page token doesn't expire. Paste it below.</li>
      </ol></details>
      <p class="small muted">Paste it only here, never in a chat. It's saved to your own Firebase.</p>
      <form id="tokf"><input type="password" name="t" placeholder="Paste the token here" autocomplete="off" value=""><button class="btn sm hot" style="margin-top:8px">${has ? 'Replace token' : 'Save token'}</button><p class="small" id="tokmsg">${has ? `✓ Token saved${cfg.username ? ' for @' + e_(cfg.username) : ''} ${ago(cfg.tokenSetAt)}` : ''}</p></form>`)}
    ${step(4, jobOk, 'Let the auto-poster in', `<p class="small">The job on GitHub needs a key to read your IG queue. In Firebase open <a class="link" href="${LINKS.sa}" target="_blank" rel="noopener">Project settings → Service accounts</a> → <b>Generate new private key</b>. Open the file it downloads, copy everything, then on GitHub add a <a class="link" href="${LINKS.secret}" target="_blank" rel="noopener">new secret</a> named <code>FIREBASE_SERVICE_ACCOUNT</code> and paste it in. Delete the downloaded file afterwards.</p>
      <p class="small">Then open <a class="link" href="${LINKS.actions}" target="_blank" rel="noopener">IG autopost on GitHub Actions</a> → <b>Run workflow</b> to test it. ${jobOk ? `<b>✓ It checked in ${ago(job.at)}.</b>` : 'This step ticks itself once it has run.'}</p>`)}
    ${step(5, has && !!cfg.time, 'Pick a time', `<form id="timef" class="row"><input type="time" name="time" value="${e_(cfg.time || '18:00')}" style="max-width:150px"><button class="btn sm">Save</button></form><p class="small muted">${e_(tz())}. It goes out within the hour after, since GitHub runs the job hourly.</p>`)}`, el => wireForms(el));
  });
}
// Which Instagram account a token reaches. "IG…" tokens are Instagram Login; "EAA…" tokens are Unified/Facebook Login (graph.facebook.com).
async function checkToken(t) {
  const get = async u => { const j = await (await fetch(u + (u.includes('?') ? '&' : '?') + 'access_token=' + encodeURIComponent(t))).json(); if (j.error) throw j.error; return j; };
  if (/^IG/.test(t)) return get(`https://graph.instagram.com/${GV}/me?fields=user_id,username,account_type`);
  const F = `https://graph.facebook.com/${GV}`;
  let list = [];
  try { list = (await get(`${F}/me/assigned_instagram_accounts?fields=id,username`)).data || []; } catch (e) { if (!e.code || e.code === 190) throw e; }
  if (!list.length) try { list = ((await get(`${F}/me/accounts?fields=instagram_business_account{id,username}`)).data || []).map(p => p.instagram_business_account).filter(Boolean); } catch (e) { if (!e.code || e.code === 190) throw e; }
  if (!list.length) try { const pg = await get(`${F}/me?fields=instagram_business_account{id,username}`); if (pg.instagram_business_account) list = [pg.instagram_business_account]; } catch (e) { if (!e.code || e.code === 190) throw e; }
  if (!list.length) throw {mine: true, message: 'The token works, but it can\'t see an Instagram account. Make sure the IG account is linked to your Facebook Page (or assigned to the system user), then make a new token.'};
  return {username: list[0].username, user_id: list[0].id};
}
function wireForms(el) {
  const A = W(), tf = el.querySelector('#tokf'), tm = el.querySelector('#timef');
  if (tf) tf.addEventListener('submit', async ev => {
    ev.preventDefault();
    const t = tf.t.value.trim().replace(/\s+/g, ''), msg = el.querySelector('#tokmsg');
    if (t.length < 40) { msg.innerHTML = '<span class="warn">That looks too short to be a token.</span>'; return; }
    msg.textContent = 'Checking with Instagram…';
    let user = null;
    const ig = /^IG/.test(t);
    try { user = await checkToken(t); }
    catch (err) { if (err && err.message && (err.code || err.mine)) { msg.innerHTML = `<span class="warn">${err.mine ? '' : 'Instagram said: '}${e_(err.message)}</span>`; return; } }
    saveCfg({token: t, tokenSetAt: Date.now(), tokenExp: ig ? Date.now() + 60 * 86400e3 : null, tz: tz(), time: cfg.time || '18:00', ...(user ? {username: user.username, igUserId: user.user_id || user.id, accountType: user.account_type || null} : {})});
    A.flash(user ? `Connected to @${user.username}` : 'Token saved. The job checks it on its next run.');
  });
  if (tm) tm.addEventListener('submit', ev => { ev.preventDefault(); if (!tm.time.value) return; saveCfg({time: tm.time.value, tz: tz()}); A.flash(`Posting daily around ${fmtTime(tm.time.value)}`); });
}
function menu() {
  sheet(() => {
    const A = W();
    A.openSheet(`<div class="row"><h2 class="grow" style="margin:0">IG HUB settings</h2><button class="icon" data-act="close">✕</button></div>
    <div class="box"><b>${connected() ? `Connected to ${e_(handle())}` : 'Not connected'}</b><p class="small muted" style="margin:4px 0 8px">${connected() ? `Token saved ${ago(cfg.tokenSetAt)}${cfg.tokenExp ? `, good for ${Math.max(0, Math.ceil((cfg.tokenExp - Date.now()) / 86400e3))} more days (the job renews it)` : ''}. Auto-poster last checked in ${ago(job.at)}.` : 'Run through the setup to start auto-posting.'}</p>
    <div class="row"><button class="btn sm ${connected() ? 'plain' : 'hot'}" data-act="ig-setup">${connected() ? 'Setup steps' : 'Start setup'}</button>${connected() ? '<button class="btn sm plain" data-act="ig-conn">Replace token</button><button class="btn sm plain" data-act="ig-disconnect">Disconnect</button>' : ''}</div></div>
    <h2>Schedule</h2><div class="box"><form id="timef" class="row"><span class="grow">Post one Reel a day around</span><input type="time" name="time" value="${e_(cfg.time || '18:00')}" style="max-width:140px"><button class="btn sm">Save</button></form>
    <p class="small muted" style="margin:8px 0">${e_(tz())}. GitHub runs the job hourly, so it goes out within the hour after.</p>
    <button class="btn sm ${cfg.paused ? 'hot' : 'plain'}" data-act="ig-pause">${cfg.paused ? 'Resume auto-posting' : 'Pause auto-posting'}</button></div>
    <h2>Trial Reels</h2><div class="box">
    <label class="check"><input type="checkbox" data-igset="trial" ${cfg.trial !== false ? 'checked' : ''}> Post as Trial Reels</label>
    <p class="small muted" style="margin:6px 0 10px">A Trial Reel is shown to people who don't follow you first, not your followers, so you can see how it does with strangers. It doesn't appear on your profile grid unless it graduates (becomes a normal Reel).</p>
    <label class="f">When a trial goes well</label><select data-igset="trialMode"><option value="SS_PERFORMANCE" ${cfg.trialMode !== 'MANUAL' ? 'selected' : ''}>Instagram graduates it by itself</option><option value="MANUAL" ${cfg.trialMode === 'MANUAL' ? 'selected' : ''}>I'll decide in the Instagram app</option></select>
    <label class="f">If the account can't do trials yet</label><select data-igset="trialFallback"><option value="normal" ${cfg.trialFallback !== 'wait' ? 'selected' : ''}>Post as a normal Reel</option><option value="wait" ${cfg.trialFallback === 'wait' ? 'selected' : ''}>Don't post, wait until it can</option></select>
    <p class="small muted" style="margin:8px 0 0">Instagram only offers trials to public professional accounts, usually with about 200+ followers, so a brand-new account may not qualify yet.</p></div>
    <h2>Archive</h2><button class="item" data-act="ig-archive"><div class="t">Posted to Instagram (${posted().length})</div><div class="s">Plus anything you skipped</div></button>
    <h2>The job</h2><p class="small muted">It lives in the repo at <code>ig/job.mjs</code> and runs from <a class="link" href="${LINKS.actions}" target="_blank" rel="noopener">GitHub Actions</a>. It downloads the video from Drive, checks it fits Reels (3s to 15min, ideally vertical), uploads it straight to Instagram and posts it.</p>
    <button class="btn sm plain" data-act="app-menu" style="margin-top:12px">App settings (login, lock, backup)</button>`, el => wireForms(el));
  });
}
function connSheet() {
  sheet(() => W().openSheet(`<div class="row"><h2 class="grow" style="margin:0">Instagram token</h2><button class="icon" data-act="close">✕</button></div>
  <p class="small">In <a class="link" href="https://business.facebook.com/settings/system-users" target="_blank" rel="noopener">Business settings → System users</a>, open <i>wlc-poster</i> → <b>Generate token</b> → your app → expiry Never → tick instagram_basic, instagram_content_publish, instagram_manage_insights. Copy it and paste it here.</p>
  <form id="tokf"><input type="password" name="t" placeholder="Paste the token here" autocomplete="off"><button class="btn sm hot" style="margin-top:8px">Save token</button><p class="small" id="tokmsg"></p></form>
  <p class="small muted"><a class="link" href="${LINKS.meta}" target="_blank" rel="noopener">Open Meta apps ↗</a></p>`, el => wireForms(el)));
}

/* ---------- actions ---------- */
function act(a, t, ev) {
  const A = W(), id = t.dataset.id;
  switch (a) {
    case 'ig-send': { ev.preventDefault(); const n = sendPosts([id]); const it = itemFor(id);
      if (n && it) { A.flash(`Sent to IG HUB · #${queue().findIndex(x => x.id === it.id) + 1} in line`); t.outerHTML = `<button type="button" class="btn sm plain igsend in ${t.classList.contains('wide') ? 'wide' : ''}" data-act="ig-open" data-id="${it.id}">✓ In IG HUB · ${e_(statusWord(it))}</button>`; }
      break; }
    case 'ig-open': A.closeSheet(); A.setSpace('ig'); go('queue'); editItem(id); break;
    case 'ig-tt': A.closeSheet(); A.setSpace('tt'); A.editTikTok(id); break;
    case 'ig-edit': editItem(id); break;
    case 'ig-new': editItem(null); break;
    case 'ig-up': move(id, -1); break;
    case 'ig-down': move(id, 1); break;
    case 'ig-next': { const q = queue(); patchItem(id, {status: 'queued', order: Math.min(Date.now(), ...q.map(x => x.order || 0)) - 1}); A.closeSheet(); A.flash('Up next on Instagram'); break; }
    case 'ig-retry': { const q = queue(); patchItem(id, {status: 'queued', err: null, startedAt: null, order: Math.min(Date.now(), ...q.map(x => x.order || 0)) - 1}); A.closeSheet(); A.flash('Back at the front. It goes out on the next posting slot.'); break; }
    case 'ig-skip': patchItem(id, {status: 'skipped'}); A.closeSheet(); A.flash('Skipped. It\'s in the archive if you want it back.'); break;
    case 'ig-remove': { const it = items.get(id); if (!it) break; items.delete(id); w(A.store.del('cq_igq/' + id)); A.closeSheet(); A.render(); A.flash('Removed from IG HUB', () => saveItem(it)); break; }
    case 'ig-pick': picker(); break;
    case 'ig-pick-acct': pickAcct = +t.dataset.acct; picker(); break;
    case 'ig-pick-do': { const ids = [...document.querySelectorAll('#pk input:checked')].map(x => x.value); const n = sendPosts(ids); sheetFn = null; A.closeSheet(); A.flash(`Sent ${n} video${n === 1 ? '' : 's'} to IG HUB`); go('queue'); break; }
    case 'ig-play': { const it = items.get(id), did = it && A.driveId(it.drive); if (!did) break; t.innerHTML = `<iframe src="https://drive.google.com/file/d/${did}/preview" allow="autoplay; fullscreen" allowfullscreen title="Video"></iframe><i class="lines"></i>`; t.removeAttribute('data-act'); break; }
    case 'ig-reel': reelSheet(id); break;
    case 'ig-tip': { const c = t.closest('.chart'); if (c) { c.querySelector('.readout').textContent = t.dataset.tip; c.querySelectorAll('.sel').forEach(x => x.classList.remove('sel')); t.classList.add('sel'); } break; }
    case 'ig-setup': setup(); break;
    case 'ig-conn': connSheet(); break;
    case 'ig-disconnect': { const old = {...cfg}; saveCfg({token: null, tokenExp: null, username: cfg.username || null}); A.closeSheet(); A.flash('Disconnected. Nothing will post.', () => saveCfg(old)); break; }
    case 'ig-pause': saveCfg({paused: !cfg.paused}); A.flash(cfg.paused ? 'Auto-posting paused' : 'Auto-posting is back on'); if (sheetFn) sheetFn(); break;
    case 'ig-post-now': saveCfg({postNow: Date.now()}); A.flash('Queued. It goes out on the next run, within the hour.'); break;
    case 'ig-stats-now': saveCfg({statsNow: Date.now()}); A.flash('Stats refresh on the next run, within the hour.'); break;
    case 'ig-archive': archive(); break;
    case 'ig-requeue': requeue(id, t.dataset.where); A.flash(t.dataset.where === 'back' ? 'Back in the IG queue, at the end' : 'Back in the IG queue, up next'); archive(); break;
    case 'ig-manual': manualSheet(id); break;
    case 'ig-prep': prepVideo(id); break;
    case 'ig-share': { const it = items.get(id), pr = prepared.get(id); if (!it || !pr || !pr.file) break; const text = A.fullText(it);
      // Copy and share in the same tap: phones only allow both straight after a press.
      if (text) navigator.clipboard.writeText(text).catch(() => {});
      navigator.share({files: [pr.file]}).then(() => A.flash('Sent. Paste the caption in Instagram.')).catch(err => { if (err && err.name !== 'AbortError') A.flash('Couldn\'t open the share sheet: ' + err.name); });
      break; }
    case 'ig-copy-open': { const it = items.get(id); if (!it) break; const text = A.fullText(it);
      // On a phone, instagram://camera lands on the create screen (swipe to Reel); elsewhere the website.
      const open = () => { if (touch) location.href = 'instagram://camera'; else window.open('https://www.instagram.com/', '_blank', 'noopener'); };
      if (!text) { open(); break; }
      navigator.clipboard.writeText(text).then(() => { A.flash('Caption copied. Paste it in Instagram.'); open(); }, () => { A.copyText(text, t); setTimeout(open, 400); });
      break; }
    case 'ig-mark-posted': patchItem(id, {status: 'posted', postedAt: Date.now(), manual: true, err: null}); A.closeSheet(); A.flash('Marked as posted. The auto-poster skips today.', () => patchItem(id, {status: 'queued', postedAt: null, manual: null})); break;
  }
}

function summary() {
  const n = queue().length;
  return {sub: connected() ? `Instagram · ${handle()} · ${n} queued` : `Instagram · not connected yet · ${n} queued`};
}

document.addEventListener('change', ev => { const t = ev.target; if (!t.dataset || !t.dataset.igset) return;
  const k = t.dataset.igset, v = t.type === 'checkbox' ? t.checked : t.value; saveCfg({[k]: v});
  W().flash(k === 'trial' ? (v ? 'New posts go out as Trial Reels' : 'New posts go out as normal Reels') : 'Saved'); });
window.IGHUB = {fetchDrive, prepHelp, touch, onSnap, render, go, act, menu, sheetRefresh, itemFor, statusWord, summary};
})();
