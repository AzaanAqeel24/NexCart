
import React, { useEffect, useMemo, useState } from "react";
import {
  BrowserRouter,
  Routes,
  Route,
  NavLink,
  Link,
  useParams,
  useNavigate,
} from "react-router-dom";

import "./App.css";

import {
  getHomeProducts,
  getAllProducts,
  getCategories,
  getProductById,
} from "./services/api";

import {
  formatPrice,
  getSalePrice,
  PKR_PER_USD,
} from "./utils/formatPrice";

import {
  readStorage,
  writeStorage,
} from "./utils/storage";

function App() {
  const [cart, setCart] = useState(() =>
    readStorage("shopease-cart", [])
  );

  const [wishlist, setWishlist] = useState(() =>
    readStorage("shopease-wishlist", [])
  );

  useEffect(() => {
    writeStorage("shopease-cart", cart);
  }, [cart]);

  useEffect(() => {
    writeStorage("shopease-wishlist", wishlist);
  }, [wishlist]);

  useEffect(() => {
    const syncStorage = (event) => {
      if (event.key === "shopease-cart") {
        setCart(readStorage("shopease-cart", []));
      }

      if (event.key === "shopease-wishlist") {
        setWishlist(readStorage("shopease-wishlist", []));
      }
    };

    window.addEventListener("storage", syncStorage);

    return () => window.removeEventListener("storage", syncStorage);
  }, []);

  const addToCart = (product) => {
    setCart((current) => {
      const existing = current.find((item) => item.id === product.id);

      if (existing) {
        return current.map((item) =>
          item.id === product.id
            ? { ...item, quantity: item.quantity + 1 }
            : item
        );
      }

      return [...current, { ...product, quantity: 1 }];
    });
  };

  const updateQuantity = (id, quantity) => {
    if (quantity < 1) {
      setCart((current) =>
        current.filter((item) => item.id !== id)
      );
      return;
    }

    setCart((current) =>
      current.map((item) =>
        item.id === id ? { ...item, quantity } : item
      )
    );
  };

  const removeFromCart = (id) => {
    setCart((current) =>
      current.filter((item) => item.id !== id)
    );
  };

  const toggleWishlist = (product) => {
    setWishlist((current) =>
      current.some((item) => item.id === product.id)
        ? current.filter((item) => item.id !== product.id)
        : [...current, product]
    );
  };

  const clearCart = () => setCart([]);

  return (
    <BrowserRouter>
      <div className="app-shell">
        <Header
          cartCount={cart.reduce(
            (sum, item) => sum + item.quantity,
            0
          )}
        />

        <main className="main-content">
          <Routes>
            <Route
              path="/"
              element={
                <HomePage
                  addToCart={addToCart}
                  wishlist={wishlist}
                  toggleWishlist={toggleWishlist}
                />
              }
            />

            <Route
              path="/products"
              element={
                <ProductsPage
                  addToCart={addToCart}
                  wishlist={wishlist}
                  toggleWishlist={toggleWishlist}
                />
              }
            />

            <Route
              path="/product/:id"
              element={
                <ProductDetailsPage
                  addToCart={addToCart}
                  wishlist={wishlist}
                  toggleWishlist={toggleWishlist}
                />
              }
            />

            <Route
              path="/cart"
              element={
                <CartPage
                  cart={cart}
                  updateQuantity={updateQuantity}
                  removeFromCart={removeFromCart}
                />
              }
            />

            <Route
              path="/wishlist"
              element={
                <WishlistPage
                  wishlist={wishlist}
                  addToCart={addToCart}
                  toggleWishlist={toggleWishlist}
                />
              }
            />

            <Route
              path="/checkout"
              element={
                <CheckoutPage
                  cart={cart}
                  clearCart={clearCart}
                />
              }
            />

            <Route path="*" element={<NotFoundPage />} />
          </Routes>
        </main>

        <Footer />
      </div>
    </BrowserRouter>
  );
}

