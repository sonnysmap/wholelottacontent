// MANAGER — a tab in HOME: places to send your music, what each one wants, what to say, and when to follow up.
// The places are your own data (cq_find/<id>), brought in with ⋯ → Import a data file. What you've done with each one is
// kept apart, in cq_home/f-<id>, so importing a newer list never undoes it. This file never sends anything itself.
// This repo is public: no places, names or addresses belong in here.
window.MGR = api => {
'use strict';
const {A, e, H, setH, w, until, niceDate, plural, sec, sheetHead, kitVal, KIT, song: find, songRows, ownKey, artistId, sendCheck, who, artistName, cfg, setCfg, disc, kitSheet, songSheet} = api;
const F = new Map(); let open = null, chip = 'all', more = {}, editing = false;
const DAY = 86400e3, PRI = [['now', 'Send now'], ['good', 'Good shots'], ['stretch', 'Stretches']];
const KIND = {show: 'Show', contest: 'Contest', radio: 'Radio', playlist: 'Playlist', interview: 'Interview', page: 'Page', blog: 'Blog', label: 'Label'};
const MANY = {show: 'Shows', contest: 'Contests', radio: 'Radio', playlist: 'Playlists', interview: 'Interviews', page: 'Pages', blog: 'Blogs', label: 'Labels'};
const str = x => typeof x === 'string' ? x.trim() : '', isDay = x => /^\d{4}-\d\d-\d\d$/.test(x || ''), link = x => /^https:\/\//.test(str(x)) ? str(x) : '';
const dayOf = ts => A().ymd(new Date(ts)), since = d => -until(d);

/* ---------- where each one stands ---------- */
// Each artist has their own record for a place. A place shows for the artists in its "for" list, or the main artist if it has none.
const keyOf = id => ownKey('f-' + id), fits = f => Array.isArray(f.for) && f.for.length ? f.for.includes(artistId()) : !who();
const st = f => { const s = H()[keyOf(f.id)] || {}, b = f.start || {}; return 'st' in s ? s : {...s, st: b.st || '', at: isDay(b.at) ? b.at : ''}; };
const setSt = (id, x) => { const f = F.get(id); setH(keyOf(id), {...st(f), ...x}); A().render(); };
const wait = f => f.follow === false ? 0 : +f.follow || (f.how === 'form' && f.kind !== 'show' ? 0 : 14);
const opens = f => isDay(f.opens) && until(f.opens) > 0;
function where(f) { // open, over, follow, wait, quiet, yes, no, skip
  const s = st(f);
  if (s.st === 'sent') { const n = isDay(s.at) ? since(s.at) : 0, last = isDay(s.fu) ? since(s.fu) : n; return !s.fu && wait(f) && n >= wait(f) && n < wait(f) + 30 ? 'follow' : last >= 30 ? 'quiet' : 'wait'; }
  if (s.st) return s.st;
  return f.gone || (isDay(f.due) && until(f.due) < 0) ? 'over' : 'open';
}
const all = () => [...F.values()].filter(f => str(f.name) && fits(f)).sort((a, b) => (a.rank || 999) - (b.rank || 999) || a.name.localeCompare(b.name));
const next = f => opens(f) ? f.opens : isDay(f.due) ? f.due : '';
const dated = L => L.filter(f => next(f)).sort((a, b) => next(a) < next(b) ? -1 : next(a) > next(b) ? 1 : 0);
const away = n => n === 0 ? 'today' : n === 1 ? 'tomorrow' : `in ${n} days`;
const when = f => opens(f) ? `Opens ${niceDate(f.opens)}` : isDay(f.due) ? `Due ${niceDate(f.due)}` : '';

/* ---------- the song and your stuff ---------- */
const song = () => find(cfg()[ownKey('mgrSong')]) || find(cfg()[ownKey('next')]);
const YOU = ['bio', 'links', 'live', 'press', 'email', 'ig', 'artist', 'city'];
const lab = k => { const d = KIT.find(x => x[0] === k); return d ? d[1] : k; };
const val = k => k === 'song' ? (song() || {title: ''}).title : kitVal(song(), k);
const known = k => KIT.some(x => x[0] === k);
const BLANK = {artist: 'artist name', city: 'city', bio: 'short bio', links: 'music links', live: 'live video link', press: 'link to photos of you', email: 'your email', ig: 'your Instagram', song: 'song', stream: 'streaming link', line: 'one line about the song', wav: 'WAV link', photos: 'cover link', credits: 'credits', lyrics: 'lyrics'};
const fill = t => str(t).replace(/\{([a-z]+)\}/g, (m, k) => BLANK[k] ? val(k).replace(k === 'line' ? /[.\s]+$/ : /$^/, '') || `[${BLANK[k]}]` : m);
const mark = t => e(t).replace(/\[[^\]\n]{2,60}\]/g, m => `<mark>${m}</mark>`);
const blanks = t => new Set(t.match(/\[[^\]\n]{2,60}\]/g) || []).size;
function message(f) {
  const s = st(f); if (str(s.msg)) return s.msg;
  if (str(f.say)) return fill(f.say);
  if (!str(f.open)) return '';
  const hi = `Hi! ${str(f.open)} I'm {artist}, an independent artist from {city}.`;
  if (f.kind === 'show') return fill(`${hi} I'd love to play. Here's a live video: {live}\n\nAnd my music: {links}`);
  if (f.kind === 'interview') return fill(`${hi} I'd love to come on. {bio}\n\nHere's my music: {links}`);
  return fill(`${hi} I'd love for you to hear {song}. {line}.\n\n{stream}${f.how === 'email' ? '\n\n{artist}\n{email}\n{ig}' : ''}`);
}
const subject = f => fill(f.subj || (f.kind === 'show' ? '{artist}, for your next show' : f.kind === 'interview' ? '{artist}, from {city}' : '{song} by {artist}'));
const nudge = f => { const d = isDay(st(f).at) ? niceDate(st(f).at) : '[date]'; return fill(f.kind === 'show' ? `Hi! I reached out on ${d} about playing. Just checking you got it. I'm still up for it if there's room.\n\n{artist}` : f.kind === 'interview' ? `Hi! I wrote to you on ${d} about coming on. Just checking you got it.\n\n{artist}` : `Hi! I sent you {song} on ${d}. Just checking you got it. Here's the link again: {stream}\n\n{artist}`); };
const asks = f => (Array.isArray(f.asks) ? f.asks : []).map(a => typeof a === 'string' ? {t: a} : a).filter(a => a && (str(a.t) || known(a.k)));
const key = a => str(a.t).replace(/[^\w ]/g, '').slice(0, 40) || a.k;
const has = (f, a) => known(a.k) ? !!val(a.k) : !!(st(f).tick || {})[key(a)];
const short = f => asks(f).filter(a => !has(f, a)).length;

