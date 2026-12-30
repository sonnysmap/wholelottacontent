// HOME — the room the app opens on. Ideas, one thing for today, a short practice, and RELEASE.
// Firestore: users/<uid>/cq_home/{config,today,log,seed,r-<song>}, cq_hq/<item> (type: song, idea; person is from an older version and only kept), cq_memo/<idea> (audio), cq_find/<id> (places for MANAGER, see mgr.js; what you did with one is cq_home/f-<id>).
// Reads, never writes, users/<uid>/releases: the songs and EPs in the MAP app. What HOME knows about one of them (kit, sent, guide) is in cq_home/r-map.<release>[.<track>].
// This repo is public: keep personal details out of this file. They belong in the user's own data.
(() => {
'use strict';
const A = () => window.WLC;
const e = s => A().esc(s);
const DAY = 86400e3;

/* ---------- what it starts with: songs and pictures already posted ---------- */
const SEED = []; // the songs and ideas HOME started with are in your account now
const STAT = {out: 'Out', fin: 'Finishing', idea: 'Idea'};
const LABELS = ['#e9502f', '#e8b53a', '#4f9ad1', '#7fae57', '#c65a94', '#8f7bd8', '#d98a4b', '#53a79a'];

/* ---------- where to send a release ---------- */
const PLACES = [
  {id: 'spotify', g: 'before', t: 'Spotify', s: 'Pitch at least 7 days ahead', url: 'https://artists.spotify.com', b: 'Pitch', due: -7},
  {id: 'amazon', g: 'before', t: 'Amazon Music', s: 'Also open for 14 days after', url: 'https://artists.amazon.com/claim', b: 'Pitch', due: 14, note: 'Claim your artist profile, then open New Releases in the app.'},
  {id: 'pandora', g: 'after', t: 'Pandora', s: 'AMP, then Indie Submissions', url: 'https://amp.pandora.com', b: 'Pitch'},
  {id: 'audiomack', g: 'after', t: 'Audiomack', s: 'For their trending playlists.', url: 'https://creators.audiomack.com/creators', b: 'Pitch', more: ['How to pitch', 'https://medium.com/audiomack/how-to-pitch-your-music-for-trending-playlists-5649618e61e1']},
  {id: 'distrokid', g: 'after', t: 'DistroKid', s: 'Only if you uploaded with them', url: 'https://distrokid.com/free-goodies/', b: 'Enter'},
  {id: 'indiemono', g: 'sites', t: 'Indiemono', s: 'Free', free: 1, url: 'https://indiemono.com/music-submit-2/', b: 'Submit'},
  {id: 'soundplate', g: 'sites', t: 'Soundplate', s: 'Free', free: 1, url: 'https://soundplate.com/submit-music-spotify-playlists/', b: 'Submit'},
  {id: 'submithub', g: 'sites', t: 'SubmitHub', s: '2 free credits every 4 hours, or $1 a credit', free: 1, url: 'https://www.submithub.com/submit', b: 'Submit'},
  {id: 'submitlink', g: 'sites', t: 'SubmitLink', s: 'Free for 2 playlists a day', free: 1, url: 'https://www.artist.tools/submit/rnb', b: 'R&B', more: ['Bedroom pop playlists', 'https://www.artist.tools/submit/bedroom-pop']},
  {id: 'dailyplaylists', g: 'sites', t: 'Daily Playlists', s: 'Free weekly credits', free: 1, url: 'https://dailyplaylists.com/submit-song/add-song', b: 'Submit'},
  {id: 'musosoup', g: 'sites', t: 'Musosoup', s: 'Free to submit, £42 if they approve you', url: 'https://app.musosoup.com/sign-up-artist', b: 'Sign up'},
  {id: 'groover', g: 'sites', t: 'Groover', s: 'From €2 per curator', url: 'https://groover.co', b: 'Open'},
  {id: 'magicnothing', g: 'sites', t: 'Magic Nothing', s: '$3 to $20 per playlist', url: 'https://app.magicnothing.xyz/', b: 'Submit'},
  {id: 'kexp', g: 'radio', t: 'KEXP, Seattle', s: 'Streaming link plus a WAV download link, lyrics, credits and bio. No attachments.', mail: 'md@kexp.org', url: 'https://kexp.org/about/submission-guidelines'},
  {id: 'wnxp', g: 'radio', t: 'WNXP, Nashville', s: 'Download link to a clean WAV. No MP3s or attachments.', mail: 'submissions@wnxp.org', url: 'https://wnxp.org/music-submissions'},
  {id: 'milwaukee', g: 'radio', t: 'Radio Milwaukee', s: 'Radio edit as a WAV, bio and full lyrics', url: 'https://radiomilwaukee.org/music-submission', b: 'Form'},
  {id: 'wknc', g: 'radio', t: 'WKNC, Raleigh', s: 'Drive or Dropbox link to a WAV or MP3. No Spotify links.', url: 'https://wknc.org/about/music', b: 'Form'},
  {id: 'kcr', g: 'radio', t: 'KCR, San Diego', s: 'Clean MP3 named "Artist – Song Title". They ask you not to follow up.', mail: 'kcr@sdsu.edu', url: 'https://kcr.sdsu.edu/contact/music-submissions/'},
  {id: 'wprb', g: 'radio', t: 'WPRB, Princeton', s: 'Email works, but CDs and vinyl get priority', mail: 'music@wprb.com', url: 'https://wprb.com/about/music-submissions'},
  {id: 'whcr', g: 'radio', t: 'WHCR, Harlem', s: 'Check the page for the format', url: 'https://whcr.org/music-submissions/', b: 'Open'},
  {id: 'wras', g: 'radio', t: 'WRAS, Atlanta', s: 'Check their site first. This address is from a third-party list.', mail: 'wrasmd@gmail.com', url: 'https://hookedsessions.com/blog/college-radio-submissions'},
  {id: 'wluw', g: 'radio', t: 'WLUW, Chicago', s: 'Check their site first. This address is from a third-party list.', mail: 'musicdeptwluw@gmail.com', url: 'https://hookedsessions.com/blog/college-radio-submissions'},
  {id: 'pigeons', g: 'blogs', t: 'Pigeons & Planes', s: 'Submissions form', url: 'https://www.pigeonsandplanes.com/submissions-form', b: 'Form'},
  {id: 'bestfit', g: 'blogs', t: 'The Line of Best Fit', s: 'Use the form for new and unsigned artists', url: 'https://thelineofbestfit.com/contact', b: 'Form'},
  {id: 'colors', g: 'blogs', t: 'COLORS', s: 'Artist form', url: 'https://colorsxstudios.com/submit', b: 'Form'},
];
const GUIDE = [
  [-28, 'Four weeks out', [['g-mix', 'Final mix and master, plus a clean version for radio'], ['g-splits', 'Write down who owns what and get a yes from everyone on the song'], ['g-cover', 'Square cover art'], ['g-upload', 'Upload to your distributor and pick the date']]],
  [-21, 'Three weeks out', [['g-pitch', 'Pitch Spotify and Amazon from the list'], ['g-kit', 'Fill in the song kit so the emails write themselves'], ['g-film', 'Film the clips for release week']]],
  [-7, 'The week before', [['g-queue', 'Queue the clips in TikTok, IG and YouTube'], ['g-tell', 'Message your people before anyone else hears it']]],
  [0, 'The day it drops', [['g-post', 'Post, then answer every comment you can'], ['g-link', 'Put the song link in every bio'], ['g-register', 'Register the song with your PRO and The MLC']]],
  [7, 'The two weeks after', [['g-send', 'Work through the sites, radio and blogs'], ['g-thank', 'Thank everyone who shared it'], ['g-follow', 'Follow up once, where they allow it']]],
];

/* ---------- 15-minute practices, each with a 2-minute version that counts ---------- */
// One key a week, shared by guitar and piano: name, the 1-4-5, the 1-5-6-4.
const KEYS = [['A minor', 'Am Dm Em', 'Am Em F Dm'], ['G major', 'G C D', 'G D Em C'], ['E minor', 'Em Am Bm', 'Em Bm C Am'], ['C major', 'C F G', 'C G Am F'], ['D minor', 'Dm Gm Am', 'Dm Am Bb Gm'], ['D major', 'D G A', 'D A Bm G'], ['B minor', 'Bm Em F#m', 'Bm F#m G Em'], ['A major', 'A D E', 'A E F#m D']];
const SKILL = {production: 'Production', guitar: 'Guitar', piano: 'Piano', 'guitar+production': 'Guitar + production', 'piano+production': 'Piano + production', 'guitar+piano': 'Guitar + piano'};
// The week, Sunday first. '' is a day off. Changeable in ⋯.
const WEEK = ['', 'guitar+piano', 'guitar+production', 'piano', 'piano+production', 'guitar', 'production'];
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const PRACTICE = {
  production: [
    ['Take a beat down to kick and snare', ['Open a beat you\'re learning from. Mute everything but the kick and snare and loop it.', 'Bring the hats back. Listen for where they fall between the snares.', 'Bring the ghost snares back and write down which beats they land near.'], 'Loop just the kick and snare and tap along.'],
    ['Find the root of one chop', ['Loop the first chop of a sample and hum the note that feels like home.', 'In Ableton, press M to play notes from your laptop keys. Hunt until one matches your hum.', 'Write the note down, then try the next chop.'], 'Loop one chop and hum its lowest note.'],
    ['Hear what goes on top', ['Loop four bars you already like, with no melody on them.', 'Hum over it three times. Leave the busy spots alone and fill the gaps.', 'Record the best hum in RECORD.'], 'Hum one line over a loop and record it.'],
    ['Copy two bars of drums', ['Pick two bars from a beat you know well.', 'Rebuild only the drums. Place the kick first, then the snare, then the hats.', 'Switch between yours and theirs and fix one difference.'], 'Place just the kicks from two bars you know.'],
    ['Nudge the drums', ['Take a drum loop and move the hats a hair late. Compare it with the original.', 'Put them back and do the same with the snare.', 'Keep whichever one makes you nod.'], 'Nudge one snare late and listen twice.'],
    ['Write down the layers', ['Put on a song you love with headphones.', 'Each time a new sound comes in, write what it is and when.', 'Circle the one that changed the song the most.'], 'Name every sound in the first 20 seconds of a song.'],
    ['Map a whole song', ['Drop a song you love into Ableton.', 'Mark where the verse, chorus and bridge start.', 'Note one thing that drops out right before each chorus.'], 'Find what drops out right before one chorus.'],
  ],
  guitar: [
    ['1-4-5 with one shape', ['Play {145} as slow as you need, using one shape you can slide.', 'Say the numbers out loud as you change.', 'Slide the whole thing up two frets and do it again.'], 'Play {145} four times, slowly.'],
    ['1-5-6-4 all the way round', ['Play {1564}, four beats each.', 'Change the strumming on the second time through.', 'Sing anything over it. Record it if it\'s good.'], 'Go round {1564} twice.'],
    ['Put three notes on top', ['Record yourself playing {145} on your phone.', 'Play it back and find three single notes that sound right over all of it.', 'Make a line from only those three.'], 'Find one note that works over {145}.'],
    ['Sing and play at the same time', ['Strum muted strings and talk the words in time.', 'Now sing over the muted strum.', 'Bring in {145}. Slow down when it falls apart.'], 'Talk one line over a muted strum.'],
    ['Play to drums', ['Put on a drum loop.', 'Play {1564} with the snare as your guide.', 'Leave one beat empty in each bar.'], 'Play one chord on every snare for two minutes.'],
    ['One-minute recording', ['Warm up on {1564}.', 'Record one minute, first take, no fixing. Use RECORD.', 'Play the last one you made and hear what changed.'], 'Record one minute, whatever comes out.'],
  ],
  guitar0: [
    ['1-5-6-4 on paper', ['Write out {1564} with the number over each chord.', 'Cover the chords and say them from the numbers.', 'Do the same in G: G D Em C.'], 'Say {1564} from memory.'],
    ['Catch the chord changes', ['Play a song you know. Clap when the chord changes.', 'Hum the bottom note of each chord.', 'Mark the one that feels like home. That\'s your 1.'], 'Clap the chord changes in one chorus.'],
    ['Map the low string', ['Write the low E string from open to fret 12: E F F# G G# A A# B C C# D D# E.', 'Find the root of each chord in {145}.', 'Close your eyes and say the frets.'], 'Name the fret for each root in {145}.'],
  ],
  piano: [
    ['1-4-5 with both hands', ['Left hand plays the root, right hand plays the chord: {145}.', 'Say the number each time you change.', 'Play it once with your eyes closed.'], 'Play {145} four times.'],
    ['Move as little as you can', ['Play {1564} with every chord starting on its root.', 'Now flip the chords so your right hand barely moves.', 'Go round until it\'s smooth.'], 'Find the shortest move between the first two chords of {1564}.'],
    ['Left steady, right late', ['Left hand plays every beat on one root.', 'Right hand plays the chord in between the beats.', 'Go round {145} that way.'], 'Do one chord, left on the beat, right off it.'],
    ['Read eight bars', ['Pick something easy and look at eight bars before you play.', 'Name the notes out loud, right hand first.', 'Play it slow enough to not stop.'], 'Name the notes in two bars out loud.'],
    ['Find a melody by ear', ['Hum a tune you know and find its first note.', 'Work out the next few notes one at a time.', 'Put a chord from {145} under it.'], 'Find the first four notes of a tune by ear.'],
  ],
  piano0: [
    ['Spell the chords', ['Write the three notes in each chord of {145}.', 'Circle the notes two chords share. Those fingers wouldn\'t move.', 'Do it for {1564}.'], 'Spell the first chord of {145}.'],
    ['Tap both hands', ['Tap every beat on the table with your left hand.', 'Add your right hand in between the beats.', 'Speed up a little, then switch hands.'], 'Tap left on the beat, right off it.'],
    ['Name the notes', ['Pull up any sheet music on your phone.', 'Say each note out loud, right hand first.', 'Try the left hand line, slowly.'], 'Name one line of notes out loud.'],
  ],
  // Combined days: what you play goes into Ableton, and you build on it. A 0 after a name means no instrument needed.
  'guitar+production': [
    ['Record your loop', ['Practice {1564} on guitar until you can get round it twice clean.', 'Record two takes into Ableton with the metronome on.', 'Loop the better one and put a kick and snare from a beat you know under it.'], 'Record {145} once into Ableton.'],
    ['Something on top', ['Record {145} on guitar and loop it.', 'Play single notes over the loop until three of them stick.', 'Record that line on a second track and turn it down until it sits behind the chords.'], 'Find one note that works over a guitar loop.'],
    ['Chop yourself', ['Record a minute of guitar in {key}, no plan.', 'Cut out the best two bars and loop them.', 'Move the pieces around until it surprises you.'], 'Record 30 seconds of guitar and loop the best bar.'],
  ],
  'guitar+production0': [
    ['Take a guitar part apart', ['Pick a song built on guitar. Loop four bars of it in Ableton.', 'Work out if the guitar plays with the snare, around it, or right through it.', 'Hum a second part that stays out of its way, and record the hum.'], 'Loop four bars of guitar and tap where it lands.'],
    ['Draw the chords in', ['Draw {1564} into a MIDI clip, one chord a bar.', 'Shift the chords late, then early, and hear what changes.', 'Mute one chord and see if you miss it.'], 'Draw the first two chords of {1564} into a clip.'],
  ],
  'piano+production': [
    ['Play it in, don\'t draw it', ['Practice {1564} until your right hand barely moves.', 'Record it into a MIDI clip with the metronome on.', 'Fix only the two worst notes and leave the rest human.'], 'Record two chords of {1564} into a clip.'],
    ['Same chords, new sound', ['Record {145} into a MIDI clip.', 'Try five different sounds on it without changing a note.', 'Keep one and play a bass note under each chord.'], 'Play {145} through two different sounds.'],
    ['Two hands, two tracks', ['Record just the left hand roots of {1564}.', 'Loop it and record the right hand on a second track, off the beat.', 'Turn each one up and down and hear which carries the song.'], 'Record the left hand of {145} and loop it.'],
  ],
  'piano+production0': [
    ['Build the chords by hand', ['Draw {145} into a MIDI clip, three notes each.', 'Move single notes up or down an octave until the chords hardly jump.', 'Put the root of each one underneath as a bass.'], 'Draw one chord of {145} and flip it two ways.'],
    ['Find the piano', ['Loop four bars of a song with piano in it.', 'Hum the lowest note of each chord and match it with your laptop keys. Press M in Ableton first.', 'Write the notes down in order.'], 'Match one piano note with your laptop keys.'],
  ],
  'guitar+piano': [
    ['Same chords, both hands', ['Play {1564} on guitar and say the numbers.', 'Play the same chords on piano, same numbers.', 'Go back and forth, one chord on each.'], 'Play {145} once on each.'],
    ['One plays, one sings', ['Record {145} on guitar with your phone.', 'Play it back and find a line for it on piano.', 'Swap: chords on piano, line on guitar.'], 'Find one piano note that fits over {145} on guitar.'],
    ['Find it twice', ['Hum a short tune and find it on piano.', 'Find the same notes on guitar.', 'Put {145} under it on whichever feels easier.'], 'Find the same three notes on both.'],
  ],
  'guitar+piano0': [
    ['One key, two pictures', ['Write the chords {1564} with their numbers.', 'Write the three notes in each one, the way you\'d see them on piano.', 'Write the fret for each root on the low E string.'], 'Write the notes and the root fret for the first chord of {145}.'],
    ['Hear which one\'s talking', ['Play a song with both guitar and piano.', 'Listen once to only the guitar, once to only the piano.', 'Write down where one stops and lets the other in.'], 'Find one spot where the guitar and piano trade.'],
  ],
};

/* ---------- state ---------- */
let H = {}, view = 'room', site = null;
const items = new Map(), memos = new Map(), got = {cq_home: false, cq_hq: false};
const cfg = () => H.config || {}, log = () => H.log || {};

/* ---------- artists: the list and the tag on each release live in MAP. Everything saved without a tag is the main artist's ---------- */
// MAP keeps the list in one document, sys/artists = {list: [{id, name, order}]}. Until it's there, only the main artist shows.
// This repo is public: never put another artist's name or id in it.
// The first id is the main artist and never changes. No tag means the main artist. A tag that isn't on the list is hidden.
const MAIN = 'sonny', START = [{id: MAIN, name: 'Sonny'}];
const setList = l => { const L = (Array.isArray(l) ? l : []).filter(x => x && /^[\w-]+$/.test(x.id || '')).sort((a, b) => (a.order ?? 1e9) - (b.order ?? 1e9)); return (L.some(x => x.id === MAIN) ? L : [START[0], ...L]).map(x => ({id: x.id, name: String(x.name || '').trim() || 'No name yet', main: x.id === MAIN})); };
let ARTISTS = setList(START), gotArtists = false;
const who = () => { const a = cfg().artist || ''; return a && a !== MAIN && (!gotArtists || ARTISTS.some(x => x.id === a)) ? a : ''; }; // '' is the main artist
const tagged = t => { t = String(t || ''); return t === MAIN ? '' : t; }; // whose something is. An id that isn't on the list matches nobody, so it stays hidden
const ownKey = k => who() ? k + '@' + who() : k; // the main artist's records keep their old names
const artistName = () => (ARTISTS.find(x => who() ? x.id === who() : x.main) || {name: ''}).name;
const sendCheck = () => who() ? `<p class="small muted">Before you send, check you're on ${e(artistName())}'s account and email.</p>` : '';
const artistBar = () => ARTISTS.length < 2 ? '' : `<div class="chips hmart" role="group" aria-label="Artist">${ARTISTS.map(x => { const on = who() ? x.id === who() : x.main; return `<button class="chip${on ? ' on' : ''}" aria-pressed="${on}" data-act="hm-artist" data-id="${x.main ? '' : e(x.id)}">${e(x.name)}</button>`; }).join('')}</div>`;
// Every other artist starts blank and never borrows anything from the main one, so the two can't get linked by accident.
const prof = () => { const m = {artist: '', city: '', bio: '', email: '', ig: '', sound: 'alt R&B', ...(cfg().profile || {})}; if (!m.sound) m.sound = 'alt R&B'; return who() ? {...((cfg().profiles || {})[who()] || {})} : m; };
const setProf = p => setH('config', who() ? {profiles: {...(cfg().profiles || {}), [who()]: p}} : {profile: p});
const gear = () => ({guitar: false, keys: false, ...(cfg().gear || {})});
const w = p => Promise.resolve(p).catch(err => { console.error(err); A().flash('Could not save. Try again.'); });
const clean = o => { const r = {...o}; delete r.id; return r; };
const setH = (k, f) => { H[k] = {...(H[k] || {}), ...f}; w(A().store.set('cq_home/' + k, H[k])); };
const setCfg = f => { setH('config', f); A().render(); };
function save(it) { it = {...it, updated: Date.now()}; items.set(it.id, it); w(A().store.set('cq_hq/' + it.id, clean(it))); A().render(); return it; }
const patch = (id, f) => { const it = items.get(id); if (it) save({...it, ...f}); };
function drop(id, word) { const it = items.get(id); if (!it) return; items.delete(id); w(A().store.del('cq_hq/' + id));
  const t = it.kind === 'memo' ? setTimeout(() => { memos.delete(id); w(A().store.del('cq_memo/' + id)); }, 7000) : 0;
  A().closeSheet(); A().render(); A().flash(word, () => { clearTimeout(t); save(it); }); }
const of = type => [...items.values()].filter(x => x.type === type).sort((a, b) => (b.created || 0) - (a.created || 0));
const songs = st => of('song').filter(s => tagged(s.artist) === who()).map(s => isOut(s) ? {...s, status: 'out'} : s).filter(s => !st || s.status === st); // a song whose date has passed is out
const mine = s => s && tagged(s.artist) === who() ? s : null, next = () => mine(song(cfg()[ownKey('next')]));

/* ---------- songs from the MAP app: read only. MAP is where they get added, renamed, dated and deleted ---------- */
const MAP = new Map(); let mapErr = false;
const tracksOf = d => (Array.isArray(d.tracks) ? d.tracks : []).filter(t => t && t.id != null && !/[\/.]/.test(String(t.id)));
const KINDS = {single: 'Single', album: 'Album'};
function mapSong(id) { // 'map.<release>' is a single or a whole EP, 'map.<release>.<track>' is one song on it
  const [, rid, tid] = String(id).split('.'), d = MAP.get(rid); if (!d) return null;
  const T = tracksOf(d), t = tid ? T.find(x => String(x.id) === tid) : null; if (tid && !t) return null;
  const name = String(d.title || '').trim() || 'Untitled', st = String(d.status || ''), out = st === 'Released', day = /^\d{4}-\d\d-\d\d$/.test(d.target || '') ? d.target : '';
  return {id, type: 'song', map: true, artist: String(d.artist || ''), rid, title: t ? String(t.title || '').trim() || 'Untitled' : name, on: t ? name : '', kind: T.length < 2 && d.kind !== 'album' && !t ? 'Single' : KINDS[d.kind] || 'EP', count: T.length, stage: (t && String(t.st || '')) || st,
    status: out ? 'out' : /^(Planning|Writing)$/.test(st) ? 'idea' : 'fin', date: !out && day && until(day) >= 0 ? day : '', late: !out && day && until(day) < 0 ? day : '', only: T.length === 1 ? String(T[0].id) : '', clip: rel(id).clip || ''};
}
function song(id) { if (/^map\./.test(id || '')) return mapSong(id); const s = items.get(id); return s && s.type === 'song' ? s : null; }
const mapList = () => [...MAP.entries()].sort((a, b) => (a[1].order ?? 1e9) - (b[1].order ?? 1e9)).map(([id]) => mapSong('map.' + id)).filter(mine);
// Rows for a "which song" sheet: singles are one row, EPs and albums open up into their songs. whole: the EP itself can be picked too.
function songRows(act, whole) {
  const row = (s, sub, on) => `<button class="hmrow${on ? ' hmsub' : ''}" data-act="${act}" data-id="${e(s.id)}">${on ? '' : disc(s)}<span class="grow"><b>${e(s.title)}</b><small>${e(sub)}</small></span></button>`;
  const L = mapList(), one = s => { const T = tracksOf(MAP.get(s.rid)); if (T.length < 2) return row(s, [s.kind, s.stage].filter(Boolean).join(' · '));
    return `<details class="hmep"><summary class="hmrow">${disc(s)}<span class="grow"><b>${e(s.title)}</b><small>${e([s.kind, plural(T.length, 'song'), s.stage].filter(Boolean).join(' · '))}</small></span><em class="mgr">▾</em></summary>${whole ? row(s, 'The whole ' + (s.kind === 'EP' ? 'EP' : s.kind.toLowerCase()), 1) : ''}${T.map(t => mapSong(s.id + '.' + t.id)).map(t => row(t, t.stage, 1)).join('')}</details>`; };
  const typed = [...songs('out'), ...songs('fin'), ...songs('idea')];
  return `<i data-songs="${act}" hidden></i>${artistBar()}${mapErr ? '<p class="small muted">Couldn\'t read your songs from MAP. Close the app and open it again.</p>' : ''}${L.length ? sec('From MAP', L.length) + L.map(one).join('') : A().store && A().store.local ? '<p class="small muted">Sign in to see your songs from MAP.</p>' : mapErr ? '' : '<p class="small muted">' + (ARTISTS.length > 1 ? 'No songs for ' + e(artistName()) + ' in MAP yet. Tag them there and they show up here.' : 'No songs in MAP yet.') + '</p>'}${typed.length ? sec('Added here', typed.length) + typed.map(s => row(s, STAT[s.status] || '')).join('') : ''}`;
}

function onSnap(c, snap) {
  if (c === 'sys') { const d = snap.docs.find(x => x.id === 'artists'); if (d) ARTISTS = setList((d.data() || {}).list); else if (!snap.fromCache) ARTISTS = setList(START); if (d || !snap.fromCache) gotArtists = true; return; } // nothing else in there is read
  if (c === 'releases') { MAP.clear(); mapErr = false; snap.docs.forEach(d => { if (!/[\/.]/.test(d.id)) MAP.set(d.id, d.data() || {}); }); return; }
  if (c === 'cq_find') { M.onSnap(snap); return; }
  if (c === 'cq_home') { H = Object.fromEntries(snap.docs.map(d => [d.id, d.data()])); }
  else { items.clear(); snap.docs.forEach(d => items.set(d.id, {id: d.id, ...d.data()})); }
  if (!snap.fromCache) got[c] = true;
  if (got.cq_home && got.cq_hq && !H.seed) { // once, and with fixed ids, so two devices can't double it
    const n = Date.now(); setH('seed', {v: 1, at: n});
    SEED.forEach((x, i) => { if (!items.has(x.id)) { const it = {...x, created: n - i, updated: n}; items.set(it.id, it); w(A().store.set('cq_hq/' + it.id, clean(it))); } });
  }
}

/* ---------- today's one thing ---------- */
const until = date => Math.round((new Date(date + 'T12:00').getTime() - new Date(A().today() + 'T12:00').getTime()) / DAY);
const isOut = s => s.status === 'out' || s.map ? s.status === 'out' : !!(s.date && until(s.date) <= 0);
const rel = id => H['r-' + id] || {};
function suggestions() {
  const m = M.today(), out = [...m.soon], n = next(), add = (k, t, go) => out.push({k, t, go});
  if (n) {
    const sent = rel(n.id).sent || {}, done = rel(n.id).guide || {}, is = isOut(n), d = n.date ? until(n.date) : null;
    if (!is && d == null && !n.map) add('date', `Set a date for ${n.title}`, 'hm:release');
    if (!is && d != null) { if (!sent.spotify && d >= 7) add('spotify', `Pitch ${n.title} to Spotify`, 'hm:release'); else if (!sent.amazon) add('amazon', `Pitch ${n.title} to Amazon Music`, 'hm:release'); }
    GUIDE.filter(g => is ? g[0] >= 0 : g[0] < 0).flatMap(g => g[2]).filter(([k]) => !done[k] && k !== 'g-pitch').slice(0, 2).forEach(([k, x]) => add(k, `${n.title}: ${x[0].toLowerCase() + x.slice(1)}`, 'hm:release'));
    if (is) { const p = PLACES.find(x => x.g !== 'before' && (x.g !== 'sites' || x.free) && !sent[x.id]); if (p) add('o-' + p.id, `Send ${n.title} to ${p.t}`, 'hm:release'); }
  } else add('pick', 'Pick your next drop', 'hm:release');
  out.push(...m.later);
  add('memo', 'Record one new idea', 'hm:record');
  if (of('idea').some(i => i.kind === 'memo')) add('replay', 'Play back an old voice memo', 'hm:ideas');
  add('photo', 'Peg up a photo that looks like your next song', 'hm:ideas');
  return out;
}
// Fixed for the day once it's shown a swap, a done, or your own words. A new day starts clean.
const day = () => H.today && H.today.date === A().today() ? H.today : {date: A().today()};
const setDay = f => { setH('today', {...day(), ...f}); A().render(); };
function task() { const d = day(); if (d.text) return {t: d.text, go: /^hm:(songs|people)$/.test(d.go) ? '' : d.go || '', done: !!d.done}; const s = suggestions(); return {...s[(d.skip || 0) % s.length], done: false}; }

/* ---------- practice: the day picks the instrument, and each one moves on only when you do it, so a missed day costs nothing ---------- */
const week = () => { const p = cfg().plan; return WEEK.map((x, i) => p && p[i] != null && (p[i] === '' || SKILL[p[i]]) ? p[i] : x); };
const monday = ts => { const d = new Date(ts); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() - (d.getDay() + 6) % 7); return d.getTime(); };
function lesson() {
  const d = day(), skill = SKILL[d.skill] ? d.skill : week()[new Date().getDay()];
  if (!skill) return {off: true, done: false};
  const g = gear(), has = (!/guitar/.test(skill) || g.guitar) && (!/piano/.test(skill) || g.keys), pool = PRACTICE[has ? skill : skill + '0'];
  const i = ((log()[skill] || 0) + (d.pskip || 0)) % pool.length, k = KEYS[Math.max(0, Math.round((monday(Date.now()) - monday(cfg().keyAt || Date.now())) / (7 * DAY))) % KEYS.length];
  const fill = s => s.replace('{145}', k[1].split(' ').join(', ')).replace('{1564}', k[2].split(' ').join(', ')).replace('{key}', k[0]);
  const [t, steps, tiny] = pool[i];
  return {skill, has, t, steps: steps.map(fill), tiny: fill(tiny), key: skill === 'production' ? '' : k[0], done: !!d.pdone};
}
const TK = 'wlc-practice';
const timer = () => { try { const t = JSON.parse(localStorage.getItem(TK) || 'null'); return t && t.date === A().today() ? t : null; } catch (x) { return null; } };
const setTimer = t => { try { t ? localStorage.setItem(TK, JSON.stringify(t)) : localStorage.removeItem(TK); } catch (x) {} };
const mmss = ms => { const s = Math.max(0, Math.ceil(ms / 1000)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
setInterval(() => { const t = timer(); if (!t) return; const left = t.end - Date.now();
  document.querySelectorAll('[data-ptime]').forEach(x => x.textContent = left > 0 ? mmss(left) : 'TIME');
  if (left <= 0 && !t.rang) { setTimer({...t, rang: 1}); if (navigator.vibrate) navigator.vibrate([80, 60, 80]); A().flash('That\'s time. Mark it done in PRACTICE.'); } }, 500);
function finish(tiny) {
  const l = lesson(); if (l.done || l.off) return; const was = {...log()}, wasDay = {...day()};
  setH('log', {count: (was.count || 0) + 1, [l.skill]: (was[l.skill] || 0) + 1, last: Date.now()});
  if (!cfg().keyAt) setH('config', {keyAt: Date.now()});
  setTimer(null); setDay({skill: l.skill, pdone: tiny ? 'tiny' : 'full', ptitle: l.t});
  A().closeSheet(); A().flash('Practice done', () => { H.log = was; w(A().store.set('cq_home/log', was)); H.today = wasDay; w(A().store.set('cq_home/today', wasDay)); A().render(); });
}

/* ---------- the room ---------- */
const img = it => it.photo || (it.clip ? A().posterUrl(it.clip) : '');
function roomArt() {
  let sd = 7; const R = () => (sd = (sd * 16807) % 2147483647) / 2147483647, J = a => (R() - .5) * 2 * a;
  const lg = (id, a, b, x = 0, y = 1) => `<linearGradient id="${id}" x1="0" y1="0" x2="${x}" y2="${y}"><stop stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient>`;
  let o = `<defs>${lg('hw', '#6d6a55', '#3b3a33')}${lg('hc', '#8b8872', '#5e5c4b', 1, .3)}${lg('hd', '#a9a69b', '#5b5850')}${lg('hg', '#c2492a', '#7a2312', 1, 1)}${lg('hs', '#d6231f', '#8e1212')}
  <radialGradient id="hl" cx=".82" cy=".1" r=".95"><stop stop-color="#ffd9a0" stop-opacity=".5"/><stop offset=".5" stop-color="#ffb870" stop-opacity=".08"/><stop offset="1" stop-color="#000" stop-opacity=".5"/></radialGradient>
  <filter id="hsh" x="-30%" y="-30%" width="170%" height="170%"><feDropShadow dx="-5" dy="7" stdDeviation="5" flood-opacity=".5"/></filter></defs>
  <rect width="390" height="760" fill="url(#hw)"/><path d="M0 0H390V34L0 128Z" fill="url(#hc)"/><path d="M0 128L390 34" stroke="#3a382e" stroke-width="1.5" opacity=".6"/>
  <path d="M-4 52Q170 100 394 40" fill="none" stroke="#e9e4d2" stroke-width="1.6"/>`;
  // ideas, pegged on the line
  const peg = (x, r) => `<rect x="${x}" y="-9" width="5" height="17" rx="1" fill="${r}"/>`;
  const spots = [[26, 66, 74, 82, -3], [118, 77, 80, 60, 2], [216, 72, 74, 82, -2], [308, 58, 66, 60, 4]], paper = ['#e7c94c', '#e7c94c', '#8fc7b4', '#8fc7b4'], L = of('idea').slice(0, 4);
  spots.forEach(([x, y, W, h, r], i) => { const it = L[i];
    let inner = '';
    if (it && img(it)) inner = `<clipPath id="hp${i}"><rect width="${W}" height="${h}"/></clipPath><rect width="${W}" height="${h}" fill="#222"/><g clip-path="url(#hp${i})"><image href="${e(img(it))}" width="${W}" height="${h}" preserveAspectRatio="xMidYMid slice"/></g>`;
    else if (it) { const words = String(it.text || (it.kind === 'memo' ? 'voice memo' : '')).split(/\s+/), lines = ['']; words.forEach(v => { const l = lines[lines.length - 1]; if ((l + ' ' + v).trim().length > (W - 10) / 6.6 && l) lines.push(v); else lines[lines.length - 1] = (l + ' ' + v).trim(); });
      const cap = Math.floor((W - 10) / 6.6); inner = `<path d="M0 1L${W} -1L${W - 1} ${h}L1 ${h - 2}Z" fill="${paper[i]}"/>` + lines.slice(0, 3).map((l, k) => `<text x="6" y="${23 + k * 14}" class="hmnote">${e(l.length > cap ? l.slice(0, cap - 1) + '…' : k === 2 && lines.length > 3 ? l + '…' : l)}</text>`).join('') + (it.kind === 'memo' ? `<text x="${W - 14}" y="${h - 6}" class="hmnote">♪</text>` : ''); }
    o += `<g transform="translate(${x} ${y}) rotate(${r})"${it ? ' filter="url(#hsh)"' : ''}>${inner}${peg(8, '#c79a5f')}${peg(W - 13, '#b98a4e')}</g>`; });
  // 45s on the wall, just for the look
  for (let i = 0; i < 20; i++) { const x = 34 + (i % 4) * 45 + J(1.6), y = 196 + Math.floor(i / 4) * 45 + J(1.6);
    o += `<g><circle cx="${x - 2}" cy="${y + 4}" r="19" fill="#0005"/><circle cx="${x}" cy="${y}" r="19" fill="#0b0b0c"/>${[16.5, 14, 11.5].map(r => `<circle cx="${x}" cy="${y}" r="${r}" fill="none" stroke="#3a3a3c" stroke-width=".6"/>`).join('')}<path d="M${x} ${y}L${x - 14} ${y - 12}A19 19 0 0 1 ${x - 7} ${y - 17}Z" fill="#fff" opacity=".18"/><circle cx="${x}" cy="${y}" r="8" fill="${LABELS[(i * 3 + Math.floor(i / 4)) % LABELS.length]}"/><circle cx="${x}" cy="${y}" r="2" fill="#4a483c"/></g>`; }
  // plants on the shelf
  const pot = (x, c) => `<path d="M${x - 15} 296H${x + 15}L${x + 11} 326H${x - 11}Z" fill="${c}"/><rect x="${x - 16}" y="293" width="32" height="7" rx="1" fill="${c}"/><path d="M${x - 15} 300H${x + 15}" stroke="#0004"/>`;
  const leaf = (x, y, a, l, c) => `<path d="M0 0Q${l * .35} ${-l * .3} ${l} 0Q${l * .35} ${l * .3} 0 0" fill="${c}" transform="translate(${x} ${y}) rotate(${a})"/>`;
  const plant = (x, d) => { const [a, b] = d < .3 ? ['#5fae4d', '#38793a'] : d < .6 ? ['#8aa845', '#5b7a32'] : ['#a08a45', '#75642f']; let q = '';
    for (let i = 0; i < 11; i++) { const t = (i - 5) / 5, up = 1 - d, ex = x + t * (26 + d * 6) + J(2), ey = 292 - up * (50 - Math.abs(t) * 24) + d * Math.abs(t) * 46 - d * 8 + J(3);
      q += `<path d="M${x + t * 4} 294Q${x + t * 12} ${292 - 34 * up - 14 * d} ${ex} ${ey}" fill="none" stroke="${b}" stroke-width="1.7"/>` + leaf(ex, ey, (t < 0 ? 180 : 0) + (t < 0 ? -1 : 1) * (d * 75 - up * 35) + J(12), 17 + R() * 5, i % 2 ? a : b) + leaf((x + ex) / 2, (284 + ey) / 2 - 6 * up, t < 0 ? 200 - d * 70 : -20 + d * 70, 12, a); } return q; };
  o += '<g transform="translate(-10 -32)"><rect x="222" y="333" width="170" height="12" fill="#0004"/><rect x="226" y="326" width="170" height="11" fill="#d8d5c9"/><rect x="226" y="337" width="170" height="3" fill="#8d8a7d"/>';
  [258, 311, 362].forEach((x, i) => { o += plant(x, [.05, .22, .12][i]); o += pot(x, ['#dcd8cc', '#d58a86', '#33586b'][i]); });
  o += '</g><rect y="560" width="390" height="200" fill="url(#hd)"/><rect y="556" width="390" height="7" fill="#c9c5b8"/>';
  // the guitar: today's one thing
  o += `<g transform="translate(322 612) rotate(9) scale(.86)" filter="url(#hsh)"><path d="M-9 -232H9V-92H-9Z" fill="#3b2114"/><path d="M-11 -266L11 -268L9 -230H-9Z" fill="#24130b"/>${[0, 1, 2].map(i => `<circle cx="-14" cy="${-258 + i * 11}" r="3" fill="#cfc7b2"/><circle cx="14" cy="${-259 + i * 11}" r="3" fill="#cfc7b2"/>`).join('')}${Array.from({length: 9}, (_, i) => `<path d="M-9 ${-222 + i * 14.5}H9" stroke="#b7a988"/>`).join('')}
  <path d="M-4 -96C-42 -98 -46 -60 -34 -36C-64 -14 -66 58 -2 60C64 58 64 -14 36 -36C48 -62 38 -98 -4 -96Z" fill="url(#hg)" stroke="#2a0d06" stroke-width="3"/><circle cy="-30" r="16" fill="#140a06" stroke="#e0b27a" stroke-width="2"/><rect x="-20" y="22" width="40" height="7" rx="2" fill="#24130b"/>${[-5, -3, -1, 1, 3, 5].map(x => `<path d="M${x} -232L${x * 1.7} 24" stroke="#eee3c8" stroke-width=".7"/>`).join('')}</g>`;
  // the speaker: practice
  o += `<g transform="translate(118 583)"><rect x="-4" y="6" width="112" height="36" rx="5" fill="#0005"/><rect width="110" height="36" rx="5" fill="#c9c8c4"/><rect x="3" y="3" width="104" height="27" rx="3" fill="#a5a4a0"/><path d="M4 7H106M4 11H106M4 15H106M4 19H106M4 23H106M4 27H106" stroke="#7d7c78" stroke-width="1.6" stroke-dasharray="1.6 2"/><path d="M40 -1H70" stroke="#6f6e6a" stroke-width="3" stroke-dasharray="5 3"/></g>`;
  // the pads: record
  o += `<g transform="translate(14 640) rotate(-1.2)" filter="url(#hsh)"><rect width="286" height="92" rx="5" fill="#17171a"/><rect width="7" height="92" rx="3" fill="url(#hs)"/><rect x="279" width="7" height="92" rx="3" fill="url(#hs)"/><circle cx="26" cy="24" r="9" fill="#d6231f"/><circle cx="24" cy="21" r="3" fill="#ff8a7d"/>${Array.from({length: 8}, (_, i) => `<rect x="${48 + (i % 4) * 29}" y="${8 + Math.floor(i / 4) * 18}" width="26" height="15" rx="2" fill="${i < of('idea').filter(x => x.kind === 'memo').length ? '#e8b53a' : '#34343a'}" stroke="#000"/>`).join('')}${Array.from({length: 8}, (_, i) => `<circle cx="${182 + (i % 4) * 24}" cy="${16 + Math.floor(i / 4) * 19}" r="7" fill="#2b2b30" stroke="#6a6a70"/><path d="M${182 + (i % 4) * 24} ${16 + Math.floor(i / 4) * 19}l${J(4)} -6" stroke="#fff" stroke-width="1.4"/>`).join('')}${Array.from({length: 15}, (_, i) => `<rect x="${11 + i * 17.7}" y="48" width="16.8" height="40" rx="1.5" fill="#dedbd0"/>`).join('')}${Array.from({length: 14}, (_, i) => [2, 6, 9, 13].includes(i) ? '' : `<rect x="${23 + i * 17.7}" y="48" width="10" height="24" fill="#0c0c0e"/>`).join('')}</g>`;
  return `<svg width="390" height="760" viewBox="0 0 390 760" aria-hidden="true">${o}<rect width="390" height="760" fill="url(#hl)"/></svg>`;
}
const color = s => LABELS[[...String(s.id)].reduce((n, c) => n + c.charCodeAt(0), 0) % LABELS.length];
const plural = (n, a, b) => `${n} ${n === 1 ? a : b || a + 's'}`;
function vRoom() {
  const n = next(), t = task(), l = lesson(), I = of('idea').length;
  const left = n && n.date ? until(n.date) : null, scr = n && n.clip ? A().posterUrl(n.clip) : '';
  const big = !n ? 'NO SONG<br>PICKED' : isOut(n) ? 'OUT NOW' : left == null ? 'NO DATE' : left + (left === 1 ? ' DAY' : ' DAYS');
  const tag = (x, y, a, b, r) => `<span class="hmtag" style="${r ? 'right:' + x : 'left:' + x}px;top:${y}px">${a}${b ? ` <em>${b}</em>` : ''}</span>`;
  const hit = (x, y, W, h, act, lab) => `<button class="hmhit" style="left:${x}px;top:${y}px;width:${W}px;height:${h}px" ${act} aria-label="${e(lab)}"></button>`;
  const words = t.t.length > 64 ? t.t.slice(0, 62) + '…' : t.t;
  return `<div class="hmwrap"><div class="hmroom">${roomArt()}
  <div class="hmtv"><div class="tv tv-silver"><div class="bezel"><div class="scr${scr ? '' : ' green'}">${scr ? `<img alt="" src="${scr}" data-thumb="${n.clip}">` : ''}<i class="lines"></i><i class="glare"></i><div class="hmbig${scr ? ' on' : ''}">${n ? `<small>${e(n.title)}</small>` : ''}${big}</div></div></div><div class="side"><i class="knob"></i><i class="knob sm"></i><i class="grille"></i></div></div></div>
  <i class="hmscan"></i><span class="hmosd" style="left:14px">CAM 00 ROOM</span><span class="hmosd" style="right:14px" data-clock>${A().clock()}</span>
  ${tag(18, 164, 'IDEAS', I ? I + ' on the line' : 'line\'s empty', 1)}${tag(26, 606, 'NEXT DROP')}${ARTISTS.length > 1 && who() ? tag(26, 416, e(artistName().slice(0, 18))) : ''}${tag(74, 735, 'RECORD', 'tap a pad')}
  <div class="hmtoday${t.done ? ' did' : ''}"><span class="hmtag">TODAY${t.done ? ' <em>done ✓</em>' : ''}</span><p><span>${e(words)}</span></p></div>
  <span class="hmtag" style="left:124px;top:611px">PRACTICE <em>${l.done ? 'done ✓' : l.off ? 'day off' : l.skill.replace('+', ' + ').replace('production', 'beats')}</em></span>
  ${hit(0, 34, 390, 156, 'data-go="hm:ideas"', 'Ideas, ' + I)}${hit(18, 434, 210, 142, 'data-go="hm:release"', 'Next drop')}${hit(232, 372, 158, 262, 'data-act="hm-today"', 'Today: ' + t.t)}${hit(112, 578, 122, 58, 'data-act="hm-practice"', 'Practice')}${hit(18, 578, 92, 54, 'data-go="hm:release"', 'Next drop')}${hit(8, 638, 300, 122, 'data-act="hm-record"', 'Record an idea')}
  </div></div>`;
}
function fit() { const r = document.querySelector('.hmroom'); if (!r) return; const k = Math.min(r.parentNode.clientWidth / 390, 1.25); r.style.transform = `scale(${k})`; r.parentNode.style.height = 760 * k + 'px'; r.style.left = (r.parentNode.clientWidth - 390 * k) / 2 + 'px'; }
addEventListener('resize', fit);

/* ---------- pages ---------- */
const head = (t, s = '') => `<h1>${t}</h1>${s ? `<p class="muted small">${s}</p>` : ''}`;
const sheetHead = t => `<div class="row"><h2 class="grow" style="margin:0">${t}</h2><button class="icon" data-act="close" aria-label="Close">✕</button></div>`;
const sec = (a, b = '') => `<div class="hmsec"><h2>${a}</h2><span>${b}</span></div>`;
const disc = s => `<i class="hm45${s.status === 'out' ? ' out' : ''}" style="--c:${color(s)}"></i>`;
const niceDate = d => new Date(d + 'T12:00').toLocaleDateString(undefined, {month: 'short', day: 'numeric'});
function vIdeas() {
  const L = of('idea');
  return `${head('Ideas')}<div class="row"><button class="btn hot" data-act="hm-record">● Record</button><button class="btn" data-act="hm-idea">Write</button><label class="btn hmfile">Photo<input type="file" accept="image/*" data-hmphoto></label></div>
  <div class="hmideas">${L.map(i => `<button data-act="hm-idea" data-id="${i.id}">${img(i) ? `<img alt="" loading="lazy" src="${e(img(i))}">` : i.kind === 'memo' ? `<i class="hmnoteico">♪ ${mmss((i.secs || 0) * 1000)}</i>` : ''}<span>${e(i.text || (i.kind === 'memo' ? 'Voice memo' : 'Photo'))}</span><small>${e(A().shortDate(i.created))}</small></button>`).join('')}</div>${L.length ? '' : '<p class="empty">The line\'s empty</p>'}`;
}

/* ---------- release ---------- */
const GROUPS = {sites: ['Submission sites', '5 you can use free, 3 that cost money'], radio: ['Radio stations', 'KEXP, WHCR Harlem, WRAS Atlanta and 6 more'], blogs: ['Blogs and shows', 'Pigeons & Planes, Best Fit, COLORS']};
const sentOf = s => s ? rel(s.id).sent || {} : {};
function placeRow(p, s) {
  const on = !!sentOf(s)[p.id], left = s && s.date ? until(s.date) : null; let sub = p.s;
  if (!on && s && p.id === 'spotify') { if (isOut(s)) sub = 'Too late for this song. Get the next one in early.'; else if (left != null) sub = left < 7 ? 'Less than 7 days left, so it may not make it' : `Pitch by ${niceDate(A().ymd(new Date(new Date(s.date + 'T12:00').getTime() - 7 * DAY)))}`; }
  if (!on && s && p.id === 'amazon' && s.date) { const c = left + 14; sub = c < 0 ? 'Closed for this song' : `Open until ${niceDate(A().ymd(new Date(new Date(s.date + 'T12:00').getTime() + 14 * DAY)))}`; }
  const btn = p.mail ? `<button class="btn sm" data-act="hm-mail" data-id="${p.id}">Write</button>` : `<a class="btn sm" href="${p.url}" target="_blank" rel="noopener">${p.b} ↗</a>`;
  return `<div class="hmrow${on ? ' sent' : ''}"><button class="hmbox" role="checkbox" aria-checked="${on}" aria-label="${e(p.t)} sent" data-act="hm-sent" data-id="${p.id}">${on ? '✓' : ''}</button><span class="grow"><b>${e(p.t)}</b><small>${on ? 'Sent ' + A().shortDate(sentOf(s)[p.id]) : e(sub)}${p.note && !on ? '. ' + e(p.note) : ''}${p.more ? ` <a href="${p.more[1]}" target="_blank" rel="noopener">${e(p.more[0])}</a>` : ''}${p.mail ? ` <a href="${p.url}" target="_blank" rel="noopener">${/hookedsessions/.test(p.url) ? 'Where it\'s listed' : 'Their rules'}</a>` : ''}</small></span>${btn}</div>`;
}
function vRelease() {
  const s = next(), sent = sentOf(s), by = g => PLACES.filter(p => p.g === g), cnt = l => `${l.filter(p => sent[p.id]).length}/${l.length}`;
  if (site) { const G = GROUPS[site], l = by(site); return `<button class="link" data-act="hm-site" data-id="">◂ All 25</button>${head(G[0], s ? 'For ' + e(s.title) : 'Pick a song to keep track of what you\'ve sent.')}${sec(site === 'sites' ? 'Free first' : 'Send to', cnt(l))}${l.map(p => placeRow(p, s)).join('')}
    ${site === 'blogs' ? sec('Messages to copy') + '<div class="row"><button class="btn sm" data-act="hm-mail" data-id="blog">Blog</button><button class="btn sm" data-act="hm-mail" data-id="curator">Playlist curator</button><button class="btn sm" data-act="hm-mail" data-id="follow">Follow-up</button></div>' : site === 'radio' ? '<div class="row" style="margin-top:14px"><button class="btn sm" data-act="hm-mail" data-id="follow">Follow-up message</button></div>' : ''}`; }
  const before = sec('Before it comes out', cnt(by('before'))) + by('before').map(p => placeRow(p, s)).join(''), after = sec('Once it\'s out', cnt(by('after'))) + by('after').map(p => placeRow(p, s)).join('');
  const tot = PLACES.filter(p => sent[p.id]).length, g = s ? rel(s.id).guide || {} : {}, all = GUIDE.flatMap(x => x[2]), kit = KIT.filter(k => kitVal(s, k[0])).length;
  const top = s ? `<h1>${e(s.title)}</h1><p class="muted small">${isOut(s) ? 'Out' + (s.date ? ' since ' + niceDate(s.date) : ' now') : s.date ? `Comes out ${niceDate(s.date)}, ${plural(until(s.date), 'day')} away` : 'No date yet'} · sent to ${tot} of 25</p><div class="hmtwo"><button class="btn" data-act="hm-pick">Change song</button>${s.map ? `<button class="btn" data-act="hm-song" data-id="${e(s.id)}">TV video</button></div><p class="small muted" style="margin:12px 0 0">${s.on ? `From ${e(s.on)} in MAP. ` : `${s.kind} from MAP. `}${s.late ? `Its date there, ${niceDate(s.late)}, has passed. ` : ''}Change the name or date in MAP and it changes here.</p>` : `<button class="btn${s.date ? '' : ' hot'}" data-act="hm-date">${s.date ? 'Change date' : 'Set the date'}</button></div><button class="link small" style="margin-top:12px" data-act="hm-song" data-id="${s.id}">Edit ${e(s.title)}</button>`}`
    : `${head('25 places to send your next song', 'Pick a song to keep track of what you\'ve sent. The links all work now.')}<button class="btn hot wide" data-act="hm-pick">Pick a song</button>`;
  return `${top}
  <button class="hmrow" data-act="hm-guide" style="margin-top:16px"><span class="grow"><b>Lil release guide</b><small>What to do, week by week</small></span><em class="hmnum">${Object.keys(g).filter(k => g[k]).length}/${all.length}</em></button>
  <button class="hmrow" data-act="hm-kit"><span class="grow"><b>Song kit</b><small>Fill it in once and the emails use it</small></span><em class="hmnum">${kit}/${KIT.length}</em></button>
  ${s && isOut(s) ? after + before : before + after}
  ${sec('Sites, radio, blogs', cnt(PLACES.filter(p => GROUPS[p.g])))}${Object.entries(GROUPS).map(([k, G]) => `<button class="hmrow" data-act="hm-site" data-id="${k}"><span class="grow"><b>${by(k).length} ${G[0].toLowerCase()}</b><small>${e(G[1])}</small></span><em class="hmnum">${cnt(by(k))}</em></button>`).join('')}
  <p class="muted small">Apple Music and Deezer only take pitches from labels and distributors, so ask yours.</p>`;
}
// key, label, belongs to the song (1) or to you (0), long text
const KIT = [['artist', 'Artist name', 0], ['city', 'City', 0], ['email', 'Your email', 0], ['ig', 'Instagram', 0], ['sound', 'Your sound, in a few words', 0], ['bio', 'Short bio', 0, 1], ['links', 'Links to your music', 0, 1], ['live', 'Live video link', 0], ['press', 'Link to photos of you', 0], ['line', 'One line about the song', 1], ['stream', 'Streaming link', 1], ['wav', 'WAV download link (Drive or Dropbox)', 1], ['photos', 'Photos and cover link', 1], ['credits', 'Credits: writers, producers, features', 1, 1], ['lyrics', 'Lyrics', 1, 1]];
const kitVal = (s, k) => { const d = KIT.find(x => x[0] === k); return String((d && !d[2] ? prof()[k] : s && ((rel(s.id).kit || {})[k] || (s.on && 'map.' + s.rid + '.' + rel('map.' + s.rid).only === s.id && (rel('map.' + s.rid).kit || {})[k]))) || '').trim(); };
const setRel = (id, f) => { setH('r-' + id, f); A().render(); };

/* ---------- draft emails: anything not filled in stays in [brackets] ---------- */
function draft(kind, x = {}, all = false) {
  const s = next(), v = (k, lab) => kitVal(s, k) || `[${lab}]`, name = s ? s.title : '[song]', who = x.name || '[name]', artist = v('artist', 'artist name'), line = v('line', 'one line about the song').replace(/[.\s]+$/, '');
  const sign = [artist, kitVal(s, 'email'), kitVal(s, 'ig')].filter(Boolean).join('\n'), city = v('city', 'city');
  if (kind === 'follow') return {subject: `${name} by ${artist}`, body: `Hi ${who},\n\nI sent you ${name} on ${x.when || '[date]'}. Here's the link again: ${v('stream', 'streaming link')}. I won't keep emailing you about it.\n\n${artist}`};
  if (kind === 'curator') return {subject: `${name} for ${x.show || '[playlist]'}`, body: `Hey ${who}, I found ${x.show || '[playlist]'} through ${x.heard || '[song on it]'}. I made a song called ${name} and I'd put it right after that one. ${line}. The chorus starts at ${x.when || '[time]'}: ${v('stream', 'streaming link')}\n\n${artist}`};
  if (kind === 'blog') return {subject: `${name} by ${artist}, for people who like ${x.heard || '[artist they covered]'}`, body: `Hi ${who},\n\nYour piece on ${x.heard || '[artist they covered]'} is why I'm writing to you. I'm ${artist}, and my new song is ${name}. ${line}.\n\n${x.when || '[one true thing about how it got made]'}\n\nListen: ${v('stream', 'streaming link')}\nPhotos and cover: ${v('photos', 'link')}\n\n${sign}`};
  // KEXP wants credits, bio and lyrics in the email. Everyone else gets whichever ones are filled in.
  const extra = [['credits', 'credits'], ['bio', 'short bio'], ['lyrics', 'lyrics']].filter(([k]) => all || kitVal(s, k)), said = extra.map(k => k[1]).join(', ').replace(/, ([^,]*)$/, ' and $1');
  return {subject: `${name} by ${artist}, ${v('sound', 'your sound')} from ${city}`, body: `Hi ${x.name || 'there'},\n\nI'm ${artist}, an independent artist from ${city}, and I'd like to send you my song ${name}. ${line}.${x.heard && x.show ? ` I heard ${x.heard} on ${x.show} and think it would sit well next to that.` : ''}\n\nListen: ${v('stream', 'streaming link')}\nClean WAV: ${v('wav', 'download link')}\nOut: ${s && s.date ? niceDate(s.date) : '[date]'}\n\n${said ? `The ${said} ${extra.length > 1 || extra[0][0] !== 'bio' ? 'are' : 'is'} below. ` : ''}Thanks for listening.\n\n${sign}${extra.map(([k, l]) => `\n\n${k.toUpperCase()}\n${v(k, l)}`).join('')}`};
}
const F = {radio: [['name', 'Music director\'s name, if you know it'], ['heard', 'Artist you heard them play (only if you did)'], ['show', 'On which show']], blog: [['name', 'Writer\'s name'], ['heard', 'Artist they covered'], ['when', 'One true thing about how the song got made']], curator: [['name', 'Their name'], ['show', 'Playlist'], ['heard', 'A song on it you like'], ['when', 'Where the chorus starts, like 0:45']], follow: [['name', 'Their name'], ['when', 'When you sent it']]};
function mailSheet(id) {
  const p = PLACES.find(x => x.id === id), kind = p ? 'radio' : id;
  A().openSheet(`${sheetHead(p ? e(p.t) : {blog: 'Blog message', curator: 'Curator message', follow: 'Follow-up'}[kind])}
  <p class="small muted">${p ? e(p.s) : kind === 'follow' ? 'Send it once. Wait a week for curators and two weeks for radio. Skip KCR, they ask you not to chase.' : 'Copy it into their form or a message.'}</p>
  <form id="hmm">${F[kind].map(([k, l]) => `<label class="f">${e(l)}</label><input type="text" name="x_${k}" autocomplete="off">`).join('')}</form><div class="proj" id="hmd"></div>`, el => {
    const f = el.querySelector('#hmm'), box = el.querySelector('#hmd'), get = () => Object.fromEntries(F[kind].map(([k]) => [k, f.elements['x_' + k].value.trim()]));
    const mk = t => e(t).replace(/\[[^\]\n]{2,60}\]/g, m => `<mark>${m}</mark>`);
    const draw = () => { const d = draft(kind, get(), id === 'kexp'), blanks = new Set((d.subject + d.body).match(/\[[^\]\n]{2,60}\]/g) || []).size;
      box.innerHTML = `${p ? `<div class="field" style="margin-top:0"><div class="lab">TO<button class="copy" data-k="to">COPY</button></div>${e(p.mail)}</div>` : ''}<div class="field"><div class="lab">SUBJECT<button class="copy" data-k="subject">COPY</button></div>${mk(d.subject)}</div><div class="field"><div class="lab">MESSAGE<button class="copy" data-k="body">COPY</button></div>${mk(d.body)}</div>
      ${blanks ? `<button class="btn wide" data-act="hm-kit">${plural(blanks, 'blank')} left. Open the song kit</button>` : p ? `<a class="btn hot wide" target="_blank" rel="noopener" href="mailto:${p.mail}?subject=${encodeURIComponent(d.subject)}&body=${encodeURIComponent(d.body)}">Open in mail</a>${sendCheck()}` : ''}
      ${p ? `<button class="btn wide" style="margin-top:8px" data-act="hm-sent" data-close="1" data-id="${p.id}">${sentOf(next())[p.id] ? 'Not sent after all' : 'I sent it'}</button><p class="small" style="margin:8px 0 0;color:#5a5446">If your mail app cuts the message off, copy it from here.</p>` : ''}`; };
    f.addEventListener('input', draw); f.addEventListener('submit', x => x.preventDefault()); draw();
    box.addEventListener('click', x => { const b = x.target.closest('[data-k]'); if (b) A().copyText(b.dataset.k === 'to' ? p.mail : draft(kind, get(), id === 'kexp')[b.dataset.k], b); });
  });
}
function kitSheet(s = next(), you = false, at = '') {
  const row = ([k, l, mine, long]) => `<label class="f">${e(l)}</label>${long ? `<textarea name="k_${k}" style="min-height:${k === 'lyrics' ? 140 : 70}px">${e(kitVal(s, k))}</textarea>` : `<input type="text" name="k_${k}" value="${e(kitVal(s, k))}" autocomplete="off">`}`;
  A().openSheet(`${sheetHead('Song kit')}<form id="hmk">${(p => you ? p.reverse() : p)([s ? sec(e(s.title)) + KIT.filter(k => k[2]).map(row).join('') : '<p class="small muted">Pick a song in RELEASE to fill in its links and lyrics too.</p>', sec(ARTISTS.length > 1 ? e(artistName()) : 'You', 'same every time') + KIT.filter(k => !k[2]).map(row).join('')]).join('')}<button class="btn hot wide" style="margin-top:14px">Save</button></form>`, el => {
    const to = at && el.querySelector(`[name=k_${at}]`); if (to) { to.focus(); to.scrollIntoView({block: 'center'}); }
    el.querySelector('#hmk').addEventListener('submit', x => { x.preventDefault(); const V = x.target.elements, g = t => Object.fromEntries(KIT.filter(k => !!k[2] === t).map(k => [k[0], V['k_' + k[0]].value.trim()]));
      setProf(g(false)); if (s) setH('r-' + s.id, {kit: g(true), ...(s.only ? {only: s.only} : {})}); A().closeSheet(); A().render(); A().flash('Saved'); });
  });
}
function guideSheet() {
  const s = next(), g = s ? rel(s.id).guide || {} : {};
  A().openSheet(`${sheetHead('Lil release guide')}<p class="small muted">${s ? 'For ' + e(s.title) + (s.date ? '' : '. Set a date and each part gets one too.') : 'Works for any song. Pick one in RELEASE to tick things off.'}</p>
  ${GUIDE.map(([d, t, l]) => sec(t, s && s.date ? niceDate(A().ymd(new Date(new Date(s.date + 'T12:00').getTime() + d * DAY))) : '') + l.map(([k, x]) => `<button class="hmrow${g[k] ? ' sent' : ''}" data-act="hm-gtick" data-id="${k}" role="checkbox" aria-checked="${!!g[k]}"><i class="hmbox">${g[k] ? '✓' : ''}</i><span class="grow">${e(x)}</span></button>`).join('')).join('')}`);
}
function pickSheet() {
  A().openSheet(`${sheetHead('What\'s next?')}${songRows('hm-picked', true)}<button class="btn wide" style="margin-top:12px" data-act="hm-song">+ Add one that's not in MAP</button>`);
}
function dateSheet() {
  const s = next(); if (!s) return pickSheet(); if (s.map) return;
  A().openSheet(`${sheetHead('When does it come out?')}<form id="hmdt"><input type="date" name="d" required value="${e(s.date || '')}"><p class="small muted" style="margin-top:8px">Four weeks ahead leaves room for everything in the guide. Spotify needs at least 7 days.</p><button class="btn hot wide">Set the date</button></form>${s.date ? '<button class="btn sm plain" style="margin-top:10px" data-act="hm-nodate">Take the date off</button>' : ''}`, el => el.querySelector('form').addEventListener('submit', x => { x.preventDefault(); const d = x.target.elements.d.value; A().closeSheet(); patch(s.id, {date: d}); A().flash('Date set'); }));
}

/* ---------- songs for RELEASE, and ideas: add and edit ---------- */
function songSheet(id, forMgr) {
  const s = song(id) || {title: '', clip: ''};
  A().openSheet(`${sheetHead(s.map ? e(s.title) : id ? 'Song' : 'New song')}${id && s.clip ? `<div class="pv"><div class="scr" data-act="hm-play" data-id="${id}" role="button" aria-label="Play video"><img alt="" src="${A().posterUrl(s.clip)}" data-thumb="${s.clip}"><span class="osd br">▶ PLAY</span><i class="lines"></i><i class="glare"></i></div></div>` : ''}
  <form id="hms">${s.map ? '' : `<label class="f">Title</label><input type="text" name="title" required maxlength="80" value="${e(s.title)}" placeholder="Working title is fine">`}
  <label class="f">Drive video link, for the TV</label><input type="text" name="clip" autocomplete="off" value="${s.clip ? e(A().viewUrl(s.clip)) : ''}" placeholder="Optional">
  <button class="btn hot wide" style="margin-top:14px">${id ? 'Save' : forMgr ? 'Add it' : 'Make it the next drop'}</button></form>
  ${id && !s.map ? `<button class="btn sm plain" style="margin-top:10px;color:var(--bad)" data-act="hm-del" data-id="${id}">Delete</button>` : ''}`, el => el.querySelector('#hms').addEventListener('submit', x => {
    x.preventDefault(); const V = x.target.elements;
    if (s.map) { A().closeSheet(); setRel(s.id, {clip: A().driveId(V.clip.value)}); A().flash('Saved'); return; }
    const D = {title: V.title.value.trim(), clip: A().driveId(V.clip.value)}; if (!D.title) return;
    A().closeSheet(); const it = save(id ? {...items.get(id), ...D} : {id: A().uid(), type: 'song', status: forMgr ? 'out' : 'fin', need: [], note: '', date: '', created: Date.now(), ...(who() ? {artist: who()} : {}), ...D});
    if (!id && forMgr) { setCfg({[ownKey('mgrSong')]: it.id}); kitSheet(it, false, 'stream'); } else if (!id) { setCfg({[ownKey('next')]: it.id}); go('release'); } A().flash('Saved'); }));
}
let memoWatch = false;
function watchMemos() { if (memoWatch) return; memoWatch = true; A().store.watch('cq_memo', snap => { snap.docs.forEach(d => memos.set(d.id, d.data())); document.querySelectorAll('[data-memo]').forEach(playMemo); }, () => { memoWatch = false; }); }
function playMemo(box) { const m = memos.get(box.dataset.memo); if (!m || box.dataset.on) return; box.dataset.on = 1; const a = document.createElement('audio'); a.controls = true; a.src = m.data; box.replaceChildren(a); }
function ideaSheet(id) {
  const i = items.get(id) || {kind: 'note', text: ''}, src = img(i);
  A().openSheet(`${sheetHead(id ? ({memo: 'Voice memo', photo: 'Photo'}[i.kind] || 'Idea') : 'New idea')}${src ? `<img class="hmphoto" alt="" src="${e(src)}">` : ''}${i.kind === 'memo' ? `<div class="hmaudio" data-memo="${id}"><p class="small muted">Loading the recording…</p></div>` : ''}
  <form id="hmi"><label class="f">${i.kind === 'note' ? 'What is it?' : 'Name it'}</label><textarea name="text" maxlength="2000" ${i.kind === 'note' ? 'required' : 'style="min-height:60px"'}>${e(i.text)}</textarea><button class="btn hot wide" style="margin-top:12px">${id ? 'Save' : 'Peg it up'}</button></form>
  ${id ? `<button class="btn sm plain" style="margin-top:10px;color:var(--bad)" data-act="hm-del" data-id="${id}">Delete</button>` : ''}`, el => {
    if (i.kind === 'memo') { watchMemos(); el.querySelectorAll('[data-memo]').forEach(playMemo); }
    el.querySelector('#hmi').addEventListener('submit', x => { x.preventDefault(); const text = x.target.elements.text.value.trim(); if (!text && i.kind === 'note') return; A().closeSheet(); save(id ? {...items.get(id), text} : {id: A().uid(), type: 'idea', kind: 'note', text, created: Date.now()}); A().flash('Saved'); });
  });
}
async function addPhoto(file) {
  if (!file) return;
  try { const url = URL.createObjectURL(file), im = new Image(); im.src = url; await im.decode(); const k = Math.min(1, 900 / Math.max(im.width, im.height)), c = document.createElement('canvas'); c.width = Math.round(im.width * k); c.height = Math.round(im.height * k); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); URL.revokeObjectURL(url);
    let photo = c.toDataURL('image/jpeg', .72); if (photo.length > 7e5) photo = c.toDataURL('image/jpeg', .45);
    const it = save({id: A().uid(), type: 'idea', kind: 'photo', text: '', photo, created: Date.now()}); ideaSheet(it.id);
  } catch (x) { A().flash('Couldn\'t open that photo'); }
}

