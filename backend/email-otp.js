
const nodemailer = require("nodemailer");
require("dotenv").config();

// 1. Gmail configuration
const EMAIL_USER = process.env.EMAIL_USER;
const EMAIL_PASS = process.env.EMAIL_PASS?.replace(/\s+/g, "");

if (!EMAIL_USER || !EMAIL_PASS) {
  console.error("ERROR: EMAIL_USER or EMAIL_PASS missing in .env file");
}

// 2. Create Gmail transporter
const transporter = nodemailer.createTransport({
  host: "smtp.gmail.com",
  port: 465,
  secure: true,
  auth: {
    user: EMAIL_USER,
    pass: EMAIL_PASS,
  },
});

// 3. Verify Gmail SMTP connection
async function verifyEmailConnection() {
  try {
    if (!EMAIL_USER || !EMAIL_PASS) {
      throw new Error("Gmail credentials missing in .env");
    }

    await transporter.verify();
    console.log("Gmail SMTP connection successful!");
    return true;
  } catch (error) {
    console.error("Gmail SMTP connection failed:", error.message);
    throw error;
  }
}

// 4. Common email design
const FROM = () => `"Smart Store" <${EMAIL_USER}>`;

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

// 5. Send OTP email
async function sendOtpEmail(email, otp) {
  try {
    if (!EMAIL_USER || !EMAIL_PASS) {
      throw new Error("EMAIL_USER or EMAIL_PASS missing in .env");
    }

    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      throw new Error("Invalid recipient email address");
    }

    if (!/^\d{6}$/.test(String(otp))) {
      throw new Error("OTP must contain exactly 6 digits");
    }

    const result = await transporter.sendMail({
      from: FROM(),
      to: email,
      subject: `${otp} is your Smart Store verification code`,
      text: `Your Smart Store OTP is ${otp}. It is valid for 5 minutes. Do not share it with anyone.`,
      html: shell(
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
      ),
    });

    console.log("OTP email sent successfully:", result.messageId);
    return result;
  } catch (error) {
    console.error("OTP EMAIL ERROR:", error.message);
    throw error;
  }
}

// 6. Send order confirmation email
async function sendOrderEmail(email, order) {
  try {
    if (!EMAIL_USER || !EMAIL_PASS) {
      throw new Error("Gmail credentials missing in .env");
    }

    if (!email || !order || !Array.isArray(order.items)) {
      throw new Error("Invalid order or recipient email");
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

    const result = await transporter.sendMail({
      from: FROM(),
      to: email,
      subject: `Order confirmed - ${esc(order.orderNumber)}`,
      html: shell(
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
      ),
    });

    console.log("Order email sent successfully:", result.messageId);
    return result;
  } catch (error) {
    console.error("ORDER EMAIL ERROR:", error.message);
    throw error;
  }
}

// 7. Export functions
module.exports = {
  sendOtpEmail,
  sendOrderEmail,
  verifyEmailConnection,
};
