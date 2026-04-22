import { FormEvent, useEffect, useMemo, useState } from "react";
import { NavLink, Route, Routes, useNavigate } from "react-router-dom";

type Product = {
  id: number;
  name: string;
  description: string;
  price: number;
  original_price?: number;
  category: string;
  emoji?: string;
  badge?: string;
  in_stock: boolean;
};

type Order = {
  id: number;
  customer_name: string;
  customer_phone: string;
  subtotal: number;
  delivery_fee: number;
  total: number;
  status: string;
  created_at: string;
};

type Message = {
  id: number;
  name: string;
  phone: string;
  message: string;
  is_read: boolean;
  created_at: string;
};

type DashboardResponse = {
  stats: {
    products: number;
    orders: number;
    messages: number;
    revenue: number;
    unread_messages: number;
  };
  recent_orders: Order[];
};

const API_BASE = import.meta.env.VITE_API_BASE ?? "http://127.0.0.1:8000";
const DELIVERY_FEE = 29;
const categories = ["all", "dairy", "beverages", "snacks", "bakery", "grains", "eggs", "spices", "sweets"];

function getAdminToken() {
  return localStorage.getItem("freshmart_admin_token") ?? "";
}

function getHashParams(hash: string) {
  const value = hash.startsWith("#") ? hash.slice(1) : hash;
  return new URLSearchParams(value);
}

async function api<T>(path: string, init?: RequestInit, token?: string): Promise<T> {
  const headers = new Headers(init?.headers);
  headers.set("Content-Type", "application/json");
  if (token) headers.set("Authorization", `Bearer ${token}`);
  const response = await fetch(`${API_BASE}${path}`, { ...init, headers });
  const payload = response.headers.get("content-type")?.includes("application/json")
    ? await response.json()
    : null;
  if (!response.ok) {
    throw new Error(payload?.detail ?? "Request failed");
  }
  return payload as T;
}

function currency(value: number) {
  return `Rs ${Number(value).toLocaleString("en-IN")}`;
}

