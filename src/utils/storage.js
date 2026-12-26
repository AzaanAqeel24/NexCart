
export const readStorage = (key, fallback = []) => {
  try {
    const saved = localStorage.getItem(key);
    return saved ? JSON.parse(saved) : fallback;
  } catch {
    return fallback;
  }
};

export const writeStorage = (key, value) => {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (error) {
    console.error(`Unable to save ${key}:`, error);
  }
};

export const STORAGE_KEYS = {
  cart: "shopease-cart",
  wishlist: "shopease-wishlist",
  orders: "shopease-orders",
  recent: "shopease-recent",
};