/* ---------- the list ---------- */
const DOT = ['#ff77c1', '#a9ff5b', '#6fd0ff', '#ffb35c', '#b9a2ff', '#ffe04d'], dot = f => DOT[[...f.name].reduce((n, c) => n + c.charCodeAt(0), 0) % DOT.length];
const facts = f => [KIND[f.kind], str(f.where), str(f.cost)].filter(Boolean).join(' · ');
function row(f, sub, right, dim) {
  return `<button class="hmrow${dim ? ' mgdim' : ''}" data-act="hm-mg" data-id="${e(f.id)}"><i class="mgdot" style="--c:${dot(f)}">${e(f.name.replace(/^(the|a) /i, '')[0].toUpperCase())}</i><span class="grow"><b>${e(f.name)}</b><small>${e(sub)}</small></span>${right ? `<em class="mgr">${e(right)}</em>` : ''}</button>`;
}
const group = (id, title, L, sub, right, dim, cap = 5) => !L.length ? '' : `${sec(title, L.length)}${(more[id] ? L : L.slice(0, cap)).map(f => row(f, sub(f), right ? right(f) : '', dim)).join('')}${L.length > cap ? `<button class="link small" data-act="hm-mgmore" data-id="${id}">${more[id] ? 'Show less' : `Show all ${L.length}`}</button>` : ''}`;
function big(f) {
  const n = until(next(f)), miss = short(f);
  return `<button class="mgbig" data-act="hm-mg" data-id="${e(f.id)}"><span class="mgk">${opens(f) ? 'OPENS' : 'DUE'} ${away(n).toUpperCase()}</span><b>${e(f.name)}</b><span>${e(str(f.why) || facts(f))}</span><span class="mgt">${opens(f) ? `<i>${niceDate(f.opens)} opens</i>` : ''}${isDay(f.due) ? `<i>${niceDate(f.due)} closes</i>` : ''}${miss ? `<i>${plural(miss, 'thing')} missing</i>` : ''}</span></button>`;
}
function vList() {
  const L = all(); if (!L.length && F.size) return `<h1>Manager</h1><p>No places picked for ${e(artistName())} yet. The ones on your list fit your other music better.</p>${stuffRow()}${songRow()}<button class="link small" style="margin-top:18px" data-act="vault-import">Import new places</button>`;
  if (!L.length) return `<h1>Manager</h1><p>Shows, contests, radio, playlists and pages to send your music to, with what each one wants and what to say.</p><p class="muted small">Your list comes in as a data file.</p><button class="btn hot wide" data-act="vault-import">Import your list</button>${stuffRow()}`;
  const at = k => L.filter(f => where(f) === k), op = at('open'), D = dated(op), top = D[0], soon = D.slice(1);
  const kinds = Object.keys(KIND).filter(k => op.some(f => f.kind === k)), near = op.some(f => f.near);
  if (chip !== 'all' && chip !== 'near' && !kinds.includes(chip)) chip = 'all';
  const inn = op.filter(f => chip === 'all' || (chip === 'near' ? f.near : f.kind === chip));
  const past = [...at('yes'), ...at('no'), ...at('quiet'), ...at('skip'), ...at('over')], END = {yes: 'Said yes', no: 'Said no', quiet: 'No answer', skip: 'Not for you', over: 'Closed'};
  return `<h1>Manager</h1><p class="muted small">${plural(op.length, 'place')} left to send to. ${at('wait').length + at('follow').length ? plural(at('wait').length + at('follow').length, 'answer') + ' to wait on.' : 'Nothing sent yet.'}</p>
  ${top ? big(top) : ''}
  ${group('due', 'Coming up', soon, f => `${when(f)} · ${short(f) ? plural(short(f), 'thing') + ' missing' : asks(f).length ? 'You have everything' : KIND[f.kind] || ''}`, f => until(next(f)) + 'd', 0, 4)}
  ${group('fu', 'Follow up', at('follow'), f => `Sent ${niceDate(st(f).at)}, no answer yet`, () => 'WRITE')}
  ${stuffRow()}
  ${songRow()}
  <div class="chips mgchips">${[['all', 'All'], ...(near ? [['near', 'Near you']] : []), ...kinds.map(k => [k, MANY[k]])].map(([k, l]) => `<button class="chip${chip === k ? ' on' : ''}" data-act="hm-mgchip" data-id="${k}">${l}</button>`).join('')}</div>
  ${PRI.map(([p, t]) => group(p, t, inn.filter(f => (PRI.some(x => x[0] === f.pri) ? f.pri : 'good') === p), f => [facts(f), str(f.why)].filter(Boolean).join('. '), f => next(f) ? (opens(f) ? 'OPENS ' : 'DUE ') + niceDate(next(f)) : '')).join('') || ''}
  ${inn.length ? '' : '<p class="empty">You got through all of these</p>'}
  ${group('wait', 'Waiting to hear back', at('wait'), f => `${isDay(st(f).at) ? 'Sent ' + niceDate(st(f).at) : 'Sent'}${st(f).fu ? ', followed up ' + niceDate(st(f).fu) : ''}`)}
  ${group('past', 'Done', past, f => END[where(f)], null, 1, 3)}
  <button class="link small" style="margin-top:18px" data-act="vault-import">Import new places</button>`;
}
const songRow = () => { const S = song(); return `<button class="hmrow" data-act="hm-mgsong">${S ? disc(S) : ''}<span class="grow"><b>${S ? 'Sending: ' + e(S.title) : 'Pick a song to send'}</b><small>${S ? (val('stream') ? 'The messages use this song' : 'No streaming link yet') : 'The messages need one'}</small></span><em class="mgr">CHANGE</em></button>`; };
const stuffRow = () => { const n = YOU.filter(k => val(k)).length; return `<button class="hmrow" data-act="hm-mgstuff" style="margin-top:16px"><span class="grow"><b>Your stuff</b><small>Bio, links, photos and live video, ready to copy</small></span><em class="hmnum">${n}/${YOU.length}</em></button>`; };

