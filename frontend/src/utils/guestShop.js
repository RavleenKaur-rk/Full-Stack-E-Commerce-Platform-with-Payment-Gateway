const CART_KEY = "veloraGuestCart";
const WISHLIST_KEY = "veloraGuestWishlist";

function readStorage(key) {
  try {
    const data = JSON.parse(localStorage.getItem(key));
    return Array.isArray(data) ? data : [];
  } catch {
    return [];
  }
}

function writeStorage(key, data, event) {
  localStorage.setItem(key, JSON.stringify(data));
  window.dispatchEvent(new Event(event));
  return data;
}

export function getGuestCart() {
  return readStorage(CART_KEY);
}

export function getGuestWishlist() {
  return readStorage(WISHLIST_KEY);
}

export function addGuestCart(product, size, quantity = 1) {
  const cart = getGuestCart();

  const stock = product.inventory?.find(
    item => item.size === size
  )?.stock ?? 0;

  const existing = cart.find(
    item => item.id === product.id && item.size === size
  );

  const total = (existing?.quantity || 0) + quantity;

  if (
    !Number.isInteger(quantity) ||
    quantity < 1 ||
    total > 99 ||
    total > stock
  ) {
    throw new Error("Requested quantity is unavailable.");
  }

  if (existing) {
    existing.quantity = total;
  } else {
    if (cart.length >= 100) {
      throw new Error("Shopping bag is full.");
    }

    cart.push({
      id: product.id,
      size,
      quantity
    });
  }

  return writeStorage(CART_KEY, cart, "bagUpdated");
}

export function updateGuestCart(id, size, quantity) {
  if (
    !Number.isInteger(quantity) ||
    quantity < 1 ||
    quantity > 99
  ) {
    throw new Error("Invalid quantity.");
  }

  const cart = getGuestCart();

  const item = cart.find(
    entry => entry.id === id && entry.size === size
  );

  if (!item) {
    throw new Error("Product not found in bag.");
  }

  item.quantity = quantity;

  return writeStorage(CART_KEY, cart, "bagUpdated");
}

export function removeGuestCart(id, size) {
  const cart = getGuestCart().filter(
    item => !(item.id === id && item.size === size)
  );

  return writeStorage(CART_KEY, cart, "bagUpdated");
}

export function toggleGuestWishlist(id) {
  const wishlist = getGuestWishlist();

  if (wishlist.includes(id)) {
    return removeGuestWishlist(id);
  }

  if (wishlist.length >= 500) {
    throw new Error("Wishlist is full.");
  }

  wishlist.push(id);

  return writeStorage(
    WISHLIST_KEY,
    wishlist,
    "wishlistUpdated"
  );
}

export function removeGuestWishlist(id) {
  return writeStorage(
    WISHLIST_KEY,
    getGuestWishlist().filter(item => item !== id),
    "wishlistUpdated"
  );
}

export function clearMergedGuestData(
  originalCart,
  originalWishlist,
  skipped = []
) {
  const cart = getGuestCart().filter(item => {
    const original = originalCart.find(
      entry =>
        entry.id === item.id &&
        entry.size === item.size &&
        entry.quantity === item.quantity
    );

    const failed = skipped.some(
      entry =>
        entry.type === "cart" &&
        entry.productId === item.id &&
        entry.size === item.size
    );

    return !original || failed;
  });

  const wishlist = getGuestWishlist().filter(id =>
    !originalWishlist.includes(id) ||
    skipped.some(
      entry =>
        entry.type === "wishlist" &&
        entry.productId === id
    )
  );

  writeStorage(CART_KEY, cart, "bagUpdated");

  writeStorage(
    WISHLIST_KEY,
    wishlist,
    "wishlistUpdated"
  );
}
