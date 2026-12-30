# Yaazhmugai: women's clothing store

    frontend/          the shop (React; bundle.js compiles it when the server starts)
    frontend/admin/    the admin panel, at /admin/
    backend/           the API: Node + Express, Supabase database and storage

On your computer the frontend runs on port 3000 and the backend on port 5000. The frontend
passes `/api` and `/uploads` on to the backend, so always open the site on port 3000.

## Try it now

Needs Node.js 22 or newer.

    npm run install:all
    npm start

- Shop: http://localhost:3000
- Admin: http://localhost:3000/admin/ (opens the store's sign-in page; use `ADMIN_EMAIL` and `ADMIN_PASSWORD` from `backend/.env`)

`npm start` runs both. To use two terminals instead, run `npm start` inside `backend/` and
again inside `frontend/`.

`backend/.env` starts with dummy values. While they are there, the store uses a local test
database and a local photo folder (both in `backend/.data`), payments are simulated, and
emails are printed in the terminal. Everything else works as it will when live. To start
over, stop the server and delete `backend/.data`. To keep it somewhere else, set `DATA_DIR`.

Nothing in the local test database is copied to Supabase.

## Go live

1. **Supabase.** Create a project, then fill these in `backend/.env`:
   - `DATABASE_URL`: Connect > Session pooler > URI, with your database password in it.
     If the password has symbols such as `@` or `#`, URL-encode them or pick one without.
   - `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY`: Project settings > API keys. Use the
     secret (service role) key. It must never be put in `frontend/`.
   - `ADMIN_EMAIL` and a strong `ADMIN_PASSWORD` (10 characters or more).
2. Run `npm run setup`. It creates the tables, the public photo bucket and the admin account.
3. To start with the 24 sample products, run `npm run seed`. They come with
   made-up stock of 5 each, so correct or archive them before you open.
4. **Razorpay.** Add `RAZORPAY_KEY_ID` and `RAZORPAY_KEY_SECRET` (test keys first). In the
   Razorpay dashboard add a webhook to `https://your-site/api/webhooks/razorpay` for
   `payment.authorized`, `payment.captured`, `payment.failed`, `order.paid`, `refund.created`,
   `refund.processed` and `refund.failed`, and put its secret in `RAZORPAY_WEBHOOK_SECRET`. The Payments
   page in the admin panel shows whether messages are arriving. Razorpay can only reach a public https address.
5. **Email.** Add the `SMTP_` values and `MAIL_FROM`. Password resets and email codes need this, so set it before going live.
6. On your host, set `NODE_ENV=production`, `SITE_URL` to your https address and
   `TRUST_PROXY=1`, then run `npm run start:live`. That one
   server serves the API, the shop and the admin panel. It refuses to start if Supabase isn't set up.

### On Hostinger's Node.js hosting

Root directory `/` (not `backend`, which needs the `frontend` folder next to it), framework Other, build command
None (installing at the top installs both folders), package manager npm, entry file `server.js`, Node 22. Don't add `PORT`: Hostinger gives its own.
Hostinger stops an app nobody is visiting, and the minute check for payments and refunds stops with it. Add a cron
job in hPanel that runs `curl -s https://your-backend/api/health` every 5 minutes to keep it going.

### With the shop on Vercel instead

The backend still needs a host that runs all the time (step 6), because it checks payments and sends refunds
every minute. Its root directory is this whole folder, not `backend`. Then, in Vercel:

- **Root Directory:** `frontend`. **Framework Preset:** Other. **Build Command:** `npm run build`. Leave the rest as it is.
- **Environment variable:** `BACKEND_URL`, the backend's https address. Deploy again after changing it.

On the backend, set `SITE_URL` to the shop's address on Vercel (sign-in and orders are refused from any other) and
`TRUST_PROXY=2`, because visitors now come through Vercel as well. Nothing secret goes in Vercel.

**If the backend's host answers 429 (too many requests).** It sees every visitor as Vercel, so they all share its limit
(Hostinger does this). Let pages call the backend directly instead, in this order:

