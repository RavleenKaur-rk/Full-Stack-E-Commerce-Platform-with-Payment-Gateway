import { apiRequest } from "./apiClient";

async function adminRequest(
  endpoint,
  method = "GET",
  body,
  signal
) {
  return apiRequest(
    `/admin/${endpoint}`,
    method,
    body,
    { signal }
  );
}

// Fetch all products

export function getAdminProducts(
  status = "all",
  signal
) {
  return adminRequest(
    `products?status=${encodeURIComponent(status)}`,
    "GET",
    undefined,
    signal
  );
}

// Fetch single product

export function getAdminProduct(id, signal) {
  return adminRequest(
    `products/${encodeURIComponent(id)}`,
    "GET",
    undefined,
    signal
  );
}

// Create product

export function createAdminProduct(product) {
  return adminRequest(
    "products",
    "POST",
    product
  );
}

// Update product

export function updateAdminProduct(id, changes) {
  return adminRequest(
    `products/${encodeURIComponent(id)}`,
    "PATCH",
    changes
  );
}

// Deactivate product

export function deactivateAdminProduct(id) {
  return adminRequest(
    `products/${encodeURIComponent(id)}`,
    "DELETE"
  );
}

// Restore product

export function restoreAdminProduct(id) {
  return adminRequest(
    `products/${encodeURIComponent(id)}/restore`,
    "PATCH"
  );
}

// Fetch inventory overview

export function getAdminInventory(signal) {
  return adminRequest(
    "inventory",
    "GET",
    undefined,
    signal
  );
}

// Update size-wise inventory

export function updateAdminInventory(id, inventory) {
  return adminRequest(
    `products/${encodeURIComponent(id)}/inventory`,
    "PATCH",
    { inventory }
  );
}


// Fetch customer orders

export function getAdminOrders(filters = {}, signal) {
    const params = new URLSearchParams(filters);
  
    return adminRequest(
      `orders?${params.toString()}`,
      "GET",
      undefined,
      signal
    );
  }
  
  // Fetch individual order
  
  export function getAdminOrder(id, signal) {
    return adminRequest(
      `orders/${encodeURIComponent(id)}`,
      "GET",
      undefined,
      signal
    );
  }
  
  // Update order fulfilment status
  
  export function updateAdminOrderStatus(id, status) {
    return adminRequest(
      `orders/${encodeURIComponent(id)}/status`,
      "PATCH",
      { status }
    );
  }


  // Fetch sales analytics

export function getAdminAnalytics(signal) {
    return adminRequest(
      "analytics",
      "GET",
      undefined,
      signal
    );
  }

// Fetch all coupons

export function getAdminCoupons(signal) {
  return adminRequest(
    "coupons",
    "GET",
    undefined,
    signal
  );
}

// Create coupon

export function createAdminCoupon(coupon) {
  return adminRequest(
    "coupons",
    "POST",
    coupon
  );
}

// Update coupon

export function updateAdminCoupon(id, changes) {
  return adminRequest(
    `coupons/${encodeURIComponent(id)}`,
    "PATCH",
    changes
  );
}

// Deactivate coupon

export function deactivateAdminCoupon(id) {
  return adminRequest(
    `coupons/${encodeURIComponent(id)}`,
    "DELETE"
  );
}

// Restore coupon

export function restoreAdminCoupon(id) {
  return adminRequest(
    `coupons/${encodeURIComponent(id)}/restore`,
    "PATCH"
  );
}
