/* The live store, for a host that asks for an entry file (Hostinger). It starts backend/server.js,
   which needs the frontend folder too, so the host's root directory is this whole folder.
   import() because some hosts load this file with require(), which can't open the backend directly.
   On your own computer use npm start instead. */

import("./backend/server.js").catch(e => { console.error(e); process.exit(1); });
