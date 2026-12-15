import { apiRequest } from "./apiClient";

async function request(
  endpoint = "",
  method = "GET",
  body,
  signal
) {
  return apiRequest(
    `/admin/reviews${endpoint}`,
    method,
    body,
    { signal }
  );
}

export function getAdminReviews(status = "all", signal) {
  return request(
    `?status=${encodeURIComponent(status)}`,
    "GET",
    undefined,
    signal
  );
}

export function updateReviewVisibility(reviewId, isVisible) {
  return request(
    `/${encodeURIComponent(reviewId)}/visibility`,
    "PATCH",
    { isVisible }
  );
}
