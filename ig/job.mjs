// IG HUB auto-poster. Runs hourly on GitHub Actions.
// For each wholelottacontent user with Instagram connected it:
//   1. keeps the Instagram token fresh,
//   2. posts the next Reel in the IG queue once a day at the chosen time (or right away after "Post next now"),
//   3. pulls follower counts and Reel insights every few hours for the Stats and Notes tabs.
// Everything it does is written back to Firestore under users/<uid>/cq_ig, cq_igq and cq_iglog.
// The repo is public, so this file never prints tokens, captions or anything personal to the log.
import {initializeApp, cert} from 'firebase-admin/app';
import {getFirestore, FieldValue} from 'firebase-admin/firestore';
import {createWriteStream, statSync, unlinkSync, readFileSync} from 'node:fs';
import {pipeline} from 'node:stream/promises';
import {Readable} from 'node:stream';
import {execFileSync} from 'node:child_process';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {localParts, isDue, buildCaption, explain, driveId, specCheck} from './lib.mjs';

const GV = 'v24.0';
// Two kinds of token work. Instagram Login tokens (start with "IG") talk to graph.instagram.com.
// Unified / Facebook Login tokens, such as a system-user token from the business portfolio (start with "EAA"), talk to graph.facebook.com.
let G = 'https://graph.instagram.com/' + GV;
const isIgToken = t => /^IG/.test(String(t || ''));
const hostFor = t => (isIgToken(t) ? 'https://graph.instagram.com/' : 'https://graph.facebook.com/') + GV;
const STATS_EVERY = 6 * 3600e3;
const DRY = process.env.DRY_RUN === '1';
const RUN_URL = process.env.GITHUB_RUN_ID ? `${process.env.GITHUB_SERVER_URL}/${process.env.GITHUB_REPOSITORY}/actions/runs/${process.env.GITHUB_RUN_ID}` : '';

const sa = process.env.FIREBASE_SERVICE_ACCOUNT;
// Not set up yet: exit quietly so GitHub doesn't email a failure every hour.
if (!sa) { console.log('::notice::IG HUB is not set up yet: add the FIREBASE_SERVICE_ACCOUNT secret (see IG HUB → setup in the app).'); process.exit(0); }
initializeApp({credential: cert(JSON.parse(sa))});
const db = getFirestore();
const mask = s => { if (s && process.env.GITHUB_ACTIONS) console.log('::add-mask::' + s); };
const sleep = ms => new Promise(r => setTimeout(r, ms));

let runProblem = null;
class IgError extends Error { constructor(e, http) { super(e.message || 'Instagram error'); Object.assign(this, {code: e.code, sub: e.error_subcode, type: e.type, http}); } }

async function g(method, path, params, token) {
  const u = new URL(path.startsWith('http') ? path : G + path);
  const body = new URLSearchParams();
  for (const [k, v] of Object.entries(params || {})) if (v != null) (method === 'GET' ? u.searchParams : body).set(k, String(v));
  (method === 'GET' ? u.searchParams : body).set('access_token', token);
  const r = await fetch(u, method === 'GET' ? {} : {method, body});
  const j = await r.json().catch(() => ({}));
  if (!r.ok || j.error) throw new IgError(j.error || {message: 'HTTP ' + r.status}, r.status);
  return j;
}

async function main() {
  const snap = await db.collectionGroup('cq_ig').get();
  const users = snap.docs.filter(d => d.id === 'config' && d.data().token);
  console.log(`IG HUB: ${users.length} connected account(s)`);
  if (!users.length) {
    // Still leave a heartbeat for anyone who has started setup, so the app can show the job works.
    for (const d of snap.docs.filter(d => d.id === 'config')) await d.ref.parent.doc('job').set({at: Date.now(), ok: true, msg: 'Job ran. Waiting for an Instagram token.', run: RUN_URL});
  }
  for (const d of users) {
    const root = d.ref.parent.parent; // users/<uid>
    try { await runUser(root, d.data()); }
    catch (e) {
      console.log('Run failed:', e.code || '', e.message);
      const x = explain(e);
      await root.collection('cq_ig').doc('job').set({at: Date.now(), ok: false, msg: x.msg, fix: x.fix, run: RUN_URL});
      await log(root, 'err', x.msg, {fix: x.fix});
    }
  }
}

