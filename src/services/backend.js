import { decorateSession, decorateOrder } from "./media";

export async function backendRequest(path, options = {}) {
  const response = await fetch("/api" + path, {
    ...options, credentials: "same-origin",
    headers: { "Content-Type": "application/json", ...(options.headers || {}) },
    signal: options.signal || AbortSignal.timeout(8000),
  });
  const type = response.headers.get("content-type") || "";
  if (!type.includes("application/json")) throw new Error("The NexCart backend is not available. Start the local full-stack server.");
  const body = await response.json();
  if (!response.ok) {
    const detail = Array.isArray(body.detail) ? body.detail.map((entry) => entry.msg).join("; ") : body.detail;
    throw new Error(detail || "Request failed. Please try again.");
  }
  return body;
}
export const getSession = () => backendRequest("/auth/me").then(decorateSession);
export const signIn = (data, register = false) => backendRequest(register ? "/auth/register" : "/auth/login", { method:"POST", body: JSON.stringify(data) }).then(decorateSession);
export const signOut = () => backendRequest("/auth/logout", { method:"POST" });
export const syncAccount = (userId, cart, wishlist) => backendRequest("/state", {
  method:"PUT", body:JSON.stringify({user_id:userId, cart:cart.map(({id,quantity})=>({id,quantity})),wishlist:wishlist.map(({id})=>id)})
});
export const createOrder = (cart) => backendRequest("/orders",{method:"POST",body:JSON.stringify({items:cart.map(({id,quantity})=>({id,quantity}))})});
export const getAccountOrders = () => backendRequest("/orders").then(orders=>orders.map(decorateOrder));
