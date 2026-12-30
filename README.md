# wholelottacontent

A daily content queue: TikTok posts for four accounts. Each post holds a Google Drive video link, a caption and hashtags. Open the app, download today's video, copy the caption + hashtags, post, tick "posted".

- Offline-capable web app (service worker), installable on phone and laptop.
- Syncs through the same Firebase project and login as MAP and Pocket Book. Data lives in Firestore under `users/<uid>/cq_posts` and `users/<uid>/cq_meta`.
- Videos stay in Google Drive. For one-tap downloads, share the videos folder as "Anyone with the link can view".

This repo is public, so none of your own content lives in it: videos, captions, poster frames, stats and notes are all in your account (`users/<uid>/cq_*`). New data comes in through the app, or through ⋯ → Import a data file. Don't put videos, captions or numbers in this repo.

Host with GitHub Pages from the `main` branch root.

## IG HUB (Instagram)

Hold the logo (or tap ▾) to switch to IG HUB. It has its own queue of Reels, filled from the TikTok side with "Send to IG HUB", plus Stats, problems and tips.

Posting runs on GitHub Actions (`.github/workflows/ig-autopost.yml` → `ig/job.mjs`) every hour. Once a day, after the time set in the app, it downloads the next video from Drive, checks it fits Reels, uploads it straight to Instagram through the Instagram API with Instagram Login, and posts it. Every few hours it pulls follower counts and Reel insights.

It needs one repo secret, `FIREBASE_SERVICE_ACCOUNT` (a Firebase service-account key), and an Instagram token pasted into the app. Data lives under `users/<uid>/cq_ig`, `cq_igq` and `cq_iglog`. The job never prints tokens or captions, because Actions logs on a public repo are public. Run `cd ig && npm test` for the helper tests.

## YT HUB (YouTube Shorts)

The third space behind the logo (`yt.js`). It keeps a queue of Shorts with a title and description to copy, suggests a day for each one, and tracks what's scheduled and posted. It doesn't talk to YouTube: uploading and scheduling happen by hand in YouTube Studio. Data lives under `users/<uid>/cq_yt` and `cq_ytq`.

## Drawing numbers

`look.js` holds the pieces the TikTok, IG and YouTube sides share: the crowd in front of the screen (lit people liked it), film strips that stop where people left, the queue tape, and the highlighted notes, where one colour means the same problem on every account.

## HOME

The room the app opens on (`home.js`). The clothesline (ideas), the TV (next drop), the guitar (today's one thing), the speaker (practice) and the pads (record) are buttons; the 45s and plants are just there for the look. The RELEASE tab holds the pitching links, draft emails and release guide; it never sends anything itself. Data lives under `users/<uid>/cq_home`, `cq_hq` and `cq_memo` (voice memos).

The CLIPS tab (`clip.js`) makes vertical videos in the browser: a video plus a song plus words, or an Ableton arrangement drawn from the `.als`. The files picked there are never uploaded or stored. It records the canvas as it plays, so a 15 second clip takes 15 seconds.

The MANAGER tab (`mgr.js`) keeps a list of places to send music to, soonest deadline first, with what each one asks for, a message to copy and a follow-up date. It never sends anything. The list is your own data (`users/<uid>/cq_find`), brought in with Import a data file, so no places or contacts live in this repo.

Songs and EPs come from the MAP app: HOME reads `users/<uid>/releases` and the artist list in `users/<uid>/sys/artists` in the same Firebase project and never writes to them. The bio, links, next drop, songs and send list are kept per artist; records without an artist in their name belong to the main one.