async function log(root, lvl, msg, extra = {}) {
  if (DRY) { console.log('[dry log]', lvl, msg); return; }
  const c = root.collection('cq_iglog');
  await c.add({at: Date.now(), lvl, msg, ...extra});
  const old = await c.orderBy('at', 'desc').offset(80).get();
  await Promise.all(old.docs.map(x => x.ref.delete()));
}

async function runUser(root, cfg) {
  const ig = root.collection('cq_ig'), cfgRef = ig.doc('config');
  let token = cfg.token; mask(token); runProblem = null;
  const now = Date.now(), notes = [];

  // 1. Who is this token for? (also catches a dead token early)
  G = hostFor(token);
  const me = await whoAmI(token, cfg);
  const igId = me.user_id || me.id;
  const patch = {};
  if (cfg.igUserId !== igId || cfg.username !== me.username) Object.assign(patch, {igUserId: igId, username: me.username});
  if (me.account_type && cfg.accountType !== me.account_type) patch.accountType = me.account_type;

  // 2. Long-lived tokens last 60 days. Refresh once a day-old token is within 45 days of expiring.
  const setAt = cfg.tokenSetAt || 0;
  if (isIgToken(token) && now - setAt > 86400e3 && (!cfg.tokenExp || cfg.tokenExp - now < 45 * 86400e3)) {
    try {
      const r = await g('GET', 'https://graph.instagram.com/refresh_access_token', {grant_type: 'ig_refresh_token'}, token);
      if (r.access_token) { mask(r.access_token); token = r.access_token; Object.assign(patch, {token, tokenSetAt: now, tokenExp: now + (r.expires_in || 5184000) * 1000}); notes.push('refreshed token'); }
    } catch (e) { console.log('Token refresh failed:', e.code, e.message); await log(root, 'warn', 'Couldn\'t refresh the Instagram token: ' + e.message, {fix: 'If this keeps happening, paste a new token in IG HUB → ⋯ → Connection.'}); }
  }
  if (Object.keys(patch).length && !DRY) await cfgRef.update(patch);

  // 3. Post if it's time.
  const posted = await maybePost(root, {...cfg, ...patch}, token, igId, notes);

  // 4. Stats every few hours, and right after a post.
  const statsRef = ig.doc('stats'), st = (await statsRef.get()).data() || {};
  if (posted || !st.at || now - st.at > STATS_EVERY || cfg.statsNow > (st.at || 0)) { await pullStats(root, statsRef, st, me, token, cfg.tz); notes.push('updated stats'); }

  const next = nextRun(cfg);
  // Only counts and steps go to the public log, never names, captions or tokens.
  console.log(`Run done. Account found: yes. ${notes.length ? 'Did: ' + notes.join(', ') : 'Nothing due yet'}.${runProblem ? ' Problem: ' + runProblem.msg : ''}`);
  if (runProblem) { await ig.doc('job').set({at: Date.now(), ok: false, msg: runProblem.msg, fix: runProblem.fix || '', run: RUN_URL, next}); return; }
  await ig.doc('job').set({at: Date.now(), ok: true, msg: notes.length ? 'Job ran: ' + notes.join(', ') + '.' : 'Job ran. Nothing to do yet.', run: RUN_URL, next});
}

