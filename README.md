# wholelottacontent

A daily content queue: TikTok posts for four accounts. Each post holds a Google Drive video link, a caption and hashtags. Open the app, download today's video, copy the caption + hashtags, post, tick "posted".

- Offline-capable web app (service worker), installable on phone and laptop.
- Syncs through the same Firebase project and login as MAP and Pocket Book. Data lives in Firestore under `users/<uid>/cq_posts` and `users/<uid>/cq_meta`.
- Videos stay in Google Drive. For one-tap downloads, share the videos folder as "Anyone with the link can view".

Host with GitHub Pages from the `main` branch root.
