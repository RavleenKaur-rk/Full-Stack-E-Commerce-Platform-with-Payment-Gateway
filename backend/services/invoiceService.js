const PDFDocument = require("pdfkit");

function generateInvoice(order) {
  return new Promise((resolve, reject) => {
    if (
      !order ||
      order.paymentStatus !== "paid" ||
      !order.razorpayPaymentId
    ) {
      return reject(
        new Error("Receipt requires a verified payment")
      );
    }

    const doc = new PDFDocument({
      size: "A4",
      margin: 45,
      bufferPages: true,
      info: {
        Title: `VELORA Receipt - ${order.orderNumber}`,
        Author: "VELORA"
      }
    });

    const chunks = [];

    doc.on("data", chunk => chunks.push(chunk));

    doc.on("end", () => {
      resolve(Buffer.concat(chunks));
    });

    doc.on("error", reject);

    const money = amount =>
      `INR ${Number(amount).toLocaleString("en-IN", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
      })}`;

    const receiptNumber =
      `INV-${order.orderNumber}`;

    const pageWidth =
      doc.page.width - 90;

    function line() {
      doc.moveDown(0.6);

      doc
        .strokeColor("#D8D2C8")
        .moveTo(45, doc.y)
        .lineTo(doc.page.width - 45, doc.y)
        .stroke();

      doc.moveDown(0.8);
    }

    // Brand header
    doc
      .font("Times-Bold")
      .fontSize(34)
      .fillColor("#191919")
      .text("V E L O R A", {
        align: "center"
      });

    doc
      .font("Helvetica")
      .fontSize(10)
      .fillColor("#777777")
      .text("TIMELESS STYLE. MODERN FEMININITY.", {
        align: "center"
      });

    doc.moveDown();

    doc
      .font("Helvetica-Bold")
      .fontSize(18)
      .fillColor("#191919")
      .text("PAYMENT RECEIPT", {
        align: "center"
      });

    doc
      .fontSize(9)
      .fillColor("#9A762D")
      .text("TEST MODE - NO REAL PAYMENT COLLECTED", {
        align: "center"
      });

    line();

    // Order information
    doc
      .font("Helvetica")
      .fontSize(10)
      .fillColor("#333333");

    doc.text(`Receipt No: ${receiptNumber}`);
    doc.text(`Order No: ${order.orderNumber}`);

    doc.text(
      `Payment Date: ${new Date(order.paidAt)
        .toLocaleString("en-IN", {
          timeZone: "Asia/Kolkata"
        })} IST`
    );

    doc.text(
      `Payment ID: ${order.razorpayPaymentId}`
    );

    doc.text("Payment Method: Razorpay");

    doc
      .font("Helvetica-Bold")
      .fillColor("#15803D")
      .text("Payment Status: PAID");

    line();

    // Customer address
    const address = order.address;

    doc
      .font("Helvetica-Bold")
      .fontSize(12)
      .fillColor("#191919")
      .text("CUSTOMER DETAILS");

    doc.moveDown(0.5);

    doc
      .font("Helvetica")
      .fontSize(10)
      .fillColor("#333333");

    doc.text(address.fullName);
    doc.text(address.addressLine1);

    if (address.addressLine2) {
      doc.text(address.addressLine2);
    }

    if (address.landmark) {
      doc.text(address.landmark);
    }

    doc.text(
      `${address.city}, ${address.state} - ${address.pincode}`
    );

    doc.text(address.country || "India");
    doc.text(`Phone: ${address.phone}`);

    line();

    // Product table
    function tableHeader() {
      const y = doc.y;

      doc
        .rect(45, y, pageWidth, 25)
        .fill("#191919");

      doc
        .font("Helvetica-Bold")
        .fontSize(9)
        .fillColor("#FFFFFF");

      doc.text("PRODUCT", 53, y + 8, {
        width: 190
      });

      doc.text("SIZE", 250, y + 8, {
        width: 45
      });

      doc.text("QTY", 300, y + 8, {
        width: 35
      });

      doc.text("PRICE", 340, y + 8, {
        width: 95,
        align: "right"
      });

      doc.text("TOTAL", 440, y + 8, {
        width: 100,
        align: "right"
      });

      doc.y = y + 35;
    }

    tableHeader();

    for (const item of order.items) {
      doc.font("Helvetica").fontSize(9);

      const rowHeight = Math.max(
        30,
        doc.heightOfString(item.name, {
          width: 190
        }) + 16,
        doc.heightOfString(item.size, {
          width: 45
        }) + 16
      );

      if (doc.y + rowHeight > 745) {
        doc.addPage();
        tableHeader();
      }

      const y = doc.y;

      doc
        .font("Helvetica")
        .fontSize(9)
        .fillColor("#333333");

      doc.text(item.name, 53, y, {
        width: 190
      });

      doc.text(item.size, 250, y, {
        width: 45
      });

      doc.text(String(item.quantity), 300, y, {
        width: 35
      });

      doc.text(money(item.price), 340, y, {
        width: 95,
        align: "right"
      });

      doc.text(money(item.lineTotal), 440, y, {
        width: 100,
        align: "right"
      });

      doc
        .strokeColor("#EEEEEE")
        .moveTo(45, y + rowHeight - 5)
        .lineTo(550, y + rowHeight - 5)
        .stroke();

      doc.x = 45;
      doc.y = y + rowHeight;
    }

    // Price summary
    if (doc.y > 550) {
      doc.addPage();
    }

    doc.x = 45;
    doc.moveDown();

    function priceRow(label, value, bold = false) {
      const y = doc.y;

      doc
        .font(bold ? "Helvetica-Bold" : "Helvetica")
        .fontSize(bold ? 13 : 10)
        .fillColor("#191919");

      doc.text(label, 300, y, {
        width: 115
      });

      doc.text(value, 420, y, {
        width: 125,
        align: "right"
      });

      doc.x = 45;
      doc.y = y + 23;
    }

    const amount = order.amountBreakup;

    priceRow("Subtotal", money(amount.subtotal));

    priceRow(
      "Discount",
      money(amount.discount || 0)
    );

    priceRow(
      "Delivery",
      amount.shipping === 0
        ? "FREE"
        : money(amount.shipping)
    );

    priceRow(
      "Additional Tax",
      money(amount.tax || 0)
    );

    line();

    priceRow(
      "TOTAL PAID",
      money(amount.total),
      true
    );

    doc.moveDown();

    doc
      .font("Helvetica")
      .fontSize(9)
      .fillColor("#777777")
      .text(
        "Catalogue prices are inclusive of applicable taxes.",
        { align: "center" }
      );

    doc.moveDown();

    doc
      .font("Times-Bold")
      .fontSize(16)
      .fillColor("#191919")
      .text(
        "Thank you for shopping with VELORA.",
        { align: "center" }
      );

    doc.moveDown(0.5);

    doc
      .font("Helvetica")
      .fontSize(9)
      .fillColor("#777777")
      .text(
        "velora.womenfashion@gmail.com",
        { align: "center" }
      );

    // Page numbers
    const range = doc.bufferedPageRange();

    for (
      let i = range.start;
      i < range.start + range.count;
      i++
    ) {
      doc.switchToPage(i);

      doc
        .font("Helvetica")
        .fontSize(8)
        .fillColor("#999999")
        .text(
          `VELORA | Page ${i + 1} of ${range.count}`,
          45,
          775,
          {
            width: pageWidth,
            align: "center",
            lineBreak: false
          }
        );
    }

    doc.end();
  });
}

module.exports = {
  generateInvoice
};