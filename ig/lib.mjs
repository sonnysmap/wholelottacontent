// Small pure helpers for the IG job, kept apart so they can be tested without Firebase or Instagram.

// Date and time on the wall clock in a time zone: {date: 'YYYY-MM-DD', mins: minutes since midnight}.
export function localParts(ts, tz) {
  const f = new Intl.DateTimeFormat('en-CA', {timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23'});
  const p = Object.fromEntries(f.formatToParts(new Date(ts)).map(x => [x.type, x.value]));
  return {date: `${p.year}-${p.month}-${p.day}`, mins: (+p.hour % 24) * 60 + +p.minute};
}

// Due once the local clock has passed the posting time today. The caller checks that nothing went out today.
export function isDue(ts, tz, time) {
  const [h, m] = String(time || '18:00').split(':').map(Number);
  return localParts(ts, tz).mins >= h * 60 + (m || 0);
}

// Caption + hashtags the way Instagram wants them: at most 30 hashtags and 2,200 characters.
export function buildCaption(caption, tags) {
  const t = String(tags || '').split(/\s+/).filter(x => x.startsWith('#')).slice(0, 30).join(' ');
  let s = [String(caption || '').trim(), t].filter(Boolean).join('\n\n');
  if (s.length > 2200) s = s.slice(0, 2200);
  return s;
}

export function driveId(url) {
  const s = String(url || '').trim();
  const m = s.match(/\/file\/d\/([\w-]{10,})/) || s.match(/[?&]id=([\w-]{10,})/) || s.match(/\/d\/([\w-]{10,})/);
  if (m) return m[1];
  return /^[\w-]{20,}$/.test(s) ? s : '';
}

// Instagram's Reels limits: 3 seconds to 15 minutes, up to 1 GB. Vertical 9:16 looks best.
export function specCheck(p) {
  const out = {};
  if (p.size != null && p.size < 20000) return {fail: 'The file from Drive is too small to be a video.', fix: 'Check the Drive link points at the video itself.'};
  if (p.size > 1e9) return {fail: 'The video is over 1 GB, which is Instagram\'s limit.', fix: 'Export a smaller copy (1080×1920 is plenty) and swap the Drive link.'};
  if (p.dur != null && p.dur < 3) return {fail: `It's only ${p.dur}s long. Reels need at least 3 seconds.`, fix: 'Use a longer cut.'};
  if (p.dur != null && p.dur > 900) return {fail: `It's ${Math.round(p.dur / 60)} minutes long. Reels can be at most 15 minutes.`, fix: 'Trim it down.'};
  if (p.w && p.h && p.w >= p.h) out.warn = 'Horizontal video: it posts with black bars. A vertical 9:16 cut gets more reach.';
  else if (p.w && p.h && p.h / p.w < 1.6) out.warn = 'Not quite 9:16, so Instagram may crop the edges.';
  return out;
}

// Turn an Instagram/API error into plain words and a fix. "systemic" means trying another video won't help.
export function explain(e) {
  const code = e && e.code, sub = e && e.sub, msg = String(e && e.message || e || '');
  if (code === 190 || /access token|session has expired|OAuthException/i.test(msg) && code !== 'UPLOAD')
    return {msg: 'Instagram rejected the token (it expired or was revoked).', fix: 'Make a new token in your Meta app and paste it in IG HUB → ⋯ → Connection.', systemic: true};
  if (code === 'NOACCT')
    return {msg: 'The token works, but it can\'t see your Instagram account.', fix: 'In Business settings → System users, assign the Instagram account to the system user, then make a new token and paste it.', systemic: true};
  if (code === 10 || code === 200 || /permission/i.test(msg))
    return {msg: 'The Meta app doesn\'t have permission to post.', fix: 'Make a new token with instagram_basic, instagram_content_publish and instagram_manage_insights ticked (plus those permissions added in your Meta app\'s use case), then paste it.', systemic: true};
  if (sub === 2207042 || /publishing limit|limit.*posts/i.test(msg))
    return {msg: 'Instagram\'s daily posting limit was hit.', fix: 'Nothing to do. It posts again tomorrow.', systemic: true};
  if ([4, 17, 32, 613].includes(code))
    return {msg: 'Instagram said to slow down (rate limit).', fix: 'Nothing to do. The next run tries again.', systemic: true};
  if (sub === 2207026 || /format|codec|unsupported/i.test(msg))
    return {msg: 'Instagram couldn\'t read the video format.', fix: 'Re-export as MP4 (H.264 video, AAC audio) and swap the Drive link.'};
  if (/ENOTFOUND|ECONNRESET|ETIMEDOUT|fetch failed/i.test(msg))
    return {msg: 'The connection dropped while posting.', fix: 'Tap Try again. It usually works on the next run.'};
  if (code === 'PROCESS')
    return {msg: 'Instagram couldn\'t process the video: ' + msg.replace(/^Error:\s*/, ''), fix: 'Check it plays fine and is 3s to 15min long, then tap Try again or Skip.'};
  if (code === 'UPLOAD')
    return {msg: msg, fix: 'Tap Try again. If it fails twice, the file may be damaged.'};
  return {msg: msg || 'Something went wrong.', fix: 'Tap Try again. If it keeps failing, open the job log from IG HUB → Notes.'};
}
