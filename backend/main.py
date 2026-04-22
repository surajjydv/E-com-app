from __future__ import annotations

from collections import Counter

from fastapi import Depends, FastAPI, Header, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from itsdangerous import BadSignature, SignatureExpired, URLSafeTimedSerializer

from config import Settings, get_settings
from schemas import (
    AdminLogin,
    AdminPasswordResetConfirm,
    AdminPasswordResetRequest,
    AdminSession,
    ContactCreate,
    OrderCreate,
    StatusUpdate,
    UserAuth,
    UserSession,
)
from seed_data import SEED_PRODUCTS
from supabase import SupabaseClient


app = FastAPI(title="FreshMart API", version="1.0.0")

settings = get_settings()
app.add_middleware(
    CORSMiddleware,
    allow_origins=[settings.frontend_origin],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

serializer = URLSafeTimedSerializer(settings.admin_session_secret, salt="freshmart-admin")
db = SupabaseClient(settings)


def admin_token(email: str) -> str:
    return serializer.dumps({"email": email})


def require_admin(
    authorization: str | None = Header(default=None),
    cfg: Settings = Depends(get_settings),
) -> str:
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Missing admin token")
    token = authorization.removeprefix("Bearer ").strip()
    try:
        payload = serializer.loads(token, max_age=60 * 60 * 12)
    except SignatureExpired as exc:
        raise HTTPException(status_code=401, detail="Admin session expired") from exc
    except BadSignature as exc:
        raise HTTPException(status_code=401, detail="Invalid admin token") from exc
    email = payload.get("email")
    if email != cfg.admin_email:
        raise HTTPException(status_code=403, detail="Admin access denied")
    return email


@app.get("/api/health")
async def health() -> dict[str, str]:
    return {"status": "ok"}


@app.post("/api/auth/signup", response_model=UserSession)
async def signup(payload: UserAuth) -> UserSession:
    response = await db.signup(payload.email, payload.password)
    user = response.get("user") or {}
    return UserSession(
        id=user.get("id", ""),
        email=user.get("email", ""),
        access_token=response.get("access_token", ""),
    )


@app.post("/api/auth/login", response_model=UserSession)
async def login(payload: UserAuth) -> UserSession:
    response = await db.login(payload.email, payload.password)
    user = response.get("user") or {}
    return UserSession(
        id=user.get("id", ""),
        email=user.get("email", ""),
        access_token=response.get("access_token", ""),
    )


@app.get("/api/store/products")
async def get_products() -> list[dict]:
    rows = await db.select(
        "products",
        columns="id,name,description,price,original_price,category,emoji,badge,in_stock",
        filters={"in_stock": "eq.true", "order": "category.asc,name.asc"},
    )
    return rows or []


@app.post("/api/store/contact")
async def create_contact(payload: ContactCreate) -> dict[str, str]:
    await db.insert("contact_messages", payload.model_dump(), return_rows=False)
    return {"message": "Message sent successfully"}


@app.post("/api/store/orders")
async def create_order(payload: OrderCreate, cfg: Settings = Depends(get_settings)) -> dict:
    products = await db.select(
        "products",
        filters={"id": f"in.({','.join(str(item.product_id) for item in payload.items)})"},
    )
    if not products:
        raise HTTPException(status_code=400, detail="Products not found")

    product_map = {int(product["id"]): product for product in products}
    quantity_map = Counter({item.product_id: item.quantity for item in payload.items})
    missing_ids = [item.product_id for item in payload.items if item.product_id not in product_map]
    if missing_ids:
        raise HTTPException(status_code=400, detail=f"Missing product ids: {missing_ids}")

    subtotal = 0.0
    order_items: list[dict] = []
    for product_id, quantity in quantity_map.items():
        product = product_map[product_id]
        price = float(product["price"])
        subtotal += price * quantity
        order_items.append(
            {
                "product_id": product_id,
                "product_name": product["name"],
                "product_emoji": product.get("emoji", ""),
                "quantity": quantity,
                "unit_price": price,
            }
        )

    order_rows = await db.insert(
        "orders",
        {
            "customer_name": payload.customer_name,
            "customer_phone": payload.customer_phone,
            "subtotal": subtotal,
            "delivery_fee": cfg.delivery_fee,
            "total": subtotal + cfg.delivery_fee,
            "status": "pending",
        },
        return_rows=True,
    )
    order = order_rows[0]
    await db.insert(
        "order_items",
        [{**item, "order_id": order["id"]} for item in order_items],
        return_rows=False,
    )
    return {
        "id": order["id"],
        "customer_name": payload.customer_name,
        "delivery_address": payload.delivery_address,
        "total": order["total"],
    }


@app.post("/api/admin/login", response_model=AdminSession)
async def login(payload: AdminLogin, cfg: Settings = Depends(get_settings)) -> AdminSession:
    if payload.email != cfg.admin_email:
        raise HTTPException(status_code=403, detail="Only the configured admin can login")
    response = await db.login(payload.email, payload.password)
    user = response.get("user") or {}
    if user.get("email") != cfg.admin_email:
        raise HTTPException(status_code=403, detail="Admin email mismatch")
    return AdminSession(token=admin_token(cfg.admin_email), email=cfg.admin_email)


@app.post("/api/admin/reset-password/request")
async def request_admin_password_reset(
    payload: AdminPasswordResetRequest,
    cfg: Settings = Depends(get_settings),
) -> dict[str, str]:
    if payload.email != cfg.admin_email:
        raise HTTPException(status_code=403, detail="Only the configured admin account can be reset")
    redirect_to = f"{cfg.frontend_origin.rstrip('/')}/admin/reset-password"
    await db.request_password_reset(payload.email, redirect_to=redirect_to)
    return {"message": "Password reset link sent to the admin email"}


@app.post("/api/admin/reset-password/confirm")
async def confirm_admin_password_reset(
    payload: AdminPasswordResetConfirm,
    cfg: Settings = Depends(get_settings),
) -> dict[str, str]:
    response = await db.update_password(payload.access_token, payload.password)
    user = response.get("user") or {}
    if user.get("email") != cfg.admin_email:
        raise HTTPException(status_code=403, detail="Password reset is only allowed for the configured admin")
    return {"message": "Admin password updated successfully"}


@app.get("/api/admin/dashboard")
async def get_dashboard(_: str = Depends(require_admin)) -> dict:
    products = await db.select("products", service=True, columns="id")
    orders = await db.select(
        "orders",
        service=True,
        columns="id,total,status,customer_name,customer_phone,created_at",
        filters={"order": "created_at.desc"},
    )
    messages = await db.select("contact_messages", service=True, columns="id,is_read")
    revenue = round(sum(float(order["total"]) for order in orders), 2)
    return {
        "stats": {
            "products": len(products),
            "orders": len(orders),
            "messages": len(messages),
            "revenue": revenue,
            "unread_messages": sum(1 for row in messages if not row.get("is_read")),
        },
        "recent_orders": orders[:5],
    }


@app.get("/api/admin/orders")
async def get_orders(_: str = Depends(require_admin)) -> list[dict]:
    return await db.select("orders", service=True, filters={"order": "created_at.desc"})


@app.get("/api/admin/orders/{order_id}")
async def get_order(order_id: int, _: str = Depends(require_admin)) -> dict:
    orders = await db.select("orders", service=True, filters={"id": f"eq.{order_id}"})
    if not orders:
        raise HTTPException(status_code=404, detail="Order not found")
    items = await db.select(
        "order_items",
        service=True,
        filters={"order_id": f"eq.{order_id}", "order": "id.asc"},
    )
    return {"order": orders[0], "items": items}


@app.patch("/api/admin/orders/{order_id}/status")
async def update_order_status(order_id: int, payload: StatusUpdate, _: str = Depends(require_admin)) -> dict:
    rows = await db.patch("orders", {"status": payload.status}, filters={"id": f"eq.{order_id}"})
    if not rows:
        raise HTTPException(status_code=404, detail="Order not found")
    return rows[0]


@app.get("/api/admin/products")
async def get_admin_products(_: str = Depends(require_admin)) -> list[dict]:
    return await db.select("products", service=True, filters={"order": "category.asc,name.asc"})


@app.post("/api/admin/products/seed")
async def seed_products(_: str = Depends(require_admin)) -> dict:
    existing = await db.select("products", service=True, columns="name")
    existing_names = {row["name"] for row in existing}
    to_insert = [row for row in SEED_PRODUCTS if row["name"] not in existing_names]
    if not to_insert:
        return {"inserted": 0}
    await db.insert("products", to_insert, service=True, return_rows=False)
    return {"inserted": len(to_insert)}


@app.patch("/api/admin/products/{product_id}/stock")
async def update_stock(product_id: int, _: str = Depends(require_admin)) -> dict:
    current = await db.select("products", service=True, filters={"id": f"eq.{product_id}"})
    if not current:
        raise HTTPException(status_code=404, detail="Product not found")
    product = current[0]
    rows = await db.patch(
        "products",
        {"in_stock": not bool(product["in_stock"])},
        filters={"id": f"eq.{product_id}"},
    )
    return rows[0]


@app.delete("/api/admin/products/{product_id}")
async def delete_product(product_id: int, _: str = Depends(require_admin)) -> dict:
    rows = await db.delete("products", filters={"id": f"eq.{product_id}"})
    if not rows:
        raise HTTPException(status_code=404, detail="Product not found")
    return {"deleted": product_id}


@app.get("/api/admin/messages")
async def get_messages(_: str = Depends(require_admin)) -> list[dict]:
    return await db.select("contact_messages", service=True, filters={"order": "created_at.desc"})


@app.patch("/api/admin/messages/{message_id}/read")
async def mark_message_read(message_id: int, _: str = Depends(require_admin)) -> dict:
    rows = await db.patch("contact_messages", {"is_read": True}, filters={"id": f"eq.{message_id}"})
    if not rows:
        raise HTTPException(status_code=404, detail="Message not found")
    return rows[0]