/* ---------- recording: saved the moment it stops, so nothing gets lost ---------- */
// A synced record holds about 1 MB, so a memo stops at 2 minutes or 680 KB, whichever is first.
const MAX_S = 120, MAX_B = 680e3; let rec = null;
function recordSheet() {
  A().openSheet(`${sheetHead('Record an idea')}<div class="hmrec"><b id="hmrt">0:00</b><p class="small muted" id="hmrs">Up to 2 minutes. It saves when you stop.</p><button class="hmpad" data-act="hm-rec" aria-label="Start recording"></button></div>`);
}
async function toggleRec() {
  if (rec) { rec.stop(); return; }
  const say = t => { const x = document.getElementById('hmrs'); if (x) x.textContent = t; };
  if (!navigator.mediaDevices || !window.MediaRecorder) { say('This browser can\'t record. Try Safari or Chrome.'); return; }
  rec = {stop() {}}; let stream;
  try { stream = await navigator.mediaDevices.getUserMedia({audio: true}); } catch (x) { rec = null; say('The mic is blocked. Allow it for this site in your browser settings, then try again.'); return; }
  const pad = document.querySelector('.hmpad'); if (!pad) { rec = null; stream.getTracks().forEach(t => t.stop()); return; }
  const mime = ['audio/mp4', 'audio/webm;codecs=opus', 'audio/webm'].find(m => MediaRecorder.isTypeSupported(m));
  let mr; try { mr = new MediaRecorder(stream, {...(mime ? {mimeType: mime} : {}), audioBitsPerSecond: 40000}); mr.start(1000); } catch (x) { rec = null; stream.getTracks().forEach(t => t.stop()); say('Couldn\'t start recording.'); return; }
  const chunks = [], at = Date.now(); let size = 0;
  const stop = () => { if (mr.state !== 'inactive') mr.stop(); };
  const tick = setInterval(() => { const s = (Date.now() - at) / 1000, x = document.getElementById('hmrt'); if (x) x.textContent = mmss(s * 1000); if (!x || s >= MAX_S || document.hidden) stop(); }, 250);
  rec = {stop}; pad.classList.add('on'); pad.setAttribute('aria-label', 'Stop recording'); say('Recording. Tap to stop.');
  mr.ondataavailable = x => { if (x.data.size) { chunks.push(x.data); size += x.data.size; if (size > MAX_B) stop(); } };
  mr.onstop = () => { clearInterval(tick); stream.getTracks().forEach(t => t.stop()); rec = null; const secs = Math.round((Date.now() - at) / 1000), blob = new Blob(chunks, {type: (mr.mimeType || mime || 'audio/mp4').split(';')[0]});
    if (!blob.size) { say('Nothing was recorded. Try again.'); return; }
    const fr = new FileReader(); fr.onload = () => {
      const id = A().uid(), data = fr.result, open = !!document.querySelector('.hmpad');
      if (data.length > 1e6) { const a = document.createElement('a'); a.href = data; a.download = 'voice memo'; a.click(); A().flash('Too big to sync, so it was saved to your files'); return; }
      memos.set(id, {data}); w(A().store.set('cq_memo/' + id, {data, at: Date.now()})); save({id, type: 'idea', kind: 'memo', text: '', secs, created: Date.now()});
      if (open) ideaSheet(id); A().flash('Recording saved'); };
    fr.readAsDataURL(blob); };
}

