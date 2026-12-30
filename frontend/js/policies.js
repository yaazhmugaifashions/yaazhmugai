/* ------------------------------------------------------------------
   Words for the story, contact, help and policy pages. The shop draws them,
   and frontend/pages.js puts the same words into /privacy-policy and the other
   addresses, so payment reviewers and search engines can read them.
   Fees, days and contact details come from Settings in the admin panel.

   In the text, [words](/page) is a link. A part is a paragraph, or
   { list: [...] } or { rows: [[name, value], ...] }.
------------------------------------------------------------------- */

const POLICIES_UPDATED = "25 December 2026"; // change this when you change the wording

/* Delivery times, shown on product pages, at checkout, in Help and in the shipping policy */
const DELIVERY = { standard: "3 to 6 business days", express: "1 to 2 business days" };

const STORY = {
  title: "The saree that waited for a better day",
  intro: "Every house has one. The good one, at the back of the almirah, being saved.",
  chapters: [
    { title: "“Not today”", art: "almirah", text: [
      "Paati owned one beautiful saree. It was maroon, with a border the colour of turmeric, and it lived at the back of the almirah, folded in soft old cotton.",
      "Every few months someone would tell her to wear it. A birthday. A temple visit. A cousin's engagement. She would take it out, smooth the border with her palm, and put it back.",
      "“Not today,” she would say. “It's waiting for a better day.”",
    ] },
    { title: "A Tuesday", art: "tuesday", text: [
      "Gangadevi and Mohanapriya had both heard that sentence more times than they could count. One afternoon they finally asked, almost together, which day it was waiting for. Paati thought about it for a long while, and found that she didn't know.",
      "The next morning was a Tuesday. There was no festival, and nobody was coming. Paati wore the saree to water the plants, to buy tomatoes, and to argue about the price of the tomatoes.",
      "By evening the whole street had asked her what the occasion was. “Today,” she told them. Gangadevi looked at Mohanapriya, and neither of them forgot it.",
    ] },
    { title: "Two small things that wait", art: "rail", text: [
      "So when the two of them opened a shop together, they named it after two small things. Yaazh, the old harp that makes no sound until somebody picks it up. Mugai, a bud just before it opens.",
      "Both are lovely. Both are waiting. One word beside the other made a name, the way two people made a shop. Above the rail they hung a card where nobody could miss it: dress for the day you're having.",
    ] },
  ],
  end: "That is the story we like to tell about our name. The advice in it is real, and so are the two founders: Gangadevi and Mohanapriya.",
};

/* ---------- Help and sizing ---------- */

const SIZE_CHART = [
  ["XS", 32, 26, 35], ["S", 34, 28, 37], ["M", 36, 30, 39], ["L", 38, 32, 41], ["XL", 40, 34, 43], ["2XL", 42, 36, 45],
];
const FIT = [
  "Body measurements in inches. Measure over light clothing, with the tape snug but not tight.",
  "Maxi lengths run from the shoulder to the hem. As a guide, 48\" suits someone around 5'0\", 52\" around 5'4\" and 57\" around 5'10\".",
];

const CARE = [
  ["Cotton and mulmul", "Hand wash cold with a mild detergent. Wash separately the first two times, as deep colours may bleed a little. Dry in shade, inside out."],
  ["Linen and kota", "Machine wash on gentle, or by hand. Linen softens with every wash. Iron while slightly damp for a crisp finish."],
  ["Silk and zari", "Dry clean only. Refold every few months along new lines. Store in a cotton bag, never in plastic."],
  ["Prints", "Soak in salt water before the first wash to help set the colour. Avoid direct sun while drying."],
];

const rupees = n => "₹" + Math.round(n).toLocaleString("en-IN");
/* s: the store's settings */
const faqs = s => [
  ["How long does delivery take?", `Orders arrive in ${DELIVERY.standard} across India. Express delivery (${DELIVERY.express}) is available at checkout.`],
  ["Is shipping free?", `Yes, on every order above ${rupees(s.freeShippingAt)}. Below that it's a flat ${rupees(s.shippingFee)}.`],
  ["Do you offer cash on delivery?", s.codEnabled ? `Yes, across India${s.codFee ? `, with a small ${rupees(s.codFee)} handling fee` : ""}. UPI, cards and net banking have no extra fee.` : "Not at the moment. You can pay by UPI, card or net banking."],
  ["What is your return policy?", !s.returnDays ? "We don't accept returns for a change of mind. If something arrives damaged or wrong, we'll replace it or refund you." : `Return any piece within ${s.returnDays} days of delivery, unworn and with its tags, and we'll arrange a free pickup. Open the order in your account, or from the link in your email, and choose "Return pieces". You can return one piece and keep the rest. If something arrives damaged or wrong, we'll replace it or refund you.`],
  ["Why did only part of my order arrive?", "Pieces from one order sometimes leave in separate parcels. Your order page shows what is in each one, where it is and what is still to come. You never pay extra delivery for this."],
  ["Can I cancel an order, or only part of it?", "Yes, until we pack it. Open the order and choose to cancel all of it or only some pieces. If you paid online, we refund you the way you paid."],
  ["What are the feeding-friendly options?", "Many maxis, salwar sets and kurtis also come with concealed zips, either at both sides or down the centre. The price is the same. Choose the one you want on the product page."],
  ["What if I'm between sizes or lengths?", "Pick the larger size for kurtas and salwar sets and the smaller for co-ords. For maxis, measure from your shoulder to where you'd like the hem to fall. If you're still unsure, write to us."],
];

