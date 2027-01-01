
import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  BrowserRouter,
  Routes,
  Route,
  NavLink,
  Navigate,
  Link,
  useParams,
  useNavigate,
  useLocation,
} from "react-router-dom";

import "./App.css";
import { decorateProduct, decorateOrder } from "./services/media";
import { AccountPage, AdminPage } from "./components/StorePages";
import { CompareProvider, ComparePage, CompareTray, CompareToggle, useCompare } from "./components/Compare";
import { getSession, signOut, syncAccount, createOrder, getAccountOrders } from "./services/backend";

import {
  getHomeProducts,
  getAllProducts,
  getCategories,
  getProductById,
  invalidateCatalogue,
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
  const [session, setSession] = useState(null);
  const [ready, setReady] = useState(false);
  const [online, setOnline] = useState(false);
  useEffect(() => {
    let active = true;
    getSession().then(value => { if(active) { setSession(value); setOnline(true); } })
      .catch(() => { if(active) setOnline(false); })
      .finally(() => { if(active) setReady(true); });
    return () => { active = false; };
  }, []);
  const logout = async () => { await signOut(); setSession(null); };
  return <Store key={session?.user?.id || "guest"} session={session} ready={ready} online={online} onAuth={setSession} onLogout={logout} />;
}

function Store({ session, ready, online, onAuth, onLogout }) {
  const account = session?.user;
  const syncQueue = useRef(Promise.resolve());
  const [syncError, setSyncError] = useState("");
  const [toast, setToast] = useState("");
  const toastTimer = useRef(null);
  useEffect(() => () => clearTimeout(toastTimer.current), []);
  function notify(message) { clearTimeout(toastTimer.current); setToast(message); toastTimer.current = setTimeout(() => setToast(""), 2500); }
  const [cart, setCart] = useState(() =>
    account ? session.cart : readStorage("shopease-cart", []).map(decorateProduct)
  );

  const [wishlist, setWishlist] = useState(() =>
    account ? session.wishlist : readStorage("shopease-wishlist", []).map(decorateProduct)
  );

  useEffect(() => {
    if (!account) writeStorage("shopease-cart", cart);
  }, [cart, account]);

  useEffect(() => {
    if (!account) writeStorage("shopease-wishlist", wishlist);
  }, [wishlist, account]);

  useEffect(() => {
    if (!account) return;
    syncQueue.current = syncQueue.current.catch(() => {}).then(() => syncAccount(account.id, cart, wishlist))
      .then(() => setSyncError("")).catch((err) => setSyncError("Unable to save your account cart or wishlist. " + err.message));
  }, [cart, wishlist, account]);

  useEffect(() => {
    if (account) return;
    const syncStorage = (event) => {
      if (event.key === "shopease-cart") {
        setCart(readStorage("shopease-cart", []).map(decorateProduct));
      }

      if (event.key === "shopease-wishlist") {
        setWishlist(readStorage("shopease-wishlist", []).map(decorateProduct));
      }
    };

    window.addEventListener("storage", syncStorage);

    return () => window.removeEventListener("storage", syncStorage);
  }, [account]);

  const addToCart = (product) => {
    if (Number(product.stock) <= 0) return;
    const existing = cart.find(item => item.id === product.id);
    if (existing?.quantity >= Math.min(product.stock, 100)) { notify("Stock limit reached"); return; }
    notify(product.title + " added to your cart");
    setCart((current) => {
      const existing = current.find((item) => item.id === product.id);

      if (existing) {
        return current.map((item) =>
          item.id === product.id
            ? { ...item, quantity: Math.min(item.quantity + 1, product.stock, 100) }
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
        item.id === id ? { ...item, quantity: Math.min(quantity, item.stock, 100) } : item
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
    <CompareProvider><BrowserRouter>
      <ScrollToTop />
      <div className="app-shell">
        <a className="nx-skip" href="#store-main">Skip to content</a>
        <Header
          account={account}
          onAdminLogout={async () => { await syncQueue.current; await onLogout(); }}
          cartCount={cart.reduce(
            (sum, item) => sum + item.quantity,
            0
          )}
        />

        {syncError && <p className="nx-sync-warning" role="alert">{syncError}</p>}
        <main id="store-main" className="main-content">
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
                  account={account}
                />
              }
            />

            <Route path="/orders" element={<OrdersPage account={account} />} />
            <Route path="/account" element={account?.admin ? <Navigate to="/admin" replace /> : <AccountPage user={account} ready={ready} online={online} onAuth={onAuth} onLogout={async () => { await syncQueue.current; await onLogout(); }} />} />
            <Route path="/admin" element={<AdminPage user={account} ready={ready} />} />
            <Route path="/compare" element={<ComparePage />} />
            <Route path="*" element={<NotFoundPage />} />
          </Routes>
        </main>

        <StoreFooter account={account} /><CompareTray />
        <div className="nx-toast-region" aria-live="polite">{toast && <div className="nx-toast">{toast} <Link to="/cart">View cart</Link></div>}</div>
      </div>
    </BrowserRouter></CompareProvider>
  );
}

function ScrollToTop(){ const location=useLocation(); useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});},[location.pathname,location.search]);return null;}

