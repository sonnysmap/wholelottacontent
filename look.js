// Pieces the TikTok, IG and YouTube sides draw with. Numbers are shown as the people in front of the screen
// (one figure per viewer, like the silhouette in the logo) and as the video itself (lit up to where people left).
(() => {
'use strict';
const esc = s => String(s ?? '').replace(/[&<>"']/g, m => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[m]));
const fmt = n => n == null || isNaN(n) ? '—' : n >= 1e6 ? (n / 1e6).toFixed(1).replace(/\.0$/, '') + 'M' : n >= 1e4 ? Math.round(n / 1e3) + 'K' : n >= 1e3 ? (n / 1e3).toFixed(1).replace(/\.0$/, '') + 'K' : String(Math.round(n));
// Same video, same crowd every time it's drawn.
function dice(seed) { let h = 2166136261; for (const c of String(seed)) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return () => { h = Math.imul(h ^ h >>> 15, 2246822507); h = Math.imul(h ^ h >>> 13, 3266489909); return ((h ^= h >>> 16) >>> 0) / 4294967296; }; }
const person = (x, y, s, on) => `<path class="p${on ? ' on' : ''}" transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) scale(${s.toFixed(2)})" d="M-4.6-8.6C-4.6-15 4.6-15 4.6-8.6 4.6-5.6 3.4-3.6 2.4-2.6 2.6-1 8.6-.6 9.4 5V26H-9.4V5C-8.6-.6-2.6-1-2.4-2.6-3.4-3.6-4.6-5.6-4.6-8.6Z"/>`;

// 100 people, with as many lit as the rate says.
function crowd(rate, seed, label) {
  const r = dice(seed), n = rate == null ? 0 : rate > 0 ? Math.max(1, Math.min(100, Math.round(rate * 100))) : 0;
  const seats = Array.from({length: 100}, (_, i) => i); for (let i = 99; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [seats[i], seats[j]] = [seats[j], seats[i]]; }
  const on = new Set(seats.slice(0, n)); let g = '';
  for (let row = 0; row < 5; row++) for (let c = 0; c < 20; c++) g += person((c + (row % 2 ? .75 : .25)) * 20 + (r() - .5) * 5, 18 + row * 21 + (r() - .5) * 5, .86 + row * .05 + (r() - .5) * .12, on.has(row * 20 + c));
  return `<svg class="crowd" viewBox="0 0 400 124" role="img" aria-label="${esc(label)}">${g}</svg>`;
}
// The video on a big screen with the crowd in front of it.
const house = (img, rate, seed, label) => `<div class="house"><div class="hs${img ? '' : ' none'}">${img ? `<img alt="" src="${esc(img)}">` : ''}<i class="lines"></i></div>${crowd(rate, seed, label)}</div>`;

// A round number of views per figure, so the biggest turnout is about "most" figures.
function unit(hi, most) { let u = 1; for (const k of [1, 2, 5, 10, 25, 50, 100, 250, 500, 1e3, 2500, 5e3, 1e4, 25e3, 5e4, 1e5, 25e4, 5e5, 1e6]) { u = k; if (hi / k <= most) break; } return u; }
function queueUp(views, u, rate) {
  const n = views ? Math.max(1, Math.round(views / u)) : 0, lit = Math.round(n * (rate || 0)), per = 25, rows = Math.max(1, Math.ceil(n / per)); let g = '';
  for (let i = 0; i < n; i++) g += person(7 + (i % per) * 12, 12 + Math.floor(i / per) * 20, .58, i < lit);
  return `<svg class="line" viewBox="0 0 302 ${rows * 20 + 6}" aria-hidden="true">${g}</svg>`;
}
// Turnout per video: a column of people each. rows: [{views, tip, early, attrs}], tapped ones read out in the line above.
function turnout(rows, act, noun) {
  const hi = Math.max(1, ...rows.map(r => r.views || 0)), u = unit(hi, 9), n = rows.length, cw = Math.min(64, 600 / n), x0 = (600 - cw * n) / 2, H = Math.max(3, Math.round(hi / u)) * 21 + 28;
  return `<div class="chart turn"><div class="readout" aria-live="polite">1 person = ${fmt(u)} view${u > 1 ? 's' : ''} · tap a ${noun}</div><svg viewBox="0 0 600 ${H}" role="img" aria-label="Views for the last ${n} videos">
  ${rows.map((r, i) => { const k = r.views ? Math.max(1, Math.round(r.views / u)) : 0, x = x0 + (i + .5) * cw; let g = ''; for (let j = k - 1; j >= 0; j--) g += person(x, H - 22 - j * 21, Math.min(1, cw / 21), true);
    return `<g data-act="${act}" data-tip="${esc(r.tip)}"${r.early ? ' class="early"' : ''}>${g}<rect class="hit" x="${x - cw / 2}" y="0" width="${cw}" height="${H}"><title>${esc(r.tip)}</title></rect></g>`; }).join('')}</svg></div>`;
}

// One video as a strip of its own film: as wide as it is long, in colour up to the average second people left.
function strips(list) {
  const most = Math.max(1, ...list.map(v => v.len || 0));
  return `<div class="strips">${list.map(v => {
    const w = v.len ? 45 + 55 * v.len / most : 100, p = v.len && v.watched ? Math.min(100, v.watched / v.len * 100) : 0, bg = v.img ? ` style="background-image:url('${esc(encodeURI(decodeURI(v.img)))}')"` : '';
    return `<button class="strip" data-act="${v.act}" data-id="${esc(v.id)}"><span class="st"><b>${esc(v.label)}</b><span class="v">${fmt(v.views)}<small>views</small></span></span>
    <span class="film" style="width:${w.toFixed(0)}%"><i class="f"${bg}></i>${p ? `<i class="lit" style="width:${p.toFixed(1)}%"><i class="f"${bg}></i></i><i class="cut${p > 72 ? ' l' : ''}" style="left:${p.toFixed(1)}%"><em>${v.watched < 10 ? +v.watched.toFixed(1) : Math.round(v.watched)}s</em></i>` : ''}${v.len ? `<em class="end">${Math.round(v.len)}s</em>` : ''}</span>
    <span class="s">${esc(v.sub)}</span></button>`; }).join('')}</div>`;
}

// What's left in a queue, one frame per video, and the day it runs out.
function tape(left, posted, line, word = 'left') {
  return `<div class="tape"><div class="tl"><b>${left}</b><span>${word}<br><em>${esc(line)}</em></span></div><div class="fr" role="img" aria-label="${posted} posted, ${left} ${word}">${'<i class="d"></i>'.repeat(posted)}${left ? '<i class="n"></i>' + '<i></i>'.repeat(left - 1) : ''}</div></div>`;
}
const runsOut = (left, doneToday) => { const d = new Date(); d.setDate(d.getDate() + left - 1 + (doneToday ? 1 : 0)); return d.toLocaleDateString(undefined, {month: 'short', day: 'numeric'}); };

// Notes read like the rhyme breakdowns: the words to act on are highlighted, and one colour means one problem on every account.
const MARK = {open: 'the opening', talk: 'comments', more: 'do it again', out: 'how it goes out', bad: 'broken'};
const markOf = t => { const s = esc(t.t), hl = s.replace(/^\[([^\]]*)\]/, (m, x) => `<mark class="m-${t.c || 'none'}">${x}</mark>`); return hl; };
const key = T => { const n = {}; T.forEach(t => { if (t.c) n[t.c] = (n[t.c] || 0) + 1; }); const k = Object.keys(MARK).filter(c => n[c]);
  return k.length ? `<p class="mkey">${k.map(c => `<span><mark class="m-${c}">${MARK[c]}</mark> ×${n[c]}</span>`).join('')}</p>` : ''; };
const notes = (T, after) => `<div class="lyr">${[...T].sort((a, b) => (b.lvl === 'warn') - (a.lvl === 'warn')).map(t => `<div class="ln"><p class="big">${markOf(t)}</p><p>${esc(t.b)}</p>${after ? after(t) : ''}</div>`).join('')}</div>`;

window.LOOK = {fmt, house, unit, queueUp, turnout, strips, tape, runsOut, notes, key};
})();