1. Put the latest code on the backend.
2. Give the backend an address under the shop's domain, such as `https://api.yaazhmugai.com`, with its own DNS record and
   SSL certificate. It has to be the same domain, or customers couldn't stay signed in. Check that `/api/health` opens there.
   If this replaces the backend's old address, change `BACKEND_URL` in Vercel too.
3. On the backend set `TRUST_PROXY=1`: visitors no longer come through Vercel. `SITE_URL` stays the shop's address.
4. In Vercel add `API_URL` with that address and deploy again. If it doesn't work, the build stops and the live shop stays as it was.
5. In Razorpay, change the webhook to `https://api.yaazhmugai.com/api/webhooks/razorpay`. Its secret stays the same.

Everyone has to sign in once more afterwards. To go back, remove `API_URL` and deploy again.

**How the pages are made there.** `npm run build` also packs a small Vercel function that makes the shop's pages with their
words already in them (see "Addresses and search engines"). It needs no settings of its own: it reads the products from
`BACKEND_URL`. A page is kept for a minute, so a new price can take a few minutes to reach search engines. Shoppers
always get the newest one, because the shop asks the backend itself.

The "Today" page in the admin panel lists whatever is still on a dummy value.

## What the admin panel does

- **Products:** details, price, MRP, colours, sizes, lengths, feeding zips, draft or on sale
- **Photos:** upload, reorder, tie to a colour, delete. Resized and converted to WebP for you
- **Stock:** a count for every colour, size, length and zip, with a history of changes
- **Orders:** send the pieces in one or more parcels, each with its own tracking, cancel some or all of them, take pieces back, refund
- **Payments:** money in, failed attempts, refunds, cash on delivery still to collect, payments that need a look, and the Razorpay connection
- **Activity:** who changed what, and when
- **Also:** coupons, categories, occasions, customers, reviews, testimonials, delivery fees, home page text

## Addresses and search engines

Every page anyone may find has its own address: `/shop`, `/shop/kurtis`, `/product/…`, `/help` and the policy pages. The page
arrives with its name, price, sizes and description already in it, so search engines and AI assistants can read it without
running a script. Then the shop takes over in the browser. Old links with a `#`, such as `/#/product/…`, are sent to the new address.

The bag, checkout, account and orders stay at `/#/…` on purpose. What follows a `#` is never sent to a server, and the link to
an order holds the key to it.

- `frontend/js/seo.js` decides the addresses, titles, descriptions and the facts given to search engines. The shop uses it too.
- `frontend/pages.js` puts the words in the page, and makes `/sitemap.xml` and `/robots.txt`.
- Prices, stock and ratings in those facts come from the catalogue. A rating is only given once a review is published.
- **A product is only offered to search engines once it has a photo.** Until then its page works as usual but is left out of the
  sitemap, and so is a category with no photographed product. The rule is `canBeListed` in `seo.js`.
- A product's address comes from its web address in the admin panel. Changing that breaks links to the old one.
- `frontend/images/share.png` is the picture shown when a page without a photo is shared.

After going live, add the site in Google Search Console and Bing Webmaster Tools and give each the address of `/sitemap.xml`.

## Policy pages

`/about`, `/contact`, `/privacy-policy`, `/terms`, `/shipping-policy` and `/refund-policy` are real
addresses you can give to Razorpay. The words are in `frontend/js/policies.js`, shared by the shop and the
backend. Fees, return days and business details in them come from Settings in the admin panel. Change
`POLICIES_UPDATED` in that file when you change the wording. Delivery times are there too (`DELIVERY`),
for the whole shop.

## How it behaves

- Stock is taken when an order is placed. Unpaid online orders hold it for 30 minutes.
- Prices, fees, coupons and stock are always checked on the server.
- Order numbers are random, so nobody can count through them. Invoices keep their own numbers, which count up.
- An order number and its email only show where the order is. Paying, changing or seeing the buyer's details takes the
  account or the private link, which is sent to the order's own email.
- Wrong passwords are slowed down: after 5 in a row there is a wait of 1 minute, which doubles each time up to an hour. Reset
  links, email codes, sign-ups, orders, tracking and coupon guesses have hourly limits too. They are all in `backend/src/limits.js`.
