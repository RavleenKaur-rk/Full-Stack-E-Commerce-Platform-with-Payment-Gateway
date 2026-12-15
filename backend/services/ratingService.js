const Review = require("../models/Review");

async function attachProductRatings(products) {
  if (!products.length) return products;

  const productIds = products.map(product => product.id);

  const ratings = await Review.aggregate([
    {
      $match: {
        productId: { $in: productIds },
        isVisible: true,
        isVerifiedPurchase: true
      }
    },
    {
      $group: {
        _id: "$productId",
        averageRating: { $avg: "$rating" },
        totalReviews: { $sum: 1 }
      }
    }
  ]);

  const ratingMap = new Map(
    ratings.map(item => [item._id, item])
  );

  return products.map(product => {
    const rating = ratingMap.get(product.id);

    return {
      ...product,
      averageRating: rating
        ? Number(rating.averageRating.toFixed(1))
        : 0,
      totalReviews: rating?.totalReviews || 0
    };
  });
}

module.exports = {
  attachProductRatings
};
