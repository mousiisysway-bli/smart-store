
require("dotenv").config();

const BREVO_API_KEY = process.env.BREVO_API_KEY;
const SENDER_EMAIL = process.env.BREVO_SENDER_EMAIL;
const SENDER_NAME = process.env.BREVO_SENDER_NAME || "Smart Store";

const BREVO_URL = "https://api.brevo.com/v3/smtp/email";

// Check Brevo configuration
function checkConfig() {
  if (!BREVO_API_KEY) {
    throw new Error("BREVO_API_KEY is missing");
  }

  if (!SENDER_EMAIL) {
    throw new Error("BREVO_SENDER_EMAIL is missing");
  }
}

// Send email using Brevo API
async function sendEmail(email, subject, html, textContent) {
  checkConfig();

  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error("Invalid recipient email address");
  }

  const response = await fetch(BREVO_URL, {
    method: "POST",
    headers: {
      "accept": "application/json",
      "api-key": BREVO_API_KEY,
      "content-type": "application/json",
    },
    body: JSON.stringify({
      sender: {
        name: SENDER_NAME,
        email: SENDER_EMAIL,
      },
      to: [{ email }],
      subject,
      htmlContent: html,
      textContent,
    }),
  });

  const result = await response.json().catch(() => ({}));

  if (!response.ok) {
    console.error("BREVO API ERROR:", result);
    throw new Error(
      result.message || `Brevo API failed with status ${response.status}`
    );
  }

  console.log("Email sent successfully:", result.messageId);
  return result;
}

// Verify Brevo API connection
async function verifyEmailConnection() {
  checkConfig();

  const response = await fetch("https://api.brevo.com/v3/account", {
    method: "GET",
    headers: {
      "accept": "application/json",
      "api-key": BREVO_API_KEY,
    },
  });

  if (!response.ok) {
    const error = await response.text();
    throw new Error(`Brevo connection failed: ${error}`);
  }

  console.log("Brevo API connection successful!");
  return true;
}

// Common email design
const money = (n) =>
  "₹" +
  Number(n).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

const esc = (s) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  })[c]);

function shell(title, body) {
  return `<!doctype html>
  <html>
  <body style="margin:0;background:#f4f5fb;font-family:Segoe UI,Arial,sans-serif;">
    <div style="max-width:520px;margin:24px auto;background:#fff;border-radius:16px;overflow:hidden;">
      <div style="background:linear-gradient(135deg,#6d4aff,#ff7a45);padding:22px 28px;color:#fff;font-size:22px;font-weight:700">
        Smart Store
      </div>
      <div style="padding:28px">
        <h2 style="margin:0 0 12px;color:#1c1b2e">${title}</h2>
        ${body}
      </div>
      <div style="padding:14px 28px;background:#fafaff;color:#8a89a3;font-size:12px">
        This is an automated email from Smart Store.
      </div>
    </div>
  </body>
  </html>`;
}

// Send OTP email
async function sendOtpEmail(email, otp) {
  try {
    if (!/^\d{6}$/.test(String(otp))) {
      throw new Error("OTP must contain exactly 6 digits");
    }

    const html = shell(
      "Verify your order",
      `<p style="color:#555;margin:0 0 18px">
        Use this code to confirm your order. It is valid for <b>5 minutes</b>.
      </p>
      <div style="font-size:36px;letter-spacing:10px;font-weight:800;color:#6d4aff;background:#f1edff;border-radius:12px;padding:16px;text-align:center">
        ${esc(otp)}
      </div>
      <p style="color:#999;font-size:13px;margin-top:18px">
        Never share this code with anyone.
      </p>`
    );

    return await sendEmail(
      email,
      `${otp} is your Smart Store verification code`,
      html,
      `Your Smart Store OTP is ${otp}. It is valid for 5 minutes. Do not share it with anyone.`
    );
  } catch (error) {
    console.error("OTP EMAIL ERROR:", error.message);
    throw error;
  }
}

// Send order confirmation email
async function sendOrderEmail(email, order) {
  try {
    if (!order || !Array.isArray(order.items)) {
      throw new Error("Invalid order details");
    }

    const rows = order.items
      .map(
        (i) => `<tr>
          <td style="padding:8px 0;border-bottom:1px solid #eee">
            ${esc(i.title)} × ${Number(i.quantity)}
          </td>
          <td style="padding:8px 0;border-bottom:1px solid #eee;text-align:right">
            ${money(Number(i.price) * Number(i.quantity))}
          </td>
        </tr>`
      )
      .join("");

    const html = shell(
      "Thanks, your order is confirmed!",
      `<p style="color:#555;margin:0 0 4px">
        Hi ${esc(order.customerName)}, order number
        <b>${esc(order.orderNumber)}</b>
      </p>

      <table style="width:100%;border-collapse:collapse;margin:16px 0;color:#333">
        ${rows}
        <tr>
          <td style="padding-top:12px;font-weight:700">Total</td>
          <td style="padding-top:12px;text-align:right;font-weight:700;color:#6d4aff">
            ${money(order.total)}
          </td>
        </tr>
      </table>

      <p style="color:#555;margin:0">
        <b>Delivery address</b><br>
        ${esc(order.address).replace(/\n/g, "<br>")}
      </p>`
    );

    const plainText =
      `Thanks, your order is confirmed!\n` +
      `Order number: ${order.orderNumber}\n` +
      `Total: ${money(order.total)}\n` +
      `Delivery address: ${order.address}`;

    return await sendEmail(
      email,
      `Order confirmed - ${order.orderNumber}`,
      html,
      plainText
    );
  } catch (error) {
    console.error("ORDER EMAIL ERROR:", error.message);
    throw error;
  }
}

module.exports = {
  sendOtpEmail,
  sendOrderEmail,
  verifyEmailConnection,
};
