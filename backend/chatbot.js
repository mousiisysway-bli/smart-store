// Smart Store chatbot - rule based (no paid AI API needed).
// Flow: user message -> detect intent (keywords) -> answer (FAQ text or live DB data)
const db = require("./db");

const money = (n) =>
  "₹" + Number(n).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const STOP = new Set([
  "i", "me", "my", "a", "an", "the", "is", "are", "do", "you", "have", "has", "want", "need", "show",
  "give", "get", "buy", "price", "cost", "of", "for", "in", "on", "to", "with", "please", "pls",
  "available", "stock", "any", "some", "what", "which", "how", "much", "under", "below", "above",
  "less", "than", "rs", "inr", "rupees", "products", "product", "item", "items", "and", "or", "can",
  "there", "this", "that", "it", "enna", "iruka", "irukka", "venum", "vendum", "kaattu", "kaatu",
  "sollu", "epdi", "eppadi", "evlo", "evvalavu", "vilai",
]);

// ---- FAQ intents: [name, regex, reply, quick replies] ----
const FAQ = [
  [
    "greeting",
    /^(hi+|hello+|hey+|hii+|vanakkam|good (morning|afternoon|evening)|namaste)\b/i,
    "Hello! 👋 I'm the Smart Store assistant. Ask me about products, prices, stock, orders or delivery!",
    ["Show products", "How to order?", "Delivery info", "Track my order"],
  ],
  [
    "thanks",
    /\b(thanks|thank you|thx|nandri|super|ok thanks)\b/i,
    "You're welcome! 😊 Is there anything else I can help you with?",
    ["Show products", "Contact support"],
  ],
  [
    "bye",
    /\b(bye|goodbye|see you|tata)\b/i,
    "Bye! Happy shopping 🛍️",
    [],
  ],
  [
    "how_order",
    /(how|epdi|eppadi).*(order|buy|purchase)|place.*order|order.*(process|steps)/i,
    "To place an order:\n1️⃣ Click 'Add' on any product\n2️⃣ Open the Cart (top right) and click 'Checkout'\n3️⃣ Fill in your name, email, phone and address\n4️⃣ Enter the 6-digit OTP sent to your email\n5️⃣ Your order is confirmed and a confirmation email is sent ✅",
    ["Delivery info", "Payment options"],
  ],
  [
    "otp",
    /\botp\b|verification code|code (varala|vara)/i,
    "The OTP is sent to your email and is valid for 5 minutes. If you can't find it, check your Spam/Promotions folder. You can click 'Resend OTP' after 60 seconds. After 3 wrong attempts you will need to request a new OTP.",
    ["How to order?"],
  ],
  [
    "payment",
    /payment|pay\b|cod|cash on delivery|upi|card|gpay|phonepe/i,
    "Payment details will be shared by the store after your order is placed. You will find them in your confirmation email. 💳",
    ["Contact support"],
  ],
  [
    "delivery",
    /deliver|shipping|ship\b|courier|how long|eththana naal|when.*(arrive|come|reach)/i,
    "Delivery details are included in your order confirmation email. Please enter your full address (house no, street, city, pincode) so your order reaches you quickly. 🚚",
    ["Track my order", "How to order?"],
  ],
  [
    "return",
    /return|refund|replace|exchange|cancel|damage|wrong item/i,
    "For a return, refund or cancellation, please contact support with your order number. If an item arrived damaged or wrong, send us a photo. 📦",
    ["Contact support", "Track my order"],
  ],
  [
    "contact",
    /contact|support|help ?line|phone number|call|whatsapp|customer care|owner|human|agent/i,
    "To reach our support team, reply to your order confirmation email or use the contact details in the website footer. 📞",
    ["Show products"],
  ],
  [
    "about",
    /who are you|what can you do|help\b|your name|bot\b/i,
    "I'm the Smart Store assistant 🤖. I can help with:\n• Product search & prices\n• Stock availability\n• Browsing categories\n• Order status (just send your order number)\n• Order, delivery and OTP questions",
    ["Show products", "Cheapest product", "Track my order"],
  ],
];

function fmtProducts(rows) {
  return rows.map((p) => ({
    id: p.id,
    title: p.title,
    price: Number(p.price),
    stock: p.stock,
    category: p.category,
    thumbnail: p.thumbnail,
  }));
}

function keywordsOf(text) {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length > 2 && !STOP.has(w) && !/^\d+$/.test(w));
}

async function searchProducts(words, { max, min, limit = 4, order = "title" } = {}) {
  const where = [];
  const params = [];
  for (const w of words) {
    where.push("(LOWER(title) LIKE ? OR LOWER(category) LIKE ? OR LOWER(description) LIKE ?)");
    params.push(`%${w}%`, `%${w}%`, `%${w}%`);
  }
  if (max != null) {
    where.push("price <= ?");
    params.push(max);
  }
  if (min != null) {
    where.push("price >= ?");
    params.push(min);
  }
  const orderBy = { price_asc: "price ASC", price_desc: "price DESC", title: "stock > 0 DESC, title ASC" }[order];
  const [rows] = await db.query(
    `SELECT id, title, price, stock, category, thumbnail FROM products
     ${where.length ? "WHERE " + where.join(" AND ") : ""}
     ORDER BY ${orderBy} LIMIT ${Number(limit)}`,
    params
  );
  return rows;
}