// The Instagram account this token can post to, with follower and post counts.
const ACCT_FIELDS = 'id,username,followers_count,media_count,profile_picture_url';
async function whoAmI(token, cfg) {
  if (isIgToken(token)) return g('GET', '/me', {fields: 'user_id,username,account_type,followers_count,media_count,profile_picture_url'}, token);
  const pick = list => (list || []).find(a => a && a.id && (!cfg.username || a.username === cfg.username)) || (list || []).find(a => a && a.id);
  let acct = null;
  // Unified login / system user: accounts assigned to the token.
  try { acct = pick((await g('GET', '/me/assigned_instagram_accounts', {fields: 'id,username'}, token)).data); } catch (e) { if (explain(e).systemic && e.code === 190) throw e; }
  // Facebook login: accounts linked to a Page.
  if (!acct) try { acct = pick(((await g('GET', '/me/accounts', {fields: 'instagram_business_account{id,username}'}, token)).data || []).map(p => p.instagram_business_account)); } catch (e) { if (e.code === 190) throw e; }
  // Page token (Facebook login): the Page itself is /me.
  if (!acct) try { const pg = await g('GET', '/me', {fields: 'instagram_business_account{id,username}'}, token); acct = pg.instagram_business_account || null; } catch (e) { if (e.code === 190) throw e; }
  if (!acct && cfg.igUserId) acct = {id: cfg.igUserId};
  if (!acct) throw new IgError({message: 'This token can\'t see any Instagram account.', code: 'NOACCT'});
  const a = await g('GET', '/' + acct.id, {fields: ACCT_FIELDS}, token);
  return {...a, user_id: a.id};
}

function nextRun(cfg) { return cfg.paused ? null : (cfg.time || '18:00'); }

async function maybePost(root, cfg, token, igId, notes) {
  const tz = cfg.tz || 'America/New_York', now = Date.now();
  const q = root.collection('cq_igq');
  const all = (await q.get()).docs.map(d => ({ref: d.ref, ...d.data()}));
  const today = localParts(now, tz).date;

  // A run that died mid-post leaves an item stuck on "posting".
  for (const it of all.filter(x => x.status === 'posting' && now - (x.startedAt || 0) > 40 * 60e3)) {
    await it.ref.update({status: 'failed', err: {msg: 'The job stopped halfway through posting this one.', fix: 'Check Instagram to see if it went up. If not, tap Try again.', at: now}});
    it.status = 'failed';
  }
  const postedToday = all.some(x => x.status === 'posted' && x.postedAt && localParts(x.postedAt, tz).date === today);
  const forced = cfg.postNow && cfg.postNow > (cfg.postNowDone || 0);
  if (!forced && (cfg.paused || postedToday || !isDue(now, tz, cfg.time || '18:00'))) return false;

  const queue = all.filter(x => x.status === 'queued' || !x.status).sort((a, b) => (a.order || 0) - (b.order || 0));
  if (forced && !DRY) await root.collection('cq_ig').doc('config').update({postNowDone: now});
  if (!queue.length) { await log(root, 'warn', 'It was time to post, but the IG queue is empty.', {fix: 'Send some videos over from the TikTok side.'}); return false; }

  // Try up to two videos: if the first one has a problem of its own (bad file, not shared), the next one goes out instead.
  for (const it of queue.slice(0, 2)) {
    const r = await postOne(root, it, token, igId, cfg);
    if (r === 'posted') { notes.push('posted a Reel'); return true; }
    if (r === 'stop') return false;
  }
  return false;
}