/* s: the store's settings. Returns every page as { slug, title, menu, intro, sections } */
function storePages(s) {
  const inr = n => "₹" + Number(n).toLocaleString("en-IN");
  const who = s.businessName ? `${s.businessName}, which runs YaazhMugai` : "YaazhMugai";
  const mail = `[${s.supportEmail}](mailto:${s.supportEmail})`;
  const days = s.returnDays, returns = days > 0;
  const report = `${days || 2} ${days === 1 ? "day" : "days"}`; // time to report a wrong or damaged piece
  const dial = String(s.phone || "").replace(/[^\d+]/g, "");
  const details = [
    ["Business name", s.businessName || "YaazhMugai"],
    ["Email", mail],
    s.phone && ["Phone", `[${s.phone}](tel:${dial})`],
    s.whatsapp && ["WhatsApp", `[Message us on WhatsApp](https://wa.me/${s.whatsapp})`],
    s.address && ["Address", s.address],
    s.supportHours && ["Hours", s.supportHours],
    s.gstin && ["GSTIN", s.gstin],
  ].filter(Boolean);
  const grievance = `${s.grievanceOfficer ? `Our grievance officer is ${s.grievanceOfficer}. ` : ""}Write to ${mail}${s.phone ? ` or call ${s.phone}` : ""} with your order number. We acknowledge every complaint within 48 hours and aim to settle it within one month.`;

  return [
    {
      slug: "about", title: "Our story", menu: "Our story", intro: STORY.intro,
      sections: [...STORY.chapters.map(c => ({ title: c.title, body: c.text })), { title: "The shop today", body: [STORY.end] }],
    },
    {
      slug: "contact", title: "Contact us", menu: "Contact us",
      intro: "A question about a size, an order or a return? Write to us and a person will answer.",
      sections: [
        { title: "Reach us", body: [{ rows: details }] },
        { title: "Complaints", body: [grievance] },
      ],
    },
    {
      slug: "privacy-policy", title: "Privacy policy", menu: "Privacy policy",
      intro: "What we collect when you shop with us, why we need it, and how to have it corrected or deleted.",
      sections: [
        { title: "Who this covers", body: [`This policy explains how ${who} ("we", "us") handles the personal information of people who visit or buy from this website. By using the website you agree to it.`] },
        { title: "What we collect", body: [{ list: [
          "Contact details: your name, email address and mobile number.",
          "Delivery details: the name, address, pincode and phone number for each delivery, including those of someone else you send an order to.",
          "Orders: what you bought, what you paid, how you paid, and any return or cancellation. If you return something you paid for in cash, also the UPI ID or bank details you give us for the refund.",
          "Account details: your password, stored only in scrambled form, your saved addresses and wishlist, and your date of birth if you choose to add it.",
          "What you send us: reviews, gift messages, questions and your email address if you join our new arrivals list.",
        ] }, "We never see or store your card number, UPI PIN or net banking password. You give those directly to Razorpay, our payment provider."] },
        { title: "Why we use it", body: [{ list: [
          "To take payment, deliver your order and handle returns and refunds.",
          "To send messages about your order, your account and your security codes.",
          "To answer your questions and settle complaints.",
          "To prevent fraud and keep the website working.",
          "To keep the records that tax and consumer law ask for.",
          "To email you about new arrivals, only if you signed up for that.",
        ] }] },
        { title: "Who we share it with", body: ["We do not sell your information. We share only what each of these needs to do its job:", { list: [
          "Razorpay, to process payments and refunds.",
          "Courier companies, to deliver and collect parcels.",
          "The companies that host our website, database, pictures and email.",
          "Government authorities, when the law requires it.",
        ] }, "Some of these companies may store information on servers outside India, as Indian law allows."] },
        { title: "Cookies and browser storage", body: ["We use one essential cookie to keep you signed in. Your browser also remembers your bag and wishlist on your own device. We do not use advertising or tracking cookies. Razorpay may set its own cookies when its payment window opens, and the website's lettering is loaded from Google Fonts."] },
        { title: "How long we keep it", body: ["We keep account information until you ask us to delete it. We keep order and payment records for as long as tax and accounting law requires, even if the account is deleted."] },
        { title: "How we protect it", body: ["Information travels over an encrypted connection, passwords are stored in scrambled form, and only people who need it to run the store can see it. No website can promise perfect security. If a breach affects you, we will tell you and the authorities as the law requires."] },
        { title: "Your choices", body: [`You can see and change your details in your account at any time. You can also write to ${mail} to ask for a copy of your information, to correct or delete it, to withdraw your consent, or to stop new arrival emails. If you are not satisfied with our answer, you can complain to the Data Protection Board of India.`] },
        { title: "Children", body: ["This website is meant for adults. If you are under 18, please shop with a parent or guardian."] },
        { title: "Changes and contact", body: [`If we change this policy we will update this page and the date on it. ${grievance}`] },
      ],
    },
    {
      slug: "terms", title: "Terms and conditions", menu: "Terms and conditions",
      intro: "The terms that apply when you use this website and place an order.",
      sections: [
        { title: "About these terms", body: [`This website is run by ${who} ("we", "us"). By using it or placing an order, you agree to these terms, our [privacy policy](/privacy-policy), our [shipping policy](/shipping-policy) and our [cancellation and refund policy](/refund-policy).`] },
        { title: "Who can order", body: ["You must be 18 or older to place an order, or order with a parent or guardian. Please give a correct email address, mobile number and delivery address, because we use them to deliver and to reach you."] },
        { title: "Your account", body: ["You can order with or without an account. If you create one, keep your password private and tell us if you think someone else has used it. A mobile number can be linked to only one account."] },
        { title: "Products", body: ["We describe each piece, its fabric, its sizes and its care as accurately as we can. Colours can look a little different from one screen to another. Measurements are a guide and may vary slightly from piece to piece."] },
        { title: "Prices and payment", body: [
          "The price of every product is shown on its page in Indian rupees. Delivery and any cash on delivery fee are added at checkout, and you see the full amount before you pay.",
          `You can pay by UPI, debit or credit card or net banking through Razorpay${s.codEnabled ? `, or by cash on delivery${s.codFee > 0 ? ` for a fee of ${inr(s.codFee)}` : ""}` : ""}. A discount code can be used only under the conditions shown with it.${s.comboOn && s.comboValue > 0 ? " The combo offer applies to every 3 pieces marked for it, and a discount code does not count on those pieces." : ""}`,
        ] },
        { title: "When an order is accepted", body: ["We confirm your order on screen and by email once payment succeeds, or once you place a cash on delivery order. If a piece turns out to be unavailable, or a price was shown wrongly by mistake, we may cancel the order. We will tell you and refund everything you paid."] },
        { title: "Delivery, cancellation and returns", body: ["Delivery times and fees are in our [shipping policy](/shipping-policy). How to cancel or return an order, and when refunds arrive, is in our [cancellation and refund policy](/refund-policy)."] },
        { title: "Reviews", body: ["If you write a review, it must be your honest opinion. We may show it on the website with your name, and we may choose not to show reviews that are abusive, false or off topic."] },
        { title: "Using the website", body: ["The name, logo, pictures and words on this website belong to us or to those who let us use them. Please do not copy them for business use without our written permission, and do not try to damage the website or get into parts that are not meant for you."] },
        { title: "Our responsibility", body: ["We are responsible for delivering what you ordered, as described. We are not responsible for delays caused by things outside our control, such as floods, strikes or courier disruption, or for indirect losses. Nothing in these terms takes away the rights you have under Indian consumer law."] },
        { title: "Law", body: ["These terms follow the laws of India. Disputes go to the courts of Tamil Nadu, without limiting your right to approach a consumer commission where you live."] },
        { title: "Complaints and changes", body: [`${grievance} We may update these terms. The version on this page when you order is the one that applies to that order.`] },
      ],
    },
    {
      slug: "shipping-policy", title: "Shipping and delivery policy", menu: "Shipping policy",
      intro: "Where we deliver, how long it takes and what it costs.",
      sections: [
        { title: "In short", body: [{ rows: [
          ["Where", "Across India"],
          ["Standard delivery", `${DELIVERY.standard}, ${s.freeShippingAt > 0 && s.shippingFee > 0 ? `${inr(s.shippingFee)}, or free on orders above ${inr(s.freeShippingAt)}` : s.shippingFee > 0 ? inr(s.shippingFee) : "free"}`],
          ["Express delivery", `${DELIVERY.express}, ${s.expressFee > 0 ? `${inr(s.expressFee)} extra` : "no extra fee"}`],
          ...(s.codEnabled ? [["Cash on delivery", s.codFee > 0 ? `Available, with a fee of ${inr(s.codFee)}` : "Available, no extra fee"]] : []),
        ] }] },
        { title: "Delivery times", body: ["Times are counted in business days, Monday to Saturday, from the day your order is confirmed. Public holidays do not count. They are our best estimates: remote pincodes, bad weather and festival seasons can add a few days."] },
        { title: "Tracking your order", body: ["We email you when a parcel is sent and when it is delivered, with the courier's tracking details when they are available. You can also see where everything is in your account, or with your order number on the [track an order](/track) page."] },
        { title: "Orders in more than one parcel", body: [`If you order several pieces, they may reach you in separate parcels, on different days. You pay for delivery only once. Each parcel has its own tracking, and your order page shows what is in it and what is still to come.${s.codEnabled ? " With cash on delivery, you pay for each parcel when it arrives, and together they come to your order total." : ""}`] },
        { title: "Your address", body: [`Please check the address and phone number before you pay. If something is wrong, write to ${mail} straight away. We can change the address until the parcel has been sent.`] },
        { title: "If nobody is home", body: ["The courier will usually call and try again. If the parcel comes back to us because it could not be delivered, we will contact you to send it again or cancel the order."] },
        { title: "Late, damaged or missing parcels", body: [`If your order is late, write to us and we will follow it up with the courier. If a parcel arrives damaged or something is missing, tell us within ${report} of delivery, with a photo if you can, and we will replace it or refund you.`] },
      ],
    },
    {
      slug: "refund-policy", title: "Cancellation and refund policy", menu: "Cancellation and refunds",
      intro: returns ? `Cancel before we pack your order, or return a piece within ${days} days of delivery.` : "Cancel before we pack your order, and tell us if anything arrives damaged or wrong.",
      sections: [
        { title: "Cancelling an order", body: ["You can cancel free of charge until we pack your order. Open the order in your account, or from the link in your email, and choose to cancel it. You can cancel all of it, or only some of the pieces. If you paid online and cancel everything, we refund the full amount. If you cancel some pieces, we refund what you paid for them. If you chose cash on delivery and nothing has been delivered, you have paid nothing, so there is nothing to refund. Once an order is packed it can't be cancelled online, so please write to us."] },
        returns
          ? { title: "Returning a piece", body: [
            `You can ask to return a piece within ${days} days of delivery. Open the order, choose the pieces and tell us why, or write to ${mail}. We reply by email and arrange the pickup, and it is free.`,
            "You don't have to return the whole order. You can send back any of the pieces and keep the rest. If your order came in more than one parcel, the days for each piece are counted from the delivery of its own parcel.",
            "Please send the piece back unworn, unwashed and unaltered, with its tags on. We may refuse a return that has been worn, washed, altered or damaged after delivery.",
          ] }
          : { title: "Returns", body: ["We do not accept returns because of a change of mind. Please check the size guide before you order, or ask us."] },
        { title: "Damaged or wrong pieces", body: [`If something arrives damaged, faulty or different from what you ordered, tell us within ${report} of delivery. We collect it free of charge and replace it. If we can't replace it, we refund everything you paid for it, delivery included.`] },
        { title: "How refunds work", body: [{ rows: [
          ["Whole order cancelled before packing", "Everything you paid"],
          ["Some pieces cancelled", "What you paid for those pieces, after any discount"],
          ...(returns ? [["Returned piece", "What you paid for the piece, after its share of any discount. Delivery and cash on delivery fees are not refunded."]] : []),
          ["Damaged or wrong piece", "A replacement, or everything you paid for it"],
        ] }] },
        { title: "When the money arrives", body: [
          "We start the refund within 3 business days of a cancellation, or of the returned piece reaching us and being checked. You can follow it on the order's page, and we email you when it is sent.",
          "Online payments go back to the same card, bank account or UPI you paid with, usually within 5 to 7 business days after that, depending on your bank.",
          ...(s.codEnabled ? ["For returns of cash on delivery orders, we ask for your UPI ID or bank account details and send the refund there."] : []),
        ] },
        { title: "Exchanges", body: [returns ? "For a different size or colour, return the piece and place a new order, so you get the new one sooner." : "We do not offer exchanges, except for a damaged or wrong piece."] },
        { title: "Payment taken but no order", body: [`If money left your account but you have no order confirmation, write to ${mail} with the payment details. If the payment did not reach us, your bank normally returns it on its own.`] },
        { title: "Complaints", body: [grievance] },
      ],
    },
  ];
}

if (typeof module !== "undefined") module.exports = { storePages, faqs, CARE, FIT, SIZE_CHART, DELIVERY, POLICIES_UPDATED }; // for pages.js
