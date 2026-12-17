# Yaazhmugai — women's clothing store (demo)

Pure React 18 (loaded from a CDN) + vanilla CSS. No Vite, no npm, no build step.
All products, images and orders are dummy data kept in your browser (localStorage).

## Run

Requires Node.js 16+ (no `npm install` needed — there are no dependencies).

    npm start

Then open http://localhost:3000

The terminal also prints a **Network** address — open that on your phone
(same Wi-Fi) to test the mobile layout on a real device.

`npm start` runs `server.js`, a tiny static server that serves the folder as-is
and disables caching, so edits show on a normal refresh. There is no bundler
and no build step: React and the JSX compiler load in the browser.

To use another port: `$env:PORT=3001; npm start` (PowerShell).

## Structure

    package.json          `npm start` -> node server.js
    server.js             zero-dependency dev server (port 3000)
    index.html            loads React, ReactDOM, Babel and the scripts below in order
    css/styles.css        the whole design system (vanilla CSS)
    js/data.js            dummy catalogue, categories, coupons, testimonials
    js/art.jsx            SVG placeholder artwork (swap for <img> later)
    js/store.jsx          cart / wishlist / account / orders state + hash router
    js/components.jsx     header, footer, product card, bag drawer, search, quick view
    js/pages/*.jsx        home, shop, product, cart, checkout, wishlist, profile, story
    js/app.jsx            routes + app shell

## Demo notes

- Sign in with any email and any password of 6+ characters.
- Coupons: FIRSTBUD (15%), YAAZH10 (10%), POOVIZHA (₹400 off above ₹3,500).
- To reset everything, clear the site's localStorage in your browser dev tools.
