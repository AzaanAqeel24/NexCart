
import React, {
  createContext,
  useContext,
  useEffect,
  useState
} from "react";

import {
  BrowserRouter,
  Routes,
  Route,
  Link,
  useParams,
  useNavigate
} from "react-router-dom";

import "./App.css";

const CartContext = createContext();

const useCart = () => useContext(CartContext);

const categoriesList = [
  { name: "All Products", icon: "🛍️" },
  { name: "electronics", icon: "💻" },
  { name: "jewelery", icon: "💎" },
  { name: "men's clothing", icon: "👔" },
  { name: "women's clothing", icon: "👗" }
];

function CartProvider({ children }) {
  const [cart, setCart] = useState([]);

  const addToCart = (product) => {
    setCart((oldCart) => {
      const existing = oldCart.find((item) => item.id === product.id);

      if (existing) {
        return oldCart.map((item) =>
          item.id === product.id
            ? { ...item, quantity: item.quantity + 1 }
            : item
        );
      }

      return [...oldCart, { ...product, quantity: 1 }];
    });
  };

  const removeFromCart = (id) => {
    setCart((oldCart) => oldCart.filter((item) => item.id !== id));
  };

  const totalItems = cart.reduce(
    (total, item) => total + item.quantity, 0
  );

  return (
    <CartContext.Provider value={{
      cart, addToCart, removeFromCart, totalItems
    }}>
      {children}
    </CartContext.Provider>
  );
}

// Marketplace navigation
function Navbar() {
  const { totalItems } = useCart();

  return (
    <>
      <div className="top-strip">
        <span>Welcome to ShopEase Marketplace!</span>
        <span>Free delivery on selected orders 🚚</span>
      </div>

      <header className="navbar">
        <Link to="/" className="logo">
          Shop<span>Ease</span>
          <small>MARKETPLACE</small>
        </Link>

        <nav className="main-nav">
          <Link to="/">Home</Link>
          <a href="/#categories">Categories</a>
          <a href="/#deals">Flash Deals</a>
          <a href="/#products">Products</a>
        </nav>

        <div className="nav-actions">
          <Link to="/cart" className="cart-button">
            🛒 <span>Cart ({totalItems})</span>
          </Link>
        </div>
      </header>
    </>
  );
}

// Product card
function ProductCard({ product }) {
  const { addToCart } = useCart();

  return (
    <article className="product-card">
      <div className="product-image">
        <span className="discount-tag">HOT DEAL</span>

        <Link to={`/product/${product.id}`}>
          <img src={product.image} alt={product.title} />
        </Link>
      </div>

      <div className="product-info">
        <p className="category">{product.category}</p>

        <Link to={`/product/${product.id}`}>
          <h3>{product.title}</h3>
        </Link>

        <div className="rating">
          ⭐ {product.rating?.rate || "New"}
          <span> ({product.rating?.count || 0} reviews)</span>
        </div>

        <div className="price-row">
          <strong>${product.price}</strong>
          <span className="old-price">
            ${(product.price * 1.25).toFixed(2)}
          </span>
        </div>

        <div className="seller-info">
          <span>✓ Verified Seller</span>
          <span>🚚 Delivery available</span>
        </div>

        <button
          className="add-cart-btn"
          onClick={() => addToCart(product)}
        >
          + Add to Cart
        </button>
      </div>
    </article>
  );
}

// Category sidebar
function CategorySidebar({ category, setCategory, products }) {
  const categoryCounts = products.reduce((counts, product) => {
    counts[product.category] = (counts[product.category] || 0) + 1;
    return counts;
  }, {});

  return (
    <aside className="category-sidebar" id="categories">
      <h3>☰ Shop by Category</h3>

      {categoriesList.map((item) => (
        <button
          key={item.name}
          className={
            (category === "all" && item.name === "All Products") ||
            category === item.name
              ? "category-option active"
              : "category-option"
          }
          onClick={() =>
            setCategory(
              item.name === "All Products" ? "all" : item.name
            )
          }
        >
          <span>{item.icon}</span>
          <span className="category-name">{item.name}</span>
          <small>
            {item.name === "All Products"
              ? products.length
              : categoryCounts[item.name] || 0}
          </small>
        </button>
      ))}

      <div className="sidebar-promo">
        <span>🎁</span>
        <h4>Shop More, Save More!</h4>
        <p>Discover something special today.</p>
      </div>
    </aside>
  );
}

