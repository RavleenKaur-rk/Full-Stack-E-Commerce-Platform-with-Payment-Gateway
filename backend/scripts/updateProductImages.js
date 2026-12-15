const mongoose = require("mongoose");
const dotenv = require("dotenv");
const path = require("path");
const fs = require("fs");

const Product = require("../models/Product");

dotenv.config({
  path: path.resolve(__dirname, "../.env")
});

async function updateProductImages() {
  try {
    await mongoose.connect(process.env.MONGO_URI);

    const products = await Product.find({
      isActive: true,
      productId: { $ne: "velora-ui-test-01" }
    });

    const imageDirectory = path.resolve(
      __dirname,
      "../../frontend/public/images/products"
    );

    const apply = process.argv.includes("--apply");

    let updated = 0;
    let available = 0;
    let missing = 0;

    for (const product of products) {
      const filename = `${product.productId}.jpg`;

      const localFile = path.join(
        imageDirectory,
        filename
      );

      if (!fs.existsSync(localFile)) {
        console.log("MISSING:", filename);
        missing++;
        continue;
      }

      const imagePath = `/images/products/${filename}`;

      available++;

      if (apply) {
        await Product.updateOne(
          { _id: product._id },
          {
            $set: {
              image: imagePath,
              images: [imagePath]
            },
            $inc: { __v: 1 }
          },
          { runValidators: true }
        );

        updated++;
      }

      console.log(
        apply ? "UPDATED:" : "READY:",
        product.productId
      );
    }

    console.log("\nIMAGE UPDATE SUMMARY");
    console.log("-----------------------");
    console.log("Total products:", products.length);
    console.log("Images available:", available);
    console.log("Images missing:", missing);
    console.log("Products updated:", updated);

    if (!apply) {
      console.log("Dry run: No database changes made.");
    }

  } catch (error) {
    console.error("Update failed:", error.message);
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
}

updateProductImages();