function formatDate(value: string) {
  return new Date(value).toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function badgeLabel(badge?: string) {
  if (badge === "fresh") return "Fresh";
  if (badge === "new") return "New";
  if (badge === "hot") return "Hot";
  return "";
}

function App() {
  const [products, setProducts] = useState<Product[]>([]);
  const [cart, setCart] = useState<Record<number, number>>({});
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState("");
  const [user, setUser] = useState<{ email: string; token: string } | null>(() => {
    const saved = localStorage.getItem("freshmart_user");
    return saved ? JSON.parse(saved) : null;
  });

  useEffect(() => {
    api<Product[]>("/api/store/products")
      .then(setProducts)
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(""), 3000);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const updateCart = (productId: number, delta: number) => {
    setCart((current) => {
      const next = { ...current };
      const value = (next[productId] ?? 0) + delta;
      if (value <= 0) delete next[productId];
      else next[productId] = value;
      return next;
    });
  };

  const logout = () => {
    localStorage.removeItem("freshmart_user");
    setUser(null);
    setToast("Logged out successfully");
  };

  const cartCount = Object.values(cart).reduce((sum, qty) => sum + qty, 0);

  const cartItems = useMemo(() => {
    return products
      .filter((product) => cart[product.id])
      .map((product) => ({
        ...product,
        quantity: cart[product.id],
        lineTotal: cart[product.id] * product.price,
      }));
  }, [cart, products]);

  const subtotal = cartItems.reduce((sum, item) => sum + item.lineTotal, 0);

  return (
    <div className="page-shell">
      <header className="topbar">
        <NavLink to="/" style={{ textDecoration: "none", color: "inherit" }}>
          <div>
            <div className="brand-kicker">Fresh everyday essentials</div>
            <h1>FreshMart</h1>
          </div>
        </NavLink>
        <div className="topbar-actions">
          <nav className="nav-links">
            <NavLink to="/">Home</NavLink>
            <NavLink to="/cart" className="cart-nav-link">
              Cart {cartCount > 0 && <span className="cart-badge">{cartCount}</span>}
            </NavLink>
            {user ? (
              <button className="ghost-btn" onClick={logout} style={{ padding: "8px 16px" }}>
                Logout ({user.email.split("@")[0]})
              </button>
            ) : (
              <NavLink to="/auth">Login</NavLink>
            )}
          </nav>
        </div>
      </header>

      <Routes>
        <Route
          path="/"
          element={
            <HomePage
              products={products}
              cart={cart}
              updateCart={updateCart}
              loading={loading}
              cartCount={cartCount}
              subtotal={subtotal}
            />
          }
        />
        <Route
          path="/cart"
          element={
            <CartPage cartItems={cartItems} subtotal={subtotal} updateCart={updateCart} />
          }
        />
        <Route
          path="/checkout"
          element={
            <CheckoutPage
              cartItems={cartItems}
              subtotal={subtotal}
              setCart={setCart}
              setToast={setToast}
            />
          }
        />
        <Route path="/auth" element={<AuthPage setUser={setUser} setToast={setToast} />} />
        <Route path="/admin" element={<AdminPage />} />
        <Route path="/login" element={<AdminPage />} />
        <Route path="/admin/reset-password" element={<AdminResetPasswordPage />} />
      </Routes>

      <footer className="footer">
        <p>© 2024 FreshMart. All rights reserved.</p>
        <NavLink to="/login" className="muted-link">Admin Login</NavLink>
      </footer>

      {toast ? <div className="toast">{toast}</div> : null}
    </div>
  );
}

function HomePage({
  products,
  cart,
  updateCart,
  loading,
  cartCount,
  subtotal,
}: {
  products: Product[];
  cart: Record<number, number>;
  updateCart: (id: number, d: number) => void;
  loading: boolean;
  cartCount: number;
  subtotal: number;
}) {
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("all");

  const filteredProducts = useMemo(() => {
    return products.filter((product) => {
      const matchesCategory = category === "all" || product.category === category;
      const q = search.trim().toLowerCase();
      const matchesSearch =
        !q ||
        product.name.toLowerCase().includes(q) ||
        product.description?.toLowerCase().includes(q);
      return matchesCategory && matchesSearch;
    });
  }, [category, products, search]);

  return (
    <>
      <section className="hero-panel">
        <div>
          <p className="eyebrow">Fast store, modern stack</p>
          <h2>Fresh groceries delivered to your doorstep.</h2>
          <div className="category-row">
            {categories.map((item) => (
              <button
                key={item}
                className={item === category ? "chip active" : "chip"}
                onClick={() => setCategory(item)}
              >
                {item}
              </button>
            ))}
          </div>
        </div>
        <div className="hero-card">
          <p>Search Catalog</p>
          <input
            className="search-input"
            style={{ margin: "10px 0", background: "white" }}
            placeholder="What are you looking for?"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
          <NavLink to="/cart" className="primary-btn wide" style={{ textAlign: "center" }}>
            View Cart ({cartCount}) - {currency(subtotal)}
          </NavLink>
        </div>
      </section>

      <main className="content-grid single-col">
        <section className="panel">
          <div className="panel-head">
            <div>
              <p className="eyebrow">Catalog</p>
              <h3>Products</h3>
            </div>
            <span>{filteredProducts.length} items</span>
          </div>
          {loading ? <p>Loading products...</p> : null}
          <div className="product-grid">
            {filteredProducts.map((product) => {
              const quantity = cart[product.id] ?? 0;
              return (
                <article className="product-card" key={product.id}>
                  <div className="product-meta-top">
                    <span className="product-emoji">{product.emoji ?? "🛒"}</span>
                    {product.badge ? (
                      <span className="product-badge">{badgeLabel(product.badge)}</span>
                    ) : null}
                  </div>
                  <h4>{product.name}</h4>
                  <p>{product.description}</p>
                  <div className="price-row">
                    <strong>{currency(product.price)}</strong>
                    {product.original_price && product.original_price > product.price ? (
                      <span>{currency(product.original_price)}</span>
                    ) : null}
                  </div>
                  <div className="card-actions">
                    <button
                      className="ghost-btn"
                      onClick={() => updateCart(product.id, -1)}
                      disabled={!quantity}
                    >
                      -
                    </button>
                    <span>{quantity}</span>
                    <button className="primary-btn" onClick={() => updateCart(product.id, 1)}>
                      Add
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      </main>
    </>
  );
}

function CartPage({
  cartItems,
  subtotal,
  updateCart,
}: {
  cartItems: any[];
  subtotal: number;
  updateCart: (id: number, d: number) => void;
}) {
  return (
    <main className="content-grid">
      <section className="panel">
        <div className="panel-head">
          <div>
            <p className="eyebrow">Review Items</p>
            <h3>Your Shopping Cart</h3>
          </div>
        </div>
        <div className="cart-list">
          {cartItems.length ? (
            cartItems.map((item) => (
              <div className="cart-item" key={item.id}>
                <div style={{ display: "flex", gap: "15px", alignItems: "center" }}>
                  <span style={{ fontSize: "2rem" }}>{item.emoji}</span>
                  <div>
                    <strong>{item.name}</strong>
                    <p>{currency(item.price)} per unit</p>
                  </div>
                </div>
                <div className="card-actions">
                  <button className="ghost-btn" onClick={() => updateCart(item.id, -1)}>
                    -
                  </button>
                  <span>{item.quantity}</span>
                  <button className="primary-btn" onClick={() => updateCart(item.id, 1)}>
                    +
                  </button>
                </div>
                <strong>{currency(item.lineTotal)}</strong>
              </div>
            ))
          ) : (
            <div style={{ textAlign: "center", padding: "40px" }}>
              <p className="muted">Your cart is empty.</p>
              <NavLink to="/" className="primary-btn" style={{ marginTop: "20px", display: "inline-block" }}>
                Start Shopping
              </NavLink>
            </div>
          )}
        </div>
      </section>

      <aside className="stack">
        <section className="panel">
          <div className="panel-head">
            <h3>Summary</h3>
          </div>
          <div className="summary">
            <div>
              <span>Subtotal</span>
              <strong>{currency(subtotal)}</strong>
            </div>
            <div>
              <span>Delivery</span>
              <strong>{currency(cartItems.length ? DELIVERY_FEE : 0)}</strong>
            </div>
            <div style={{ borderTop: "1px solid var(--border)", paddingTop: "10px", marginTop: "10px" }}>
              <span>Total</span>
              <strong style={{ fontSize: "1.5rem" }}>
                {currency(subtotal + (cartItems.length ? DELIVERY_FEE : 0))}
              </strong>
            </div>
          </div>
          <NavLink
            to="/checkout"
            className={cartItems.length ? "primary-btn wide" : "primary-btn wide disabled-link"}
            style={{ textAlign: "center", marginTop: "20px" }}
            onClick={(event) => {
              if (!cartItems.length) event.preventDefault();
            }}
          >
            Proceed to Checkout
          </NavLink>
        </section>
      </aside>
    </main>
  );
}

function CheckoutPage({
  cartItems,
  subtotal,
  setCart,
  setToast,
}: {
  cartItems: any[];
  subtotal: number;
  setCart: (c: any) => void;
  setToast: (t: string) => void;
}) {
  const [submitting, setSubmitting] = useState(false);
  const navigate = useNavigate();

  const submitOrder = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!cartItems.length) return;
    const form = new FormData(event.currentTarget);
    setSubmitting(true);
    try {
      const result = await api<{ id: number }>("/api/store/orders", {
        method: "POST",
        body: JSON.stringify({
          customer_name: form.get("customer_name"),
          customer_phone: form.get("customer_phone"),
          delivery_address: form.get("delivery_address"),
          items: cartItems.map((item) => ({ product_id: item.id, quantity: item.quantity })),
        }),
      });
      setCart({});
      setToast(`Order #${result.id} placed successfully!`);
      navigate("/");
    } catch (error) {
      setToast(error instanceof Error ? error.message : "Unable to place order");
    } finally {
      setSubmitting(false);
    }
  };

  if (!cartItems.length) {
    return (
      <div style={{ textAlign: "center", padding: "100px" }}>
        <h3>No items to checkout</h3>
        <NavLink to="/" className="primary-btn" style={{ marginTop: "20px", display: "inline-block" }}>
          Go to Store
        </NavLink>
      </div>
    );
  }

  return (
    <main className="content-grid">
      <section className="panel">
        <div className="panel-head">
          <div>
            <p className="eyebrow">Details</p>
            <h3>Shipping Information</h3>
          </div>
        </div>
        <form className="form-stack" onSubmit={submitOrder}>
          <div className="input-group">
            <label>Full Name</label>
            <input name="customer_name" placeholder="Enter your full name" required />
          </div>
          <div className="input-group">
            <label>Phone Number</label>
            <input name="customer_phone" placeholder="Enter your phone number" required />
          </div>
          <div className="input-group">
            <label>Delivery Address</label>
            <textarea name="delivery_address" placeholder="Enter your full address" rows={4} required />
          </div>
          <button className="primary-btn wide" disabled={submitting} type="submit" style={{ marginTop: "20px" }}>
            {submitting ? "Processing Order..." : "Confirm & Place Order"}
          </button>
        </form>
      </section>

      <aside className="stack">
        <section className="panel">
          <div className="panel-head">
            <h3>Order Summary</h3>
          </div>
          <div className="cart-list" style={{ maxHeight: "300px", overflowY: "auto" }}>
            {cartItems.map((item) => (
              <div className="cart-item" key={item.id} style={{ padding: "10px 0" }}>
                <span>
                  {item.quantity}x {item.name}
                </span>
                <span>{currency(item.lineTotal)}</span>
              </div>
            ))}
          </div>
          <div className="summary" style={{ marginTop: "20px" }}>
            <div>
              <span>Items Total</span>
              <strong>{currency(subtotal)}</strong>
            </div>
            <div>
              <span>Delivery Fee</span>
              <strong>{currency(DELIVERY_FEE)}</strong>
            </div>
            <div style={{ borderTop: "2px solid var(--accent)", paddingTop: "10px", marginTop: "10px" }}>
              <span>Total Amount</span>
              <strong style={{ fontSize: "1.4rem", color: "var(--accent)" }}>
                {currency(subtotal + DELIVERY_FEE)}
              </strong>
            </div>
          </div>
        </section>
      </aside>
    </main>
  );
}

function AdminPage() {
  const [token, setToken] = useState(getAdminToken());
  const [email, setEmail] = useState("admin@freshmart.in");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");
  const [resetting, setResetting] = useState(false);
  const [dashboard, setDashboard] = useState<DashboardResponse | null>(null);
  const [orders, setOrders] = useState<Order[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [messages, setMessages] = useState<Message[]>([]);

  const loadAdminData = async (activeToken: string) => {
    const [dashboardData, orderRows, productRows, messageRows] = await Promise.all([
      api<DashboardResponse>("/api/admin/dashboard", undefined, activeToken),
      api<Order[]>("/api/admin/orders", undefined, activeToken),
      api<Product[]>("/api/admin/products", undefined, activeToken),
      api<Message[]>("/api/admin/messages", undefined, activeToken),
    ]);
    setDashboard(dashboardData);
    setOrders(orderRows);
    setProducts(productRows);
    setMessages(messageRows);
  };

  useEffect(() => {
    if (!token) return;
    loadAdminData(token).catch((loadError) => {
      setError(loadError instanceof Error ? loadError.message : "Failed to load admin data");
      localStorage.removeItem("freshmart_admin_token");
      setToken("");
    });
  }, [token]);

  const login = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    setInfo("");
    try {
      const response = await api<{ token: string; email: string }>("/api/admin/login", {
        method: "POST",
        body: JSON.stringify({ email, password }),
      });
      localStorage.setItem("freshmart_admin_token", response.token);
      setToken(response.token);
      setPassword("");
    } catch (loginError) {
      setError(loginError instanceof Error ? loginError.message : "Login failed");
    }
  };

  const requestReset = async () => {
    setError("");
    setInfo("");
    setResetting(true);
    try {
      const response = await api<{ message: string }>("/api/admin/reset-password/request", {
        method: "POST",
        body: JSON.stringify({ email }),
      });
      setInfo(response.message);
    } catch (resetError) {
      setError(resetError instanceof Error ? resetError.message : "Unable to send reset link");
    } finally {
      setResetting(false);
    }
  };

  const logout = () => {
    localStorage.removeItem("freshmart_admin_token");
    setToken("");
    setDashboard(null);
    setOrders([]);
    setProducts([]);
    setMessages([]);
  };

  const refresh = async () => {
    if (!token) return;
    setError("");
    await loadAdminData(token);
  };

  const seedProducts = async () => {
    if (!token) return;
    await api("/api/admin/products/seed", { method: "POST" }, token);
    await refresh();
  };

  const toggleStock = async (productId: number) => {
    if (!token) return;
    await api(`/api/admin/products/${productId}/stock`, { method: "PATCH" }, token);
    await refresh();
  };

  const removeProduct = async (productId: number) => {
    if (!token) return;
    await api(`/api/admin/products/${productId}`, { method: "DELETE" }, token);
    await refresh();
  };

  const updateStatus = async (orderId: number, status: string) => {
    if (!token) return;
    await api(`/api/admin/orders/${orderId}/status`, {
      method: "PATCH",
      body: JSON.stringify({ status }),
    }, token);
    await refresh();
  };

  const markRead = async (messageId: number) => {
    if (!token) return;
    await api(`/api/admin/messages/${messageId}/read`, { method: "PATCH" }, token);
    await refresh();
  };

  if (!token) {
    return (
      <div className="auth-shell">
        <form className="auth-card" onSubmit={login}>
          <p className="eyebrow">Admin panel</p>
          <h2>Login</h2>
          <p>Use the configured Supabase admin account.</p>
          <input value={email} onChange={(event) => setEmail(event.target.value)} type="email" required />
          <input
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            type="password"
            placeholder="Password"
            required
          />
          {error ? <div className="error-box">{error}</div> : null}
          {info ? <div className="success-box">{info}</div> : null}
          <button className="primary-btn wide" type="submit">
            Login
          </button>
          <button className="ghost-btn wide" type="button" onClick={requestReset} disabled={resetting}>
            {resetting ? "Sending reset link..." : "Forgot password?"}
          </button>
          <NavLink className="admin-link" to="/">
            Back to store
          </NavLink>
        </form>
      </div>
    );
  }

  return (
    <div className="page-shell">
      <header className="topbar">
        <div>
          <div className="brand-kicker">Secure admin</div>
          <h1>FreshMart Control Room</h1>
        </div>
        <div className="topbar-actions">
          <button className="ghost-btn" onClick={refresh}>
            Refresh
          </button>
          <button className="primary-btn" onClick={logout}>
            Logout
          </button>
        </div>
      </header>

      {error ? <div className="error-box">{error}</div> : null}

      <section className="stats-grid">
        <div className="stat-card">
          <span>Products</span>
          <strong>{dashboard?.stats.products ?? 0}</strong>
        </div>
        <div className="stat-card">
          <span>Orders</span>
          <strong>{dashboard?.stats.orders ?? 0}</strong>
        </div>
        <div className="stat-card">
          <span>Revenue</span>
          <strong>{currency(dashboard?.stats.revenue ?? 0)}</strong>
        </div>
        <div className="stat-card">
          <span>Unread messages</span>
          <strong>{dashboard?.stats.unread_messages ?? 0}</strong>
        </div>
      </section>

      <main className="stack">
        <section className="panel">
          <div className="panel-head">
            <div>
              <p className="eyebrow">Recent activity</p>
              <h3>Orders</h3>
            </div>
          </div>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Id</th>
                  <th>Customer</th>
                  <th>Total</th>
                  <th>Status</th>
                  <th>Date</th>
                </tr>
              </thead>
              <tbody>
                {orders.map((order) => (
                  <tr key={order.id}>
                    <td>#{order.id}</td>
                    <td>
                      {order.customer_name}
                      <div className="muted">{order.customer_phone}</div>
                    </td>
                    <td>{currency(order.total)}</td>
                    <td>
                      <select value={order.status} onChange={(event) => updateStatus(order.id, event.target.value)}>
                        <option value="pending">pending</option>
                        <option value="confirmed">confirmed</option>
                        <option value="delivered">delivered</option>
                        <option value="cancelled">cancelled</option>
                      </select>
                    </td>
                    <td>{formatDate(order.created_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="panel">
          <div className="panel-head">
            <div>
              <p className="eyebrow">Inventory</p>
              <h3>Products</h3>
            </div>
            <button className="primary-btn" onClick={seedProducts}>
              Seed defaults
            </button>
          </div>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Product</th>
                  <th>Category</th>
                  <th>Price</th>
                  <th>Stock</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {products.map((product) => (
                  <tr key={product.id}>
                    <td>
                      {product.emoji} {product.name}
                    </td>
                    <td>{product.category}</td>
                    <td>{currency(product.price)}</td>
                    <td>{product.in_stock ? "In stock" : "Out of stock"}</td>
                    <td className="action-row">
                      <button className="ghost-btn" onClick={() => toggleStock(product.id)}>
                        Toggle stock
                      </button>
                      <button className="danger-btn" onClick={() => removeProduct(product.id)}>
                        Delete
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="panel">
          <div className="panel-head">
            <div>
              <p className="eyebrow">Inbox</p>
              <h3>Messages</h3>
            </div>
          </div>
          <div className="message-list">
            {messages.map((message) => (
              <article key={message.id} className={message.is_read ? "message-card" : "message-card unread"}>
                <div className="message-head">
                  <div>
                    <strong>{message.name}</strong>
                    <p>{message.phone || "No phone"}</p>
                  </div>
                  <span>{formatDate(message.created_at)}</span>
                </div>
                <p>{message.message}</p>
                {!message.is_read ? (
                  <button className="ghost-btn" onClick={() => markRead(message.id)}>
                    Mark read
                  </button>
                ) : null}
              </article>
            ))}
          </div>
        </section>
      </main>
    </div>
  );
}

function AdminResetPasswordPage() {
  const navigate = useNavigate();
  const [accessToken, setAccessToken] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const params = getHashParams(window.location.hash);
    const tokenFromHash = params.get("access_token") ?? "";
    const tokenType = params.get("type") ?? "";
    if (tokenType === "recovery" && tokenFromHash) {
      setAccessToken(tokenFromHash);
      return;
    }
    setError("Reset link invalid ya expire ho gaya. Naya link request karo.");
  }, []);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    setInfo("");

    if (!accessToken) {
      setError("Reset token missing hai. Naya email link open karo.");
      return;
    }
    if (password.length < 8) {
      setError("Password kam se kam 8 characters ka hona chahiye.");
      return;
    }
    if (password !== confirmPassword) {
      setError("Password aur confirm password match nahi kar rahe.");
      return;
    }

    setLoading(true);
    try {
      const response = await api<{ message: string }>("/api/admin/reset-password/confirm", {
        method: "POST",
        body: JSON.stringify({ access_token: accessToken, password }),
      });
      setInfo(response.message);
      window.history.replaceState(null, "", "/admin/reset-password");
      window.setTimeout(() => navigate("/login"), 1500);
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : "Password reset failed");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth-shell">
      <div className="auth-card">
        <p className="eyebrow">Admin recovery</p>
        <h2>Reset Password</h2>
        <p className="muted">Email link open karke yahan naya admin password set karo.</p>

        <form className="form-stack" onSubmit={submit}>
          <div className="input-group">
            <label>New Password</label>
            <input
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="Minimum 8 characters"
              required
            />
          </div>
          <div className="input-group">
            <label>Confirm Password</label>
            <input
              type="password"
              value={confirmPassword}
              onChange={(event) => setConfirmPassword(event.target.value)}
              placeholder="Repeat password"
              required
            />
          </div>

          {error ? <div className="error-box">{error}</div> : null}
          {info ? <div className="success-box">{info}</div> : null}

          <button className="primary-btn wide" type="submit" disabled={loading || !accessToken}>
            {loading ? "Updating password..." : "Save New Password"}
          </button>
        </form>

        <NavLink className="admin-link" to="/login">
          Back to admin login
        </NavLink>
      </div>
    </div>
  );
}

function AuthPage({
  setUser,
  setToast,
}: {
  setUser: (u: any) => void;
  setToast: (t: string) => void;
}) {
  const [isLogin, setIsLogin] = useState(true);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const navigate = useNavigate();

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);

    try {
      const endpoint = isLogin ? "/api/auth/login" : "/api/auth/signup";
      const response = await api<{ email: string; access_token: string }>(endpoint, {
        method: "POST",
        body: JSON.stringify({ email, password }),
      });

      const userData = { email: response.email, token: response.access_token };
      localStorage.setItem("freshmart_user", JSON.stringify(userData));
      setUser(userData);
      setToast(isLogin ? "Welcome back!" : "Account created successfully!");
      navigate("/");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Authentication failed");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth-shell">
      <div className="auth-card">
        <p className="eyebrow">{isLogin ? "Welcome back" : "Join FreshMart"}</p>
        <h2>{isLogin ? "User Login" : "Create Account"}</h2>
        <p className="muted">
          {isLogin ? "Access your cart and orders" : "Start your grocery journey with us"}
        </p>

        <form className="form-stack" onSubmit={handleSubmit}>
          <div className="input-group">
            <label>Email Address</label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              placeholder="name@example.com"
            />
          </div>
          <div className="input-group">
            <label>Password</label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              placeholder="••••••••"
            />
          </div>

          {error && <div className="error-box">{error}</div>}

          <button className="primary-btn wide" type="submit" disabled={loading}>
            {loading ? "Please wait..." : isLogin ? "Login" : "Sign Up"}
          </button>
        </form>

        <div style={{ textAlign: "center", marginTop: "20px" }}>
          <p className="muted">
            {isLogin ? "Don't have an account?" : "Already have an account?"}{" "}
            <button
              onClick={() => setIsLogin(!isLogin)}
              className="ghost-btn"
              style={{ padding: "4px 8px", border: "none", background: "none", color: "var(--accent)" }}
            >
              {isLogin ? "Sign Up" : "Login"}
            </button>
          </p>
        </div>
      </div>
    </div>
  );
}

export default App;