/* ---------- today + practice ---------- */
function todaySheet() {
  const t = task();
  A().openSheet(`${sheetHead('Today\'s one thing')}<p class="hmline${t.done ? ' did' : ''}"><span>${e(t.t)}</span></p>
  ${t.done ? '<p class="muted">Done. That\'s all you had to do today.</p><button class="btn plain" data-act="hm-undone">Undo</button>' : `<button class="btn hot wide" data-act="hm-done">✓ Done</button><div class="hmtwo" style="margin-top:8px">${t.go ? `<button class="btn" data-go="${t.go}">Take me there</button>` : ''}<button class="btn" data-act="hm-swap">Swap it</button></div>
  <form id="hmt"><label class="f">Or write your own</label><div class="row"><input class="grow" type="text" name="t" maxlength="120" required style="width:auto"><button class="btn">Set</button></div></form>`}`, el => { const f = el.querySelector('#hmt'); if (f) f.addEventListener('submit', x => { x.preventDefault(); const text = x.target.elements.t.value.trim(); if (text) { setDay({text, go: ''}); todaySheet(); } }); });
}
function gearHtml() { const g = gear(); return `<div class="chips"><label class="chip hmc"><input type="checkbox" checked disabled><span>Laptop</span></label>${[['guitar', 'Guitar'], ['keys', 'Keyboard or piano']].map(([k, l]) => `<label class="chip hmc"><input type="checkbox" data-hmgear="${k}" ${g[k] ? 'checked' : ''}><span>${l}</span></label>`).join('')}</div>`; }
function practiceSheet() {
  const l = lesson(), t = timer(), d = day();
  if (l.done) { A().openSheet(`${sheetHead('Practice')}<p class="hmline did"><span>${e(d.ptitle || l.t)}</span></p><p class="muted">Done for today. The next one's ready tomorrow.</p>`); return; }
  const pick = `<div class="chips">${Object.entries(SKILL).map(([k, n]) => `<button class="chip${k === l.skill ? ' on' : ''}" data-act="hm-skill" data-id="${k}">${n}</button>`).join('')}</div>`;
  if (l.off) { A().openSheet(`${sheetHead('Practice')}<h1 style="margin-top:14px">Day off</h1><p class="muted">Nothing today. If you want to play anyway, pick one.</p>${pick}<button class="link small" data-act="hm-menu">Change my week</button>`); return; }
  A().openSheet(`${sheetHead('Practice')}
  <h1 style="margin-top:14px">${e(l.t)}</h1><p class="muted small">${l.key ? 'Key this week: ' + l.key : 'On your laptop'}${l.has ? '' : ' · no instrument needed'}</p>
  ${t ? `<div class="hmclock" data-ptime>${mmss(t.end - Date.now())}</div>` : ''}
  ${t && t.tiny ? `<p>${e(l.tiny)}</p>` : `<ol class="hmsteps">${l.steps.map(x => `<li><b>5 min</b> ${e(x)}</li>`).join('')}</ol>`}
  ${t ? `<button class="btn hot wide" data-act="hm-pdone">✓ Done</button><button class="btn sm plain" style="margin-top:8px" data-act="hm-pstop">Stop the clock</button>` : `<button class="btn hot wide" data-act="hm-pgo" data-min="15">Start 15 minutes</button>
  <div class="hmtiny"><b>Not feeling it? Do 2 minutes.</b><p>${e(l.tiny)}</p><button class="btn sm" data-act="hm-pgo" data-min="2">Start 2 minutes</button><p class="small muted" style="margin:8px 0 0">It counts the same.</p></div>
  <button class="link small" data-act="hm-pswap">Give me a different one</button><label class="f">Do something else today</label>${pick}<button class="link small" data-act="hm-menu">Change my week</button><label class="f">What I have with me</label>${gearHtml()}`}`);
}

