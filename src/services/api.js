
const API = "https://dummyjson.com";

// Common response handler
async function request(endpoint) {
  const response = await fetch(`${API}${endpoint}`);

  if (!response.ok) {
    throw new Error(`Request failed (${response.status}). Please try again.`);
  }

  return response.json();
}

// Homepage products
export async function getHomeProducts() {
  const data = await request(
    "/products?limit=12&sortBy=rating&order=desc"
  );

  return data.products || [];
}

// All products
export async function getAllProducts() {
  const data = await request("/products?limit=100");

  return data.products || [];
}

// Product categories
export async function getCategories() {
  return request("/products/category-list");
}

// Individual product
export async function getProductById(id) {
  return request(`/products/${id}`);
}
