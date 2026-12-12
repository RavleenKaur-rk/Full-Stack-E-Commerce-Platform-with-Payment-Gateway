const mongoose = require("mongoose");
const dotenv = require("dotenv");
const path = require("path");
const { pathToFileURL } = require("url");

const Product = require("../models/Product");

dotenv.config({
  path: path.resolve(__dirname, "../.env")
});

async function seedProducts() {
  try {
    const sourcePath = path.resolve(
      __dirname,
      "../../frontend/src/data/products.js"
    );

    const { products } = await import(
      pathToFileURL(sourcePath).href
    );

    if (!Array.isArray(products) || products.length === 0) {
      throw new Error("No source products found");
    }

    console.log("Source products:", products.length);

    const uniqueIds = new Set(
      products.map(product => product.id)
    );

    if (uniqueIds.size !== products.length) {
      throw new Error("Duplicate product IDs found");
    }

    const preparedProducts = products.map(product => ({
      productId: product.id,

      name: product.name,
      price: product.price,
      category: product.category,
      brand: product.brand || "VELORA",

      image: product.image,
      images: product.images || [product.image],

      description: product.description,

      color: product.color || "",
      fabric: product.fabric || "",
      fit: product.fit || "",

      sizes: product.sizes,

      inventory: product.sizes.map(size => ({
        size,
        stock: 0
      })),

      fashionCollection: product.collection,
      isNewArrival: product.isNew,

      details: product.details || [],
      care: product.care || [],

      delivery: product.delivery,

      isActive: true
    }));

    // Validate all products before database insertion

    for (const product of preparedProducts) {
      const document = new Product(product);
      await document.validate();
    }

    console.log("All products validated successfully");

    // Dry run: validate without changing database

    if (process.argv.includes("--dry-run")) {
      console.log("Dry run completed.");
      console.log("No database changes made.");
      return;
    }

    if (!process.env.MONGO_URI) {
      throw new Error("MONGO_URI is missing");
    }

    await mongoose.connect(process.env.MONGO_URI);

    console.log("MongoDB connected");
    console.log("Database:", mongoose.connection.name);

    await Product.createIndexes();

    let inserted = 0;
    let skipped = 0;

    for (const product of preparedProducts) {
      const result = await Product.updateOne(
        {
          productId: product.productId
        },
        {
          $setOnInsert: {
            ...product,
            createdAt: new Date(),
            updatedAt: new Date()
          }
        },
        {
          upsert: true,
          timestamps: false
        }
      );

      if (result.upsertedCount === 1) {
        inserted++;
      } else {
        skipped++;
      }
    }

    const total = await Product.countDocuments();

    console.log("\nPRODUCT IMPORT SUMMARY");
    console.log("--------------------------");
    console.log("Source products:", products.length);
    console.log("New products inserted:", inserted);
    console.log("Existing products skipped:", skipped);
    console.log("Total database products:", total);
    console.log("--------------------------");

    console.log("Product import completed successfully");

  } catch (error) {
    console.error("Product import failed:", error.message);
    process.exitCode = 1;

  } finally {
    await mongoose.disconnect();
  }
}

seedProducts();