/* ---------- one place ---------- */
function go1(f, W) {
  const to = str(f.to);
  if (f.how === 'email' && /^[^\s@?&]+@[^\s@?&]+$/.test(to)) return [`mailto:${to}?subject=${encodeURIComponent(W ? 'Re: ' + subject(f) : subject(f))}&body=${encodeURIComponent(W || message(f))}`, 'Open in mail'];
  if (f.how === 'dm' && /^@?[\w.]+$/.test(to)) return ['https://www.instagram.com/' + to.replace('@', '') + '/', 'Open their page ↗'];
  return link(f.url) ? [link(f.url), f.how === 'form' ? 'Open the form ↗' : 'Open their page ↗'] : null;
}
const card = (k, t, body, ed) => `<div class="field"><div class="lab">${t}<span>${ed ? `<button class="copy" data-act="hm-mgedit">EDIT</button> ` : ''}<button class="copy" data-act="hm-mgcopy" data-id="${k}">COPY</button></span></div>${mark(body)}</div>`;
function text(k) { const f = F.get(open); return k === 'to' ? str(f.to) : k === 'subj' ? subject(f) : k === 'nudge' ? nudge(f) : k === 'msg' ? message(f) : val(k); }
function vOne() {
  const f = F.get(open), s = st(f), is = where(f), g = go1(f, is === 'follow' ? nudge(f) : ''), Q = asks(f), m = message(f), d = next(f);
  const btn = (x, hot) => x ? `<a class="btn${hot ? ' hot' : ''}" href="${e(x[0])}" target="_blank" rel="noopener">${x[1]}</a>` : '';
  const top = `<button class="link" data-act="hm-mg" data-id="">◂ Manager</button><div class="mghead"><i class="mgdot" style="--c:${dot(f)}">${e(f.name.replace(/^(the|a) /i, '')[0].toUpperCase())}</i><h1>${e(f.name)}</h1></div>
  <p class="muted small">${e(facts(f))}${isDay(f.date) ? ` · Happens ${niceDate(f.date)}` : ''}</p>${str(f.why) ? `<p>${e(f.why)}</p>` : ''}${str(f.note) && !/yes|no|quiet/.test(is) ? `<div class="mgnote"><b>What to do</b>${e(f.note)}</div>` : ''}
  ${d && is === 'open' ? `<p class="hmline mgdue"><span>${opens(f) ? `Opens ${niceDate(f.opens)}${isDay(f.due) ? ', closes ' + niceDate(f.due) : ''}` : `Due ${niceDate(f.due)}, ${away(until(f.due))}`}</span></p>` : ''}`;
  const need = Q.length ? sec('What they ask for', `${Q.length - short(f)}/${Q.length}`) + Q.map(a => { const k = known(a.k), ok = has(f, a), t = str(a.t) || lab(a.k);
    return `<div class="hmrow"><button class="hmbox${ok ? ' mgok' : ''}" ${k ? `data-act="hm-mgadd" data-id="${a.k}" aria-label="${e(t)}: ${ok ? 'you have it' : 'missing'}"` : `data-act="hm-mgtick" data-id="${e(key(a))}" role="checkbox" aria-checked="${ok}" aria-label="${e(t)}"`}>${ok ? '✓' : ''}</button><span class="grow"><b>${e(t)}</b><small>${k ? ok ? 'You have it' : 'Missing' : ok ? 'Got it' : 'Tick it when you have it'}</small></span>${k ? ok ? `<button class="btn sm" data-act="hm-mgcopy" data-id="${a.k}">Copy</button>` : `<button class="btn sm hot" data-act="hm-mgadd" data-id="${a.k}">Add</button>` : ''}</div>`; }).join('') : '';
  const n = blanks(m + (f.how === 'email' ? subject(f) : ''));
  const say = editing ? `${sec('Your message')}<form id="mged"><textarea name="m" style="min-height:220px">${e(m)}</textarea><button class="btn hot wide" style="margin-top:10px">Save</button></form>${str(s.msg) ? '<button class="link small" data-act="hm-mgreset">Go back to the first version</button>' : ''}`
    : m ? `${sec(f.how === 'form' ? 'What to write' : 'Send this')}<div class="proj">${f.how !== 'form' && str(f.to) ? card('to', 'TO', f.to) : ''}${f.how === 'email' ? card('subj', 'SUBJECT', subject(f)) : ''}${card('msg', 'MESSAGE', m, 1)}</div>${n ? `<p class="small muted">${plural(n, 'blank')} left. <button class="link small" data-act="hm-mgkit">Fill in your stuff</button></p>` : ''}` : str(f.to) ? `<div class="proj">${card('to', 'TO', f.to)}</div>` : '';
  const act = (x, l, c = '') => `<button class="btn${c}" data-act="hm-mgset" data-id="${x}">${l}</button>`, rules = link(f.rules) ? `<p class="small"><a class="mglink" href="${e(link(f.rules))}" target="_blank" rel="noopener">Where it says how to send ↗</a></p>` : '';
  if (is === 'open') return `${top}${need}${say}${editing ? '' : `<div class="hmtwo" style="margin-top:12px">${btn(g)}${act('sent', 'I sent it', ' hot')}</div>${sendCheck()}`}${rules}<p class="muted small">${wait(f) ? `If they don't answer in ${plural(wait(f), 'day')}, a follow-up shows up here.` : f.follow === false ? 'They ask people not to follow up.' : 'No follow-up needed for this one.'}</p><button class="link small" data-act="hm-mgset" data-id="skip">Not for me</button>`;
  const back = `<button class="link small" data-act="hm-mgset" data-id="">${is === 'skip' ? 'Put it back on the list' : 'I haven\'t sent it'}</button>`;
  if (is === 'over') return `${top}<p class="hmline"><span>Closed</span></p>${rules}${btn(g)}`;
  if (is === 'skip') return `${top}${back}`;
  const sent = isDay(s.at) ? `Sent ${niceDate(s.at)}` : 'Sent', head = {yes: 'They said yes', no: 'They said no', quiet: 'No answer', wait: sent, follow: sent}[is];
  const chase = is === 'follow' ? `${sec('Follow up once')}<div class="proj">${card('nudge', 'MESSAGE', nudge(f))}</div><div class="hmtwo" style="margin-top:12px">${btn(g)}${act('fu', 'I followed up', ' hot')}</div>${sendCheck()}` : '';
  const nxt = is === 'wait' ? `<p class="muted small">${s.fu ? `You followed up ${niceDate(s.fu)}. That's enough, it's on them now.` : wait(f) && isDay(s.at) ? `Follow up ${niceDate(dayOf(new Date(s.at + 'T12:00').getTime() + wait(f) * DAY))} if they don't answer.` : 'Nothing else to do on this one.'}</p>` : '';
  return `${top}<p class="hmline"><span>${head}</span></p>${nxt}${chase}${/yes|no/.test(is) ? '' : `${sec('Did they answer?')}<div class="hmtwo">${act('yes', 'They said yes')}${act('no', 'They said no')}</div>`}${is === 'yes' && need ? need : ''}${rules}${back}`;
}