function Header({ cartCount }) {
  const [announcementVisible, setAnnouncementVisible] =
    useState(true);

  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <>
      {announcementVisible && (
        <div className="announcement">
          <span>Discover great finds at ShopEase</span>

          <button
            className="announcement-close"
            onClick={() => setAnnouncementVisible(false)}
            aria-label="Dismiss announcement"
          >
            ×
          </button>
        </div>
      )}

      <header className="site-header">
        <div className="header-inner">
          <Link to="/" className="brand" aria-label="ShopEase home">
            <span className="brand-mark">S</span>
            <span>ShopEase</span>
          </Link>

          <button
            className="mobile-menu-button"
            onClick={() => setMenuOpen((open) => !open)}
            aria-label="Toggle navigation"
            aria-expanded={menuOpen}
          >
            ☰
          </button>

          <nav className={`main-nav ${menuOpen ? "nav-open" : ""}`}>
            <NavLink
              to="/"
              end
              onClick={() => setMenuOpen(false)}
            >
              Home
            </NavLink>

            <NavLink
              to="/products"
              onClick={() => setMenuOpen(false)}
            >
              Products
            </NavLink>

            <NavLink
              to="/wishlist"
              onClick={() => setMenuOpen(false)}
            >
              Wishlist
            </NavLink>
          </nav>

          <Link to="/cart" className="header-cart">
            <span aria-hidden="true">🛒</span>
            <span>Cart</span>
            <span className="cart-badge">{cartCount}</span>
          </Link>
        </div>
      </header>
    </>
  );
}

function HomePage({ addToCart, wishlist, toggleWishlist }) {
  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;

    const loadHomeData = async () => {
      try {
        setLoading(true);
        setError("");

        const [homeProducts, categoriesData] = await Promise.all([
          getHomeProducts(),
          getCategories(),
        ]);

        if (active) {
          setProducts(homeProducts);
          setCategories(categoriesData || []);
        }
      } catch (err) {
        if (active) {
          setError(err.message || "Something went wrong.");
        }
      } finally {
        if (active) setLoading(false);
      }
    };

    loadHomeData();

    return () => {
      active = false;
    };
  }, []);

  return (
    <>
      <section className="hero-section">
        <div className="hero-copy">
          <span className="eyebrow">WELCOME TO SHOPEASE</span>

          <h1>Find your next favourite thing.</h1>

          <p>
            Explore a wide range of products, discover great deals,
            and enjoy a simple shopping experience.
          </p>

          <Link to="/products" className="primary-button">
            Explore Products <span>→</span>
          </Link>

          <div className="hero-note">
            <span>✓</span> Demo store with sample product data
          </div>
        </div>

        <div className="hero-art">
          <div className="hero-circle">
            <span className="hero-bag">🛍️</span>
            <span className="floating-tag tag-one">Great finds</span>
            <span className="floating-tag tag-two">Shop smarter</span>
          </div>
        </div>
      </section>

      <section className="trust-strip">
        <div>
          <span className="trust-icon">🚚</span>
          <div>
            <strong>Delivery information</strong>
            <small>Demo estimates at checkout</small>
          </div>
        </div>

        <div>
          <span className="trust-icon">🔒</span>
          <div>
            <strong>Safe demo checkout</strong>
            <small>No real payment is collected</small>
          </div>
        </div>

        <div>
          <span className="trust-icon">✨</span>
          <div>
            <strong>Explore products</strong>
            <small>Sample catalogue from DummyJSON</small>
          </div>
        </div>
      </section>

      <section className="section-block">
        <div className="section-heading">
          <div>
            <span className="eyebrow">BROWSE BY INTEREST</span>
            <h2>Shop by category</h2>
          </div>

          <Link to="/products" className="text-link">
            View all products →
          </Link>
        </div>

        {categories.length > 0 && (
          <div className="category-grid">
            {categories.slice(0, 8).map((category) => (
              <Link
                to={`/products?category=${encodeURIComponent(category)}`}
                className="category-tile"
                key={category}
              >
                <span className="category-symbol">
                  {categoryIcon(category)}
                </span>

                <span>
                  {titleCase(category.replaceAll("-", " "))}
                </span>

                <span className="category-arrow">↗</span>
              </Link>
            ))}
          </div>
        )}
      </section>

      <section className="section-block">
        <div className="section-heading">
          <div>
            <span className="eyebrow">HANDPICKED FOR YOU</span>
            <h2>Popular products</h2>
          </div>

          <Link to="/products" className="text-link">
            Browse catalogue →
          </Link>
        </div>

        {loading ? (
          <LoadingGrid />
        ) : error ? (
          <ErrorMessage message={error} />
        ) : (
          <ProductGrid
            products={products.slice(0, 8)}
            addToCart={addToCart}
            wishlist={wishlist}
            toggleWishlist={toggleWishlist}
          />
        )}
      </section>
    </>
  );
}

