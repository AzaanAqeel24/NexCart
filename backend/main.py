"""NexCart's local demonstration API. Run with uvicorn backend.main:app."""
import hashlib
import hmac
import json
import os
import secrets
import time
from contextlib import asynccontextmanager
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from fastapi import FastAPI, HTTPException, Request, Response
from pydantic import BaseModel, Field
from sqlalchemy import (Boolean, Column, Float, Integer, JSON, MetaData, String,
                        Table, create_engine, func, select, update, delete, insert)
from sqlalchemy.exc import IntegrityError
from sqlalchemy.pool import StaticPool, NullPool
from sqlalchemy import text
from starlette.concurrency import run_in_threadpool

ROOT = Path(__file__).resolve().parent.parent
DB_DIR = ROOT / "backend" / "data"
ON_VERCEL = os.getenv("VERCEL") == "1"
DATABASE_URL = os.getenv("NEXCART_DATABASE_URL") or (os.getenv("POSTGRES_URL") or os.getenv("DATABASE_URL") if ON_VERCEL else None)
if ON_VERCEL and not (DATABASE_URL or "").startswith(("postgres://", "postgresql://", "postgresql+psycopg://")):
    raise RuntimeError("Configure a persistent PostgreSQL database for hosted NexCart.")
if not DATABASE_URL:
    DB_DIR.mkdir(exist_ok=True)
    DATABASE_URL = f"sqlite:///{(DB_DIR / 'nexcart.db').as_posix()}"
if DATABASE_URL.startswith(("postgresql://", "postgres://")):
    DATABASE_URL = "postgresql+psycopg://" + DATABASE_URL.split("://", 1)[1]
engine_options = {"pool_pre_ping": True}
if ON_VERCEL:
    # Use the managed provider's pooler rather than per-instance connection pools.
    engine_options["poolclass"] = NullPool
    engine_options["connect_args"] = {"connect_timeout": 8}
if DATABASE_URL.startswith("sqlite"):
    engine_options["connect_args"] = {"check_same_thread": False}
    if ":memory:" in DATABASE_URL:
        engine_options["poolclass"] = StaticPool
engine = create_engine(DATABASE_URL, **engine_options)
metadata = MetaData()
users = Table("users", metadata,
    Column("id", String(40), primary_key=True), Column("name", String(100), nullable=False),
    Column("email", String(254), unique=True, nullable=False), Column("password_hash", String(256), nullable=False),
    Column("admin", Boolean, default=False, nullable=False),
    Column("cart", JSON, nullable=False), Column("wishlist", JSON, nullable=False))
sessions = Table("sessions", metadata,
    Column("token_hash", String(64), primary_key=True), Column("user_id", String(40), nullable=False),
    Column("expires", Float, nullable=False))
products = Table("products", metadata, Column("id", Integer, primary_key=True, autoincrement=False),
    Column("data", JSON, nullable=False), Column("stock", Integer, nullable=False), Column("active", Boolean, nullable=False))
orders = Table("orders", metadata, Column("id", String(40), primary_key=True),
    Column("user_id", String(40), nullable=False, index=True), Column("created_at", String(40), nullable=False),
    Column("data", JSON, nullable=False), Column("status", String(40), nullable=False))

SESSION_COOKIE = "nexcart_session"
SESSION_TTL = 7 * 24 * 3600
SECURE_COOKIE = ON_VERCEL or os.getenv("NEXCART_SECURE_COOKIE", "0") == "1"
INIT_LOCK = __import__("threading").Lock()
INITIALIZED = False
RATE_LIMIT: dict[str, list[float]] = {}
RATE_LOCK = __import__("threading").Lock()
CURRENCY = 280

def password_digest(password: str, salt: str | None = None) -> str:
    salt = salt or secrets.token_hex(16)
    value = hashlib.pbkdf2_hmac("sha256", password.encode(), bytes.fromhex(salt), 600_000)
    return f"{salt}:{value.hex()}"