/* ---------- sheets ---------- */
function stuff() {
  A().openSheet(`${sheetHead('Your stuff')}<div class="proj" style="margin-top:12px">${YOU.map(k => { const v = val(k); return `<div class="field"><div class="lab">${e(lab(k).toUpperCase())}${v ? `<button class="copy" data-act="hm-mgcopy" data-id="${k}">COPY</button>` : ''}</div>${v ? e(v) : '<mark>Missing</mark>'}</div>`; }).join('')}</div><button class="btn hot wide" style="margin-top:12px" data-act="hm-mgkit">Change it</button>`);
}
function pick() {
  A().openSheet(`${sheetHead('Which song are you sending?')}${songRows('hm-mgpicked')}<button class="btn wide" style="margin-top:12px" data-act="hm-mgnew">+ Add one that's not in MAP</button>`);
}

/* ---------- actions ---------- */
const top0 = () => window.scrollTo(0, 0);
function act(a, t) {
  const id = t.dataset.id, f = F.get(open);
  switch (a) {
    case 'hm-mg': open = id && F.has(id) ? id : null; editing = false; A().render(); top0(); break;
    case 'hm-mgmore': more[id] = !more[id]; A().render(); break;
    case 'hm-mgchip': chip = id; A().render(); break;
    case 'hm-mgstuff': stuff(); break;
    case 'hm-mgkit': kitSheet(song(), true); break;
    case 'hm-mgadd': kitSheet(song(), !(KIT.find(k => k[0] === id) || [])[2], id); break;
    case 'hm-mgcopy': A().copyText(text(id), t); break;
    case 'hm-mgtick': { const k = {...(st(f).tick || {})}; if (k[id]) delete k[id]; else k[id] = 1; setSt(open, {tick: k}); break; }
    case 'hm-mgedit': editing = true; A().render(); break;
    case 'hm-mgreset': editing = false; setSt(open, {msg: ''}); break;
    case 'hm-mgsong': pick(); break;
    case 'hm-mgpicked': A().closeSheet(); setCfg({[ownKey('mgrSong')]: id}); break;
    case 'hm-mgnew': songSheet('', true); break;
    case 'hm-mgset': { const k = keyOf(open), was = H()[k], one = open, d = A().today();
      const x = id === 'sent' ? {st: 'sent', at: d, fu: ''} : id === 'fu' ? {st: 'sent', fu: d} : {st: id};
      setSt(open, x); if (id === 'sent' || id === 'skip' || id === 'fu') { open = null; A().render(); top0(); }
      A().flash({sent: 'Marked sent', fu: 'Followed up', skip: 'Off your list', yes: 'Nice!', no: 'Okay, on to the next', '': 'Back on your list'}[id], () => {
        if (was) { H()[k] = was; w(A().store.set('cq_home/' + k, was)); } else { delete H()[k]; w(A().store.del('cq_home/' + k)); } open = one; A().render(); }); break; }
  }
}
document.addEventListener('submit', x => { if (x.target.id !== 'mged') return; x.preventDefault(); editing = false; setSt(open, {msg: x.target.elements.m.value.trim()}); A().flash('Saved'); });