- A coupon is only listed in the shop if "Show to every visitor" is ticked. Any other code works for whoever is given it.
- Every payment and refund has its own record. Razorpay's answer decides, never the browser's.
- Every minute the backend asks Razorpay about unpaid orders and unfinished refunds, so a payment still counts if
  the shopper closes the page or a message is lost. Cancelled unpaid orders are watched for four days, because banks can approve late.
- Money that arrives twice, in the wrong amount or after a cancellation is never lost: it shows under "Needs your attention".
- A refund can't be sent twice, or for more than was paid.
- Cancelling a paid order, or some of its pieces, sends that money back through Razorpay straight away. If Razorpay refuses or can't be reached, the
  minute check tries again five times over about two days, then emails `ORDER_ALERT_EMAIL`. Returns are refunded by an admin, after
  the pieces are checked. The switch is in Settings, and orders cancelled before this existed are never refunded by themselves.
- A shopper can have up to 4 unpaid online orders at once.
- After 10 wrong passwords an account's sign-in waits 15 minutes.
- An order can go out in several parcels. Each has its own pieces, courier and tracking, and is marked delivered by itself. Until
  everything has left, the order is "Part shipped". Delivery is charged once, however many parcels there are.
- Cash on delivery is split between the parcels: fees go with the first, and together they come to exactly what is owed. A parcel
  that comes back undelivered is not counted as paid, and its pieces can be sent again or cancelled.
- Shoppers can cancel single pieces until the order is packed. The store can cancel any piece that hasn't been sent.
- Shoppers can return single pieces. The days to return count from the day that piece's own parcel was delivered. You approve or
  decline, then mark the pieces as received and choose which can be sold again, and whether to refund or send the same piece again.
- A piece is refunded at what was really paid for it, with its share of the coupon taken off. Fees go back only when the whole
  order is cancelled, or when the fault was the store's. The refunds of an order never come to more than was paid.
- With 0 days for returns, shoppers can still report a damaged or wrong piece for 2 days after delivery.
- Cancelled pieces go back in stock unless you untick the box.
- Reviews can only be written after delivery, and appear once you publish them.
- The foot of the home page shows the testimonials you add in the admin panel, then published reviews. The local test store shows sample text there until you add one; a store using Supabase shows nothing instead.
- A shopper can download a PDF invoice for any confirmed order, from My orders or the order's page. It is made when they ask. The seller details on it
  come from Settings. It doesn't split out GST, so ask your accountant before using it as a tax invoice.
- Guests can check out, and follow their order from the email link or "Track an order".
- A customer is an email address. Orders placed as a guest move into the account made with the same email:
  at once for orders placed in that browser, and for the rest after the shopper enters the 6-digit code sent to them.
- A mobile number belongs to one email, and an email can have up to 10 numbers. An admin can free a number on the customer's page.
  The number of someone receiving a parcel for the buyer isn't linked to anyone.
- Until SMTP is set, guest orders join the account at sign-in without the code, because no code can be emailed. The code is also shown on the page and in the backend window (none of this when NODE_ENV is production).

## Backend layout

    server.js              starts the API (and, when live, serves the shop too)
    db/migrations/         the database tables (add new files, don't edit old ones; new ones run when the backend starts)
    src/orders.js          orders: pricing, placing, parcels, cancelling and returns
    src/invoice.js         the PDF invoice
    src/payments.js        payments, refunds and messages from Razorpay
    src/razorpay.js        the calls to Razorpay
    src/jobs.js            the checks that run every minute
    src/activity.js        wording for the admin activity list
    src/catalogue.js       products, colours, stock, settings
    src/storage.js         photos: Supabase Storage or the local folder
    src/pages.js           the shop's pages, when this server serves them (made in frontend/pages.js)
    src/routes/shop.js     API for the shop
    src/routes/admin.js    API for the admin panel (payments.js: its Payments page)
    test/                  `npm test` (uses a throwaway database, never your real one)
    scripts/               setup, seed, and `npm run admin` to reset the admin password

## Design

Ivory, kumkum maroon, turmeric and warm ink, with Tenor Sans for headings and Instrument
Sans for everything else. Pictures sit in evenly spaced 3:4 frames. The original theme is
kept in `frontend/.old-theme/`.
