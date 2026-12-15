const Order = require("../models/Order");
const User = require("../models/User");

const { sendEmail } = require("./emailService");
const { generateInvoice } = require("./invoiceService");

function escapeHtml(value) {
  return String(value ?? "").replace(
    /[&<>"']/g,
    char => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;"
    })[char]
  );
}

function money(amount) {
  return `₹${Number(amount).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  })}`;
}

async function sendOrderConfirmation(orderId) {
  const order = await Order.findOne({
    _id: orderId,
    paymentStatus: "paid",
    stockStatus: "committed",
    confirmationEmailSent: { $ne: true }
  }).lean();

  if (!order || !order.razorpayPaymentId) {
    return false;
  }

  const user = await User.findById(order.userId)
    .select("name email")
    .lean();

  if (!user || !user.email) {
    throw new Error("Customer email not found");
  }

  const invoice = await generateInvoice(order);

  const productRows = order.items.map(item => `
    <tr>
      <td style="padding:14px 8px;border-bottom:1px solid #eee;">
        ${escapeHtml(item.name)}
        <br>
        <span style="color:#777;font-size:12px;">
          Size: ${escapeHtml(item.size)}
          | Qty: ${item.quantity}
        </span>
      </td>

      <td style="padding:14px 8px;text-align:right;border-bottom:1px solid #eee;">
        ${money(item.lineTotal)}
      </td>
    </tr>
  `).join("");

  const address = order.address;

  const deliveryAddress = [
    address.fullName,
    address.addressLine1,
    address.addressLine2,
    address.landmark,
    `${address.city}, ${address.state} - ${address.pincode}`,
    address.country
  ].filter(Boolean).map(escapeHtml).join("<br>");

  const html = `
    <div style="background:#f5f3ef;padding:25px;font-family:Arial,sans-serif;color:#222;">

      <div style="max-width:600px;margin:auto;background:#fff;padding:30px;">

        <div style="text-align:center;">
          <h1 style="font-family:Georgia,serif;letter-spacing:8px;margin-bottom:8px;">
            VELORA
          </h1>

          <p style="font-size:11px;color:#777;letter-spacing:1px;">
            TIMELESS STYLE. MODERN FEMININITY.
          </p>
        </div>

        <hr style="border:0;border-top:1px solid #ddd;">

        <div style="text-align:center;padding:20px 0;">

          <p style="color:#15803d;font-size:13px;">
            PAYMENT VERIFIED
          </p>

          <h2 style="font-family:Georgia,serif;">
            Your order is confirmed!
          </h2>

          <p>
            Thank you for shopping with VELORA.
          </p>

        </div>

        <p>Dear ${escapeHtml(user.name)},</p>

        <p>
          Your payment has been successfully verified.
          We have received your order and will prepare it for dispatch.
        </p>

        <div style="background:#f7f5f1;padding:18px;margin:20px 0;">

          <p>
            <strong>Order Number:</strong>
            ${escapeHtml(order.orderNumber)}
          </p>

          <p>
            <strong>Payment ID:</strong>
            ${escapeHtml(order.razorpayPaymentId)}
          </p>

          <p>
            <strong>Payment Status:</strong>
            <span style="color:#15803d;">PAID</span>
          </p>

          <p style="font-size:11px;color:#9a762d;">
            TEST MODE - NO REAL PAYMENT COLLECTED
          </p>

        </div>

        <h3>Order Summary</h3>

        <table style="width:100%;border-collapse:collapse;">

          <tr style="background:#191919;color:white;">
            <th style="padding:12px;text-align:left;">
              Product
            </th>

            <th style="padding:12px;text-align:right;">
              Amount
            </th>
          </tr>

          ${productRows}

        </table>

        <div style="text-align:right;padding:20px 0;">

          <p>
            Subtotal:
            ${money(order.amountBreakup.subtotal)}
          </p>

          <p>
            Discount:
            ${money(order.amountBreakup.discount || 0)}
          </p>

          <p>
            Delivery:
            ${order.amountBreakup.shipping === 0
              ? "FREE"
              : money(order.amountBreakup.shipping)}
          </p>

          <p>
            Additional Tax:
            ${money(order.amountBreakup.tax || 0)}
          </p>

          <h2>
            Total Paid:
            ${money(order.amountBreakup.total)}
          </h2>

        </div>

        <hr style="border:0;border-top:1px solid #ddd;">

        <h3>Delivery Address</h3>

        <p style="line-height:1.7;">
          ${deliveryAddress}
        </p>

        <div style="background:#f7f5f1;padding:18px;margin:25px 0;">
          Your payment receipt is attached to this email
          as a PDF for your records.
        </div>

        <div style="text-align:center;padding-top:20px;">

          <h3 style="font-family:Georgia,serif;">
            Thank you for choosing VELORA.
          </h3>

          <p style="font-size:12px;color:#777;">
            Need assistance?
            <br>
            velora.womenfashion@gmail.com
          </p>

        </div>

      </div>
    </div>
  `;

  const info = await sendEmail({
    to: user.email,

    subject: `VELORA | Order Confirmed - ${order.orderNumber}`,

    text: `
Dear ${user.name},

Your VELORA order has been confirmed.

Order Number: ${order.orderNumber}
Payment ID: ${order.razorpayPaymentId}
Total Paid: ${money(order.amountBreakup.total)}

TEST MODE - NO REAL PAYMENT COLLECTED

Your payment receipt is attached.

Thank you for shopping with VELORA.
    `,

    html,

    attachments: [
      {
        filename: `VELORA-Receipt-${order.orderNumber}.pdf`,
        content: invoice,
        contentType: "application/pdf"
      }
    ]
  });

  if (!info.accepted || info.accepted.length === 0) {
    throw new Error("Order confirmation email not accepted");
  }

  await Order.updateOne(
    { _id: order._id },
    {
      $set: {
        confirmationEmailSent: true
      },
      $inc: {
        __v: 1
      }
    }
  );

  return true;
}

module.exports = {
  sendOrderConfirmation
};