async function postOne(root, it, token, igId, cfgNow = {}) {
  const id = driveId(it.drive), started = Date.now();
  const fail = async (e, item = true) => {
    const x = e instanceof Error ? explain(e) : e;
    console.log('Post failed:', x.msg);
    // A problem with the account (token, limits) isn't the video's fault: keep it at the front of the queue.
    if (!DRY) await it.ref.update(x.systemic ? {status: 'queued', startedAt: null} : {status: 'failed', tries: (it.tries || 0) + 1, err: {msg: x.msg, fix: x.fix || '', at: Date.now(), code: e.code || null}});
    await log(root, 'err', `Couldn't post "${(it.title || it.caption || 'a video').slice(0, 40)}": ${x.msg}`, {fix: x.fix || '', item: it.ref.id});
    if (x.systemic) runProblem = x;
    return item && !x.systemic ? 'next' : 'stop';
  };
  if (!id) return fail({msg: 'It has no Google Drive link.', fix: 'Open it in the IG queue and paste the Drive link.'});
  if (DRY) { console.log('[dry] would post', it.ref.id); return 'posted'; }
  await it.ref.update({status: 'posting', startedAt: started});

  const file = join(tmpdir(), id + '.mp4');
  try {
    // Download from Drive.
    const res = await fetch(`https://drive.usercontent.google.com/download?id=${id}&export=download&confirm=t`, {redirect: 'follow'});
    const ct = res.headers.get('content-type') || '';
    if (!res.ok || ct.includes('text/html')) return fail({msg: 'Google Drive wouldn\'t hand over the video.', fix: 'In Drive, share the file (or its folder) as "Anyone with the link can view", then tap Try again.'});
    await pipeline(Readable.fromWeb(res.body), createWriteStream(file));
    const size = statSync(file).size;

    // Check it fits Instagram's Reels rules before uploading.
    let probe = {};
    try {
      const j = JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height:stream_side_data=rotation:format=duration', '-of', 'json', file]).toString());
      const s = (j.streams || [])[0] || {}, rot = Math.abs(((s.side_data_list || [])[0] || {}).rotation || 0);
      probe = {dur: Math.round(+j.format.duration * 10) / 10, w: rot === 90 ? s.height : s.width, h: rot === 90 ? s.width : s.height, size};
    } catch (e) { probe = {size}; }
    const spec = specCheck(probe);
    await it.ref.update({probe, warn: spec.warn || null});
    if (spec.fail) return fail({msg: spec.fail, fix: spec.fix});

    // Create the Reel container and upload the file straight to Instagram (no public link needed).
    const caption = buildCaption(it.caption, it.tags);
    // Trial Reels (on by default) go to non-followers first. If the account can't do trials yet, either post normally or wait.
    const base = {media_type: 'REELS', upload_type: 'resumable', caption, share_to_feed: true};
    let c, trial = cfgNow.trial !== false;
    if (trial) {
      try { c = await g('POST', `/${igId}/media`, {...base, share_to_feed: null, trial_params: JSON.stringify({graduation_strategy: cfgNow.trialMode === 'MANUAL' ? 'MANUAL' : 'SS_PERFORMANCE'})}, token); }
      catch (e) {
        if (explain(e).systemic) throw e;
        console.log('Trial not accepted:', e.code || '', e.sub || '', e.message);
        if (cfgNow.trialFallback === 'wait') return fail({msg: 'Instagram won\'t take Trial Reels from this account yet (' + e.message + ').', fix: 'Trial Reels need a public professional account, usually with some followers. Switch "If trials aren\'t available" to "post normally" in IG HUB ⋯, or wait.', systemic: true});
        await log(root, 'warn', 'Instagram won\'t take Trial Reels from this account yet, so this one went out as a normal Reel.', {fix: 'Normal once the account qualifies (public, professional, usually 200+ followers). Change this in IG HUB ⋯ → Trial Reels.', item: it.ref.id});
        trial = false;
      }
    }
    if (!c) c = await g('POST', `/${igId}/media`, base, token);
    const up = await fetch(c.uri || `https://rupload.facebook.com/ig-api-upload/${GV}/${c.id}`, {method: 'POST', headers: {Authorization: 'OAuth ' + token, offset: '0', file_size: String(size)}, body: readFileSync(file)});
    const uj = await up.json().catch(() => ({}));
    if (!up.ok || uj.success === false) throw new IgError(uj.debug_info ? {message: uj.debug_info.message, code: 'UPLOAD'} : {message: 'Upload to Instagram failed (HTTP ' + up.status + ')', code: 'UPLOAD'});
    await it.ref.update({container: c.id});

    // Wait for Instagram to process it (usually under a minute).
    let st = {};
    for (let i = 0; i < 40; i++) {
      await sleep(i < 4 ? 10e3 : 20e3);
      st = await g('GET', '/' + c.id, {fields: 'status_code,status'}, token);
      if (st.status_code === 'FINISHED' || st.status_code === 'ERROR' || st.status_code === 'EXPIRED') break;
    }
    if (st.status_code !== 'FINISHED') return fail({...explain(new IgError({message: st.status || 'Instagram took too long to process the video', code: 'PROCESS'})), systemic: false});

    const pub = await g('POST', `/${igId}/media_publish`, {creation_id: c.id}, token);
    const info = await g('GET', '/' + pub.id, {fields: 'permalink,timestamp,thumbnail_url'}, token).catch(() => ({}));
    await it.ref.update({status: 'posted', trial, postedAt: Date.now(), mediaId: pub.id, permalink: info.permalink || null, thumb: info.thumbnail_url || null, err: FieldValue.delete()});
    await log(root, 'ok', `Posted "${(it.title || it.caption || 'a video').slice(0, 40)}" as a ${trial ? 'Trial Reel' : 'Reel'}.`, {item: it.ref.id, link: info.permalink || null});
    console.log('Posted', pub.id);
    return 'posted';
  } catch (e) {
    console.log('Error:', e.code || '', e.sub || '', e.message);
    return fail(e);
  } finally { try { unlinkSync(file); } catch (e) {} }
}

