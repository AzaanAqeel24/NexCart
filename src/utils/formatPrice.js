
export const PKR_PER_USD = 280;

// Convert DummyJSON USD sample prices into PKR.
// This is a configurable demo conversion rate, not a live exchange rate.
export const formatPrice = (usdPrice) => {
  const pkr =
    Math.round((Number(usdPrice || 0) * PKR_PER_USD) / 10) * 10;

  return new Intl.NumberFormat("en-PK", {
    style: "currency",
    currency: "PKR",
    maximumFractionDigits: 0,
  }).format(pkr);
};

// Calculate discounted price using the API discount.
export const getSalePrice = (product) => {
  const discount = Number(product?.discountPercentage || 0);

  return Number(product?.price || 0) * (1 - discount / 100);
};
