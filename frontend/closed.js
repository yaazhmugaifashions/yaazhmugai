/* The temporary holding page. While CLOSED is true, every address of the shop and the admin panel
   shows only this message. /api keeps working, so payments and refunds under way still finish.
   To open the shop again, set CLOSED to false and deploy.
   Used by server.js, build.js (Vercel) and backend/src/app.js. */

const CLOSED = true;

const PAGE = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Call Kavin: 8072677947</title>
  <link rel="icon" href="data:," />
  <style>
    body { margin: 0; min-height: 100vh; min-height: 100dvh; display: grid; place-items: center; background: #f8f2e7; color: #5b1a25; font: 500 clamp(26px, 6vw, 60px)/1.3 "Helvetica Neue", Arial, sans-serif; text-align: center; }
    p { margin: 0; padding: 24px; }
    a { color: inherit; text-decoration: none; white-space: nowrap; }
    a:focus-visible { outline: 3px solid; outline-offset: 6px; border-radius: 6px; }
  </style>
</head>
<body>
  <p>Call Kavin: <a href="tel:+918072677947">8072677947</a></p>
</body>
</html>
`;

// 503 tells search engines this is temporary, so they keep the shop's own pages in their results
const STATUS = 503;
const HEADERS = { "Cache-Control": "no-store" }; // gone on the next visit once the shop is open again

module.exports = { CLOSED, PAGE, STATUS, HEADERS };