const METRICS = ['views', 'reach', 'likes', 'comments', 'shares', 'saved', 'total_interactions', 'ig_reels_avg_watch_time', 'ig_reels_video_view_total_time', 'reels_skip_rate'];
async function insights(id, token) {
  let list = METRICS;
  for (let i = 0; i < 2; i++) {
    try {
      const r = await g('GET', `/${id}/insights`, {metric: list.join(',')}, token);
      const m = {};
      (r.data || []).forEach(x => { m[x.name] = x.values ? x.values[0].value : x.total_value ? x.total_value.value : null; });
      return m;
    } catch (e) { list = list.filter(x => x !== 'reels_skip_rate'); if (i) return null; }
  }
}

async function pullStats(root, ref, st, me, token, tz) {
  const media = [];
  let url = `/${me.user_id || me.id}/media`, params = {fields: 'id,caption,media_product_type,permalink,timestamp,thumbnail_url,like_count,comments_count', limit: 50};
  const r = await g('GET', url, params, token);
  for (const x of (r.data || []).filter(x => x.media_product_type === 'REELS').slice(0, 50)) {
    const m = await insights(x.id, token) || {};
    media.push({id: x.id, cap: (x.caption || '').slice(0, 300), ts: Date.parse(x.timestamp) || null, link: x.permalink || null, thumb: x.thumbnail_url || null,
      m: {views: m.views ?? null, reach: m.reach ?? null, likes: m.likes ?? x.like_count ?? null, comments: m.comments ?? x.comments_count ?? null, shares: m.shares ?? null, saved: m.saved ?? null,
        ti: m.total_interactions ?? null, avgWatch: m.ig_reels_avg_watch_time ?? null, totalWatch: m.ig_reels_video_view_total_time ?? null, skip: m.reels_skip_rate ?? null}});
  }
  const hist = {...(st.hist || {})};
  if (me.followers_count != null) hist[localParts(Date.now(), tz || 'America/New_York').date] = me.followers_count;
  const keys = Object.keys(hist).sort(); keys.slice(0, Math.max(0, keys.length - 180)).forEach(k => delete hist[k]);
  if (DRY) { console.log('[dry] stats', media.length, 'reels'); return; }
  await ref.set({at: Date.now(), username: me.username, followers: me.followers_count ?? null, mediaCount: me.media_count ?? null, pic: me.profile_picture_url || null, hist, media});
}

main().then(() => process.exit(0), e => { console.log('Job crashed:', e.message); process.exit(1); });