// Countdown timer
function FlashSale() {
  const [seconds, setSeconds] = useState(35999);

  useEffect(() => {
    const timer = setInterval(() => {
      setSeconds((previous) => previous > 0 ? previous - 1 : 35999);
    }, 1000);

    return () => clearInterval(timer);
  }, []);

  const hours = String(Math.floor(seconds / 3600)).padStart(2, "0");
  const minutes = String(Math.floor((seconds % 3600) / 60)).padStart(2, "0");
  const secs = String(seconds % 60).padStart(2, "0");

  return (
    <section className="flash-sale" id="deals">
      <div className="flash-heading">
        <div>
          <span className="sale-label">LIMITED TIME OFFERS</span>
          <h2>⚡ Flash Sale</h2>
          <p>Grab your favorite products before the deals disappear!</p>
        </div>

        <div className="countdown">
          <span>ENDS IN</span>
          <div>
            <strong>{hours}</strong> :
            <strong>{minutes}</strong> :
            <strong>{secs}</strong>
          </div>
        </div>
      </div>
    </section>
  );
}

// Homepage
function Home() {
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("all");

  useEffect(() => {
    fetch("https://fakestoreapi.com/products")
      .then((response) => {
        if (!response.ok) throw new Error("Product request failed");
        return response.json();
      })
      .then((data) => setProducts(data))
      .catch(() =>
        setError("Unable to load products. Please check your connection.")
      )
      .finally(() => setLoading(false));
  }, []);

  const filteredProducts = products.filter((product) => {
    const matchesSearch =
      product.title.toLowerCase().includes(search.toLowerCase());

    const matchesCategory =
      category === "all" || product.category === category;

    return matchesSearch && matchesCategory;
  });

  const featuredProducts = filteredProducts.slice(0, 4);

  return (
    <>
      <main className="marketplace">
        <CategorySidebar
          category={category}
          setCategory={setCategory}
          products={products}
        />

        <div className="market-content">
          <section className="hero">
            <div className="hero-content">
              <span className="hero-label">
                THE SMART WAY TO SHOP
              </span>

              <h1>
                Big Deals.<br />
                <span>Better Choices.</span>
              </h1>

              <p>
                Explore amazing products, discover new arrivals
                and enjoy shopping at ShopEase.
              </p>

              <a href="#products" className="hero-btn">
                Shop Now →
              </a>
            </div>

            <div className="hero-art">
              <div className="hero-circle">🛍️</div>
              <span className="hero-floating">SPECIAL OFFERS</span>
            </div>
          </section>

          <div className="benefit-row">
            <div><span>🚚</span><div><b>Fast Delivery</b><small>Convenient shipping</small></div></div>
            <div><span>🔒</span><div><b>Secure Shopping</b><small>Shop with confidence</small></div></div>
            <div><span>⭐</span><div><b>Quality Products</b><small>Customer favorites</small></div></div>
          </div>

          <FlashSale />

          <section className="featured-section">
            <div className="section-heading">
              <div>
                <span className="orange-text">CUSTOMER FAVORITES</span>
                <h2>Featured Deals</h2>
              </div>
              <a href="#products">View all →</a>
            </div>

            {loading ? (
              <p className="message">Loading featured products...</p>
            ) : (
              <div className="product-grid featured-grid">
                {featuredProducts.map((product) => (
                  <ProductCard key={product.id} product={product} />
                ))}
              </div>
            )}
          </section>

          <section className="all-products" id="products">
            <div className="section-heading">
              <div>
                <span className="orange-text">DISCOVER MORE</span>
                <h2>Explore Our Products</h2>
              </div>
              <span className="product-count">
                {filteredProducts.length} Products
              </span>
            </div>

            <div className="search-filter">
              <input
                type="text"
                placeholder="🔍 Search products by name..."
                value={search}
                onChange={(event) => setSearch(event.target.value)}
              />

              <select
                value={category}
                onChange={(event) => setCategory(event.target.value)}
              >
                <option value="all">All Categories</option>
                {categoriesList.slice(1).map((item) => (
                  <option key={item.name} value={item.name}>
                    {item.name}
                  </option>
                ))}
              </select>
            </div>

            {loading && <div className="message">Loading products...</div>}
            {error && <div className="message error">{error}</div>}

            {!loading && !error && filteredProducts.length === 0 && (
              <div className="message">
                No products found. Try another search.
              </div>
            )}

            <div className="product-grid">
              {filteredProducts.map((product) => (
                <ProductCard key={product.id} product={product} />
              ))}
            </div>
          </section>
        </div>
      </main>

      <Footer />
    </>
  );
}

