const API_URL = "/api/products";

async function productRequest(endpoint = "", signal) {
    const controller = new AbortController();
  
    const abortRequest = () => controller.abort();
  
    if (signal?.aborted) {
      controller.abort();
    }
  
    signal?.addEventListener("abort", abortRequest, {
      once: true
    });
  
    let timedOut = false;
  
    const timeout = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, 15000);
  
    try {
      const response = await fetch(`${API_URL}${endpoint}`, {
        method: "GET",
        headers: {
          Accept: "application/json"
        },
        signal: controller.signal
      });
  
      const data = await response.json();
  
      if (!response.ok || !data.success) {
        throw new Error(
          data.message || "Unable to fetch products"
        );
      }
  
      return data;
  
    } catch (error) {
      if (timedOut) {
        throw new Error(
          "Request timed out. Please try again."
        );
      }
  
      throw error;
  
    } finally {
      clearTimeout(timeout);
  
      signal?.removeEventListener(
        "abort",
        abortRequest
      );
    }
  }

// Fetch products with optional filters
export async function getProducts(filters = {}, signal) {
  const params = new URLSearchParams();

  Object.entries(filters).forEach(([key, value]) => {
    if (
      value !== undefined &&
      value !== null &&
      value !== "" &&
      value !== "All"
    ) {
      params.set(key, String(value));
    }
  });

  const query = params.toString();

  const data = await productRequest(
    query ? `?${query}` : "",
    signal
  );

  return data.products;
}

// Fetch a single product
export async function getProductById(id, signal) {
  const data = await productRequest(
    `/${encodeURIComponent(id)}`,
    signal
  );

  return data.product;
}

// Fetch available categories
export async function getCategories(signal) {
  const data = await productRequest(
    "/categories",
    signal
  );

  return data.categories;
}

// Get available stock for a particular size
export function getSizeStock(product, size) {
  const item = product?.inventory?.find(
    item => item.size === size
  );

  return item?.stock ?? 0;
}

// Get total available product stock
export function getTotalStock(product) {
  return (product?.inventory || []).reduce(
    (total, item) => total + item.stock,
    0
  );
}

// Fetch paginated catalogue
export async function getPaginatedProducts(
  filters = {},
  signal
) {
  const params = new URLSearchParams();

  Object.entries({
    page: 1,
    limit: 12,
    ...filters
  }).forEach(([key, value]) => {
    if (
      value !== undefined &&
      value !== null &&
      value !== "" &&
      value !== "All"
    ) {
      params.set(key, String(value));
    }
  });

  const data = await productRequest(
    `?${params.toString()}`,
    signal
  );

  if (!data.pagination) {
    throw new Error("Pagination response unavailable");
  }

  return {
    products: data.products,
    pagination: data.pagination
  };
}
