const Order = require("../models/Order");

const {
  generateInvoice
} = require("../services/invoiceService");

const downloadInvoice = async (req, res) => {
  try {
    const orderId = req.params.id;

    if (!/^[a-fA-F0-9]{24}$/.test(orderId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid order ID"
      });
    }

    const filter = {
      _id: orderId
    };

    // Customers can access only their own orders
    if (req.user.role !== "admin") {
      filter.userId = req.user._id;
    }

    const order = await Order.findOne(filter).lean();

    if (!order) {
      return res.status(404).json({
        success: false,
        message: "Order not found"
      });
    }

    if (
      order.paymentStatus !== "paid" ||
      !order.razorpayPaymentId ||
      !order.paidAt
    ) {
      return res.status(409).json({
        success: false,
        message: "Receipt is available only for paid orders"
      });
    }

    const invoice = await generateInvoice(order);

    res.setHeader(
      "Content-Type",
      "application/pdf"
    );

    res.setHeader(
      "Content-Disposition",
      `attachment; filename="VELORA-Receipt-${order.orderNumber}.pdf"`
    );

    res.setHeader(
      "Content-Length",
      invoice.length
    );

    res.setHeader(
      "Cache-Control",
      "private, no-store"
    );

    return res.status(200).send(invoice);

  } catch (error) {
    console.error(
      "Receipt download error:",
      error.name
    );

    return res.status(500).json({
      success: false,
      message: "Unable to generate receipt"
    });
  }
};

module.exports = {
  downloadInvoice
};