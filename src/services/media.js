
import thumbnails from "./localThumbnails.json";

// These are original DummyJSON photo thumbnails, mirrored for resilient demo rendering.
// Admin-created products with a different URL retain their own image.
export function decorateProduct(product) {
  if (!product) return product;
  const local = thumbnails[String(product.id)];
  if (!local || ![local.source, local.path].includes(product.thumbnail)) return product;
  return {...product, originalThumbnail:local.source, thumbnail:local.path,
    images:[...new Set([local.path,...(product.images || [])])]};
}
export function decorateSession(session) {
  return {...session, cart:(session.cart || []).map(decorateProduct), wishlist:(session.wishlist || []).map(decorateProduct)};
}
export const decorateOrder = order => ({...order,items:(order.items||[]).map(decorateProduct)});