/* ---------- settings ---------- */
function menu() {
  A().openSheet(`${sheetHead('HOME settings')}<label class="f">Practice week</label>${[1, 2, 3, 4, 5, 6, 0].map(i => `<label class="hmday"><span>${DAYS[i]}</span><select data-hmday="${i}"><option value="">Day off</option>${Object.entries(SKILL).map(([k, n]) => `<option value="${k}" ${week()[i] === k ? 'selected' : ''}>${n}</option>`).join('')}</select></label>`).join('')}<p class="small muted">Guitar and piano share one key a week. It changes on Mondays.</p>
  <label class="f">What I have with me</label>${gearHtml()}<button class="btn wide" style="margin-top:14px" data-act="hm-kit">Your name, city, bio and links</button><button class="btn sm plain" data-act="app-menu" style="margin-top:14px">App settings (login, lock, backup)</button>`);
}

/* ---------- actions ---------- */
function toggleIn(field, k) { const s = next(); if (!s) { pickSheet(); return false; } const m = {...(rel(s.id)[field] || {})}; if (m[k]) delete m[k]; else m[k] = Date.now(); setRel(s.id, {[field]: m}); return true; }
function act(a, t) {
  if (a.startsWith('hm-mg')) { M.act(a, t); return; }
  const id = t.dataset.id, W = A();
  switch (a) {
    case 'hm-today': todaySheet(); break;
    case 'hm-done': { const x = task(), was = day(); W.closeSheet(); setDay({text: x.t, go: x.go || '', done: Date.now()}); W.flash('Done for today', () => { H.today = was; w(W.store.set('cq_home/today', was)); W.render(); }); break; }
    case 'hm-undone': setDay({done: null}); todaySheet(); break;
    case 'hm-swap': { const d = day(); setDay({text: '', go: '', skip: (d.skip || 0) + (d.text ? 0 : 1)}); todaySheet(); break; }
    case 'hm-practice': practiceSheet(); break;
    case 'hm-skill': setTimer(null); setDay({skill: id, pskip: 0}); practiceSheet(); break;
    case 'hm-pswap': setDay({skill: lesson().skill, pskip: (day().pskip || 0) + 1}); practiceSheet(); break;
    case 'hm-pgo': { const m = +t.dataset.min; setDay({skill: lesson().skill}); setTimer({date: W.today(), end: Date.now() + m * 60000, tiny: m === 2}); practiceSheet(); break; }
    case 'hm-pstop': setTimer(null); practiceSheet(); break;
    case 'hm-pdone': finish(!!(timer() || {}).tiny); break;
    case 'hm-menu': menu(); break;
    case 'hm-song': songSheet(id); break;
    case 'hm-idea': ideaSheet(id); break;
    case 'hm-del': drop(id, 'Deleted'); break;
    case 'hm-record': recordSheet(); break;
    case 'hm-rec': toggleRec(); break;
    case 'hm-play': { const s = song(id); if (!s || !s.clip) break; t.innerHTML = `<iframe src="https://drive.google.com/file/d/${e(s.clip)}/preview" allow="autoplay; fullscreen" allowfullscreen title="Video"></iframe>`; t.removeAttribute('data-act'); break; }
    case 'hm-pick': pickSheet(); break;
    case 'hm-picked': W.closeSheet(); setCfg({[ownKey('next')]: id}); go('release'); W.flash('That\'s your next drop'); break;
    case 'hm-artist': { const sheet = t.closest('.sheet-card'), again = sheet && sheet.querySelector('[data-songs]'); setCfg({artist: id}); M.home(); if (window.CLIPS) window.CLIPS.song(''); W.render(); if (again) songSheets[again.dataset.songs](); break; }
    case 'hm-clipsong': songSheets['hm-clippick'](); break;
    case 'hm-clippick': W.closeSheet(); if (window.CLIPS) window.CLIPS.song(id); break;
    case 'hm-date': dateSheet(); break;
    case 'hm-nodate': { const s = next(); W.closeSheet(); if (s) patch(s.id, {date: ''}); break; }
    case 'hm-guide': guideSheet(); break;
    case 'hm-gtick': if (toggleIn('guide', id)) { const c = document.querySelector('.sheet-card'), y = c.scrollTop; guideSheet(); c.scrollTop = y; } break;
    case 'hm-kit': kitSheet(); break;
    case 'hm-mail': mailSheet(id); break;
    case 'hm-sent': if (toggleIn('sent', id) && t.dataset.close) W.closeSheet(); break;
    case 'hm-site': site = id || null; W.render(); window.scrollTo(0, 0); break;
  }
}
document.addEventListener('change', x => { const t = x.target;
  if (t.dataset && t.dataset.hmgear) { setCfg({gear: {...gear(), [t.dataset.hmgear]: t.checked}}); setDay({pskip: 0}); }
  if (t.dataset && t.dataset.hmday) { const p = week(); p[+t.dataset.hmday] = t.value; setCfg({plan: p}); if (!day().pdone) setDay({skill: '', pskip: 0}); }
  if (t.dataset && 'hmphoto' in t.dataset) addPhoto(t.files[0]); });

