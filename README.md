# Workout log

A web app for logging sets at the gym or at home. It installs from Chrome, works offline and keeps everything on the phone.

**App:** https://chost-collab.github.io/workout-log/

## Working on it

Plain HTML, CSS and JavaScript, with no build step.

- `index.html`, `style.css`, `app.js`: the app
- `exercises.js`: built-in exercises: body part, the equipment and bench positions they need, and how-to steps
- `progress.js`: the sums behind the Progress page, and the body map
- `total.js`: total lifted, and the things it is compared to, with their sources
- `figures.js`: the how-to pictures, a jointed figure posed in 3D and drawn from any side
- `plan.js`: planned workouts: which exercises to pick, swaps, suggested weights, and the muscle pictures
- `mat.js`: mat workouts, Pilates moves, and stretching with its hands-free player
- `like.js`: weights and reps for an exercise that is new or not done for weeks, from similar ones, easing later exercises when their muscles are tired, and what is harder than one that is maxed out
- `#add=` links: open the app at `#add=` plus a backup file as base64url to offer a place to add. What follows `#` never reaches a server
- `sw.js`: the offline copy and updates
- `tools/stamp.js`: run `node tools/stamp.js` after any change, so phones notice the new release
- `npm ci && npm test`: browser tests, also run by GitHub Actions on every push

Rules that must hold:

- `chost-collab.github.io` is shared with another app. Every localStorage key starts with `workoutlog.` and every cache with `workoutlog-cache-`. Never call `localStorage.clear()` or touch other caches.
- Updates must never change or drop saved data. Keep old data readable.
- This code is public. No names, emails, keys or personal data.

The Barlow fonts are under the SIL Open Font License, in `fonts/LICENSE`.