// Product details page
function ProductDetails() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { addToCart } = useCart();

  const [product, setProduct] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch(`https://fakestoreapi.com/products/${id}`)
      .then((response) => response.json())
      .then((data) => setProduct(data))
      .catch(() => setProduct(null))
      .finally(() => setLoading(false));
  }, [id]);

  if (loading) return <div className="message">Loading product...</div>;
  if (!product) return <div className="message">Product not found.</div>;

  return (
    <main className="detail-page">
      <button className="back-btn" onClick={() => navigate("/")}>
        ← Back to shopping
      </button>

      <div className="detail-card">
        <img src={product.image} alt={product.title} />

        <div>
          <p className="category">{product.category}</p>
          <h1>{product.title}</h1>
          <div className="rating">
            ⭐ {product.rating?.rate} ({product.rating?.count} reviews)
          </div>

          <h2 className="detail-price">${product.price}</h2>
          <p>{product.description}</p>
          <p>✓ Verified Seller</p>
          <p>🚚 Delivery available</p>

          <button
            className="primary-btn"
            onClick={() => addToCart(product)}
          >
            Add to Cart 🛒
          </button>
        </div>
      </div>
    </main>
  );
}

// Cart page
function CartPage() {
  const { cart, removeFromCart } = useCart();

  const total = cart.reduce(
    (sum, item) => sum + item.price * item.quantity, 0
  );

  return (
    <main className="main-content cart-page">
      <span className="orange-text">YOUR SHOPPING BAG</span>
      <h1>My Shopping Cart 🛒</h1>

      {cart.length === 0 ? (
        <div className="empty-cart">
          <h2>Your cart is empty!</h2>
          <p>Discover something you love at ShopEase.</p>
          <Link to="/" className="primary-btn">Start Shopping</Link>
        </div>
      ) : (
        <>
          {cart.map((item) => (
            <div className="cart-item" key={item.id}>
              <img src={item.image} alt={item.title} />
              <div className="cart-item-info">
                <h3>{item.title}</h3>
                <p>${item.price} × {item.quantity}</p>
                <strong>${(item.price * item.quantity).toFixed(2)}</strong>
              </div>
              <button
                className="remove-btn"
                onClick={() => removeFromCart(item.id)}
              >
                Remove
              </button>
            </div>
          ))}

          <div className="cart-total">
            <h2>Total: ${total.toFixed(2)}</h2>
            <button
              className="primary-btn"
              onClick={() => alert("Thank you for shopping with ShopEase!")}
            >
              Proceed to Checkout
            </button>
          </div>
        </>
      )}
    </main>
  );
}

// Footer
function Footer() {
  return (
    <footer className="site-footer">
      <div className="footer-content">
        <div>
          <h2>Shop<span>Ease</span></h2>
          <p>Your trusted destination for everyday shopping.</p>
        </div>

        <div>
          <h4>Quick Links</h4>
          <Link to="/">Home</Link>
          <a href="/#products">Products</a>
          <Link to="/cart">Shopping Cart</Link>
        </div>

        <div>
          <h4>Customer Support</h4>
          <p>Help Center</p>
          <p>Shopping Guide</p>
          <p>Contact Us</p>
        </div>
      </div>

      <div className="footer-bottom">
        © 2026 ShopEase Marketplace. All rights reserved.
      </div>
    </footer>
  );
}

function App() {
  return (
    <CartProvider>
      <BrowserRouter>
        <Navbar />

        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/product/:id" element={<ProductDetails />} />
          <Route path="/cart" element={<CartPage />} />
        </Routes>
      </BrowserRouter>
    </CartProvider>
  );
}

export default App;