function ProductsPage({ addToCart, wishlist, toggleWishlist }) {
  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("");
  const [sort, setSort] = useState("default");
  const [minPrice, setMinPrice] = useState("");
  const [maxPrice, setMaxPrice] = useState("");
  const [minRating, setMinRating] = useState("0");

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const initialCategory = params.get("category") || "";

    setCategory(initialCategory);
  }, []);

  useEffect(() => {
    let active = true;

    const loadProducts = async () => {
      try {
        setLoading(true);
        setError("");

        const [allProducts, categoriesData] = await Promise.all([
          getAllProducts(),
          getCategories(),
        ]);

        if (active) {
          setProducts(allProducts);
          setCategories(categoriesData || []);
        }
      } catch (err) {
        if (active) {
          setError(err.message || "Unable to load products.");
        }
      } finally {
        if (active) setLoading(false);
      }
    };

    loadProducts();

    return () => {
      active = false;
    };
  }, []);

  const filteredProducts = useMemo(() => {
    let result = [...products];

    if (search.trim()) {
      const query = search.toLowerCase();

      result = result.filter(
        (product) =>
          product.title.toLowerCase().includes(query) ||
          product.description.toLowerCase().includes(query) ||
          product.category.toLowerCase().includes(query) ||
          (product.brand || "").toLowerCase().includes(query)
      );
    }

    if (category) {
      result = result.filter(
        (product) => product.category === category
      );
    }

    if (minPrice !== "") {
      result = result.filter(
        (product) =>
          getSalePrice(product) * PKR_PER_USD >= Number(minPrice)
      );
    }

    if (maxPrice !== "") {
      result = result.filter(
        (product) =>
          getSalePrice(product) * PKR_PER_USD <= Number(maxPrice)
      );
    }

    result = result.filter(
      (product) =>
        Number(product.rating || 0) >= Number(minRating)
    );

    if (sort === "price-low") {
      result.sort(
        (a, b) => getSalePrice(a) - getSalePrice(b)
      );
    } else if (sort === "price-high") {
      result.sort(
        (a, b) => getSalePrice(b) - getSalePrice(a)
      );
    } else if (sort === "rating") {
      result.sort((a, b) => b.rating - a.rating);
    } else if (sort === "discount") {
      result.sort(
        (a, b) =>
          Number(b.discountPercentage || 0) -
          Number(a.discountPercentage || 0)
      );
    }

    return result;
  }, [
    products,
    search,
    category,
    sort,
    minPrice,
    maxPrice,
    minRating,
  ]);

  const resetFilters = () => {
    setSearch("");
    setCategory("");
    setSort("default");
    setMinPrice("");
    setMaxPrice("");
    setMinRating("0");
  };

  return (
    <section className="catalog-page">
      <div className="page-heading">
        <span className="eyebrow">THE SHOPEASE COLLECTION</span>
        <h1>Explore all products</h1>
        <p>Search, filter, and discover something you'll love.</p>
      </div>

      <div className="catalog-layout">
        <aside className="filter-panel">
          <div className="filter-title">
            <h3>Filters</h3>

            <button
              className="clear-filters"
              onClick={resetFilters}
            >
              Reset
            </button>
          </div>

          <label className="field-label" htmlFor="category-filter">
            Category
          </label>

          <select
            id="category-filter"
            value={category}
            onChange={(event) => setCategory(event.target.value)}
          >
            <option value="">All categories</option>

            {categories.map((item) => (
              <option value={item} key={item}>
                {titleCase(item.replaceAll("-", " "))}
              </option>
            ))}
          </select>

          <label className="field-label">Price range (PKR)</label>

          <div className="price-inputs">
            <input
              type="number"
              min="0"
              placeholder="Min"
              value={minPrice}
              onChange={(event) => setMinPrice(event.target.value)}
            />

            <input
              type="number"
              min="0"
              placeholder="Max"
              value={maxPrice}
              onChange={(event) => setMaxPrice(event.target.value)}
            />
          </div>

          <label className="field-label" htmlFor="rating-filter">
            Minimum rating
          </label>

          <select
            id="rating-filter"
            value={minRating}
            onChange={(event) => setMinRating(event.target.value)}
          >
            <option value="0">Any rating</option>
            <option value="3">3 stars & above</option>
            <option value="4">4 stars & above</option>
            <option value="4.5">4.5 stars & above</option>
          </select>
        </aside>

        <div className="catalog-main">
          <div className="catalog-toolbar">
            <div className="search-box">
              <span>⌕</span>

              <input
                type="search"
                placeholder="Search products, brands..."
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                aria-label="Search products"
              />

              {search && (
                <button
                  onClick={() => setSearch("")}
                  aria-label="Clear search"
                >
                  ×
                </button>
              )}
            </div>

            <select
              className="sort-select"
              value={sort}
              onChange={(event) => setSort(event.target.value)}
              aria-label="Sort products"
            >
              <option value="default">Sort: Recommended</option>
              <option value="price-low">Price: Low to high</option>
              <option value="price-high">Price: High to low</option>
              <option value="rating">Top rated</option>
              <option value="discount">Biggest discount</option>
            </select>
          </div>

          <div className="result-count">
            {loading
              ? "Loading products..."
              : `${filteredProducts.length} products found`}
          </div>

          {loading ? (
            <LoadingGrid />
          ) : error ? (
            <ErrorMessage message={error} />
          ) : filteredProducts.length ? (
            <ProductGrid
              products={filteredProducts}
              addToCart={addToCart}
              wishlist={wishlist}
              toggleWishlist={toggleWishlist}
            />
          ) : (
            <div className="empty-state">
              <span>🔎</span>
              <h3>No products found</h3>
              <p>Try changing your search or filters.</p>

              <button
                className="primary-button"
                onClick={resetFilters}
              >
                Clear filters
              </button>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

function ProductGrid({
  products,
  addToCart,
  wishlist,
  toggleWishlist,
}) {
  return (
    <div className="product-grid">
      {products.map((product) => (
        <ProductCard
          key={product.id}
          product={product}
          addToCart={addToCart}
          isWishlisted={wishlist.some(
            (item) => item.id === product.id
          )}
          toggleWishlist={toggleWishlist}
        />
      ))}
    </div>
  );
}

function ProductCard({
  product,
  addToCart,
  isWishlisted,
  toggleWishlist,
}) {
  const discount = Number(product.discountPercentage || 0);
  const salePrice = getSalePrice(product);

  return (
    <article className="product-card">
      <div className="product-image-wrap">
        <Link
          to={`/product/${product.id}`}
          className="product-image-link"
        >
          <img
            src={product.thumbnail || product.images?.[0]}
            alt={product.title}
            loading="lazy"
          />
        </Link>

        {discount > 0 && (
          <span className="discount-badge">
            {Math.round(discount)}% OFF
          </span>
        )}

        <button
          className={`wishlist-button ${
            isWishlisted ? "wishlisted" : ""
          }`}
          onClick={() => toggleWishlist(product)}
          aria-label={
            isWishlisted
              ? "Remove from wishlist"
              : "Add to wishlist"
          }
          title={
            isWishlisted
              ? "Remove from wishlist"
              : "Add to wishlist"
          }
        >
          {isWishlisted ? "♥" : "♡"}
        </button>
      </div>

      <div className="product-card-body">
        <span className="product-category">
          {titleCase(product.category.replaceAll("-", " "))}
        </span>

        <Link
          to={`/product/${product.id}`}
          className="product-title"
        >
          {product.title}
        </Link>

        <div className="product-rating">
          <span>★</span> {Number(product.rating || 0).toFixed(1)}
          <small>
            ({product.reviews?.length || 0} sample reviews)
          </small>
        </div>

        <div className="product-pricing">
          <strong>{formatPrice(salePrice)}</strong>

          {discount > 0 && (
            <del>{formatPrice(product.price)}</del>
          )}
        </div>

        <div className="product-stock">
          {product.stock > 0 ? (
            <span className="stock-available">
              ● In stock: {product.stock}
            </span>
          ) : (
            <span className="stock-unavailable">
              Out of stock
            </span>
          )}
        </div>

        <button
          className="add-cart-button"
          onClick={() => addToCart(product)}
          disabled={product.stock <= 0}
        >
          {product.stock > 0 ? "Add to cart" : "Unavailable"}
        </button>
      </div>
    </article>
  );
}

function ProductDetailsPage({
  addToCart,
  wishlist,
  toggleWishlist,
}) {
  const { id } = useParams();
  const navigate = useNavigate();

  const [product, setProduct] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selectedImage, setSelectedImage] = useState(0);
  const [zoomOpen, setZoomOpen] = useState(false);

  useEffect(() => {
    let active = true;

    const loadProduct = async () => {
      try {
        setLoading(true);
        setError("");

        const data = await getProductById(id);

        if (active) setProduct(data);
      } catch (err) {
        if (active) {
          setError(err.message || "Unable to load this product.");
        }
      } finally {
        if (active) setLoading(false);
      }
    };

    loadProduct();
    setSelectedImage(0);

    return () => {
      active = false;
    };
  }, [id]);

  useEffect(() => {
    if (!product) return;

    const recent = readStorage("shopease-recent", []);

    const updated = [
      product,
      ...recent.filter((item) => item.id !== product.id),
    ].slice(0, 8);

    writeStorage("shopease-recent", updated);
  }, [product]);

  if (loading) return <LoadingPage />;

  if (error || !product) {
    return (
      <ErrorMessage message={error || "Product not found."} />
    );
  }

  const images = product.images?.length
    ? product.images
    : [product.thumbnail];

  const discount = Number(product.discountPercentage || 0);

  const isWishlisted = wishlist.some(
    (item) => item.id === product.id
  );

  const moveImage = (direction) => {
    setSelectedImage((current) =>
      (current + direction + images.length) % images.length
    );
  };

  return (
    <section className="product-detail-page">
      <button
        className="back-link"
        onClick={() => navigate(-1)}
      >
        ← Back
      </button>

      <div className="detail-layout">
        <div className="detail-gallery">
          <button
            className="main-product-image"
            onClick={() => setZoomOpen(true)}
            aria-label="Zoom product image"
          >
            <img
              src={images[selectedImage]}
              alt={product.title}
            />

            <span className="zoom-hint">Click to zoom</span>
          </button>

          <div className="thumbnail-row">
            {images.map((image, index) => (
              <button
                key={`${image}-${index}`}
                className={`thumbnail ${
                  selectedImage === index ? "active" : ""
                }`}
                onClick={() => setSelectedImage(index)}
                aria-label={`Show product image ${index + 1}`}
              >
                <img src={image} alt="" />
              </button>
            ))}
          </div>
        </div>

        <div className="detail-info">
          <span className="product-category">
            {titleCase(product.category.replaceAll("-", " "))}
          </span>

          <h1>{product.title}</h1>

          <div className="detail-rating">
            <span>★</span> {Number(product.rating || 0).toFixed(1)}

            <span className="muted-text">
              {product.reviews?.length || 0} sample reviews
            </span>
          </div>

          <div className="detail-price">
            <strong>
              {formatPrice(getSalePrice(product))}
            </strong>

            {discount > 0 && (
              <>
                <del>{formatPrice(product.price)}</del>

                <span className="discount-badge">
                  {Math.round(discount)}% OFF
                </span>
              </>
            )}
          </div>

          <p className="detail-description">
            {product.description}
          </p>

          <div className="detail-stock">
            <strong>Availability:</strong>{" "}
            {product.stock > 0
              ? `${product.availabilityStatus || "In stock"} (${product.stock} units in sample data)`
              : "Out of stock"}
          </div>

          <div className="detail-meta">
            {product.brand && (
              <p>
                <strong>Brand:</strong> {product.brand}
              </p>
            )}

            {product.sku && (
              <p>
                <strong>SKU:</strong> {product.sku}
              </p>
            )}

            {product.warrantyInformation && (
              <p>
                <strong>Warranty:</strong>{" "}
                {product.warrantyInformation}
              </p>
            )}

            {product.shippingInformation && (
              <p>
                <strong>Shipping:</strong>{" "}
                {product.shippingInformation}
              </p>
            )}
          </div>

          <div className="detail-actions">
            <button
              className="primary-button"
              onClick={() => addToCart(product)}
              disabled={product.stock <= 0}
            >
              Add to cart
            </button>

            <button
              className={`secondary-button ${
                isWishlisted ? "wishlisted" : ""
              }`}
              onClick={() => toggleWishlist(product)}
            >
              {isWishlisted ? "♥ Saved" : "♡ Add to wishlist"}
            </button>
          </div>

          <p className="sample-disclaimer">
            Product information, stock, ratings and discounts are
            sample data provided by DummyJSON. They are not
            verified retailer offers.
          </p>
        </div>
      </div>

      {product.reviews?.length > 0 && (
        <section className="reviews-section">
          <div className="section-heading">
            <div>
              <span className="eyebrow">CUSTOMER FEEDBACK</span>
              <h2>Sample reviews</h2>
            </div>
          </div>

          <div className="reviews-grid">
            {product.reviews.map((review, index) => (
              <article
                className="review-card"
                key={`${review.reviewerEmail}-${index}`}
              >
                <div className="review-stars">
                  {"★".repeat(
                    Math.max(0, Math.round(review.rating || 0))
                  )}
                </div>

                <p>{review.comment}</p>

                <strong>
                  {review.reviewerName || "Sample reviewer"}
                </strong>

                <small>
                  Demo review — not independently verified
                </small>
              </article>
            ))}
          </div>
        </section>
      )}

      {zoomOpen && (
        <div
          className="image-modal"
          role="dialog"
          aria-modal="true"
          aria-label="Product image preview"
          onClick={() => setZoomOpen(false)}
        >
          <button
            className="modal-close"
            onClick={() => setZoomOpen(false)}
            aria-label="Close image preview"
          >
            ×
          </button>

          <button
            className="gallery-arrow gallery-prev"
            onClick={(event) => {
              event.stopPropagation();
              moveImage(-1);
            }}
            aria-label="Previous image"
          >
            ‹
          </button>

          <img
            src={images[selectedImage]}
            alt={product.title}
            onClick={(event) => event.stopPropagation()}
          />

          <button
            className="gallery-arrow gallery-next"
            onClick={(event) => {
              event.stopPropagation();
              moveImage(1);
            }}
            aria-label="Next image"
          >
            ›
          </button>
        </div>
      )}
    </section>
  );
}

function CartPage({ cart, updateQuantity, removeFromCart }) {
  const subtotal = cart.reduce(
    (sum, item) =>
      sum + getSalePrice(item) * item.quantity,
    0
  );

  const shipping = subtotal === 0 || subtotal >= 10000 ? 0 : 350;
  const total = subtotal + shipping;
  const freeShippingGoal = 10000;

  const progress = Math.min(
    (subtotal / freeShippingGoal) * 100,
    100
  );

  if (!cart.length) {
    return (
      <div className="empty-state page-empty">
        <span>🛒</span>
        <h2>Your cart is empty</h2>
        <p>Looks like you haven't added anything yet.</p>

        <Link to="/products" className="primary-button">
          Start shopping
        </Link>
      </div>
    );
  }

  return (
    <section className="cart-page">
      <div className="page-heading">
        <span className="eyebrow">YOUR SHOPPING BAG</span>
        <h1>Shopping cart</h1>

        <p>
          {cart.reduce((sum, item) => sum + item.quantity, 0)} items
          in your cart
        </p>
      </div>

      <div className="cart-layout">
        <div className="cart-items">
          {cart.map((item) => (
            <article className="cart-item" key={item.id}>
              <Link
                to={`/product/${item.id}`}
                className="cart-item-image"
              >
                <img
                  src={item.thumbnail || item.images?.[0]}
                  alt={item.title}
                />
              </Link>

              <div className="cart-item-info">
                <span className="product-category">
                  {titleCase(item.category.replaceAll("-", " "))}
                </span>

                <Link
                  to={`/product/${item.id}`}
                  className="cart-item-title"
                >
                  {item.title}
                </Link>

                <strong>
                  {formatPrice(getSalePrice(item))}
                </strong>

                <div className="quantity-control">
                  <button
                    onClick={() =>
                      updateQuantity(item.id, item.quantity - 1)
                    }
                    aria-label="Decrease quantity"
                  >
                    −
                  </button>

                  <span>{item.quantity}</span>

                  <button
                    onClick={() =>
                      updateQuantity(item.id, item.quantity + 1)
                    }
                    aria-label="Increase quantity"
                  >
                    +
                  </button>
                </div>
              </div>

              <div className="cart-item-end">
                <strong>
                  {formatPrice(
                    getSalePrice(item) * item.quantity
                  )}
                </strong>

                <button
                  className="remove-button"
                  onClick={() => removeFromCart(item.id)}
                >
                  Remove
                </button>
              </div>
            </article>
          ))}
        </div>

        <aside className="order-summary">
          <h2>Order summary</h2>

          <div className="shipping-progress">
            <p>
              {subtotal >= freeShippingGoal
                ? "You've unlocked free demo shipping!"
                : `Add ${formatPrice(
                    freeShippingGoal - subtotal
                  )} more for free demo shipping.`}
            </p>

            <div className="progress-track">
              <span style={{ width: `${progress}%` }} />
            </div>
          </div>

          <div className="summary-line">
            <span>Subtotal</span>
            <strong>{formatPrice(subtotal)}</strong>
          </div>

          <div className="summary-line">
            <span>Estimated shipping</span>
            <strong>
              {shipping === 0 ? "Free" : formatPrice(shipping)}
            </strong>
          </div>

          <div className="summary-line total-line">
            <span>Total</span>
            <strong>{formatPrice(total)}</strong>
          </div>

          <Link
            to="/checkout"
            className="primary-button checkout-button"
          >
            Continue to checkout
          </Link>

          <Link to="/products" className="continue-shopping">
            ← Continue shopping
          </Link>

          <p className="sample-disclaimer">
            Shipping thresholds and fees are illustrative demo values.
          </p>
        </aside>
      </div>
    </section>
  );
}

function WishlistPage({ wishlist, addToCart, toggleWishlist }) {
  return (
    <section className="section-block standalone-page">
      <div className="page-heading">
        <span className="eyebrow">YOUR SAVED ITEMS</span>
        <h1>My wishlist</h1>
        <p>Keep the products you like in one place.</p>
      </div>

      {wishlist.length ? (
        <ProductGrid
          products={wishlist}
          addToCart={addToCart}
          wishlist={wishlist}
          toggleWishlist={toggleWishlist}
        />
      ) : (
        <div className="empty-state">
          <span>♡</span>
          <h2>Your wishlist is empty</h2>
          <p>Tap the heart on a product to save it here.</p>

          <Link to="/products" className="primary-button">
            Explore products
          </Link>
        </div>
      )}
    </section>
  );
}

function CheckoutPage({ cart, clearCart }) {
  const [form, setForm] = useState({
    name: "",
    email: "",
    phone: "",
    address: "",
    city: "Karachi",
    postalCode: "",
  });

  const [payment, setPayment] = useState("cod");
  const [order, setOrder] = useState(null);
  const [error, setError] = useState("");

  const subtotal = cart.reduce(
    (sum, item) =>
      sum + getSalePrice(item) * item.quantity,
    0
  );

  const shipping = subtotal === 0 || subtotal >= 10000 ? 0 : 350;
  const total = subtotal + shipping;

  const handleChange = (event) => {
    setForm((current) => ({
      ...current,
      [event.target.name]: event.target.value,
    }));
  };

  const placeOrder = (event) => {
    event.preventDefault();
    setError("");

    if (!cart.length) {
      setError("Your cart is empty.");
      return;
    }

    const orderData = {
      id: `SE-${Date.now().toString().slice(-8)}`,
      createdAt: new Date().toISOString(),
      customer: form,
      payment,
      items: cart,
      subtotal,
      shipping,
      total,
      status: "Demo order placed",
    };

    const previousOrders = readStorage("shopease-orders", []);

    writeStorage("shopease-orders", [
      orderData,
      ...previousOrders,
    ]);

    setOrder(orderData);
    clearCart();
  };

  if (order) {
    return (
      <section className="confirmation-page">
        <div className="confirmation-icon">✓</div>

        <span className="eyebrow">ORDER CONFIRMED</span>

        <h1>Thank you for your order!</h1>

        <p>
          Your demo order has been saved in this browser.
        </p>

        <div className="confirmation-number">
          <span>Demo order number</span>
          <strong>{order.id}</strong>
        </div>

        <p className="sample-disclaimer">
          This is a demonstration only. No real order has been
          sent to a seller and no payment has been collected.
        </p>

        <Link to="/products" className="primary-button">
          Continue shopping
        </Link>
      </section>
    );
  }

  if (!cart.length) {
    return (
      <div className="empty-state page-empty">
        <span>🛒</span>
        <h2>Your cart is empty</h2>
        <p>Add products before proceeding to checkout.</p>

        <Link to="/products" className="primary-button">
          Browse products
        </Link>
      </div>
    );
  }

  return (
    <section className="checkout-page">
      <div className="page-heading">
        <span className="eyebrow">ALMOST THERE</span>
        <h1>Guest checkout</h1>
        <p>Enter your delivery details to place a demo order.</p>
      </div>

      <div className="checkout-layout">
        <form className="checkout-form" onSubmit={placeOrder}>
          <h2>Delivery details</h2>

          <div className="form-grid">
            <label>
              Full name
              <input
                name="name"
                value={form.name}
                onChange={handleChange}
                required
                minLength="2"
                autoComplete="name"
              />
            </label>

            <label>
              Email address
              <input
                name="email"
                type="email"
                value={form.email}
                onChange={handleChange}
                required
                autoComplete="email"
              />
            </label>

            <label>
              Phone number
              <input
                name="phone"
                type="tel"
                value={form.phone}
                onChange={handleChange}
                required
                pattern="[0-9+\-\s]{10,16}"
                placeholder="03XX XXXXXXX"
                autoComplete="tel"
              />
            </label>

            <label>
              City
              <input
                name="city"
                value={form.city}
                onChange={handleChange}
                required
                autoComplete="address-level2"
              />
            </label>

            <label className="full-field">
              Complete delivery address
              <textarea
                name="address"
                value={form.address}
                onChange={handleChange}
                required
                minLength="8"
                rows="3"
                autoComplete="street-address"
              />
            </label>

            <label>
              Postal code
              <input
                name="postalCode"
                value={form.postalCode}
                onChange={handleChange}
                required
                inputMode="numeric"
                autoComplete="postal-code"
              />
            </label>
          </div>

          <h2 className="payment-heading">Payment method</h2>

          <label className="payment-option">
            <input
              type="radio"
              name="payment"
              value="cod"
              checked={payment === "cod"}
              onChange={(event) => setPayment(event.target.value)}
            />

            <span>
              <strong>Cash on Delivery</strong>
              <small>
                Demo selection — no actual payment is processed.
              </small>
            </span>
          </label>

          {error && <p className="form-error">{error}</p>}

          <button
            type="submit"
            className="primary-button checkout-button"
          >
            Place demo order
          </button>
        </form>

        <aside className="order-summary">
          <h2>Your order</h2>

          {cart.map((item) => (
            <div className="checkout-item" key={item.id}>
              <img
                src={item.thumbnail || item.images?.[0]}
                alt=""
              />

              <div>
                <strong>{item.title}</strong>
                <small>Qty: {item.quantity}</small>
              </div>

              <strong>
                {formatPrice(
                  getSalePrice(item) * item.quantity
                )}
              </strong>
            </div>
          ))}

          <div className="summary-line">
            <span>Subtotal</span>
            <strong>{formatPrice(subtotal)}</strong>
          </div>

          <div className="summary-line">
            <span>Shipping</span>
            <strong>
              {shipping ? formatPrice(shipping) : "Free"}
            </strong>
          </div>

          <div className="summary-line total-line">
            <span>Total</span>
            <strong>{formatPrice(total)}</strong>
          </div>
        </aside>
      </div>
    </section>
  );
}

function Footer() {
  return (
    <footer className="site-footer">
      <div className="footer-main">
        <div className="footer-brand">
          <Link to="/" className="brand footer-logo">
            <span className="brand-mark">S</span>
            <span>ShopEase</span>
          </Link>

          <p>
            A simple shopping experience built as a student project.
          </p>
        </div>

        <div className="footer-column">
          <strong>Explore</strong>
          <Link to="/">Home</Link>
          <Link to="/products">All products</Link>
          <Link to="/wishlist">Wishlist</Link>
          <Link to="/cart">Shopping cart</Link>
        </div>

        <div className="footer-column">
          <strong>Information</strong>
          <span>Demo product catalogue</span>
          <span>Sample PKR pricing</span>
          <span>Demo checkout only</span>
        </div>
      </div>

      <div className="footer-bottom">
        <span>
          © {new Date().getFullYear()} ShopEase. Student project demo.
        </span>

        <span>
          Prices shown in PKR are illustrative conversions.
        </span>
      </div>
    </footer>
  );
}

function LoadingGrid() {
  return (
    <div className="product-grid">
      {Array.from({ length: 8 }).map((_, index) => (
        <div className="skeleton-card" key={index}>
          <div className="skeleton-image" />
          <div className="skeleton-line" />
          <div className="skeleton-line short" />
          <div className="skeleton-button" />
        </div>
      ))}
    </div>
  );
}

function LoadingPage() {
  return (
    <div className="loading-page">
      <div className="loader" />
      <p>Loading product details...</p>
    </div>
  );
}

function ErrorMessage({ message }) {
  return (
    <div className="error-state">
      <span>!</span>
      <h3>Something went wrong</h3>
      <p>{message}</p>

      <button
        className="secondary-button"
        onClick={() => window.location.reload()}
      >
        Try again
      </button>
    </div>
  );
}

function NotFoundPage() {
  return (
    <div className="empty-state page-empty">
      <span>404</span>
      <h2>Page not found</h2>
      <p>The page you're looking for doesn't exist.</p>

      <Link to="/" className="primary-button">
        Go home
      </Link>
    </div>
  );
}

function categoryIcon(category) {
  const icons = {
    beauty: "✨",
    fragrances: "🌸",
    furniture: "🪑",
    groceries: "🛒",
    "home-decoration": "🏠",
    "kitchen-accessories": "🍳",
    laptops: "💻",
    "mens-shirts": "👕",
    "mens-shoes": "👟",
    "mens-watches": "⌚",
    "mobile-accessories": "📱",
    motorcycle: "🏍️",
    "skin-care": "🧴",
    smartphones: "📱",
    "sports-accessories": "⚽",
    sunglasses: "🕶️",
    tablets: "📲",
    tops: "👚",
    vehicle: "🚗",
    "womens-bags": "👜",
    "womens-dresses": "👗",
    "womens-jewellery": "💍",
    "womens-shoes": "👠",
    "womens-watches": "⌚",
  };

  return icons[category] || "🛍️";
}

function titleCase(value) {
  return value
    .split(" ")
    .filter(Boolean)
    .map(
      (word) =>
        word.charAt(0).toUpperCase() + word.slice(1)
    )
    .join(" ");
}

export default App;