return {
  act, pick, busy: () => editing,
  onSnap: snap => { F.clear(); snap.docs.forEach(d => F.set(d.id, {...d.data(), id: d.id})); if (open && !F.has(open)) open = null; },
  render: () => open && F.has(open) ? vOne() : vList(),
  home: () => { open = null; editing = false; }, show: id => { open = F.has(id) ? id : null; editing = false; },
  data: () => [...F.values()],
  label: () => { const L = all().filter(f => where(f) === 'open'), n = L.filter(f => !opens(f) && isDay(f.due) && until(f.due) <= 7).length + all().filter(f => where(f) === 'follow').length; return n ? n + ' due' : L.length ? L.length + ' places' : 'Send it out'; },
  // for today's one thing on the guitar
  today: () => { const L = all(), op = L.filter(f => where(f) === 'open'), D = dated(op).find(f => !opens(f) && until(f.due) <= 7), U = L.find(f => where(f) === 'follow'), N = op.find(f => f.pri === 'now' && !opens(f) && f !== D);
    return {soon: [D && {k: 'm-' + D.id, t: `${D.name} is due ${niceDate(D.due)}`, go: 'hm:f.' + D.id}, U && {k: 'u-' + U.id, t: `Follow up with ${U.name}`, go: 'hm:f.' + U.id}].filter(Boolean), later: N ? [{k: 'm-' + N.id, t: `Send your music to ${N.name}`, go: 'hm:f.' + N.id}] : []}; },
};
};
