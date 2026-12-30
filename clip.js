// CLIPS: makes a vertical video from files you pick. Your video + your song + the words, or your Ableton drawn from the .als.
// Everything happens on this device. The files are never uploaded or saved by the app.
(() => {
'use strict';
const W = 1080, H = 1920, FPS = 30;
const A = () => window.WLC, e = s => A().esc(s);
const LOOKS = [['words', 'Video + words'], ['over', 'All tracks'], ['full', 'Full width'], ['float', 'Floating'], ['only', 'Tracks only']];
const SAY = {words: 'Your video with your song and the words on it.', over: 'Your whole Ableton arrangement over your video.', full: 'Up to four tracks, edge to edge over your video.', float: 'Up to three tracks floating over your video.', only: 'Just your Ableton. No video needed.'};
// Ableton's own color bank, in its order. Track colors only ever come from here.
const BANK = 'ff94a6 ffa529 cc9927 f7f47c bffb00 1aff2f 25ffa8 5cffe8 8bc5ff 5480e4 92a7ff d86ce4 e553a0 ffffff ff3636 f66c03 99724b fff034 87ff67 3dc300 00bfaf 19e9ff 10a4ee 007dc0 886ce4 b677c6 ff39d4 d0d0d0 e2675a ffa374 d3ad71 edffae d2e498 bad074 9bc48d d4fde1 cdf1f8 b9c1e3 cdbbe4 ae98e5 e5dce1 a9a9a9 c6928b b78256 99836a bfba69 a6be00 7db04d 88c2ba 9bb3c4 85a5c2 8393cc a595b5 bf9fbe bc7196 7b7b7b af3333 a95131 724f41 dbc300 85961f 539f31 0a9c8e 236384 1a2f96 2f52a2 624bad a34bad cc2e6e 3c3c3c'.split(' ').map(x => '#' + x);
const S = {look: 'words', len: 15, song: null, songAt: 0, vid: null, vidAt: 0, als: null, bar1: 1, big: null, few: null, mix: null, at: 'mid', words: '', times: [], wt: [], wordsAt: 'low', wordsLook: 'white', tapBy: 'word', which: '', out: null};
let root, cv, cx, vd, ac, run = null, tapping = null, note = '', idle = 0;
const $ = q => root.querySelector(q);
const clamp = (x, a, b) => Math.min(Math.max(x, a), b);
const mmss = s => Math.floor(s / 60) + ':' + (s % 60).toFixed(1).padStart(4, '0');
const usesVid = () => S.look !== 'only', usesAls = () => S.look !== 'words';
const len = () => S.song ? Math.min(S.len, S.song.buf.duration - S.songAt) : S.len;
const lines = () => S.words.split('\n').map(x => x.trim());

/* ---------- reading the Ableton file: gzipped XML. Only the arrangement is parsed, so a big project stays light ---------- */
async function readAls(file) {
  let x; try { x = await new Response(file.stream().pipeThrough(new DecompressionStream('gzip'))).text(); } catch (err) { throw new Error('That isn\'t an Ableton .als file.'); }
  if (!x.includes('<Ableton')) throw new Error('That isn\'t an Ableton .als file.');
  const val = (s, tag, from = 0) => { const i = s.indexOf('<' + tag, from); if (i < 0) return ''; const m = /Value="([^"]*)"/.exec(s.slice(i, i + 400)); return m ? m[1] : ''; };
  const plain = s => { const t = document.createElement('textarea'); t.innerHTML = s; return t.value; };
  const ti = x.indexOf('<Tempo>'), bpm = +val(x, 'Manual ', ti) || 120, tracks = [];
  for (const m of x.matchAll(/<(MidiTrack|AudioTrack) Id=/g)) {
    const end = x.indexOf('</' + m[1] + '>', m.index), t = x.slice(m.index, end), name = plain(val(t, 'EffectiveName ')) || 'Track', sp = t.indexOf('<Speaker>'), color = +(val(t, 'Color ') || val(t, 'ColorIndex ')) || 0;
    if (sp > 0 && val(t, 'Manual ', sp) === 'false') continue; // a track that's switched off isn't in the song
    const ms = t.indexOf('<MainSequencer>'), a = t.indexOf('<ArrangerAutomation>', Math.max(ms, 0)), z = t.indexOf('</ArrangerAutomation>', a); if (a < 0 || z < 0) continue;
    const doc = new DOMParser().parseFromString(t.slice(a, z + 21), 'text/xml'), clips = [], q = (n, p) => { for (const k of p.split('/')) { n = n && [...n.children].find(c => c.tagName === k); } return n ? n.getAttribute('Value') : null; };
    const ev = doc.querySelector('Events'); if (!ev) continue;
    for (const c of ev.children) {
      const s = +q(c, 'CurrentStart'), en = +q(c, 'CurrentEnd'); if (!(en > s) || q(c, 'Disabled') === 'true') continue;
      const ls = +q(c, 'Loop/LoopStart') || 0, le = +q(c, 'Loop/LoopEnd') || 0, sr = +q(c, 'Loop/StartRelative') || 0, loop = q(c, 'Loop/LoopOn') === 'true' && le > ls, notes = [];
      if (c.tagName === 'MidiClip') for (const k of c.querySelectorAll('KeyTrack')) { const p = +q(k, 'MidiKey');
        for (const n of k.querySelectorAll('MidiNoteEvent')) { if (n.getAttribute('IsEnabled') === 'false') continue; const b = +n.getAttribute('Time'), d = +n.getAttribute('Duration');
          if (loop) { if (b >= ls && b < le) for (let u = s + b - ls - sr; u < en; u += le - ls) if (u >= s) notes.push([p, u, Math.min(d, en - u)]); }
          else { const u = s + b - ls; if (u >= s && u < en) notes.push([p, u, Math.min(d, en - u)]); } } }
      const P = notes.map(n => n[0]), cc = q(c, 'Color') || q(c, 'ColorIndex');
      clips.push({name: q(c, 'Name') || '', s, e: en, notes, lo: P.reduce((a, b) => Math.min(a, b), 127), hi: P.reduce((a, b) => Math.max(a, b), 0), audio: c.tagName === 'AudioClip', color: cc == null ? color : +cc});
    }
    if (clips.length) tracks.push({name, color, clips});
  }
  if (!tracks.length) throw new Error('No clips in the Arrangement. This reads Arrangement view, not Session view.');
  return {name: file.name.replace(/\.als$/i, ''), bpm, tracks, end: tracks.reduce((m, t) => t.clips.reduce((n, c) => Math.max(n, c.e), m), 0)};
}

/* ---------- drawing ---------- */
const hex = (t, i, c) => BANK[(S.mix ? S.mix[i] : c ? c.color : t.color)] || '#a9a9a9';
const lum = h => .3 * parseInt(h.slice(1, 3), 16) + .59 * parseInt(h.slice(3, 5), 16) + .11 * parseInt(h.slice(5, 7), 16);
const beatAt = t => (S.songAt + t) * S.als.bpm / 60 + (S.bar1 - 1) * 4;
const picked = () => { const T = S.als.tracks.map((t, i) => [t, i]), few = S.look === 'full' || S.look === 'float', on = few ? S.few : S.big; return T.filter(([, i]) => on.includes(i)).slice(0, S.look === 'float' ? 3 : few ? 4 : 99); };
function autoPick() { // the tracks that play the most during this part of the song
  const a = beatAt(0), b = beatAt(len()), T = S.als.tracks, n = t => t.clips.reduce((s, c) => s + (c.e <= a || c.s >= b ? 0 : 8 + c.notes.filter(k => k[1] >= a && k[1] < b).length), 0);
  const by = T.map((t, i) => [n(t), i]).sort((p, q) => q[0] - p[0]);
  S.few = by.filter(k => k[0]).slice(0, 3).map(k => k[1]); if (!S.few.length) S.few = [by[0][1]];
  S.big = by.slice(0, 14).map(k => k[1]);
}
function cut(s, w) { if (cx.measureText(s).width <= w) return s; while (s && cx.measureText(s).width > w) s = s.slice(0, -1); return s; }
// Flat on purpose: whole pixels, square corners, no shadows. The view holds still and flips a page when the line runs off, the way Follow works in Ableton.
function lanes(L, x, y, w, h, va, vb, b, fs) {
  const X = q => Math.round(x + (q - va) / (vb - va) * w), span = vb - va, box = (c, a, y0, z, y1) => { cx.fillStyle = c; cx.fillRect(a, y0, z - a, y1 - y0); };
  cx.save(); cx.beginPath(); cx.rect(x, y, w, h); cx.clip(); box('#242424', x, y, x + w, y + h);
  L.forEach(([t, i], r) => {
    const y0 = Math.round(y + r * h / L.length), y1 = Math.round(y + (r + 1) * h / L.length) - (r < L.length - 1 ? 2 : 0), th = Math.round(Math.min(fs * 1.5, (y1 - y0) * .45)), st = span <= 16 ? 1 : 4;
    box('#363636', x, y0, x + w, y1); for (let q = Math.ceil(va / st) * st; q < vb; q += st) box('#2a2a2a', X(q), y0, X(q) + (q % 4 || st === 4 ? 1 : 2), y1);
    for (const c of t.clips) {
      if (c.e <= va || c.s >= vb) continue;
      const col = hex(t, i, c), a = Math.max(X(c.s), x), z = Math.min(X(c.e) - 1, x + w), dark = lum(col) < 95, line = 'rgba(0,0,0,.3)', top = y0 + th, bh = y1 - top;
      box(col, a, y0, z, y1); for (let q = Math.ceil(Math.max(c.s, va) / st) * st; q < c.e && q < vb; q += st) if (X(q) > a) box(line, X(q), top, X(q) + 1, y1); box(line, a, top, z, top + 1);
      if (z - a > fs * 2) { cx.font = `500 ${fs}px Figtree, sans-serif`; cx.textBaseline = 'middle'; cx.textAlign = 'left'; cx.fillStyle = dark ? '#f2f2f2' : '#141414'; cx.fillText(cut(c.name || t.name, z - a - fs * .6), a + Math.round(fs * .3), y0 + Math.round(th * .54)); }
      const ink = '#1a1a1a';
      if (c.audio) { // the .als has no waveform in it, so an audio clip borrows the song's own loudness
        const pk = S.song && S.song.peaks; for (let px = a; px < z; px += 2) { const sec = ((va + (px - x) / w * span) - (S.bar1 - 1) * 4) * 60 / S.als.bpm, k = pk ? pk[Math.floor(sec * 50)] || 0 : .1, u = Math.max(2, Math.round(k * bh * .8)), m = Math.round(top + (bh - u) / 2); box(ink, px, m, px + 2, m + u); }
      } else if (c.notes.length) { const R = c.hi - c.lo, nh = Math.round(clamp(bh / (R + 2), 3, bh * .09)), pad = Math.round(bh * .08);
        for (const [p, s, d] of c.notes) { if (s + d < va || s > vb) continue; const xa = Math.max(X(s), a), xb = Math.min(Math.max(X(s + d) - 1, X(s) + 2), z), ny = Math.round(top + pad + (R ? (c.hi - p) / R : .5) * (bh - pad * 2 - nh)); if (xb > xa) box(ink, xa, ny, xb, ny + nh); } }
    }
  });
  const px = X(b); if (px >= x && px <= x + w) box('#fff', px - 1, y, px + 1, y + h);
  cx.restore();
}
function page(t, bars, lead) { const b = beatAt(t), span = bars * 4, a0 = Math.max(0, Math.floor(beatAt(0) / 4 + .001) * 4 - lead * 4), a = a0 + Math.max(0, Math.floor((b - a0) / span)) * span; return [a, a + span, b]; }
const BOX = {top: 90, mid: 842, low: 1160};
function tracks(t) {
  const L = picked(), b = beatAt(t), b0 = beatAt(0), y = BOX[S.at]; if (!L.length) return;
  if (S.look === 'only') lanes(L, 0, 0, W, H, ...page(t, 8, 1), 24);
  else if (S.look === 'over') lanes(L, 40, y, 1000, clamp(L.length * 56, 240, 660), ...page(t, 16, 2), 15);
  else if (S.look === 'full') L.forEach((k, i) => { if (b >= b0 + i * 2) lanes([k], 0, y + i * 152, W, 150, ...page(t, 2, 0), 20); });
  else [[50, 0, 690, 150], [330, 180, 690, 170], [90, 380, 560, 140]].forEach(([x, dy, w, h], i) => { if (L[i] && b >= b0 + i * 2) lanes([L[i]], x, y + dy, w, h, ...page(t, 2, 0), 20); });
}
const split = l => l.split(/\s+/).filter(Boolean);
// When each line starts: where it was tapped, or spread evenly until then.
const timesNow = () => { const L = lines(); return S.times.length ? S.times : L.map((_, i) => i * len() / L.length); };
function lineAt(t) { const T = timesNow(), L = lines(); let k = -1; for (let i = 0; i < L.length; i++) if (T[i] != null && T[i] <= t && (k < 0 || T[i] >= T[k])) k = i; return k; }
// When each word of a line starts: where it was tapped, or paced by its length up to the next line.
function wordTimes(i) {
  const W1 = split(lines()[i]), w1 = S.wt[i]; if (w1 && w1.length === W1.length) return w1;
  const T = timesNow(), a = T[i], z = T.filter(x => x != null && x > a + .01).reduce((m, x) => Math.min(m, x), len()), n = W1.map(x => 1 + Math.min(x.length, 9) / 4), tot = n.reduce((p, q) => p + q, 0), d = Math.min((z - a) * .85, tot * .2); let u = 0;
  return n.map(x => { const at = a + u / tot * d; u += x; return at; });
}
function words(t) {
  const k = lineAt(t), s = k < 0 ? '' : lines()[k]; if (!s) return; if (S.wordsLook === 'brat') { brat(s, wordTimes(k), t); return; } let fs = 78, R;
  for (; ; fs -= 6) { cx.font = `800 ${fs}px Figtree, sans-serif`; R = ['']; for (const v of s.split(/\s+/)) { const l = R[R.length - 1]; if (l && cx.measureText(l + ' ' + v).width > 880) R.push(v); else R[R.length - 1] = (l + ' ' + v).trim(); } if (fs <= 42 || (R.length <= 3 && R.every(l => cx.measureText(l).width <= 940))) break; }
  const lh = fs * 1.28, c = {top: 330, mid: 960, low: 1470}[S.wordsAt], y = c - (R.length - 1) * lh / 2; cx.textAlign = 'center'; cx.textBaseline = 'middle';
  R.forEach((l, i) => { const w = cx.measureText(l).width, yy = y + i * lh;
    if (S.wordsLook === 'paper') { cx.fillStyle = '#efe9da'; cx.fillRect(W / 2 - w / 2 - 22, yy - lh / 2, w + 44, lh + 1); cx.fillStyle = '#111'; cx.fillText(l, W / 2, yy + fs * .03); }
    else { cx.lineJoin = 'round'; cx.strokeStyle = '#000'; cx.lineWidth = fs * .14; cx.strokeText(l, W / 2, yy); cx.fillStyle = '#fff'; cx.fillText(l, W / 2, yy); } });
}
// Narrow lowercase, up to three words a row and three rows, each row pushed out to both edges. Every word is drawn whole
// and already sits in its final spot, so nothing moves or splits when the next one lands.
function brat(s, T, t) {
  const V = split(s.toLowerCase()), bw = 760, font = z => { cx.font = `400 ${z}px "WLC Narrow", "Arial Narrow", Arial, sans-serif`; }; let fs = 178; font(fs); cx.textAlign = 'left'; cx.textBaseline = 'alphabetic';
  const ink = v => { const m = cx.measureText(v); return [m.actualBoundingBoxLeft, m.actualBoundingBoxLeft + m.actualBoundingBoxRight]; };
  const long = Math.max(...V.map(v => ink(v)[1])); if (long > bw) { fs = Math.floor(fs * bw / long); font(fs); }
  const m = V.map(ink), sp = fs * .25, rows = []; let cur = null;
  V.forEach((v, i) => { if (!cur || cur.k.length === 3 || cur.w + sp + m[i][1] > bw) rows.push(cur = {k: [], w: 0}); cur.w += (cur.k.length ? sp : 0) + m[i][1]; cur.k.push(i); });
  let last = -1; T.forEach((x, i) => { if (x != null && x <= t) last = i; }); if (last < 0) return;
  const pg = Math.floor(rows.findIndex(r => r.k.includes(last)) / 3), R = rows.slice(pg * 3, pg * 3 + 3), lh = fs * 1.166, x0 = (W - bw) / 2, y0 = {top: 360, mid: 1010 - (R.length - 1) * lh / 2, low: 1540 - (R.length - 1) * lh}[S.wordsAt];
  // The letters are drawn off to the side and only their shadow lands on the video, which gives the slightly soft edge in every browser.
  cx.save(); cx.fillStyle = cx.shadowColor = '#fff'; cx.shadowBlur = fs * .01; cx.shadowOffsetX = W * 2;
  R.forEach((r, j) => { const gap = r.k.length > 1 ? (bw - r.k.reduce((a, i) => a + m[i][1], 0)) / (r.k.length - 1) : 0; let x = x0;
    for (const i of r.k) { if (T[i] != null && T[i] <= t) cx.fillText(V[i], x + m[i][0] - W * 2, y0 + j * lh); x += m[i][1] + gap; } });
  cx.restore();
}
function draw(t) {
  cx.fillStyle = '#17171b'; cx.fillRect(0, 0, W, H);
  if (usesVid() && S.vid && vd.readyState >= 2) { const k = Math.max(W / vd.videoWidth, H / vd.videoHeight), w = vd.videoWidth * k, h = vd.videoHeight * k; cx.drawImage(vd, (W - w) / 2, (H - h) / 2, w, h); }
  if (usesAls() && S.als) tracks(t); words(t);
}
const still = () => { if (!run && root) draw(len() * .4); };
function seekStill() { clearTimeout(idle); idle = setTimeout(() => { if (run) return; if (S.vid && usesVid()) { vd.pause(); vd.currentTime = S.vidAt; } still(); }, 40); }

/* ---------- playing, and making the file ---------- */
const ctx = () => { if (!ac) { try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (x) {} ac = new (window.AudioContext || window.webkitAudioContext)(); } return ac; };
const missing = () => !S.song ? 'Add your song first.' : usesVid() && !S.vid ? 'Add your video first.' : usesAls() && !S.als ? 'Add the Ableton file first.' : '';
async function play(mode, from = 0) { // look | tap | make
  if (run) { stop(); return; }
  const m = missing(); if (m) { say(m); return; }
  const me = run = {mode, L: len(), from}, c = ctx(); say(''); buttons();
  try {
    await c.resume(); await Promise.all([document.fonts.load('800 78px Figtree'), document.fonts.load('500 20px Figtree'), document.fonts.load('400 178px "WLC Narrow"')]);
    if (usesVid()) { vd.pause(); await seek(vidT(from)); draw(from); await vd.play(); await new Promise(r => vd.requestVideoFrameCallback ? vd.requestVideoFrameCallback(r) : setTimeout(r, 60)); }
    if (run !== me) return;
    const src = me.src = c.createBufferSource(), g = c.createGain(); src.buffer = S.song.buf; src.connect(g); g.connect(c.destination);
    if (mode === 'make') {
      const dest = c.createMediaStreamDestination(); g.connect(dest); draw(0);
      const st = cv.captureStream(FPS), type = ['video/mp4;codecs=avc1.640028,mp4a.40.2', 'video/mp4;codecs=avc1.42E028,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm'].find(x => MediaRecorder.isTypeSupported(x));
      dest.stream.getAudioTracks().forEach(k => st.addTrack(k)); me.st = st;
      const mr = me.mr = new MediaRecorder(st, {...(type ? {mimeType: type} : {}), videoBitsPerSecond: 14e6, audioBitsPerSecond: 256e3}), parts = [];
      mr.ondataavailable = x => x.data.size && parts.push(x.data); mr.onerror = () => { me.bad = 1; stop(); };
      mr.onstop = () => { st.getTracks().forEach(k => k.stop()); if (me.done && !me.bad && parts.length) finish(new Blob(parts, {type: (mr.mimeType || type).split(';')[0]}), me); else say(me.bad ? 'This browser couldn\'t make the video. Try Chrome on your laptop.' : 'Stopped. Nothing was saved.'); };
      mr.start(1000); try { me.lock = await navigator.wakeLock.request('screen'); } catch (x) {}
    }
    const t0 = me.t0 = c.currentTime + .06 - from; g.gain.setValueAtTime(1, t0 + me.L - .35); g.gain.linearRampToValueAtTime(0, t0 + me.L); src.start(t0 + from, S.songAt + from, me.L - from + .1);
    me.frames = 0; let last = -1;
    const tick = () => { if (run !== me) return; if (!root.isConnected) { stop(); return; } const t = c.currentTime - t0; if (t >= me.L) { me.done = 1; stop(); return; }
      if (usesVid() && vd.ended) { vd.currentTime = S.vidAt; vd.play().catch(() => {}); }
      const f = Math.floor(Math.max(t, 0) * FPS); if (f !== last) { last = f; me.frames++; draw(Math.max(t, from)); progress(Math.max(t, from) / me.L); }
      me.raf = requestAnimationFrame(tick); }; tick();
  } catch (err) { console.error(err); if (run === me) stop(); say('Couldn\'t play that. Try another file.'); }
}
const vidT = t => { const d = S.vid.dur - S.vidAt; return S.vidAt + (d > .2 ? t % d : 0); }; // it starts over if it's shorter than the clip
function seek(t) { return new Promise(r => { if (Math.abs(vd.currentTime - t) < .01 && vd.readyState >= 2) return r(); const z = setTimeout(r, 2500); vd.addEventListener('seeked', () => { clearTimeout(z); r(); }, {once: true}); vd.currentTime = t; }); }
function stop() {
  const me = run; if (!me) return; run = null; cancelAnimationFrame(me.raf); try { me.src && me.src.stop(); } catch (x) {} vd.pause(); if (me.lock) me.lock.release().catch(() => {});
  if (me.mr && me.mr.state !== 'inactive') me.mr.stop(); if (me.mode === 'tap') endTap(); progress(0); buttons(); seekStill();
}
function finish(blob, me) {
  if (S.out) URL.revokeObjectURL(S.out.url); const box = /mp4/.test(blob.type), mp4 = box && !/vp0?[89]|av01/.test(me.mr.mimeType), ext = box ? 'mp4' : 'webm', name = `clip ${(S.als && usesAls() ? S.als.name : S.song.name).replace(/[^\w \-]+/g, '').trim() || 'mine'}.${ext}`;
  S.out = {url: URL.createObjectURL(blob), file: new File([blob], name, {type: blob.type}), mp4, slow: me.frames < me.L * 20, fps: Math.round(me.frames / me.L)}; result(); $('#cmout').scrollIntoView({behavior: 'smooth', block: 'center'});
}
async function saveOut() {
  const o = S.out, touch = matchMedia('(pointer:coarse)').matches;
  if (touch && navigator.canShare && navigator.canShare({files: [o.file]})) { try { await navigator.share({files: [o.file]}); } catch (x) { if (x.name !== 'AbortError') A().flash('Couldn\'t open the share menu. Hold the video to save it.'); } return; }
  const a = document.createElement('a'); a.href = o.url; a.download = o.file.name; a.click();
}

/* ---------- tapping the words in ---------- */
// With brat you tap every word, or every line and the words pace themselves. An empty line gets a tap too: it clears the screen.
const byWord = () => S.wordsLook === 'brat' && S.tapBy === 'word';
function units(only) { const U = []; lines().forEach((l, i) => { if (only != null && i !== only) return; const k = split(l); if (byWord() && k.length) k.forEach((x, j) => U.push({i, j, x})); else U.push({i, j: null, x: l}); }); return U; }
function startTap(only) {
  const m = missing(); if (m) { say(m); return; } if (!lines().some(Boolean)) { say('Type the words first.'); return; }
  const U = units(only); tapping = {n: 0, U, only}; if (only == null) { S.times = lines().map(() => null); S.wt = []; } else { S.times = timesNow().slice(); S.wt[only] = null; }
  play('tap', only == null ? 0 : Math.max(0, (S.times[only] || 0) - 2)); tapLabel();
}
function tapLine() {
  if (!tapping || !run || run.t0 == null || ac.currentTime < run.t0 + run.from) return; const t = Math.max(0, ac.currentTime - run.t0 - .08), u = tapping.U[tapping.n];
  if (!u.j) S.times[u.i] = t; if (u.j != null) (S.wt[u.i] = u.j ? S.wt[u.i] : split(lines()[u.i]).map(() => null))[u.j] = t;
  if (++tapping.n >= tapping.U.length) { tapping.ok = 1; if (tapping.only != null) stop(); else { const b = $('#cmtap'); if (b) b.textContent = 'That\'s all of them'; } } else tapLabel();
}
function endTap() {
  const k = tapping; tapping = null; if (!k) return; if (!S.times.some(x => x != null)) { S.times = []; S.wt = []; }
  else if (!k.ok) say(`You got ${k.n} of ${k.U.length} in. The rest won't show.`); wordUi();
}
function tapLabel() { const b = $('#cmtap'), u = tapping && tapping.U[tapping.n]; if (b && u) b.textContent = 'TAP: ' + (u.x || '(clear the screen)'); }
function shift(d) { S.times = timesNow().map(x => x == null ? null : Math.max(0, x + d)); S.wt = S.wt.map(l => l && l.map(x => x == null ? null : Math.max(0, x + d))); }

/* ---------- the page ---------- */
const chips = (name, list, on) => `<div class="chips">${list.map(([k, l]) => `<button class="chip${on(k) ? ' on' : ''}" aria-pressed="${!!on(k)}" data-cm="${name}" data-v="${k}">${e(l)}</button>`).join('')}</div>`;
const say = t => { note = t; const x = root && $('#cmsay'); if (x) x.textContent = t; };
const progress = p => { const b = $('#cmbar'); if (b) b.style.transform = `scaleX(${p})`; };
const fileRow = (k, label, has, hint, accept) => `<label class="hmrow cmfile${has ? ' got' : ''}"><span class="grow"><b>${label}</b><small>${e(has || hint)}</small></span><em class="btn sm">${has ? 'Change' : 'Add'}</em><input type="file" data-cmfile="${k}" ${accept ? `accept="${accept}"` : ''} aria-label="${label}"></label>`;
function build() {
  root = document.createElement('div'); root.className = 'cm';
  root.innerHTML = `<div id="cmart"></div><h1>Make a clip</h1><p class="muted small">Your files stay on this device. Nothing gets uploaded or posted.</p>
  <div id="cmlook"></div><div id="cmfiles"></div>
  <div class="cmprev"><canvas id="cmcv" width="${W}" height="${H}" role="img" aria-label="Preview of your clip"></canvas><i id="cmbar"></i><video id="cmvd" playsinline muted preload="auto" aria-hidden="true" tabindex="-1"></video></div>
  <p id="cmsay" class="small" role="status"></p><div id="cmgo" class="hmtwo"></div><div id="cmout"></div>
  <div id="cmtrim"></div><div id="cmtracks"></div><div id="cmwords"></div>`;
  cv = $('#cmcv'); cx = cv.getContext('2d', {alpha: false}); vd = $('#cmvd'); vd.muted = true;
  ['seeked', 'loadeddata'].forEach(k => vd.addEventListener(k, still));
  root.addEventListener('click', click); root.addEventListener('pointerdown', x => { if (tapping && x.target.closest('#cmtap')) { x.preventDefault(); tapLine(); } }); // on the press, not the release
  document.addEventListener('keydown', x => { if (tapping && (x.key === ' ' || x.key === 'Enter') && !x.repeat && !x.target.closest('[data-cm=stop]')) { x.preventDefault(); tapLine(); } }); root.addEventListener('input', input); root.addEventListener('change', x => { const k = x.target.dataset.cmfile; if (k) { const f = x.target.files[0]; if (f) load(k, f); } });
  document.addEventListener('visibilitychange', () => { if (document.hidden && run) stop(); });
  Promise.all([document.fonts.load('800 78px Figtree'), document.fonts.load('400 178px "WLC Narrow"')]).then(still, () => {}); ui();
}
function ui() { lookUi(); trimUi(); trackUi(); wordUi(); buttons(); result(); seekStill(); }
function lookUi() {
  $('#cmlook').innerHTML = chips('look', LOOKS, k => k === S.look) + `<p class="small muted cmnote">${SAY[S.look]}</p>`;
  $('#cmfiles').innerHTML = (usesVid() ? fileRow('vid', 'Your video', S.vid && S.vid.name, 'Filmed upright works best', 'video/*') : '') + fileRow('song', 'Your song', S.song && S.song.name, 'MP3, WAV or M4A', 'audio/*,.mp3,.wav,.m4a,.aif,.aiff') + (usesAls() ? fileRow('als', 'Ableton file', S.als && `${S.als.name}, ${Math.round(S.als.bpm * 100) / 100} BPM, ${S.als.tracks.length} tracks`, 'The .als for that song', '') : '');
}
function buttons() {
  const r = run && run.mode;
  $('#cmgo').innerHTML = r ? `<button class="btn wide cmspan" data-cm="stop">${r === 'make' ? 'Making it. Keep this open. Tap to stop' : 'Stop'}</button>` : `<button class="btn" data-cm="play">▶ Play it</button><button class="btn hot" data-cm="make">Make the video</button>`;
  root.classList.toggle('blank', !(usesVid() && S.vid) && !(usesAls() && S.als)); const t = $('#cmtap'); if (t && !tapping) t.textContent = S.times.length ? 'Tap them in again' : 'Tap the words in'; root.classList.toggle('making', r === 'make');
}
const slider = (k, max, v, a, b) => `<div class="cmslide"><button class="btn sm" data-cm="nudge" data-v="${k}" data-d="-1" aria-label="${a}">◂</button><input type="range" data-cmr="${k}" min="0" max="${max.toFixed(2)}" step="${k === 'vidAt' ? .04 : .05}" value="${v}" aria-label="${b}"><button class="btn sm" data-cm="nudge" data-v="${k}" data-d="1" aria-label="${a.replace('earlier', 'later')}">▸</button></div>`;
function trimUi() {
  const s = S.song, v = usesVid() && S.vid, box = $('#cmtrim'); if (!s && !v) { box.innerHTML = ''; return; }
  box.innerHTML = (s ? `<div class="hmsec"><h2>Part of the song</h2><span id="cmst"></span></div><canvas id="cmwave" width="700" height="110" aria-hidden="true"></canvas>${slider('songAt', Math.max(0, s.buf.duration - 3), S.songAt, 'A little earlier in the song', 'Where the clip starts in the song')}${chips('len', [[7, '7 sec'], [10, '10 sec'], [15, '15 sec'], [20, '20 sec'], [30, '30 sec']], k => k === S.len)}` : '')
    + (v ? `<div class="hmsec"><h2>Where the video starts</h2><span id="cmvt"></span></div>${slider('vidAt', Math.max(0, S.vid.dur - 1), S.vidAt, 'A little earlier in the video', 'Where the video starts')}<p class="small muted" id="cmvn"></p>` : '')
    + (s && usesAls() && S.als ? `<label class="f" for="cmbar1">Your export starts at bar</label><input id="cmbar1" type="number" inputmode="numeric" min="1" max="999" value="${S.bar1}"><p class="small muted">Leave it at 1 if you exported the whole song. If the line isn't on the beat, change this.</p>` : '');
  times();
}
function times() {
  const a = $('#cmst'), b = $('#cmvt'), n = $('#cmvn'), w = $('#cmwave'); if (a) a.textContent = `${mmss(S.songAt)} to ${mmss(S.songAt + len())}`; if (b) b.textContent = mmss(S.vidAt);
  if (n) n.textContent = S.vid.dur - S.vidAt < len() - .1 ? `There's only ${(S.vid.dur - S.vidAt).toFixed(1)} seconds of video from here, so it'll start over partway.` : 'Move this if your hands don\'t line up with the song.';
  if (w && S.song) { const c = w.getContext('2d'), P = S.song.peaks, D = S.song.buf.duration; c.clearRect(0, 0, 700, 110); for (let x = 0; x < 700; x += 5) { const i0 = Math.floor(x / 700 * P.length), i1 = Math.max(i0 + 1, Math.floor((x + 5) / 700 * P.length)); let m = 0; for (let i = i0; i < i1; i++) if (P[i] > m) m = P[i]; const s = x / 700 * D, on = s >= S.songAt - D / 280 && s < S.songAt + len(); c.fillStyle = on ? '#b9a4ff' : '#4a4654'; const h = Math.max(3, m * 104); c.fillRect(x, 55 - h / 2, 3, h); } }
}
function trackUi() {
  const box = $('#cmtracks'); if (!usesAls() || !S.als) { box.innerHTML = ''; return; } const few = S.look === 'full' || S.look === 'float', on = few ? S.few : S.big, max = S.look === 'float' ? 3 : 4;
  box.innerHTML = `<div class="hmsec"><h2>Tracks</h2><span>${few ? `pick up to ${max}` : `${on.length} of ${S.als.tracks.length}`}</span></div><div class="chips">${S.als.tracks.map((t, i) => `<button class="chip cmtr${on.includes(i) ? ' on' : ''}" aria-pressed="${on.includes(i)}" data-cm="track" data-v="${i}" style="--t:${hex(t, i)}">${e(t.name)}</button>`).join('')}</div>
  <label class="f">Colors</label><div class="row"><button class="btn sm" data-cm="mix">Shuffle Ableton's colors</button>${S.mix ? '<button class="btn sm plain" data-cm="unmix">Back to mine</button>' : ''}</div>
  ${S.look === 'only' ? '' : `<label class="f">Where the tracks go</label>${chips('at', [['top', 'Top'], ['mid', 'Middle'], ['low', 'Bottom']], k => k === S.at)}`}`;
}
function wordUi() {
  const box = $('#cmwords'), kit = window.HOMEHUB && window.HOMEHUB.lyrics ? window.HOMEHUB.lyrics(S.which) : '', name = window.HOMEHUB && window.HOMEHUB.title ? window.HOMEHUB.title(S.which) : '';
  if (!box.innerHTML) box.innerHTML = `<div class="hmsec"><h2>Words</h2><span>optional</span></div><textarea id="cmw" rows="5" maxlength="3000" placeholder="One line at a time. An empty line shows nothing." aria-label="Words on the video"></textarea><div id="cmwx"></div>`;
  const ta = $('#cmw'); if (document.activeElement !== ta) ta.value = S.words;
  const T = S.times, L = lines(), done = T.some(x => x != null);
  $('#cmwx').innerHTML = `${S.words.trim() && !name ? '' : `<button class="hmrow" style="margin-top:8px" data-act="hm-clipsong"><span class="grow"><b>${name ? e(name) : 'Pick the song'}</b><small>${name ? kit ? 'Its lyrics are in your song kit' : 'No lyrics in its song kit yet' : 'From your songs in MAP'}</small></span><em class="mgr">${name ? 'CHANGE' : 'PICK'}</em></button>`}${kit && !S.words ? '<button class="btn sm" data-cm="kit">Use its lyrics</button>' : ''}${S.words.trim() ? `${chips('wordsLook', [['white', 'White'], ['paper', 'On paper'], ['brat', 'Brat']], k => k === S.wordsLook)}${chips('wordsAt', [['top', 'Top'], ['mid', 'Middle'], ['low', 'Bottom']], k => k === S.wordsAt)}
    ${S.wordsLook === 'brat' ? chips('tapBy', [['word', 'Tap every word'], ['line', 'Tap every line']], k => k === S.tapBy) : ''}<button class="btn wide" id="cmtap" data-cm="tap">${done ? 'Tap them in again' : 'Tap the words in'}</button>
    <p class="small muted">${done ? 'Showing where you tapped.' : `Spread out evenly for now. To time them, press this and tap when each ${byWord() ? 'word' : 'line'} starts.`}</p>
    ${done ? `<div class="cmshift"><button class="btn sm" data-cm="shift" data-d="-.05">◂ Sooner</button><button class="btn sm" data-cm="shift" data-d=".05">Later ▸</button></div>${L.map((l, i) => l ? `<div class="cmline"><span>${T[i] == null ? '--' : mmss(T[i])}</span><b>${e(l)}</b><button class="btn sm" data-cm="redo" data-v="${i}">Redo</button></div>` : '').join('')}` : ''}` : ''}`;
}
function result() {
  const o = S.out; $('#cmout').innerHTML = o ? `<div class="cmdone"><video src="${o.url}" controls playsinline></video><button class="btn hot wide" data-cm="save">Save it</button><p class="small muted">${o.mp4 ? 'It\'s on this device only until you save it.' : 'This browser made a kind of video TikTok and Instagram may not take. Use Safari or an up to date Chrome.'}${o.slow ? ` This device only kept up with ${o.fps} frames a second, so it may look choppy. Close other apps or try your laptop.` : ''}</p></div>` : '';
}
function click(x) {
  const b = x.target.closest('[data-cm]'); if (!b) return; const k = b.dataset.cm, v = b.dataset.v;
  if (k === 'stop') { stop(); return; } if (tapping) { if (!tapping.ok || k === 'tap') return; stop(); } if (k === 'save') { saveOut(); return; }
  if (run) { if (run.mode === 'make') return; stop(); if (k === 'play') return; }
  if (k === 'play') play('look'); else if (k === 'make') { if (!window.MediaRecorder || !cv.captureStream) { say('This browser can\'t make videos. Use Safari on your phone or Chrome on your laptop.'); return; } play('make'); }
  else if (k === 'tap') startTap();
  else if (k === 'redo') startTap(+v);
  else if (k === 'shift') { shift(+b.dataset.d); wordUi(); still(); }
  else if (k === 'look') { S.look = v; note = ''; say(''); lookUi(); trimUi(); trackUi(); buttons(); seekStill(); }
  else if (k === 'len') { S.len = +v; S.times = []; S.wt = []; trimUi(); wordUi(); still(); }
  else if (k === 'nudge') { const r = $(`[data-cmr="${v}"]`); set(v, clamp(S[v] + b.dataset.d * (v === 'vidAt' ? .04 : .1), 0, +r.max)); r.value = S[v]; }
  else if (k === 'track') { const few = S.look === 'full' || S.look === 'float', key = few ? 'few' : 'big', i = +v, max = S.look === 'float' ? 3 : 4; let L = S[key].slice(); if (L.includes(i)) L = L.filter(j => j !== i); else { L.push(i); if (few && L.length > max) L.shift(); } if (!L.length) { say('Keep at least one track.'); return; } S[key] = L; trackUi(); still(); }
  else if (k === 'mix') { const P = BANK.map((_, i) => i).filter(i => i !== 69).sort(() => Math.random() - .5); S.mix = S.als.tracks.map((_, i) => P[i % P.length]); trackUi(); still(); }
  else if (k === 'unmix') { S.mix = null; trackUi(); still(); }
  else if (k === 'kit') { S.words = window.HOMEHUB.lyrics(S.which); S.times = []; S.wt = []; wordUi(); still(); }
  else if (k === 'at') { S.at = v; trackUi(); still(); }
  else if (k === 'wordsAt' || k === 'wordsLook' || k === 'tapBy') { S[k] = v; wordUi(); still(); }
}
function set(k, v) { S[k] = v; if (k === 'songAt' && S.times.length) { S.times = []; S.wt = []; wordUi(); } times(); k === 'vidAt' ? seekStill() : still(); }
function input(x) {
  const t = x.target;
  if (t.dataset.cmr) { if (run) stop(); set(t.dataset.cmr, +t.value); }
  else if (t.id === 'cmw') { if (run) stop(); const n = lines().length, had = !!S.words.trim(); S.words = t.value; S.wt = S.wt.map((l, i) => l && lines()[i] != null && split(lines()[i]).length === l.length ? l : null); if (lines().length !== n) { S.times = []; S.wt = []; } if (had !== !!S.words.trim() || !S.times.length) wordUi(); still(); }
  else if (t.id === 'cmbar1') { S.bar1 = clamp(Math.round(+t.value) || 1, 1, 999); still(); }
}
async function load(k, f) {
  if (run) stop(); const name = f.name.replace(/\.[^.]+$/, ''); say(`Opening ${f.name}…`);
  try {
    if (k === 'song') {
      const buf = await ctx().decodeAudioData(await f.arrayBuffer()).catch(() => { throw new Error('Couldn\'t open that song. Try an MP3 or WAV.'); });
      const d = buf.getChannelData(0), h = Math.floor(buf.sampleRate / 50), P = new Float32Array(Math.ceil(d.length / h)); let top = .01; for (let i = 0; i < P.length; i++) { let m = 0; for (let j = i * h; j < (i + 1) * h; j += 4) { const q = Math.abs(d[j] || 0); if (q > m) m = q; } P[i] = m; if (m > top) top = m; } for (let i = 0; i < P.length; i++) P[i] /= top;
      S.song = {name, buf, peaks: P}; S.songAt = 0; S.times = []; S.wt = []; if (S.als) autoPick();
    } else if (k === 'vid') {
      const url = URL.createObjectURL(f), old = S.vid; await new Promise((ok, no) => { const z = setTimeout(no, 15000), done = g => { clearTimeout(z); vd.onloadeddata = vd.onerror = null; g(); }; vd.onloadeddata = () => done(vd.videoWidth ? ok : no); vd.onerror = () => done(no); vd.src = url; vd.load(); }).catch(() => { URL.revokeObjectURL(url); S.vid = null; throw new Error('This browser can\'t open that video. iPhone videos can fail in Chrome on a laptop, so try it on your phone.'); });
      if (old) URL.revokeObjectURL(old.url); S.vid = {name, url, dur: vd.duration}; S.vidAt = 0;
    } else { S.als = await readAls(f); S.mix = null; S.bar1 = 1; autoPick(); }
    say('');
  } catch (err) { console.error(err); say(err.message || 'Couldn\'t open that file.'); }
  lookUi(); trimUi(); trackUi(); wordUi(); buttons(); seekStill();
}
window.CLIPS = {render(m) { if (!root) build(); const bar = window.HOMEHUB && window.HOMEHUB.artistBar ? window.HOMEHUB.artistBar() : '', at = root.querySelector('#cmart'); if (at && at.dataset.b !== bar) { at.innerHTML = bar; at.dataset.b = bar; } if (m.firstChild !== root) { m.replaceChildren(root); wordUi(); seekStill(); } }, song(id) { S.which = id; if (root) wordUi(); }, leave() { if (run) stop(); }, busy: () => !!run};
})();
