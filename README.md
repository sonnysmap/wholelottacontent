# wholelottacontent

A daily content queue: TikTok posts for four accounts. Each post holds a Google Drive video link, a caption and hashtags. Open the app, download today's video, copy the caption + hashtags, post, tick "posted".

- Offline-capable web app (service worker), installable on phone and laptop.
- Syncs through the same Firebase project and login as MAP and Pocket Book. Data lives in Firestore under `users/<uid>/cq_posts` and `users/<uid>/cq_meta`.
- Videos stay in Google Drive. For one-tap downloads, share the videos folder as "Anyone with the link can view".

Re-edited versions of some videos live in `cuts/` (an `.mp4` and a poster `.jpg` each). A post with a `cut` field plays and downloads that file; its Drive link still points at the original. `CQ_CUTS` in `seed.js` says which post gets which.

Host with GitHub Pages from the `main` branch root.

## IG HUB (Instagram)

Hold the logo (or tap ▾) to switch to IG HUB. It has its own queue of Reels, filled from the TikTok side with "Send to IG HUB", plus Stats, problems and tips.

Posting runs on GitHub Actions (`.github/workflows/ig-autopost.yml` → `ig/job.mjs`) every hour. Once a day, after the time set in the app, it downloads the next video from Drive, checks it fits Reels, uploads it straight to Instagram through the Instagram API with Instagram Login, and posts it. Every few hours it pulls follower counts and Reel insights.

It needs one repo secret, `FIREBASE_SERVICE_ACCOUNT` (a Firebase service-account key), and an Instagram token pasted into the app. Data lives under `users/<uid>/cq_ig`, `cq_igq` and `cq_iglog`. The job never prints tokens or captions, because Actions logs on a public repo are public. Run `cd ig && npm test` for the helper tests.

## YT HUB (YouTube Shorts)

The third space behind the logo (`yt.js`). It keeps a queue of Shorts with a title and description to copy, suggests a day for each one, and tracks what's scheduled and posted. It doesn't talk to YouTube: uploading and scheduling happen by hand in YouTube Studio. Data lives under `users/<uid>/cq_yt` and `cq_ytq`.