def check_password(password: str, stored: str) -> bool:
    return hmac.compare_digest(password_digest(password, stored.split(":")[0]), stored)

def digest_token(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()

def initialize():
    # A transaction-scoped advisory lock prevents concurrent serverless cold
    # starts from racing to create or seed the same managed database.
    global INITIALIZED
    with INIT_LOCK:
        with engine.begin() as conn:
            if engine.dialect.name == "postgresql":
                conn.execute(text("SELECT pg_advisory_xact_lock(91302417)"))
            metadata.create_all(conn)
            if conn.scalar(select(func.count()).select_from(products)) == 0:
                stock = json.loads((ROOT / "src" / "services" / "dummyjsonSnapshot.json").read_text(encoding="utf-8"))
                conn.execute(insert(products), [{"id": p["id"], "stock": p["stock"], "data": p, "active": True} for p in stock])
        INITIALIZED = True

def ensure_initialized():
    if not INITIALIZED:
        initialize()

@asynccontextmanager
async def lifespan(app):
    initialize()
    yield

app = FastAPI(title="NexCart API", version="1.0.0", lifespan=lifespan)

@app.middleware("http")
async def same_origin(request: Request, call_next):
    if ON_VERCEL:
        try:
            await run_in_threadpool(ensure_initialized)
        except Exception:
            from fastapi.responses import JSONResponse
            return JSONResponse({"detail": "The hosted database is not available yet."}, status_code=503, headers={"Cache-Control":"no-store"})
    # The React dev server proxies /api. Restrict browser writes to its own origin.
    if request.method not in {"GET", "HEAD", "OPTIONS"}:
        origin = request.headers.get("origin")
        expected = os.getenv("NEXCART_APP_ORIGIN", "")
        allowed = {expected, str(request.base_url).rstrip("/"),
                   "http://localhost:5173", "http://127.0.0.1:5173",
                   "http://localhost:5174", "http://127.0.0.1:5174"}
        if SECURE_COOKIE:
            allowed = {expected.rstrip("/")} if expected else set()
            if ON_VERCEL:
                allowed.add("https://nexcart-shop-pk.vercel.app")
                # Deployment hostname is injected by Vercel, never taken from headers.
                if os.getenv("VERCEL_URL"):
                    allowed.add("https://" + os.environ["VERCEL_URL"])
            elif not expected:
                allowed.add(str(request.base_url).rstrip("/"))
        if origin and origin not in allowed:
            from fastapi.responses import JSONResponse
            return JSONResponse({"detail": "Cross-origin write blocked"}, status_code=403)
    response = await call_next(request)
    if request.url.path.startswith("/api"):
        response.headers["X-Content-Type-Options"] = "nosniff"
        if request.url.path not in {"/api/products", "/api/health"}:
            response.headers["Cache-Control"] = "no-store"
    return response

class Signup(BaseModel):
    name: str = Field(min_length=2, max_length=100)
    email: str = Field(min_length=5, max_length=254, pattern=r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
    password: str = Field(min_length=10, max_length=128)

class Login(BaseModel):
    email: str = Field(max_length=254)
    password: str = Field(min_length=1, max_length=128)

class CartLine(BaseModel):
    id: int = Field(gt=0)
    quantity: int = Field(ge=1, le=100)

class StoreState(BaseModel):
    user_id: str | None = None
    cart: list[CartLine] = Field(default_factory=list, max_length=100)
    wishlist: list[int] = Field(default_factory=list, max_length=200)

class Checkout(BaseModel):
    items: list[CartLine] = Field(min_length=1, max_length=100)

class ProductInput(BaseModel):
    title: str = Field(min_length=2, max_length=160)
    description: str = Field(min_length=5, max_length=2000)
    category: str = Field(min_length=2, max_length=80, pattern=r"^[a-z0-9-]+$")
    brand: str = Field(default="", max_length=100)
    price: float = Field(gt=0, le=1_000_000, allow_inf_nan=False)
    discountPercentage: float = Field(default=0, ge=0, le=90, allow_inf_nan=False)
    stock: int = Field(ge=0, le=1_000_000)
    thumbnail: str = Field(default="", max_length=1000, pattern=r"^(https://[^\s]+)?$")
    active: bool = True

class StatusInput(BaseModel):
    status: str = Field(pattern=r"^(Demo order placed|Processing|Shipped|Delivered)$")

def auth_rate_limit(request: Request, email: str):
    key = f"{request.client.host if request.client else 'unknown'}:{email.lower().strip()}"
    now = time.time()
    with RATE_LOCK:
        if len(RATE_LIMIT) > 2000:
            for k in list(RATE_LIMIT):
                if not any(t > now-300 for t in RATE_LIMIT[k]):
                    RATE_LIMIT.pop(k, None)
        attempts = [t for t in RATE_LIMIT.get(key, []) if t > now - 300]
        if len(attempts) >= 10:
            raise HTTPException(429, "Too many attempts. Try again in five minutes.")
        RATE_LIMIT[key] = attempts + [now]

def current_user(request: Request, conn, required=True):
    token = request.cookies.get(SESSION_COOKIE)
    user = None
    if token:
        session = conn.execute(select(sessions).where(sessions.c.token_hash == digest_token(token), sessions.c.expires > time.time())).mappings().first()
        if session:
            user = conn.execute(select(users).where(users.c.id == session["user_id"])).mappings().first()
    if not user and required:
        raise HTTPException(401, "Please sign in.")
    return user

def admin_user(request, conn):
    user = current_user(request, conn)
    if not user["admin"]:
        raise HTTPException(403, "Admin access required.")
    return user

def product_view(row):
    return {**row["data"], "id": row["id"], "stock": row["stock"], "active": row["active"]}

def selected_products(conn, ids):
    if not ids:
        return {}
    return {r["id"]: product_view(r) for r in conn.execute(select(products).where(products.c.id.in_(ids), products.c.active == True)).mappings()}

def view_user(conn, user):
    cart = user["cart"] or []
    wishlist = user["wishlist"] or []
    data = selected_products(conn, [p["id"] for p in cart] + wishlist)
    return {
        "user": {"id": user["id"], "name": user["name"], "email": user["email"], "admin": user["admin"]},
        "cart": [{**data[p["id"]], "quantity": min(p["quantity"], data[p["id"]]["stock"])}
                 for p in cart if p["id"] in data and data[p["id"]]["stock"] > 0],
        "wishlist": [data[i] for i in wishlist if i in data],
    }

def start_session(conn, response, user):
    value = secrets.token_urlsafe(32)
    conn.execute(delete(sessions).where(sessions.c.expires <= time.time()))
    conn.execute(insert(sessions).values(token_hash=digest_token(value), user_id=user["id"], expires=time.time()+SESSION_TTL))
    response.set_cookie(SESSION_COOKIE, value, httponly=True, secure=SECURE_COOKIE, samesite="strict",
                        max_age=SESSION_TTL, path="/")
    return view_user(conn, user)

def add_user(conn, name, email, password, admin=False):
    if len(password) < 10 or len(password) > 128:
        raise ValueError("Use a password between 10 and 128 characters.")
    record = dict(id=secrets.token_hex(16), name=name.strip(), email=email.strip().lower(),
                  password_hash=password_digest(password), admin=admin, cart=[], wishlist=[])
    conn.execute(insert(users).values(**record))
    return record

@app.get("/api/health")
def health():
    with engine.connect() as conn:
        count = conn.scalar(select(func.count()).select_from(products).where(products.c.active == True))
    return {"status": "ok", "database": engine.dialect.name, "products": count}

@app.get("/api/products")
def catalogue():
    with engine.connect() as conn:
        return {"products": [product_view(row) for row in conn.execute(select(products).where(products.c.active == True).order_by(products.c.id)).mappings()]}

@app.get("/api/products/{product_id}")
def detail(product_id: int):
    with engine.connect() as conn:
        row = conn.execute(select(products).where(products.c.id == product_id, products.c.active == True)).mappings().first()
        if not row:
            raise HTTPException(404, "Product not found.")
        return product_view(row)

@app.post("/api/auth/register", status_code=201)
def register(data: Signup, request: Request, response: Response):
    auth_rate_limit(request, data.email)
    if not data.name.strip() or len(data.name.strip()) < 2:
        raise HTTPException(422, "Enter a valid name.")
    try:
        with engine.begin() as conn:
            user = add_user(conn, data.name, data.email, data.password)
            return start_session(conn, response, user)
    except IntegrityError:
        raise HTTPException(409, "An account already exists with this email.")

@app.post("/api/auth/login")
def login(data: Login, request: Request, response: Response):
    auth_rate_limit(request, data.email)
    with engine.begin() as conn:
        user = conn.execute(select(users).where(users.c.email == data.email.lower().strip())).mappings().first()
        if not user or not check_password(data.password, user["password_hash"]):
            raise HTTPException(401, "Invalid email or password.")
        return start_session(conn, response, user)

@app.post("/api/auth/logout")
def logout(request: Request, response: Response):
    token = request.cookies.get(SESSION_COOKIE)
    if token:
        with engine.begin() as conn:
            conn.execute(delete(sessions).where(sessions.c.token_hash == digest_token(token)))
    response.delete_cookie(SESSION_COOKIE, path="/", secure=SECURE_COOKIE, httponly=True, samesite="strict")
    return {"ok": True}

@app.get("/api/auth/me")
def me(request: Request):
    with engine.connect() as conn:
        user = current_user(request, conn, required=False)
        return view_user(conn, user) if user else {"user": None, "cart": [], "wishlist": []}

@app.put("/api/state")
def save_state(data: StoreState, request: Request):
    with engine.begin() as conn:
        user = current_user(request, conn)
        if data.user_id is not None and data.user_id != user["id"]:
            raise HTTPException(403, "Account changed; state was not saved.")
        ids = list(dict.fromkeys([p.id for p in data.cart] + data.wishlist))
        records = selected_products(conn, ids)
        cart = {}
        for p in data.cart:
            if p.id in records and records[p.id]["stock"] > 0:
                cart[p.id] = min(p.quantity, records[p.id]["stock"])
        wishlist = [i for i in dict.fromkeys(data.wishlist) if i in records]
        conn.execute(update(users).where(users.c.id == user["id"]).values(
            cart=[{"id": i, "quantity": q} for i,q in cart.items()], wishlist=wishlist))
    return {"ok": True}

def prices(product, quantity):
    # Integer PKR totals are authoritative. Match the storefront's nearest-10 pricing.
    usd = float(product["price"]) * (1 - float(product.get("discountPercentage", 0)) / 100)
    return int(usd * CURRENCY * quantity / 10 + .5) * 10

@app.post("/api/orders", status_code=201)
def checkout(data: Checkout, request: Request):
    with engine.begin() as conn:
        user = current_user(request, conn)
        ids = [p.id for p in data.items]
        if len(ids) != len(set(ids)):
            raise HTTPException(422, "Duplicate products in cart.")
        records = selected_products(conn, ids)
        subtotal = 0
        lines = []
        for line in sorted(data.items, key=lambda p:p.id):
            product = records.get(line.id)
            if not product:
                raise HTTPException(409, "An item is no longer available.")
            result = conn.execute(update(products).where(products.c.id == line.id, products.c.active == True,
                products.c.stock >= line.quantity).values(stock=products.c.stock-line.quantity))
            if result.rowcount != 1:
                raise HTTPException(409, f"Insufficient stock for {product['title']}.")
            subtotal += prices(product, line.quantity)
            lines.append({**product, "quantity": line.quantity})
        shipping = 0 if subtotal >= 10000 else 350
        order_id = "NX-" + secrets.token_hex(5).upper()
        created = datetime.now(timezone.utc).isoformat()
        status = "Demo order placed"
        result = {"id": order_id, "createdAt": created, "items": lines, "subtotal": subtotal/CURRENCY,
                  "shipping": shipping/CURRENCY, "total": (subtotal+shipping)/CURRENCY, "totalPkr": subtotal+shipping,
                  "payment": "cod-demo", "status": status}
        conn.execute(insert(orders).values(id=order_id, user_id=user["id"], created_at=created, data=result, status=status))
        conn.execute(update(users).where(users.c.id == user["id"]).values(cart=[]))
        return result

@app.get("/api/orders")
def list_orders(request: Request):
    with engine.connect() as conn:
        user = current_user(request, conn)
        return [{**row["data"], "status": row["status"]} for row in conn.execute(
            select(orders).where(orders.c.user_id == user["id"]).order_by(orders.c.created_at.desc())).mappings()]

@app.get("/api/admin/products")
def admin_products(request: Request):
    with engine.connect() as conn:
        admin_user(request, conn)
        return [product_view(row) for row in conn.execute(select(products).order_by(products.c.id)).mappings()]

def product_payload(data: ProductInput, previous=None):
    old = previous or {}
    payload = {**old, **data.model_dump(exclude={"active", "stock"})}
    if data.thumbnail != old.get("thumbnail"):
        payload["images"] = [data.thumbnail] if data.thumbnail else []
    payload.setdefault("rating", 0)
    payload.setdefault("reviews", [])
    return payload

@app.post("/api/admin/products", status_code=201)
def create_product(data: ProductInput, request: Request):
    try:
        with engine.begin() as conn:
            admin_user(request, conn)
            product_id = (conn.scalar(select(func.max(products.c.id))) or 0) + 1
            payload = product_payload(data)
            conn.execute(insert(products).values(id=product_id, data=payload, stock=data.stock, active=data.active))
            return {**payload, "id": product_id, "stock": data.stock, "active": data.active}
    except IntegrityError:
        raise HTTPException(409, "Another product was created at the same time; retry.")

@app.put("/api/admin/products/{product_id}")
def update_product(product_id: int, data: ProductInput, request: Request):
    with engine.begin() as conn:
        admin_user(request, conn)
        row = conn.execute(select(products).where(products.c.id == product_id)).mappings().first()
        if not row:
            raise HTTPException(404, "Product not found.")
        payload = product_payload(data, row["data"])
        conn.execute(update(products).where(products.c.id == product_id).values(data=payload, stock=data.stock, active=data.active))
        return {**payload, "id": product_id, "stock": data.stock, "active": data.active}

@app.get("/api/admin/orders")
def admin_orders(request: Request):
    with engine.connect() as conn:
        admin_user(request, conn)
        return [{**row["data"], "status": row["status"]} for row in conn.execute(select(orders).order_by(orders.c.created_at.desc())).mappings()]

@app.patch("/api/admin/orders/{order_id}")
def admin_order_status(order_id: str, data: StatusInput, request: Request):
    with engine.begin() as conn:
        admin_user(request, conn)
        result = conn.execute(update(orders).where(orders.c.id == order_id).values(status=data.status))
        if result.rowcount != 1:
            raise HTTPException(404, "Order not found.")
    return {"ok": True}

if __name__ == "__main__":
    # Explicit, local CLI action: an existing customer cannot elevate themselves through the API.
    import getpass
    import sys
    if len(sys.argv) != 2 or sys.argv[1] != "create-admin":
        raise SystemExit("Usage: python -m backend.main create-admin")
    initialize()
    name = input("Admin name: ").strip()
    email = input("Admin email: ").strip()
    password = getpass.getpass("Admin password (10+ characters): ")
    if password != getpass.getpass("Confirm password: "):
        raise SystemExit("Passwords do not match.")
    try:
        with engine.begin() as conn:
            add_user(conn, name, email, password, admin=True)
        print("Admin created.")
    except IntegrityError:
        raise SystemExit("An account with that email already exists. Choose a separate admin email.")
