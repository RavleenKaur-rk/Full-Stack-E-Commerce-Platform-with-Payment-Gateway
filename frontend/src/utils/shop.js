import { getToken, getSessionId } from "./auth";

import {
  getGuestCart,
  getGuestWishlist,
  addGuestCart,
  updateGuestCart,
  removeGuestCart,
  toggleGuestWishlist,
  removeGuestWishlist,
  clearMergedGuestData
} from "./guestShop";

import {
  getProductById,
  getSizeStock
} from "./productApi";
import { apiRequest } from "./apiClient";

async function shopRequest(endpoint, method = "GET", body) {
  return apiRequest(`/shop/${endpoint}`, method, body);
}

// Convert backend cart format to frontend format
function formatCart(items) {
  return items.map(item => ({
    id: item.productId,
    size: item.size,
    quantity: item.quantity
  }));
}

// Get cart
export async function getCart() {
  if (!getToken()) return getGuestCart();

  const data = await shopRequest("cart");

  return formatCart(data.items);
}

// Add product to cart
export async function addToBag(
  product,
  size,
  quantity = 1
) {
  if (!getToken()) {
    return addGuestCart(product, size, quantity);
  }

  const data = await shopRequest(
    "cart/add",
    "POST",
    {
      productId: product.id,
      size,
      quantity
    }
  );

  window.dispatchEvent(new Event("bagUpdated"));

  return formatCart(data.items);
}

// Update quantity
export async function updateCartQuantity(
  id,
  size,
  quantity
) {
  if (!getToken()) {
    const product = await getProductById(id);

    if (getToken()) {
      throw new Error("Account changed. Please retry.");
    }

    if (quantity > getSizeStock(product, size)) {
      throw new Error("Requested quantity is unavailable.");
    }

    return updateGuestCart(id, size, quantity);
  }

  const data = await shopRequest(
    "cart/update",
    "PATCH",
    {
      productId: id,
      size,
      quantity
    }
  );

  window.dispatchEvent(new Event("bagUpdated"));

  return formatCart(data.items);
}

// Remove cart item
export async function removeFromCart(id, size) {
  if (!getToken()) {
    return removeGuestCart(id, size);
  }

  const data = await shopRequest(
    "cart/remove",
    "DELETE",
    {
      productId: id,
      size
    }
  );

  window.dispatchEvent(new Event("bagUpdated"));

  return formatCart(data.items);
}

// Get wishlist
export async function getWishlist() {
  if (!getToken()) return getGuestWishlist();

  const data = await shopRequest("wishlist");

  return data.products;
}

// Toggle wishlist
export async function toggleWishlist(id) {
  if (!getToken()) {
    return toggleGuestWishlist(id);
  }

  const data = await shopRequest(
    "wishlist/toggle",
    "POST",
    {
      productId: id
    }
  );

  window.dispatchEvent(new Event("wishlistUpdated"));

  return data.products;
}

// Remove wishlist item
export async function removeFromWishlist(id) {
  if (!getToken()) {
    return removeGuestWishlist(id);
  }

  const data = await shopRequest(
    "wishlist/remove",
    "DELETE",
    {
      productId: id
    }
  );

  window.dispatchEvent(new Event("wishlistUpdated"));

  return data.products;
}

// Save guest shopping action temporarily
export function savePendingAction(action) {
  sessionStorage.setItem(
    "veloraPendingAction",
    JSON.stringify(action)
  );
}

// Read pending shopping action
export function getPendingAction() {
  try {
    return JSON.parse(
      sessionStorage.getItem("veloraPendingAction")
    );
  } catch {
    return null;
  }
}

// Clear pending shopping action
export function clearPendingAction() {
  sessionStorage.removeItem("veloraPendingAction");
}

// Execute pending action after successful login
export async function completePendingAction() {
  const action = getPendingAction();

  if (!action || !getToken()) {
    return null;
  }

  if (action.type === "cart") {
    await addToBag(
      { id: action.productId },
      action.size,
      action.quantity
    );

    clearPendingAction();

    return "/cart";
  }

  if (action.type === "wishlist") {
    const saved = await getWishlist();

    if (!saved.includes(action.productId)) {
      await toggleWishlist(action.productId);
    }

    clearPendingAction();

    return "/wishlist";
  }

  clearPendingAction();

  return null;
}

let mergePromise = null;

export async function mergeGuestShopping() {
  if (!getToken()) return null;

  if (mergePromise) return mergePromise;

  const sessionId = getSessionId();

  const cart = getGuestCart();
  const wishlist = getGuestWishlist();

  if (!cart.length && !wishlist.length) {
    return null;
  }

  mergePromise = (async () => {
    const data = await shopRequest(
      "merge",
      "POST",
      {
        items: cart.map(item => ({
          productId: item.id,
          size: item.size,
          quantity: item.quantity
        })),
        products: wishlist
      }
    );

    if (getSessionId() !== sessionId) {
      throw new Error("Account session changed.");
    }

    clearMergedGuestData(
      cart,
      wishlist,
      data.skipped || []
    );

    return data;
  })();

  try {
    return await mergePromise;
  } finally {
    mergePromise = null;
  }
}