const songSheets = {'hm-picked': pickSheet, 'hm-clippick': () => A().openSheet(`${sheetHead('Which song is this?')}${songRows('hm-clippick')}`), 'hm-mgpicked': () => M.pick()};

/* ---------- plumbing ---------- */
function tabs(el) { const T = [['room', 'ROOM', 'Today'], ['clips', 'CLIPS', 'Make one'], ['release', 'RELEASE', '25 places'], ['manager', 'MANAGER', M.label()]];
  el.innerHTML = T.map(([v, c, l]) => `<button data-go="hm:${v}" class="${view === v || (v === 'room' && view === 'ideas') ? 'on' : ''}"><span class="ch">${c}</span><span class="lbl">${l}</span></button>`).join(''); }
function go(v) { if (v.startsWith('f.')) { M.show(v.slice(2)); v = 'manager'; } else if (v === 'manager') M.home(); if (v === 'songs' || v === 'people') v = 'room'; if (v === 'record') { view = 'room'; A().render(); recordSheet(); return; } if (v === 'release' && view !== 'release') site = null; if (v === 'release' && view === 'release') site = null; if (v !== view && window.CLIPS) window.CLIPS.leave(); view = v; A().render(); window.scrollTo(0, 0); }
function render(m, tabsEl) {
  tabs(tabsEl); tabsEl.hidden = false;
  if (!A().loaded) { m.innerHTML = '<p class="empty">TUNING IN…</p>'; return; }
  if (view === 'clips' && window.CLIPS) { window.CLIPS.render(m); return; }
  if (view === 'manager' && M.busy() && m.querySelector('#mged')) return; // don't wipe a message being written
  m.innerHTML = (view === 'release' || view === 'manager' ? artistBar() : '') + ({room: vRoom, ideas: vIdeas, release: vRelease, manager: M.render}[view] || vRoom)(); fit();
}
const summary = () => ({sub: `${plural(of('idea').length, 'idea')}${next() ? ` · next drop: ${next().title}` : ''}`});
const M = window.MGR({A, e, H: () => H, setH, w, until, niceDate, plural, sec, sheetHead, kitVal, KIT, song: id => mine(song(id)), songRows, ownKey, artistId: () => who() || MAIN, sendCheck, who, artistName, cfg, setCfg, disc, kitSheet, songSheet});
window.HOMEHUB = {lyrics: id => { const s = song(id) || next(); return s ? kitVal(s, 'lyrics') : ''; }, artistBar, title: id => (song(id) || {title: ''}).title, mapError: () => { mapErr = true; }, seeded: () => !!H.seed, onSnap, render, go, act, menu, summary, data: () => ({home: H, items: [...items.values()], finds: M.data()})};
})();
