import apiClient, { apiRequest } from "./apiClient";
import { getSessionId } from "./auth";

async function checkoutRequest(
  endpoint,
  method = "GET",
  body
) {
  return apiRequest(`/${endpoint}`, method, body);
}

export async function getAddresses() {
  const data = await checkoutRequest("addresses");

  return data.addresses;
}

export async function createAddress(address) {
  return checkoutRequest(
    "addresses",
    "POST",
    address
  );
}

export async function updateAddress(id, address) {
  return checkoutRequest(
    `addresses/${id}`,
    "PATCH",
    address
  );
}

export async function deleteAddress(id) {
  return checkoutRequest(
    `addresses/${id}`,
    "DELETE"
  );
}

export async function getCheckoutSummary(couponCode = "") {
  const query = couponCode
    ? `?couponCode=${encodeURIComponent(couponCode)}`
    : "";

  return checkoutRequest(`orders/checkout${query}`);
}

export async function placeOrder(
  addressId,
  idempotencyKey,
  couponCode = null,
  expectedTotal
) {
  return checkoutRequest("orders", "POST", {
    addressId,
    idempotencyKey,
    couponCode,
    expectedTotal
  });
}
  
  export async function getMyOrders() {
    const data = await checkoutRequest("orders");
  
    return data.orders;
  }
  
  export async function getOrderById(id) {
    const data = await checkoutRequest(`orders/${id}`);
  
    return data.order;
  }
  
  export async function downloadReceipt(id) {
  const expectedSession = getSessionId();

  const response = await apiClient.get(
    `/orders/${encodeURIComponent(id)}/invoice`,
    { responseType: "arraybuffer" }
  );

  if (getSessionId() !== expectedSession) {
    throw new Error("Account session changed");
  }

  const contentType = response.headers["content-type"] || "";

  if (!contentType.includes("application/pdf")) {
    throw new Error("Invalid receipt response");
  }

  const blob = new Blob(
    [response.data],
    { type: "application/pdf" }
  );

  const url = URL.createObjectURL(blob);

  const link = document.createElement("a");

  link.href = url;
  link.download = `VELORA-Receipt-${id}.pdf`;

  document.body.appendChild(link);
  link.click();
  link.remove();

  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function cancelOrder(id, reason) {
    return checkoutRequest(
      `orders/${encodeURIComponent(id)}/cancel`,
      "POST",
      { reason }
    );
  }