function StoreFooter({account}) {
  const {pathname} = useLocation();
  return account?.admin && pathname === "/admin" ? null : <Footer />;
}

function AdminHeader({account, onLogout}) {
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function logout() {
    setBusy(true); setError("");
    try { await onLogout(); navigate("/account", {replace:true}); }
    catch (err) { setError(err.message); setBusy(false); }
  }
  return <header className="nx-admin-header"><div className="nx-admin-header-inner"><Link to="/admin" className="nx-admin-brand"><span className="brand-mark">N</span><span>NexCart <small>ADMIN</small></span></Link><div className="nx-admin-header-actions"><span className="nx-admin-identity">{account.name}<small>Administrator</small></span><Link className="nx-admin-store-link" to="/">View storefront</Link><button className="nx-admin-logout" onClick={logout} disabled={busy}>{busy ? "Signing out..." : "Sign out"}</button></div></div>{error && <p role="alert" className="nx-admin-logout-error">{error}</p>}</header>;
}

function Icon({name,size=22}) {
 const paths={search:<><circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/></>,heart:<path d="M20.8 8.6c0 4.8-8.8 10-8.8 10s-8.8-5.2-8.8-10a4.7 4.7 0 0 1 8.8-2.4 4.7 4.7 0 0 1 8.8 2.4Z"/>,user:<><circle cx="12" cy="7" r="3.3"/><path d="M4.5 21v-2.5a7.5 7.5 0 0 1 15 0V21"/></>,bag:<><path d="M4 8h16l1 13H3L4 8Z"/><path d="M8 9V6a4 4 0 0 1 8 0v3"/></>,compare:<><path d="M4 20V10h4v10M10 20V4h4v16M16 20v-7h4v7M2 20h20"/></>,truck:<><path d="M3 6h12v11H3zM15 9h4l3 4v4h-7"/><circle cx="7" cy="18" r="2"/><circle cx="18" cy="18" r="2"/></>,shield:<><path d="M12 3 21 7v5c0 4-5 8-9 10-4-2-9-6-9-10V7z"/><path d="m8 12 3 3 5-6"/></>,grid:<><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/></>};
 return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{paths[name]||paths.grid}</svg>;
}
function Header({cartCount,account,onAdminLogout}) {
 const [query,setQuery]=useState("");
 const {pathname,search}=useLocation(),navigate=useNavigate();
 const {selected}=useCompare();
 const activeCategory=pathname==="/products"?new URLSearchParams(search).get("category"):null;
 useEffect(()=>{setQuery(pathname==="/products"?new URLSearchParams(search).get("q")||"":"")},[pathname,search]);
 if(account?.admin&&pathname==="/admin")return <AdminHeader account={account} onLogout={onAdminLogout}/>;
 function submit(e){e.preventDefault();navigate("/products?q="+encodeURIComponent(query.trim()));}
 return <header className="nx-retail-header">
 <div className="nx-retail-top"><span>Discover more. Spend smarter.</span><span>PKR • Pakistan <span className="nx-top-divider">|</span> Demo store</span></div>
 <div className="nx-retail-main"><Link to="/" className="brand nx-retail-brand" aria-label="NexCart home"><span className="brand-mark">N</span><span>NexCart<small>SHOP SMARTER</small></span></Link><form className="nx-wide-search" onSubmit={submit} role="search"><Icon name="search"/><input type="search" value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search products, brands and more..." aria-label="Quick search products"/><button type="submit">Search</button></form>
 <nav className="nx-header-actions" aria-label="Account and shopping"><NavLink to="/account"><Icon name="user"/><span>{account?"Account":"Sign in"}</span></NavLink><NavLink to="/wishlist"><Icon name="heart"/><span>Wishlist</span></NavLink><NavLink to="/cart"><span className="nx-cart-icon"><Icon name="bag"/><b>{cartCount}</b></span><span>Cart</span></NavLink></nav></div>
 <nav className="nx-retail-nav" aria-label="Main navigation"><div className="nx-retail-nav-inner"><NavLink to="/" end>Home</NavLink><NavLink to="/products" end className={({isActive})=>isActive&&!search?"active":""}><Icon name="grid" size={18}/> Shop all</NavLink><Link to="/products?category=smartphones" className={activeCategory==="smartphones"?"active":""} aria-current={activeCategory==="smartphones"?"page":undefined}>Electronics</Link><Link to="/products?category=womens-dresses" className={activeCategory==="womens-dresses"?"active":""} aria-current={activeCategory==="womens-dresses"?"page":undefined}>Fashion</Link><Link to="/products?category=home-decoration" className={activeCategory==="home-decoration"?"active":""} aria-current={activeCategory==="home-decoration"?"page":undefined}>Home & living</Link><Link to="/products?category=beauty" className={activeCategory==="beauty"?"active":""} aria-current={activeCategory==="beauty"?"page":undefined}>Beauty</Link><NavLink to="/compare"><Icon name="compare" size={18}/> Compare{selected.length?" ("+selected.length+")":""}</NavLink><NavLink to="/orders">Orders</NavLink>{account?.admin&&<NavLink to="/admin">Admin</NavLink>}</div></nav>
 </header>;
}

