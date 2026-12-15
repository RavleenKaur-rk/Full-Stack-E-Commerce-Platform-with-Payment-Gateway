import { apiRequest } from "./apiClient";

async function reviewRequest(
  endpoint,
  method = "GET",
  body,
  authenticated = false,
  signal
) {
  return apiRequest(
    `/reviews${endpoint}`,
    method,
    body,
    {
      requiresAuth: authenticated,
      signal
    }
  );
}

export function getProductReviews(productId, signal) {
  return reviewRequest(
    `/product/${encodeURIComponent(productId)}`,
    "GET",
    undefined,
    false,
    signal
  );
}

export function getReviewEligibility(productId, signal) {
  return reviewRequest(
    `/product/${encodeURIComponent(productId)}/eligibility`,
    "GET",
    undefined,
    true,
    signal
  );
}

export function createReview(productId, review) {
  return reviewRequest(
    `/product/${encodeURIComponent(productId)}`,
    "POST",
    review,
    true
  );
}

export function updateReview(reviewId, review) {
  return reviewRequest(
    `/${encodeURIComponent(reviewId)}`,
    "PATCH",
    review,
    true
  );
}

export function deleteReview(reviewId) {
  return reviewRequest(
    `/${encodeURIComponent(reviewId)}`,
    "DELETE",
    undefined,
    true
  );
}
