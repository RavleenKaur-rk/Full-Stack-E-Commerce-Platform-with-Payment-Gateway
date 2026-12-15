const mongoose = require("mongoose");

const orderItemSchema = new mongoose.Schema(
  {
    productId: {
      type: String,
      required: true
    },
    name: {
      type: String,
      required: true
    },
    image: String,
    size: {
      type: String,
      required: true
    },
    quantity: {
      type: Number,
      required: true,
      min: 1,
      max: 99,
      validate: Number.isInteger
    },
    price: {
      type: Number,
      required: true,
      min: 1,
      validate: Number.isSafeInteger
    },
    lineTotal: {
      type: Number,
      required: true,
      min: 1,
      validate: Number.isSafeInteger
    }
  },
  { _id: false }
);

const addressSchema = new mongoose.Schema(
  {
    fullName: String,
    phone: String,
    addressLine1: String,
    addressLine2: String,
    landmark: String,
    city: String,
    state: String,
    pincode: String,
    country: String,
    addressType: String
  },
  { _id: false }
);

const timelineSchema = new mongoose.Schema(
  {
    status: {
      type: String,
      required: true
    },
    message: String,
    timestamp: {
      type: Date,
      default: Date.now
    }
  },
  { _id: false }
);

const orderSchema = new mongoose.Schema(
  {
    orderNumber: {
      type: String,
      required: true,
      unique: true,
      immutable: true
    },

    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true
    },

    idempotencyKey: {
      type: String,
      required: true,
      maxlength: 100
    },

    items: {
      type: [orderItemSchema],
      required: true,
      validate: items => items.length > 0
    },

    addressId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Address",
      immutable: true
    },

    address: {
      type: addressSchema,
      required: true
    },

    couponCode: {
      type: String,
      trim: true,
      uppercase: true,
      maxlength: 30,
      default: null
    },

    amountBreakup: {
      subtotal: {
        type: Number,
        required: true,
        min: 0
      },
      discount: {
        type: Number,
        default: 0,
        min: 0
      },
      tax: {
        type: Number,
        default: 0,
        min: 0
      },
      shipping: {
        type: Number,
        default: 0,
        min: 0
      },
      total: {
        type: Number,
        required: true,
        min: 1,
        validate: Number.isSafeInteger
      }
    },

    currency: {
      type: String,
      enum: ["INR"],
      default: "INR"
    },

    status: {
      type: String,
      enum: [
        "created",
        "paid",
        "packed",
        "shipped",
        "delivered",
        "cancelled",
        "refunded"
      ],
      default: "created",
      index: true
    },

    paymentMethod: {
      type: String,
      enum: ["razorpay"],
      default: "razorpay"
    },

    paymentStatus: {
      type: String,
      enum: [
        "pending",
        "paid",
        "failed",
        "refund_pending",
        "refunded"
      ],
      default: "pending"
    },

    razorpayOrderId: {
      type: String,
      unique: true,
      sparse: true
    },

    paymentCreationStartedAt: {
        type: Date
      },

    razorpayPaymentId: {
      type: String,
      unique: true,
      sparse: true
    },

    razorpayRefundId: {
      type: String,
      unique: true,
      sparse: true
    },

    refundRequestedAt: Date,

refundReason: {
  type: String,
  trim: true,
  maxlength: 300
},

refundStatus: {
  type: String,
  enum: [
    "requested",
    "processing",
    "processed",
    "failed",
    "verification_required"
  ]
},

    stockStatus: {
      type: String,
      enum: [
        "reserved",
        "committed",
        "released"
      ],
      required: true
    },

    reservationExpiresAt: {
      type: Date,
      required: true
    },

    nextPaymentCheckAt: Date,

    paidAt: Date,
    cancelledAt: Date,
    refundedAt: Date,
    deliveredAt: Date,

    timeline: {
      type: [timelineSchema],
      default: []
    },

    confirmationEmailSent: {
      type: Boolean,
      default: false
    }
  },
  {
    timestamps: true,
    optimisticConcurrency: true
  }
);

orderSchema.index(
  { userId: 1, idempotencyKey: 1 },
  { unique: true }
);

orderSchema.index({
  userId: 1,
  createdAt: -1
});

orderSchema.index({
  paymentStatus: 1,
  stockStatus: 1,
  reservationExpiresAt: 1
});

orderSchema.index({
  paymentStatus: 1,
  stockStatus: 1,
  nextPaymentCheckAt: 1
});

module.exports = mongoose.model("Order", orderSchema);