function HomePage({addToCart,wishlist,toggleWishlist}){
 const [products,setProducts]=useState([]),[all,setAll]=useState([]),[loading,setLoading]=useState(true),[error,setError]=useState("");
 useEffect(()=>{let active=true;Promise.all([getHomeProducts(),getAllProducts()]).then(([popular,catalogue])=>{if(active){setProducts(popular);setAll(catalogue)}}).catch(err=>{if(active)setError(err.message)}).finally(()=>{if(active)setLoading(false)});return()=>{active=false}},[]);
 const featured=all.find(p=>p.title==="Huawei Matebook X Pro")||products.find(p=>p.thumbnail||p.images?.[0]);
 const categories=[["smartphones","Phones"],["laptops","Computing"],["mens-shirts","Men's fashion"],["womens-dresses","Women's fashion"],["beauty","Beauty"],["fragrances","Fragrance"],["home-decoration","Home & living"],["groceries","Groceries"]].map(([id,label])=>({id,label,product:all.find(p=>p.category===id&&p.thumbnail)})).filter(c=>c.product);
 return <div className="nx-home">
 <section className="nx-editorial-hero nx-signature-hero">
  <div className="nx-editorial-copy">
    <span className="nx-hero-kicker"><i/> THE NEXCART EDIT</span>
    <h1>Good finds.<br/><em>Great choices.</em></h1>
    <p>Discover everyday essentials and standout tech. Find the right product at the right price, all in one place.</p>
    <div className="nx-hero-actions"><Link to="/products" className="primary-button">Explore products <span aria-hidden="true">→</span></Link><Link to="/compare" className="nx-hero-secondary"><Icon name="compare" size={18}/> Compare products</Link></div>
    <small><Icon name="shield" size={16}/> Curated demo catalogue <span aria-hidden="true">•</span> Prices in PKR</small>
  </div>
  <div className="nx-editorial-stage">
    {featured ? <Link to={"/product/"+featured.id} className="nx-editorial-feature">
      <div className="nx-feature-top"><span className="nx-feature-tag"><i/> FEATURED TECH</span>{Number(featured.discountPercentage)>0&&<span className="nx-hero-deal">SAVE {Math.round(featured.discountPercentage)}%</span>}</div>
      <div className="nx-feature-visual"><div className="nx-feature-halo"/><div className="nx-feature-ring" aria-hidden="true"/><img src={featured.thumbnail||featured.images?.[0]} alt={featured.title}/></div>
      <div className="nx-editorial-caption"><div><span>THE SMART UPGRADE</span><strong>{featured.title}</strong><div className="nx-feature-price"><b>{formatPrice(getSalePrice(featured))}</b>{Number(featured.discountPercentage)>0&&<del>{formatPrice(featured.price)}</del>}</div></div><div className="nx-feature-cta"><span>View product</span><i aria-hidden="true">↗</i></div></div>
    </Link> : <div className="nx-editorial-placeholder" aria-hidden="true"/>}
  </div>
</section>
 <div className="nx-benefits"><div><Icon name="truck" size={25}/><span><strong>Delivery estimates</strong><small>Clear costs at checkout</small></span></div><div><Icon name="shield" size={25}/><span><strong>Secure demo checkout</strong><small>No actual payment</small></span></div><div><Icon name="compare" size={25}/><span><strong>Compare with confidence</strong><small>Side-by-side specifications</small></span></div></div>
 <section className="section-block nx-category-section"><div className="section-heading"><div><span className="eyebrow">FIND YOUR NEXT FAVOURITE</span><h2>Shop by category</h2></div><Link to="/products" className="text-link">All categories →</Link></div>{loading?<div className="nx-category-photos">{Array.from({length:8},(_,i)=><div className="nx-category-skeleton" key={i}/>)}</div>:<div className="nx-category-photos">{categories.map(c=><Link className="nx-photo-category" to={"/products?category="+c.id} key={c.id}><div><img src={c.product.thumbnail} alt="" loading="lazy"/></div><strong>{c.label}</strong><span aria-hidden="true">↗</span></Link>)}</div>}</section>
 <section className="section-block nx-popular"><div className="section-heading"><div><span className="eyebrow">CURATED FOR YOU</span><h2>Popular picks</h2><p>Explore the catalogue's top-rated finds.</p></div><Link to="/products" className="text-link">View all products →</Link></div>{loading?<LoadingGrid/>:error?<ErrorMessage message={error}/>:<ProductGrid products={products.slice(0,8)} addToCart={addToCart} wishlist={wishlist} toggleWishlist={toggleWishlist}/>}</section>
 </div>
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
  const [filtersOpen,setFiltersOpen]=useState(false);

  const location = useLocation();
  const navigate = useNavigate();
  function removeUrlFilter(key){const params=new URLSearchParams(location.search);if(params.has(key)){params.delete(key);navigate({pathname:"/products",search:params.toString()},{replace:true});}}
  useEffect(() => {
    const params = new URLSearchParams(location.search);
    setCategory(params.get("category") || "");
    setSearch(params.get("q") || "");
  }, [location.search]);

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
    if(location.search)navigate("/products",{replace:true});
    setSearch("");
    setCategory("");
    setSort("default");
    setMinPrice("");
    setMaxPrice("");
    setMinRating("0");
  };

  return (
    <section className="catalog-page nx-catalog">
      <div className="page-heading nx-compact-heading">
        <span className="eyebrow">THE NEXCART COLLECTION</span>
        <h1>Explore all products</h1>
        <p>Search, filter, and discover something you'll love. {products.some((product) => product.offline) && "Showing saved DummyJSON products while live data is unavailable."}</p>
      </div>

      <button className="nx-filter-mobile secondary-button" onClick={()=>setFiltersOpen(v=>!v)} aria-expanded={filtersOpen}>{filtersOpen?"Hide filters":"Show filters"}</button>
      <div className="catalog-layout">
        <aside className={"filter-panel"+(filtersOpen?" nx-filters-visible":"")}>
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
              placeholder="Min" aria-label="Minimum price in PKR"
              value={minPrice}
              onChange={(event) => setMinPrice(event.target.value)}
            />

            <input
              type="number"
              min="0"
              placeholder="Max" aria-label="Maximum price in PKR"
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

          <div className="nx-filter-chips" aria-label="Active filters">{[
              search&&["Search: "+search,()=>{setSearch("");removeUrlFilter("q")}],
              category&&[titleCase(category.replaceAll("-"," ")),()=>{setCategory("");removeUrlFilter("category")}],
              minPrice!==""&&["Min Rs "+minPrice,()=>setMinPrice("")],
              maxPrice!==""&&["Max Rs "+maxPrice,()=>setMaxPrice("")],
              minRating!=="0"&&["Rating "+minRating+"+",()=>setMinRating("0")],
              sort!=="default"&&["Sorted: "+sort.replaceAll("-"," "),()=>setSort("default")]
            ].filter(Boolean).map(([label,clear])=><button key={label} onClick={clear} aria-label={"Remove filter "+label}>{label}<span>×</span></button>)}</div>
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

function ProductCard({product,addToCart,isWishlisted,toggleWishlist}){
 const discount=Number(product.discountPercentage||0), salePrice=getSalePrice(product),stock=Number(product.stock||0);
 return <article className="product-card nx-retail-card"><div className="product-image-wrap"><Link to={"/product/"+product.id} className="product-image-link"><img src={product.thumbnail||product.images?.[0]} alt={product.title} loading="lazy"/></Link>{discount>0&&<span className="discount-badge">−{Math.round(discount)}%</span>}<button className={"wishlist-button"+(isWishlisted?" wishlisted":"")} onClick={()=>toggleWishlist(product)} aria-pressed={isWishlisted} aria-label={(isWishlisted?"Remove from wishlist: ":"Add to wishlist: ")+product.title} title={isWishlisted?"Remove from wishlist":"Add to wishlist"}><Icon name="heart" size={20}/></button></div><div className="product-card-body"><span className="product-category">{titleCase(product.category.replaceAll("-"," "))}</span><Link to={"/product/"+product.id} className="product-title">{product.title}</Link><div className="product-rating"><span aria-hidden="true">★</span> {Number(product.rating||0).toFixed(1)} <small>({product.reviews?.length||0} reviews)</small></div><div className="product-pricing"><strong>{formatPrice(salePrice)}</strong>{discount>0&&<del>{formatPrice(product.price)}</del>}</div><div className="product-stock"><span className={stock===0?"stock-unavailable":stock<=5?"nx-low-stock":"stock-available"}>{stock===0?"Out of stock":stock<=5?"Only "+stock+" left":"In stock"}</span></div><div className="nx-card-actions"><button className="add-cart-button" onClick={()=>addToCart(product)} disabled={stock<=0}>{stock>0?"Add to cart":"Unavailable"}</button><CompareToggle product={product}/></div></div></article>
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

          <div className="nx-detail-compare"><CompareToggle product={product}/></div>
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

      <RelatedProducts product={product} addToCart={addToCart} wishlist={wishlist} toggleWishlist={toggleWishlist}/>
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


function RelatedProducts({ product, addToCart, wishlist, toggleWishlist }) {
  const [related, setRelated] = useState([]);
  useEffect(() => {
    let active = true;
    getAllProducts().then(items => {
      if (active) setRelated(items.filter(item => item.category === product.category && item.id !== product.id)
        .sort((a,b) => b.rating-a.rating).slice(0,4));
    }).catch(() => {});
    return () => { active = false; };
  }, [product.id, product.category]);
  if (!related.length) return null;
  return <section className="nx-recommend"><div className="section-heading"><div><span className="eyebrow">EXPLORE SIMILAR FINDS</span><h2>You may also like</h2></div><Link className="text-link" to="/compare">Compare products</Link></div><ProductGrid products={related} addToCart={addToCart} wishlist={wishlist} toggleWishlist={toggleWishlist}/></section>;
}

function CartPage({ cart, updateQuantity, removeFromCart }) {
  const subtotal = cart.reduce(
    (sum, item) =>
      sum + getSalePrice(item) * item.quantity,
    0
  );

  const shipping = subtotal === 0 || subtotal >= 10000 / PKR_PER_USD ? 0 : 350 / PKR_PER_USD;
  const total = subtotal + shipping;
  const freeShippingGoal = 10000 / PKR_PER_USD;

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

function CheckoutPage({ cart, clearCart, account }) {
  const [busy, setBusy] = useState(false);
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

  const shipping = subtotal === 0 || subtotal >= 10000 / PKR_PER_USD ? 0 : 350 / PKR_PER_USD;
  const total = subtotal + shipping;

  const handleChange = (event) => {
    setForm((current) => ({
      ...current,
      [event.target.name]: event.target.value,
    }));
  };

  const placeOrder = async (event) => {
    event.preventDefault();
    setError("");

    if (!cart.length) {
      setError("Your cart is empty.");
      return;
    }

    if (account) {
      setBusy(true);
      try { const saved = await createOrder(cart); invalidateCatalogue(); setOrder(saved); clearCart(); }
      catch (err) { setError(err.message); } finally { setBusy(false); }
      return;
    }

    const orderData = {
      id: `NX-${Date.now().toString().slice(-8)}`,
      createdAt: new Date().toISOString(),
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
          {account ? "Your demo order has been saved to your account." : "Your demo order has been saved in this browser."}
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
        <Link to="/orders" className="secondary-button">View demo orders</Link>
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
        <h1>{account ? "Account checkout" : "Guest checkout"}</h1>
        <p>Use fictional details only. No real delivery or payment will occur.</p>
      </div>

      <div className="checkout-layout">
        <form className="checkout-form" onSubmit={placeOrder} autoComplete="off">
          <div className="demo-checkout-note"><strong>Explore without sharing personal details</strong><p>Fill the form with a fictional identity and try a simulated order.</p><button type="button" className="secondary-button" onClick={() => setForm({ name: "Demo Shopper", email: "shopper@example.com", phone: "03000000000", address: "123 Example Street", city: "Islamabad", postalCode: "44000" })}>Use demo details</button></div>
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
                autoComplete="off"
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
                autoComplete="off"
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
                autoComplete="off"
              />
            </label>

            <label>
              City
              <input
                name="city"
                value={form.city}
                onChange={handleChange}
                required
                autoComplete="off"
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
                autoComplete="off"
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
                autoComplete="off"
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
            disabled={busy}
          >
            {busy ? "Placing demo order..." : "Place demo order"}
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


function OrdersPage({ account }) {
  const [orders, setOrders] = useState(() => account ? [] : readStorage("shopease-orders", []).map(decorateOrder));
  const [loading, setLoading] = useState(Boolean(account));
  const [error, setError] = useState("");
  useEffect(() => { if(!account) return; let active=true;
    getAccountOrders().then(data => {if(active) setOrders(data);}).catch(err => {if(active) setError(err.message);}).finally(() => {if(active) setLoading(false);});
    return () => {active=false;};
  }, [account]);
  return (
    <section className="catalog-page nx-orders">
      <div className="page-heading">
        <span className="eyebrow">YOUR NEXCART ACTIVITY</span>
        <h1>Order history</h1>
        <p>{account ? "Database-backed demo orders in your account." : "Demo orders saved on this browser."} No real purchases or deliveries.</p>
      </div>
      {loading ? <p>Loading your orders...</p> : error ? <ErrorMessage message={error}/> : !Array.isArray(orders) || !orders.length ? (
        <div className="empty-state page-empty">
          <h2>No orders yet</h2><p>Try the fictional checkout to see your order here.</p>
          <Link to="/products" className="primary-button">Explore the catalogue</Link>
        </div>
      ) : (
        <div className="nx-order-list">
          {orders.map((entry, index) => (
            <article className="nx-order" key={entry.id || index}>
              <header><div><span className="eyebrow">DEMO ORDER</span><h2>{entry.id}</h2><small>{new Date(entry.createdAt).toLocaleDateString("en-PK", { dateStyle: "medium" })}</small></div><span className="nx-status">{entry.status || "Confirmed (demo)"}</span></header>
              {(entry.items || []).map((item) => (
                <div className="checkout-item" key={item.id}>
                  <img src={item.thumbnail || item.images?.[0]} alt="" />
                  <div><strong>{item.title}</strong><small>Quantity: {item.quantity}</small></div>
                  <Link to={`/product/${item.id}`} className="text-link">View product</Link>
                </div>
              ))}
              <div className="summary-line total-line"><span>Demo total</span><strong>{formatPrice(entry.total)}</strong></div>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}

function Footer(){
 const menus=[
   {title:"Shop",links:[["All products","/products"],["Phones & tech","/products?category=smartphones"],["Fashion","/products?category=womens-dresses"],["Home & living","/products?category=home-decoration"],["Beauty","/products?category=beauty"]]},
   {title:"Your account",links:[["My account","/account"],["Wishlist","/wishlist"],["Shopping cart","/cart"],["Order history","/orders"],["Compare products","/compare"]]}
 ];
 return <footer className="nx-retail-footer">
   <div className="nx-footer-inner">
     <div className="nx-footer-cta">
       <div><span className="nx-footer-eyebrow"><i/> DISCOVER YOUR NEXT FAVOURITE</span><h2>Good finds start here.</h2><p>Browse, compare and shop with confidence.</p></div>
       <Link className="nx-footer-cta-button" to="/products">Explore the catalogue <span aria-hidden="true">↗</span></Link>
     </div>
     <div className="nx-footer-grid">
       <div className="nx-footer-brand-block">
         <Link to="/" className="nx-footer-logo" aria-label="NexCart home"><span className="brand-mark">N</span><span>NexCart<small>SHOP SMARTER</small></span></Link>
         <p>Thoughtfully designed for smarter shopping. Discover everyday essentials, compare your favourites and make better choices.</p>
         <div className="nx-footer-region"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c5 5 5 13 0 18-5-5-5-13 0-18Z"/></svg><span>Pakistan</span><span className="nx-footer-region-divider"/> <strong>PKR</strong></div>
       </div>
       {menus.map(menu=><nav className="nx-footer-nav" key={menu.title} aria-label={"Footer "+menu.title}><h3>{menu.title}</h3>{menu.links.map(([label,to])=><Link key={label} to={to}>{label}</Link>)}</nav>)}
       <div className="nx-footer-info"><h3>Shop with confidence</h3><div><Icon name="shield" size={21}/><span><strong>Safe demo checkout</strong><small>No real payments collected</small></span></div><div><Icon name="truck" size={21}/><span><strong>Transparent pricing</strong><small>Illustrative PKR conversion</small></span></div><div><Icon name="compare" size={21}/><span><strong>Smarter decisions</strong><small>Side-by-side comparison</small></span></div></div>
     </div>
     <div className="nx-footer-bottom"><div><span>© {new Date().getFullYear()} NexCart.</span><span className="nx-footer-separator">•</span><span>Student project demo · Product data from DummyJSON.</span></div><button type="button" className="nx-footer-top-button" onClick={()=>window.scrollTo({top:0,behavior:window.matchMedia("(prefers-reduced-motion: reduce)").matches?"instant":"smooth"})}>Back to top <span aria-hidden="true">↑</span></button></div>
   </div>
 </footer>;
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
