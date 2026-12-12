const mongoose = require("mongoose");

const inventorySchema = new mongoose.Schema(
  {
    size: {
      type: String,
      required: true,
      trim: true
    },

    stock: {
      type: Number,
      required: true,
      default: 0,
      min: 0,
      validate: {
        validator: Number.isInteger,
        message: "Stock must be a whole number"
      }
    }
  },
  {
    _id: false
  }
);

const productSchema = new mongoose.Schema(
  {
    productId: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      lowercase: true,
      immutable: true,
      maxlength: 100
    },

    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 200
    },

    price: {
      type: Number,
      required: true,
      min: 1,
      validate: {
        validator: Number.isSafeInteger,
        message: "Price must be a whole number in INR"
      }
    },

    category: {
      type: String,
      required: true,
      enum: [
        "Summer",
        "Winter",
        "Dresses",
        "Tops",
        "Jeans",
        "Outerwear",
        "Shoes",
        "Sandals",
        "Bags",
        "Jewellery",
        "Accessories"
      ]
    },

    brand: {
      type: String,
      default: "VELORA",
      trim: true
    },

    image: {
      type: String,
      required: true,
      trim: true
    },

    images: {
      type: [String],
      default: []
    },

    description: {
      type: String,
      required: true,
      trim: true
    },

    color: {
      type: String,
      trim: true,
      default: ""
    },

    fabric: {
      type: String,
      trim: true,
      default: ""
    },

    fit: {
      type: String,
      trim: true,
      default: ""
    },

    sizes: {
      type: [String],
      required: true,
      validate: {
        validator: function (sizes) {
          return (
            sizes.length > 0 &&
            sizes.every(size => size.trim().length > 0) &&
            new Set(sizes).size === sizes.length
          );
        },
        message: "Product must have unique valid sizes"
      }
    },

    inventory: {
      type: [inventorySchema],
      required: true,
      validate: {
        validator: function (inventory) {
          const inventorySizes = inventory.map(
            item => item.size
          );

          return (
            inventorySizes.length === this.sizes.length &&
            new Set(inventorySizes).size === inventorySizes.length &&
            this.sizes.every(
              size => inventorySizes.includes(size)
            )
          );
        },
        message: "Inventory must match available product sizes"
      }
    },

    fashionCollection: {
      type: String,
      enum: [
        "Everyday Edit",
        "Evening Edit",
        "Modern Classics",
        "Seasonal Edit"
      ],
      required: true
    },

    isNewArrival: {
      type: Boolean,
      default: false
    },

    details: {
      type: [String],
      default: []
    },

    care: {
      type: [String],
      default: []
    },

    delivery: {
      type: String,
      default: "Shipping calculated at checkout."
    },

    isActive: {
      type: Boolean,
      default: true
    }
  },
  {
    timestamps: true,
    optimisticConcurrency: true
  }
);

// Total available stock

productSchema.virtual("totalStock").get(function () {
  return this.inventory.reduce(
    (total, item) => total + item.stock,
    0
  );
});

productSchema.set("toJSON", {
  virtuals: true
});

productSchema.set("toObject", {
  virtuals: true
});

// Database indexes

productSchema.index({
  isActive: 1,
  category: 1,
  price: 1
});

productSchema.index({
  isActive: 1,
  isNewArrival: 1,
  createdAt: -1
});

productSchema.index({
  isActive: 1,
  fashionCollection: 1
});

productSchema.index({
  name: "text",
  description: "text",
  category: "text"
});

module.exports = mongoose.model(
  "Product",
  productSchema
);