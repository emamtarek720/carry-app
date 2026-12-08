# CARRY

Factory ERP web app on Supabase. Static site, no build step: `index.html`, `app.css`, `app.js`.

Screens: dashboard, attendance (wages basis), daily production (worker evaluation and stage cost),
manufacturing orders with client material receipts. What each role may see and change is enforced
by Row Level Security in the database; the app only hides buttons a role cannot use.

The key in `app.js` is the Supabase anon/public key; data is protected by Row Level Security.
Hours, rate snapshots, names and order numbers are filled by database triggers, not by the browser.