async function reply(message) {
  const text = String(message || "").trim().slice(0, 300);
  if (!text) return { text: "Please type a message 🙂", quick: ["Show products"] };
  const lower = text.toLowerCase();

  // 1) Order tracking: ORD-xxxxxxxx
  const ord = text.match(/ORD-\d{6,}/i);
  if (ord) {
    const [rows] = await db.query(
      "SELECT order_number, status, total, created_at FROM orders WHERE order_number = ?",
      [ord[0].toUpperCase()]
    );
    if (!rows.length) {
      return { text: `We couldn't find an order with number ${ord[0].toUpperCase()} 😕 Please check the number and try again.`, quick: ["Contact support"] };
    }
    const o = rows[0];
    const date = new Date(o.created_at).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
    return {
      text: `📦 Order ${o.order_number}\nStatus: ${o.status}\nTotal: ${money(o.total)}\nPlaced on: ${date}`,
      quick: ["Delivery info", "Contact support"],
    };
  }
  if (/track|order status|where.*order|my order|en order/i.test(lower)) {
    return {
      text: "To check your order status, please type your order number (e.g. ORD-1234567890123) 🔎",
      quick: [],
    };
  }

  // 2) Price filter: "under 500", "below 1000", "above 200", "between 100 and 500"
  let max, min;
  const between = lower.match(/between\s*(\d+)\s*(?:and|to|-)\s*(\d+)/);
  if (between) {
    min = Number(between[1]);
    max = Number(between[2]);
  } else {
    const u = lower.match(/(?:under|below|less than|within|<)\s*(?:rs\.?|₹)?\s*(\d+)/);
    const a = lower.match(/(?:above|over|more than|>)\s*(?:rs\.?|₹)?\s*(\d+)/);
    if (u) max = Number(u[1]);
    if (a) min = Number(a[1]);
  }

  const words = keywordsOf(text);

  // 3) Cheapest / costliest
  if (/cheap|lowest|low price|kuraivana|romba kammi/.test(lower) || /costly|expensive|highest|premium/.test(lower)) {
    const asc = /cheap|lowest|low price|kuraivana|kammi/.test(lower);
    const rows = await searchProducts(words.filter((w) => !/cheap|cheapest|costly|expensive|highest|lowest|premium/.test(w)), {
      max, min, order: asc ? "price_asc" : "price_desc",
    });
    if (rows.length) {
      return { text: asc ? "Here are our cheapest options 💸" : "Here are our premium options ✨", products: fmtProducts(rows), quick: ["Show categories"] };
    }
  }

  // 4) Categories
  if (/categor|types|vagai|what.*sell/.test(lower)) {
    const [rows] = await db.query("SELECT DISTINCT category FROM products WHERE category IS NOT NULL AND category <> '' ORDER BY category LIMIT 12");
    const cats = rows.map((r) => r.category);
    if (cats.length) {
      return {
        text: "Here are our categories. Pick one 👇",
        quick: cats.map((c) => c.replace(/-/g, " ")),
      };
    }
  }

  // 5) FAQ intents
  for (const [, re, answer, quick] of FAQ) {
    if (re.test(lower) && !(words.length >= 2 && /show|price|have|stock/.test(lower))) {
      return { text: answer, quick };
    }
  }

  // 6) "Show products" generic
  if (/^(show )?(all )?products?$|^show products$|^products$|^catalog/.test(lower)) {
    const rows = await searchProducts([], { limit: 4 });
    return { text: "Here are some of our products 🛍️ You can also use the search box at the top to find more.", products: fmtProducts(rows), quick: ["Show categories", "Cheapest product"] };
  }

  // 7) Product search by keywords / price
  if (words.length || max != null || min != null) {
    const rows = await searchProducts(words, { max, min });
    if (rows.length) {
      const stockQ = /stock|available|iruka|irukka/.test(lower);
      const p0 = rows[0];
      let head = `I found ${rows.length} product${rows.length > 1 ? "s" : ""} for you 👇`;
      if (stockQ && rows.length === 1) {
        head = p0.stock > 0 ? `Yes! ${p0.title} is in stock (${p0.stock} left) ✅` : `Sorry, ${p0.title} is currently out of stock 😕`;
      }
      return { text: head, products: fmtProducts(rows), quick: ["Show categories", "How to order?"] };
    }
    return {
      text: `Sorry, I couldn't find any product matching "${words.join(" ") || text}" 😕 Try a different name or browse the categories.`,
      quick: ["Show categories", "Show products", "Contact support"],
    };
  }

  return {
    text: "Sorry, I didn't understand that 🙈 You can ask me about products, prices, stock, orders or delivery.",
    quick: ["Show products", "How to order?", "Contact support"],
  };
}

module.exports = { reply };
