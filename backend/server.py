"""TechSMM mobile backend: FastAPI + MongoDB port of the TechSMM Express panel.

Preserves the panel's business logic: provider catalogue (my.techsmm.com/api/v2 style),
retail pricing (provider USD rate x USD->TZS rate x markup), wallet debits with refunds,
order status sync, Snippe mobile-money deposits, tickets, child panels and reseller API.
"""
import asyncio
import hashlib
import hmac
import logging
import math
import os
import re
import secrets
import time
from contextlib import suppress
from datetime import datetime, timezone, timedelta
from pathlib import Path
from typing import Optional

import bcrypt
import httpx
import jwt
from dotenv import load_dotenv
from fastapi import APIRouter, Depends, FastAPI, Header, HTTPException, Request
from motor.motor_asyncio import AsyncIOMotorClient
from pydantic import BaseModel
from pymongo import ASCENDING, DESCENDING, IndexModel, ReturnDocument
from starlette.middleware.cors import CORSMiddleware

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / ".env")

from emailer import code_email_html, receipt_email_html, send_email  # noqa: E402

logging.basicConfig(level=logging.INFO, format="%(asctime)s - %(name)s - %(levelname)s - %(message)s")
logger = logging.getLogger("techsmm")

client = AsyncIOMotorClient(os.environ["MONGO_URL"])
db = client[os.environ["DB_NAME"]]

JWT_SECRET = os.environ["JWT_SECRET"]
BRAND = "TechSMM"
MARKUP = float(os.environ.get("MARKUP_MULTIPLIER") or 3)
FALLBACK_RATE = float(os.environ.get("FALLBACK_EXCHANGE_RATE") or 2500)
MIN_DEPOSIT = int(os.environ.get("MIN_DEPOSIT_TZS") or 1000)
MAX_DEPOSIT = int(os.environ.get("MAX_DEPOSIT_TZS") or 100000000)
SNIPPE_MIN = 500
SNIPPE_BASE = "https://api.snippe.sh"
RATE_REFRESH_S = 3600
SERVICES_REFRESH_S = 6 * 3600
ORDER_POLL_S = 60
OPEN_STATUSES = ["Pending", "Processing", "In progress"]
ALLOWED_STATUSES = {"Pending", "Processing", "In progress", "Completed", "Partial", "Canceled"}
REFERRAL_REWARD = 1000
ADMIN_EMAIL = (os.environ.get("ADMIN_EMAIL") or "demo@techsmm.app").strip().lower()
LANGUAGES = {"en", "sw", "ru", "tr", "bp", "ko", "ar", "bn"}
PAYMENT_METHODS = [{"id": "snippe", "label": "Mobile money — M-Pesa, Airtel, Mixx by Yas, Halotel",
                    "currency": "TZS", "providers": ["M-Pesa", "Airtel Money", "Mixx by Yas", "Halotel"]}]


def provider_url() -> str:
    return (os.environ.get("TECHSMM_API_URL") or "").strip() or "https://my.techsmm.com/api/v2"


def provider_key() -> str:
    return (os.environ.get("TECHSMM_API_KEY") or "").strip()


def snippe_key() -> str:
    return (os.environ.get("SNIPPE_API_KEY") or "").strip()


def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


INDEXES: dict[str, list[IndexModel]] = {
    "users": [IndexModel([("id", ASCENDING)], unique=True, name="id"),
              IndexModel([("email", ASCENDING)], unique=True, name="email"),
              IndexModel([("username_lower", ASCENDING)], unique=True, name="username"),
              IndexModel([("api_key", ASCENDING)], unique=True, sparse=True, name="api_key")],
    "orders": [IndexModel([("id", ASCENDING)], unique=True, name="id"),
               IndexModel([("user_id", ASCENDING), ("created_at", DESCENDING)], name="user_created"),
               IndexModel([("status", ASCENDING)], name="status")],
    "deposits": [IndexModel([("id", ASCENDING)], unique=True, name="id"),
                 IndexModel([("user_id", ASCENDING), ("created_at", DESCENDING)], name="user_created"),
                 IndexModel([("provider_reference", ASCENDING)], sparse=True, name="ref")],
    "tickets": [IndexModel([("id", ASCENDING)], unique=True, name="id"),
                IndexModel([("user_id", ASCENDING), ("updated_at", DESCENDING)], name="user_updated")],
    "ticket_messages": [IndexModel([("ticket_id", ASCENDING), ("created_at", ASCENDING)], name="ticket")],
    "notifications": [IndexModel([("user_id", ASCENDING), ("created_at", DESCENDING)], name="user_created")],
    "service_updates": [IndexModel([("id", DESCENDING)], name="id")],
    "codes": [IndexModel([("user_id", ASCENDING), ("purpose", ASCENDING)], name="user_purpose")],
    "child_panels": [IndexModel([("parent_user_id", ASCENDING)], name="parent"),
                     IndexModel([("user_id", ASCENDING)], name="user")],
}


async def ensure_indexes() -> None:
    for collection, models in INDEXES.items():
        for model in models:
            try:
                await db[collection].create_indexes([model])
            except Exception as exc:
                logger.error("ensure_indexes(%s.%s): %s", collection, model.document["name"], exc)


async def next_id(name: str) -> int:
    doc = await db.counters.find_one_and_update({"_id": name}, {"$inc": {"seq": 1}}, upsert=True,
                                                return_document=ReturnDocument.AFTER)
    return int(doc["seq"])


# ─── Rate limiting (per IP, in memory) ───────────────────────
_buckets: dict[str, tuple[float, int]] = {}


def rate_limit(key: str, max_hits: int, window_s: int):
    now = time.time()
    started, count = _buckets.get(key, (now, 0))
    if now - started >= window_s:
        started, count = now, 0
    count += 1
    _buckets[key] = (started, count)
    if count > max_hits:
        raise HTTPException(429, "Too many requests. Please try again later.")


def client_ip(request: Request) -> str:
    fwd = request.headers.get("x-forwarded-for", "")
    return fwd.split(",")[0].strip() if fwd else (request.client.host if request.client else "unknown")


# ─── Validation ──────────────────────────────────────────────
EMAIL_RE = re.compile(r"^[^\s@]+@[^\s@]+\.[^\s@]+$")


def validate_password(pw: str) -> Optional[str]:
    if len(pw) < 8 or len(pw) > 128:
        return "Password must be 8 to 128 characters"
    if not re.search(r"[a-z]", pw) or not re.search(r"[A-Z]", pw) or not re.search(r"\d", pw):
        return "Password must include uppercase, lowercase, and a number"
    return None


def hash_pw(pw: str) -> str:
    return bcrypt.hashpw(pw.encode(), bcrypt.gensalt(12)).decode()


def check_pw(pw: str, hashed: str) -> bool:
    try:
        return bcrypt.checkpw(pw.encode(), hashed.encode())
    except ValueError:
        return False


def public_user(u: dict) -> dict:
    return {"id": u["id"], "username": u["username"], "email": u["email"],
            "balance_tzs": round(float(u.get("balance_tzs", 0)), 2), "role": u.get("role", "user"),
            "status": u.get("status", "active"), "language": u.get("language", "en"),
            "timezone": u.get("timezone", 10800), "email_verified": bool(u.get("email_verified")),
            "notification_prefs": {**default_prefs(), **(u.get("notification_prefs") or {})},
            "has_api_key": bool(u.get("api_key")), "created_at": u.get("created_at"),
            "referral_code": u.get("referral_code")}


def default_prefs() -> dict:
    return {"orders": True, "payments": True, "account": True, "announcements": True, "support": True, "receipts": True}


_bg_tasks: set = set()


def spawn(coro):
    """Run a background coroutine and keep a reference so it isn't garbage-collected mid-send."""
    task = asyncio.create_task(coro)
    _bg_tasks.add(task)
    task.add_done_callback(_bg_tasks.discard)


TZ_OFFSET = timedelta(hours=3)  # Tanzania (EAT, UTC+3)


def tz_day(iso: str) -> str:
    return (datetime.fromisoformat(iso) + TZ_OFFSET).date().isoformat()


async def send_receipt(user_id: int, kind: str, ref_id: int, title: str, rows: list[tuple[str, str]], total: str):
    """Email a branded receipt; never blocks or breaks the money flow."""
    try:
        u = await db.users.find_one({"id": user_id}, {"_id": 0, "email": 1, "username": 1, "notification_prefs": 1})
        if not u or (u.get("notification_prefs") or {}).get("receipts", True) is False:
            return
        await send_email(to=[u["email"]], subject=f"{BRAND} receipt · {title}",
                         html=receipt_email_html(u["username"], title, rows, total),
                         idempotency_key=f"receipt-{kind}-{ref_id}")
    except Exception as e:
        logger.warning("Receipt email failed for %s %s: %s", kind, ref_id, e)


def make_token(u: dict) -> str:
    payload = {"id": u["id"], "tv": int(u.get("token_version", 0)),
               "exp": datetime.now(timezone.utc) + timedelta(days=30)}
    return jwt.encode(payload, JWT_SECRET, algorithm="HS256")


async def current_user(authorization: str = Header(default="")) -> dict:
    token = authorization[7:] if authorization.startswith("Bearer ") else ""
    if not token:
        raise HTTPException(401, "Not authenticated")
    try:
        decoded = jwt.decode(token, JWT_SECRET, algorithms=["HS256"])
    except jwt.ExpiredSignatureError:
        raise HTTPException(401, "Session expired. Please sign in again.")
    except jwt.PyJWTError:
        raise HTTPException(401, "Invalid token")
    user = await db.users.find_one({"id": decoded.get("id")}, {"_id": 0})
    if not user:
        raise HTTPException(401, "Invalid token")
    if int(decoded.get("tv", 0)) != int(user.get("token_version", 0)):
        raise HTTPException(401, "Session expired. Please sign in again.")
    if user.get("status") != "active":
        raise HTTPException(403, "Account is suspended. Contact support.")
    return user


def optional_user_id(authorization: str) -> Optional[int]:
    token = authorization[7:] if authorization and authorization.startswith("Bearer ") else ""
    if not token:
        return None
    try:
        return jwt.decode(token, JWT_SECRET, algorithms=["HS256"]).get("id")
    except jwt.PyJWTError:
        return None


async def notify(user_id: int, kind: str, title: str, body: str, ref: Optional[dict] = None):
    user = await db.users.find_one({"id": user_id}, {"_id": 0, "notification_prefs": 1})
    prefs = (user or {}).get("notification_prefs") or default_prefs()
    if prefs.get(kind, True) is False:
        return
    await db.notifications.insert_one({"id": secrets.token_hex(8), "user_id": user_id, "kind": kind,
                                       "title": title, "body": body, "ref": ref or {}, "read": False,
                                       "created_at": now_iso()})


async def audit(actor: Optional[int], action: str, entity: str, entity_id):
    await db.audit_logs.insert_one({"actor_user_id": actor, "action": action, "entity_type": entity,
                                    "entity_id": str(entity_id), "created_at": now_iso()})


# ─── Exchange rate ───────────────────────────────────────────
async def stored_rate() -> float:
    doc = await db.cache.find_one({"_id": "fx"})
    return float(doc["rate"]) if doc and doc.get("rate") else FALLBACK_RATE


async def refresh_rate(force: bool = False) -> float:
    doc = await db.cache.find_one({"_id": "fx"})
    if doc and not force and time.time() - doc.get("ts", 0) < RATE_REFRESH_S:
        return float(doc["rate"])
    try:
        async with httpx.AsyncClient(timeout=10) as c:
            r = await c.get("https://open.er-api.com/v6/latest/USD")
        rate = float(r.json().get("rates", {}).get("TZS") or 0)
        if rate > 0:
            await db.cache.update_one({"_id": "fx"}, {"$set": {"rate": rate, "ts": time.time()}}, upsert=True)
            return rate
    except Exception as e:  # network failure keeps last known rate
        logger.warning("Exchange rate fetch failed: %s", e)
    return float(doc["rate"]) if doc else FALLBACK_RATE


# ─── Provider API ────────────────────────────────────────────
class ProviderNotConfigured(Exception):
    pass


async def provider_api(action: str, **params) -> object:
    key = provider_key()
    if not key:
        raise ProviderNotConfigured()
    async with httpx.AsyncClient(timeout=20) as c:
        r = await c.post(provider_url(), data={"key": key, "action": action, **{k: str(v) for k, v in params.items()}})
    if r.status_code >= 400:
        raise RuntimeError(f"Provider returned HTTP {r.status_code}")
    data = r.json()
    if isinstance(data, dict) and data.get("error"):
        raise RuntimeError(f"Provider error: {data['error']}")
    return data


def normalize_service(s: dict) -> dict:
    return {"service": int(s.get("service")), "name": str(s.get("name") or ""), "type": str(s.get("type") or "Default"),
            "rate": str(s.get("rate") if s.get("rate") is not None else "0"), "min": int(float(s.get("min") or 0)),
            "max": int(float(s.get("max") or 0)), "refill": bool(s.get("refill")), "cancel": bool(s.get("cancel")),
            "category": str(s.get("category") or "Uncategorized"),
            "description": str(s.get("description") or s.get("desc") or "")}


async def get_services(force: bool = False) -> list[dict]:
    cached = await db.cache.find_one({"_id": "services"})
    if cached and not force and time.time() - cached.get("ts", 0) < SERVICES_REFRESH_S:
        return cached["data"]
    try:
        raw = await provider_api("services")
    except ProviderNotConfigured:
        if cached:
            return cached["data"]
        raise
    except Exception:
        if cached:
            return cached["data"]
        raise
    if not isinstance(raw, list):
        raise RuntimeError("Provider returned an unexpected catalogue")
    normalized = [normalize_service(s) for s in raw if s.get("service") is not None]
    await db.cache.update_one({"_id": "services"}, {"$set": {"data": normalized, "ts": time.time()}}, upsert=True)
    await record_service_updates(normalized, cached["data"] if cached else None)
    return normalized


async def record_service_updates(nxt: list[dict], prev: Optional[list[dict]]):
    if prev is None:  # first snapshot: remember ids, no noise
        return
    prev_by = {s["service"]: s for s in prev}
    next_ids = {s["service"] for s in nxt}
    events = []
    for s in nxt:
        before = prev_by.get(s["service"])
        if not before:
            events.append(("new", s["service"], f"New service added: {s['name']}", None, s["rate"]))
        elif str(before["rate"]) != str(s["rate"]):
            up = float(s["rate"]) > float(before["rate"])
            events.append(("increased" if up else "decreased", s["service"],
                           f"Price {'increased' if up else 'decreased'}: {s['name']}", before["rate"], s["rate"]))
    for s in prev:
        if s["service"] not in next_ids:
            events.append(("disabled", s["service"], f"Service disabled: {s['name']}", s["rate"], None))
    for kind, sid, msg, old, new in events[:200]:
        await db.service_updates.insert_one({"id": await next_id("service_updates"), "service_id": sid, "kind": kind,
                                             "message": msg, "old_rate": old, "new_rate": new, "created_at": now_iso()})


async def reseller_multiplier(user_id: Optional[int]) -> float:
    if not user_id:
        return 1.0
    panel = await db.child_panels.find_one({"user_id": user_id}, {"_id": 0})
    m = float((panel or {}).get("price_multiplier") or 1)
    return m if 1 <= m <= 20 else 1.0


def retail_rate_tzs(service: dict, rate: float, markup: float) -> float:
    return round(float(service["rate"]) * rate * markup * 100) / 100


def convert_services(services: list[dict], rate: float, multiplier: float = 1.0) -> list[dict]:
    markup = MARKUP * multiplier
    out = []
    for s in services:
        r = retail_rate_tzs(s, rate, markup)
        out.append({"service": s["service"], "name": s["name"], "type": s["type"], "category": s["category"],
                    "description": s.get("description", ""), "min": s["min"], "max": s["max"],
                    "refill": s["refill"], "cancel": s["cancel"], "rate_tzs": r,
                    "min_tzs": math.ceil(r * s["min"] / 1000), "max_tzs": math.ceil(r * s["max"] / 1000),
                    "currency": "TZS"})
    return out


def catalogue_error(e: Exception) -> HTTPException:
    if isinstance(e, ProviderNotConfigured):
        return HTTPException(503, "The service catalogue is not connected yet. The panel owner must add the provider API key.")
    logger.error("Catalogue error: %s", e)
    return HTTPException(502, "Unable to load services from the provider right now.")


def validate_order_input(link: str, quantity) -> Optional[str]:
    if not link or len(link) > 2048:
        return "A valid order link is required"
    if not re.match(r"^https?://[^\s/$.?#].[^\s]*$", link, re.I):
        return "Order link must be a valid http(s) URL"
    if not isinstance(quantity, int) or quantity <= 0:
        return "Quantity must be a positive whole number"
    return None


async def place_order_for_user(user_id: int, service_id: int, link: str, quantity: int, source: str = "app"):
    try:
        services = await get_services()
    except Exception as e:
        raise catalogue_error(e)
    service = next((s for s in services if s["service"] == service_id), None)
    if not service:
        raise HTTPException(400, "Service not found")
    if quantity < service["min"]:
        raise HTTPException(400, f"Quantity must be at least {service['min']}")
    if service["max"] and quantity > service["max"]:
        raise HTTPException(400, f"Quantity must be at most {service['max']}")
    rate = await stored_rate()
    markup = MARKUP * await reseller_multiplier(user_id)
    rate_tzs = retail_rate_tzs(service, rate, markup)
    charge = max(1, math.ceil(rate_tzs * quantity / 1000))
    charge_usd = float(service["rate"]) / 1000 * quantity
    debited = await db.users.update_one({"id": user_id, "balance_tzs": {"$gte": charge}}, {"$inc": {"balance_tzs": -charge}})
    if debited.modified_count != 1:
        u = await db.users.find_one({"id": user_id}, {"_id": 0, "balance_tzs": 1})
        raise HTTPException(400, f"Insufficient balance. This order costs TSH {charge:,} and your balance is TSH {round((u or {}).get('balance_tzs', 0)):,}.")
    try:
        result = await provider_api("add", service=service_id, link=link, quantity=quantity)
    except Exception as e:
        await db.users.update_one({"id": user_id}, {"$inc": {"balance_tzs": charge}})
        logger.error("Provider add failed: %s", e)
        raise HTTPException(502, "Unable to place order. The provider did not confirm the request. Your balance was not charged.")
    if not isinstance(result, dict) or not result.get("order"):
        await db.users.update_one({"id": user_id}, {"$inc": {"balance_tzs": charge}})
        raise HTTPException(400, "Order failed. Your balance was not charged.")
    oid = await next_id("orders")
    order = {"id": oid, "user_id": user_id, "techsmm_order_id": str(result["order"]), "service_id": service_id,
             "service_name": service["name"], "category": service["category"], "link": link, "quantity": quantity,
             "charge_tzs": charge, "charge_usd": charge_usd, "status": "Pending", "start_count": None, "remains": None,
             "rate_used": rate, "markup": markup, "refunded": False, "refund_tzs": 0, "source": source,
             "history": [{"status": "Pending", "at": now_iso()}], "created_at": now_iso(), "updated_at": now_iso()}
    await db.orders.insert_one(dict(order))
    await audit(user_id, "order.placed", "order", oid)
    await notify(user_id, "orders", f"Order #{oid} placed", f"{service['name']} · {quantity:,} units · TSH {charge:,}",
                 {"type": "order", "id": oid})
    order.pop("_id", None)
    return order


async def refund_order(order: dict, full: bool = False, remains: Optional[str] = None) -> int:
    if order.get("refunded"):
        return 0
    if full:
        refund = int(order["charge_tzs"])
    else:
        q = int(order["quantity"] or 0)
        rem = int(float(remains or 0))
        refund = math.ceil(order["charge_tzs"] * rem / q) if q > 0 and 0 < rem < q else 0
    if refund <= 0:
        return 0
    changed = await db.orders.update_one({"id": order["id"], "refunded": False},
                                         {"$set": {"refunded": True, "refund_tzs": refund}})
    if changed.modified_count != 1:
        return 0
    await db.users.update_one({"id": order["user_id"]}, {"$inc": {"balance_tzs": refund}})
    await audit(None, "order.refunded", "order", order["id"])
    await notify(order["user_id"], "payments", f"Refund for order #{order['id']}",
                 f"TSH {refund:,} was returned to your wallet.", {"type": "order", "id": order["id"]})
    return refund


def extract_entry(result, oid: str):
    if isinstance(result, dict):
        if oid in result:
            entry = result[oid]
            return None if isinstance(entry, dict) and entry.get("error") else entry
        if "status" in result and not result.get("error"):
            return result
    if isinstance(result, list):
        for item in result:
            if isinstance(item, dict) and str(item.get("order")) == oid:
                return item
    return None


async def sync_order_statuses(orders: list[dict]) -> int:
    ids = [o["techsmm_order_id"] for o in orders if re.fullmatch(r"\d+", str(o.get("techsmm_order_id") or ""))]
    if not ids:
        return 0
    updated = 0
    for i in range(0, len(ids), 100):
        batch = ids[i:i + 100]
        result = await provider_api("status", orders=",".join(batch))
        for order in [o for o in orders if o["techsmm_order_id"] in batch]:
            entry = extract_entry(result, order["techsmm_order_id"])
            if not isinstance(entry, dict) or not entry.get("status"):
                continue
            nxt = str(entry["status"])
            if nxt not in ALLOWED_STATUSES:
                continue
            update = {"status": nxt, "start_count": str(entry.get("start_count") or "0"),
                      "remains": str(entry.get("remains") or "0"), "updated_at": now_iso()}
            push = {"history": {"status": nxt, "at": now_iso()}} if nxt != order["status"] else None
            await db.orders.update_one({"id": order["id"]}, {"$set": update, **({"$push": push} if push else {})})
            updated += 1
            if nxt == "Completed" and order["status"] != "Completed":
                spawn(send_receipt(order["user_id"], "order", order["id"], f"Order #{order['id']} completed", [
                    ("Order ID", f"#{order['id']}"), ("Service", order.get("service_name", "")), ("Quantity", f"{order['quantity']:,}"),
                    ("Link", order["link"]), ("Date", tz_day(order["created_at"]))], f"TSH {int(order['charge_tzs']):,}"))
            if nxt != order["status"]:
                await notify(order["user_id"], "orders", f"Order #{order['id']} is {nxt.lower()}",
                             order.get("service_name", ""), {"type": "order", "id": order["id"]})
            if nxt == "Canceled":
                await refund_order(order, full=True)
            elif nxt == "Partial":
                await refund_order(order, remains=update["remains"])
    return updated


# ─── Snippe ──────────────────────────────────────────────────
def normalise_tz_phone(value: str) -> Optional[str]:
    digits = re.sub(r"[^\d]", "", str(value or ""))
    if re.fullmatch(r"255\d{9}", digits):
        return digits
    if re.fullmatch(r"0\d{9}", digits):
        return "255" + digits[1:]
    if re.fullmatch(r"[67]\d{8}", digits):
        return "255" + digits
    return None


async def snippe_request(path: str, method: str = "GET", body: Optional[dict] = None, idem: Optional[str] = None):
    headers = {"Authorization": f"Bearer {snippe_key()}", "Accept": "application/json"}
    if idem:
        headers["Idempotency-Key"] = idem[:30]
    async with httpx.AsyncClient(timeout=20) as c:
        r = await c.request(method, f"{SNIPPE_BASE}{path}", headers=headers, json=body)
    try:
        payload = r.json()
    except ValueError:
        payload = {"raw": r.text[:300]}
    return r.status_code, payload


def snippe_payment(payload) -> Optional[dict]:
    data = payload.get("data", payload) if isinstance(payload, dict) else None
    if not isinstance(data, dict) or not data.get("reference"):
        return None
    amount = data.get("amount")
    return {"reference": str(data["reference"]), "status": str(data.get("status") or "pending").lower(),
            "amount": float(amount.get("value")) if isinstance(amount, dict) and amount.get("value") is not None else None}


async def settle_deposit(deposit: dict, paid: Optional[float], source: str) -> dict:
    if deposit["status"] == "Approved":
        return {"ok": True, "duplicate": True}
    if deposit["status"] != "Pending":
        return {"ok": False, "reason": f"deposit is {deposit['status']}"}
    if paid is not None and 0 < paid < deposit["amount_tzs"]:
        await db.deposits.update_one({"id": deposit["id"], "status": "Pending"},
                                     {"$set": {"status": "Underpaid", "paid_tzs": paid, "updated_at": now_iso()}})
        await notify(deposit["user_id"], "payments", "Payment underpaid",
                     f"Deposit #{deposit['id']} received less than requested. Contact support.", {"type": "deposit", "id": deposit["id"]})
        return {"ok": False, "reason": "underpaid"}
    upd = await db.deposits.update_one({"id": deposit["id"], "status": "Pending"},
                                       {"$set": {"status": "Approved", "approved_at": now_iso(), "updated_at": now_iso(),
                                                 "paid_tzs": paid or deposit["amount_tzs"], "settled_by": source}})
    if upd.modified_count != 1:
        return {"ok": True, "duplicate": True}
    await db.users.update_one({"id": deposit["user_id"]}, {"$inc": {"balance_tzs": deposit["amount_tzs"]}})
    await audit(deposit["user_id"], "deposit.paid", "deposit", deposit["id"])
    await reward_referral(deposit["user_id"])
    spawn(send_receipt(deposit["user_id"], "deposit", deposit["id"], "Wallet top-up completed", [
        ("Receipt no.", f"TSMM-D{deposit['id']:06d}"), ("Method", "Mobile money · Snippe"),
        ("Reference", str(deposit.get("provider_reference") or "—")), ("Date", tz_day(now_iso()))],
        f"TSH {int(deposit['amount_tzs']):,}"))
    await notify(deposit["user_id"], "payments", "Funds added", f"TSH {int(deposit['amount_tzs']):,} was added to your wallet.",
                 {"type": "deposit", "id": deposit["id"]})
    return {"ok": True}


async def reward_referral(user_id: int):
    """Pay the inviter once, when the invited user's first top-up completes."""
    u = await db.users.find_one({"id": user_id}, {"_id": 0})
    if not u or not u.get("referred_by") or u.get("referral_rewarded"):
        return
    claimed = await db.users.update_one({"id": user_id, "referral_rewarded": False}, {"$set": {"referral_rewarded": True}})
    if claimed.modified_count != 1:
        return
    await db.users.update_one({"id": u["referred_by"]}, {"$inc": {"balance_tzs": REFERRAL_REWARD, "referral_earned": REFERRAL_REWARD}})
    await audit(None, "referral.rewarded", "user", u["referred_by"])
    await notify(u["referred_by"], "payments", "Referral reward", f"{u['username']} made their first top-up. TSH {REFERRAL_REWARD:,} was added to your wallet.")


async def fail_deposit(deposit: dict, status: str = "Failed"):
    upd = await db.deposits.update_one({"id": deposit["id"], "status": "Pending"},
                                       {"$set": {"status": status, "updated_at": now_iso()}})
    if upd.modified_count == 1:
        await notify(deposit["user_id"], "payments", "Payment not completed",
                     f"Deposit #{deposit['id']} of TSH {int(deposit['amount_tzs']):,} was not completed.",
                     {"type": "deposit", "id": deposit["id"]})


def verify_snippe_signature(raw: bytes, headers) -> bool:
    secret = (os.environ.get("SNIPPE_WEBHOOK_SECRET") or "").strip()
    sig = (headers.get("x-webhook-signature") or "").strip().replace("sha256=", "")
    if not secret or not sig:
        return False
    ts = (headers.get("x-webhook-timestamp") or "").strip()
    candidates = []
    if ts:
        try:
            if abs(time.time() - float(ts)) > 300:
                return False
        except ValueError:
            return False
        candidates.append(ts.encode() + b"." + raw)
    candidates.append(raw)
    for msg in candidates:
        expected = hmac.new(secret.encode(), msg, hashlib.sha256).hexdigest()
        if hmac.compare_digest(expected, sig):
            return True
    return False


# ─── Email codes ─────────────────────────────────────────────
async def issue_code(user: dict, purpose: str) -> None:
    last = await db.codes.find_one({"user_id": user["id"], "purpose": purpose}, sort=[("created_ts", -1)])
    if last and time.time() - last.get("created_ts", 0) < 60:
        raise HTTPException(429, "Please wait a minute before requesting another code.")
    code = f"{secrets.randbelow(1000000):06d}"
    await db.codes.delete_many({"user_id": user["id"], "purpose": purpose})
    await db.codes.insert_one({"user_id": user["id"], "purpose": purpose, "attempts": 0,
                               "code_hash": hashlib.sha256(code.encode()).hexdigest(),
                               "created_ts": time.time(), "expires_ts": time.time() + 1800})
    label = "verify your email address" if purpose == "verify" else "reset your password"
    subject = f"Your {BRAND} {'verification' if purpose == 'verify' else 'password reset'} code"
    await send_email(to=[user["email"]], subject=subject, html=code_email_html(user["username"], code, label),
                     idempotency_key=f"{purpose}-{user['id']}-{int(time.time())}")


async def consume_code(user_id: int, purpose: str, code: str) -> bool:
    rec = await db.codes.find_one({"user_id": user_id, "purpose": purpose})
    if not rec or rec["expires_ts"] < time.time() or rec.get("attempts", 0) >= 5:
        return False
    if not hmac.compare_digest(rec["code_hash"], hashlib.sha256(code.strip().encode()).hexdigest()):
        await db.codes.update_one({"_id": rec["_id"]}, {"$inc": {"attempts": 1}})
        return False
    await db.codes.delete_many({"user_id": user_id, "purpose": purpose})
    return True


# ─── App ─────────────────────────────────────────────────────
app = FastAPI()
api = APIRouter(prefix="/api")


@app.get("/health", include_in_schema=False)
async def health():
    return {"status": "ok"}


class RegisterIn(BaseModel):
    username: str
    email: str
    password: str
    password_confirmation: str
    referral_code: Optional[str] = None
    language: Optional[str] = None


class LoginIn(BaseModel):
    email: str
    password: str


class CodeIn(BaseModel):
    code: str


class EmailIn(BaseModel):
    email: str


class ResetIn(BaseModel):
    email: str
    code: str
    password: str
    password_confirmation: str


class PasswordIn(BaseModel):
    current_password: str
    password: str
    confirm_password: str


class ChangeEmailIn(BaseModel):
    email: str
    password: str


class PrefsIn(BaseModel):
    language: Optional[str] = None
    timezone: Optional[int] = None
    notification_prefs: Optional[dict] = None


class OrderIn(BaseModel):
    service_id: int
    link: str
    quantity: int


class DepositIn(BaseModel):
    amount: int
    phone: str


class TicketIn(BaseModel):
    subject: str
    message: str
    category: Optional[str] = None
    related_order_id: Optional[int] = None


class MessageIn(BaseModel):
    message: str


class ChildPanelIn(BaseModel):
    username: str
    email: str
    password: str
    password_confirmation: str
    domain: Optional[str] = None
    currency: Optional[str] = "TZS"
    price_multiplier: Optional[float] = 1


@api.get("/config")
async def config():
    return {"brand": BRAND, "currency": "TZS", "registration_open": True,
            "payments_enabled": bool(snippe_key()), "catalogue_enabled": bool(provider_key()),
            "min_deposit_tzs": max(MIN_DEPOSIT, SNIPPE_MIN), "max_deposit_tzs": MAX_DEPOSIT,
            "support_email": os.environ.get("SUPPORT_EMAIL", "")}


@api.post("/register")
async def register(body: RegisterIn, request: Request):
    rate_limit(f"reg:{client_ip(request)}", 5, 3600)
    username, email = body.username.strip(), body.email.strip().lower()
    if not re.fullmatch(r"[a-zA-Z0-9_]{3,30}", username):
        raise HTTPException(400, "Username must be 3-30 letters, numbers, or underscores")
    if not EMAIL_RE.match(email):
        raise HTTPException(400, "A valid email address is required")
    err = validate_password(body.password)
    if err:
        raise HTTPException(400, err)
    if body.password != body.password_confirmation:
        raise HTTPException(400, "Passwords do not match")
    if await db.users.find_one({"$or": [{"email": email}, {"username_lower": username.lower()}]}):
        raise HTTPException(409, "That username or email is already registered")
    referrer = None
    if body.referral_code and body.referral_code.strip():
        referrer = await db.users.find_one({"referral_code": body.referral_code.strip().upper()}, {"_id": 0, "id": 1})
        if not referrer:
            raise HTTPException(400, "That referral code is not valid")
    uid = await next_id("users")
    user = {"id": uid, "username": username, "username_lower": username.lower(), "email": email,
            "referral_code": secrets.token_hex(3).upper(), "referred_by": referrer["id"] if referrer else None,
            "referral_rewarded": False,
            "password_hash": hash_pw(body.password), "balance_tzs": 0.0, "role": "user", "status": "active",
            "language": body.language if body.language in LANGUAGES else "en", "timezone": 10800, "email_verified": False, "token_version": 0,
            "notification_prefs": default_prefs(), "created_at": now_iso()}
    await db.users.insert_one(dict(user))
    if user["email"] == ADMIN_EMAIL:
        await db.users.update_one({"id": uid}, {"$set": {"role": "admin"}})
        user["role"] = "admin"
    await notify(uid, "account", f"Welcome to {BRAND}", "Verify your email, add funds and place your first order.")
    email_sent = True
    try:
        await issue_code(user, "verify")
    except HTTPException as e:
        logger.warning("Verification email not sent: %s", e.detail)
        email_sent = False
    return {"token": make_token(user), "user": public_user(user), "verification_sent": email_sent}


@api.post("/login")
async def login(body: LoginIn, request: Request):
    rate_limit(f"login:{client_ip(request)}", 10, 900)
    ident = body.email.strip().lower()
    if not ident or not body.password:
        raise HTTPException(400, "Username/email and password are required")
    user = await db.users.find_one({"$or": [{"email": ident}, {"username_lower": ident}]}, {"_id": 0})
    if not user or not check_pw(body.password, user["password_hash"]):
        raise HTTPException(400, "Invalid credentials")
    if user.get("status") != "active":
        raise HTTPException(403, "Account is suspended. Contact support.")
    return {"token": make_token(user), "user": public_user(user)}


@api.post("/auth/verify-email")
async def verify_email(body: CodeIn, user=Depends(current_user)):
    if user.get("email_verified"):
        return {"success": True}
    if not await consume_code(user["id"], "verify", body.code):
        raise HTTPException(400, "That code is invalid or has expired")
    await db.users.update_one({"id": user["id"]}, {"$set": {"email_verified": True}})
    await notify(user["id"], "account", "Email verified", "Your email address is confirmed.")
    return {"success": True}


@api.post("/auth/resend-verification")
async def resend_verification(user=Depends(current_user)):
    if user.get("email_verified"):
        return {"success": True}
    await issue_code(user, "verify")
    return {"success": True}


@api.post("/auth/forgot-password")
async def forgot_password(body: EmailIn, request: Request):
    rate_limit(f"forgot:{client_ip(request)}", 10, 3600)
    user = await db.users.find_one({"email": body.email.strip().lower()}, {"_id": 0})
    if user:
        try:
            await issue_code(user, "reset")
        except HTTPException as e:
            logger.warning("Reset code not sent: %s", e.detail)
    return {"success": True, "message": "If that account exists, a reset code has been sent."}


@api.post("/auth/reset-password")
async def reset_password(body: ResetIn, request: Request):
    rate_limit(f"reset:{client_ip(request)}", 10, 900)
    err = validate_password(body.password)
    if err:
        raise HTTPException(400, err)
    if body.password != body.password_confirmation:
        raise HTTPException(400, "Passwords do not match")
    user = await db.users.find_one({"email": body.email.strip().lower()}, {"_id": 0})
    if not user or not await consume_code(user["id"], "reset", body.code):
        raise HTTPException(400, "This reset code is invalid or has expired")
    await db.users.update_one({"id": user["id"]}, {"$set": {"password_hash": hash_pw(body.password)},
                                                   "$inc": {"token_version": 1}})
    await notify(user["id"], "account", "Password changed", "Your password was reset.")
    return {"success": True}


@api.get("/me")
async def me(user=Depends(current_user)):
    return {"user": public_user(user)}


@api.put("/account/password")
async def change_password(body: PasswordIn, user=Depends(current_user)):
    if not check_pw(body.current_password, user["password_hash"]):
        raise HTTPException(400, "Current password is incorrect")
    err = validate_password(body.password)
    if err:
        raise HTTPException(400, err)
    if body.password != body.confirm_password:
        raise HTTPException(400, "Passwords do not match")
    await db.users.update_one({"id": user["id"]}, {"$set": {"password_hash": hash_pw(body.password)},
                                                   "$inc": {"token_version": 1}})
    fresh = await db.users.find_one({"id": user["id"]}, {"_id": 0})
    await notify(user["id"], "account", "Password changed", "Your password was updated.")
    return {"success": True, "token": make_token(fresh)}


@api.put("/account/email")
async def change_email(body: ChangeEmailIn, user=Depends(current_user)):
    email = body.email.strip().lower()
    if not EMAIL_RE.match(email):
        raise HTTPException(400, "A valid email address is required")
    if not check_pw(body.password, user["password_hash"]):
        raise HTTPException(400, "Current password is incorrect")
    if await db.users.find_one({"email": email, "id": {"$ne": user["id"]}}):
        raise HTTPException(409, "Email address is already in use")
    await db.users.update_one({"id": user["id"]}, {"$set": {"email": email, "email_verified": False}})
    fresh = await db.users.find_one({"id": user["id"]}, {"_id": 0})
    sent = True
    try:
        await issue_code(fresh, "verify")
    except HTTPException:
        sent = False
    return {"success": True, "user": public_user(fresh), "verification_sent": sent}


@api.put("/account/preferences")
async def preferences(body: PrefsIn, user=Depends(current_user)):
    update = {}
    if body.language is not None:
        if body.language not in LANGUAGES:
            raise HTTPException(400, "Unsupported language")
        update["language"] = body.language
    if body.timezone is not None:
        if not -43200 <= body.timezone <= 50400:
            raise HTTPException(400, "Invalid timezone")
        update["timezone"] = body.timezone
    if body.notification_prefs is not None:
        prefs = default_prefs()
        prefs.update({k: bool(v) for k, v in body.notification_prefs.items() if k in prefs})
        update["notification_prefs"] = prefs
    if update:
        await db.users.update_one({"id": user["id"]}, {"$set": update})
    fresh = await db.users.find_one({"id": user["id"]}, {"_id": 0})
    return {"user": public_user(fresh)}


def mask_key(k: Optional[str]) -> Optional[str]:
    return f"{k[:6]}••••••••{k[-4:]}" if k else None


@api.get("/account/api-key")
async def get_api_key(user=Depends(current_user)):
    return {"has_key": bool(user.get("api_key")), "masked": mask_key(user.get("api_key")),
            "created_at": user.get("api_key_created_at")}


@api.post("/account/api-key")
async def create_api_key(user=Depends(current_user)):
    key = secrets.token_hex(32)
    await db.users.update_one({"id": user["id"]}, {"$set": {"api_key": key, "api_key_created_at": now_iso()}})
    await audit(user["id"], "api_key.generated", "user", user["id"])
    await notify(user["id"], "account", "API key generated", "A new API key was created. Older keys stop working.")
    return {"api_key": key, "masked": mask_key(key)}


@api.delete("/account/api-key")
async def revoke_api_key(user=Depends(current_user)):
    await db.users.update_one({"id": user["id"]}, {"$unset": {"api_key": "", "api_key_created_at": ""}})
    await audit(user["id"], "api_key.revoked", "user", user["id"])
    return {"success": True}


@api.get("/services")
async def services(authorization: str = Header(default="")):
    try:
        raw = await get_services()
    except Exception as e:
        raise catalogue_error(e)
    rate = await stored_rate()
    converted = convert_services(raw, rate, await reseller_multiplier(optional_user_id(authorization)))
    return {"services": converted, "currency": "TZS"}


@api.get("/services/{service_id}")
async def service_detail(service_id: int, authorization: str = Header(default="")):
    try:
        raw = await get_services()
    except Exception as e:
        raise catalogue_error(e)
    s = next((x for x in raw if x["service"] == service_id), None)
    if not s:
        raise HTTPException(404, "Service not found")
    rate = await stored_rate()
    return {"service": convert_services([s], rate, await reseller_multiplier(optional_user_id(authorization)))[0]}


@api.get("/updates")
async def updates(limit: int = 50):
    rows = await db.service_updates.find({}, {"_id": 0}).sort("id", -1).limit(min(max(limit, 1), 200)).to_list(200)
    return {"updates": rows}


@api.get("/dashboard")
async def dashboard(user=Depends(current_user)):
    uid = user["id"]
    total = await db.orders.count_documents({"user_id": uid})
    active = await db.orders.count_documents({"user_id": uid, "status": {"$in": OPEN_STATUSES}})
    completed = await db.orders.count_documents({"user_id": uid, "status": "Completed"})
    recent = await db.orders.find({"user_id": uid}, {"_id": 0, "history": 0}).sort("id", -1).limit(4).to_list(4)
    unread = await db.notifications.count_documents({"user_id": uid, "read": False})
    ups = await db.service_updates.find({}, {"_id": 0}).sort("id", -1).limit(3).to_list(3)
    return {"user": public_user(user), "total_orders": total, "active_orders": active, "completed_orders": completed,
            "recent_orders": recent, "unread_notifications": unread, "updates": ups}


@api.post("/order", status_code=201)
async def create_order(body: OrderIn, request: Request, user=Depends(current_user)):
    rate_limit(f"order:{client_ip(request)}", 60, 3600)
    link = body.link.strip()
    err = validate_order_input(link, body.quantity)
    if err:
        raise HTTPException(400, err)
    order = await place_order_for_user(user["id"], body.service_id, link, body.quantity)
    return {"order": order}


@api.get("/orders")
async def list_orders(status: Optional[str] = None, q: Optional[str] = None, limit: int = 200, user=Depends(current_user)):
    query: dict = {"user_id": user["id"]}
    if status:
        query["status"] = status
    if q:
        term = re.escape(q.strip()[:80])
        ors = [{"service_name": {"$regex": term, "$options": "i"}}, {"link": {"$regex": term, "$options": "i"}},
               {"category": {"$regex": term, "$options": "i"}}]
        if q.strip().isdigit():
            ors.append({"id": int(q.strip())})
        query["$or"] = ors
    orders = await db.orders.find(query, {"_id": 0, "history": 0}).sort("id", -1).limit(min(max(limit, 1), 500)).to_list(500)
    counts = {}
    async for row in db.orders.aggregate([{"$match": {"user_id": user["id"]}}, {"$group": {"_id": "$status", "n": {"$sum": 1}}}]):
        counts[row["_id"]] = row["n"]
    return {"orders": orders, "counts": counts}


@api.get("/orders/{order_id}")
async def order_detail(order_id: int, user=Depends(current_user)):
    order = await db.orders.find_one({"id": order_id, "user_id": user["id"]}, {"_id": 0})
    if not order:
        raise HTTPException(404, "Order not found")
    service = None
    with suppress(Exception):
        service = next((s for s in await get_services() if s["service"] == order["service_id"]), None)
    finished = order["status"] in ("Completed", "Canceled")
    order["can_cancel"] = bool(service and service["cancel"]) and not finished
    order["can_refill"] = bool(service and service["refill"]) and order["status"] in ("Completed", "Partial")
    order["refill_supported"] = bool(service and service["refill"])
    order["cancel_supported"] = bool(service and service["cancel"])
    return {"order": order}


@api.post("/orders/refresh")
async def refresh_orders(request: Request, user=Depends(current_user)):
    rate_limit(f"refresh:{client_ip(request)}", 12, 60)
    open_orders = await db.orders.find({"user_id": user["id"], "status": {"$in": OPEN_STATUSES}}, {"_id": 0}).to_list(500)
    if not open_orders:
        return {"updated": 0}
    try:
        return {"updated": await sync_order_statuses(open_orders)}
    except ProviderNotConfigured:
        raise HTTPException(503, "Order tracking is not connected yet.")
    except Exception as e:
        logger.warning("Refresh failed: %s", e)
        raise HTTPException(502, "Could not reach the provider. Try again shortly.")


async def owned_order(order_id: int, user: dict) -> dict:
    order = await db.orders.find_one({"id": order_id}, {"_id": 0})
    if not order or (order["user_id"] != user["id"] and user.get("role") != "admin"):
        raise HTTPException(404, "Order not found")
    return order


@api.post("/order/{order_id}/cancel")
async def cancel_order(order_id: int, user=Depends(current_user)):
    order = await owned_order(order_id, user)
    if order["status"] in ("Completed", "Canceled"):
        raise HTTPException(409, f"Order is already {order['status'].lower()}")
    try:
        service = next((s for s in await get_services() if s["service"] == order["service_id"]), None)
    except Exception as e:
        raise catalogue_error(e)
    if not service or not service["cancel"]:
        raise HTTPException(400, "This service does not support cancellation")
    try:
        result = await provider_api("cancel", orders=order["techsmm_order_id"])
    except Exception as e:
        raise HTTPException(502, f"Unable to cancel the order: {e}")
    entry = extract_entry(result, order["techsmm_order_id"]) if not (isinstance(result, dict) and "cancel" in result) else result
    if not entry or (isinstance(entry, dict) and isinstance(entry.get("cancel"), dict) and entry["cancel"].get("error")):
        raise HTTPException(400, "The provider refused the cancellation")
    await db.orders.update_one({"id": order_id}, {"$set": {"status": "Canceled", "cancel_requested": True, "updated_at": now_iso()},
                                                  "$push": {"history": {"status": "Canceled", "at": now_iso()}}})
    refunded = await refund_order(order, full=True)
    await audit(user["id"], "order.canceled", "order", order_id)
    return {"success": True, "status": "Canceled", "refunded_tzs": refunded}


@api.post("/order/{order_id}/refill")
async def refill_order(order_id: int, user=Depends(current_user)):
    order = await owned_order(order_id, user)
    try:
        service = next((s for s in await get_services() if s["service"] == order["service_id"]), None)
    except Exception as e:
        raise catalogue_error(e)
    if not service or not service["refill"]:
        raise HTTPException(400, "This service does not support refill")
    try:
        result = await provider_api("refill", order=order["techsmm_order_id"])
    except Exception as e:
        raise HTTPException(400, f"Refill was not accepted: {e}")
    refill_id = result.get("refill") if isinstance(result, dict) else None
    await db.orders.update_one({"id": order_id}, {"$set": {"refill_requested_at": now_iso(), "refill_id": str(refill_id or "")},
                                                  "$push": {"history": {"status": "Refill requested", "at": now_iso()}}})
    await audit(user["id"], "order.refill_requested", "order", order_id)
    return {"success": True, "refill_id": refill_id}


# ─── Wallet & deposits ───────────────────────────────────────
@api.get("/payment-methods")
async def payment_methods():
    return {"provider": "snippe", "enabled": bool(snippe_key()), "methods": PAYMENT_METHODS,
            "min_tzs": max(MIN_DEPOSIT, SNIPPE_MIN), "max_tzs": MAX_DEPOSIT}


@api.get("/wallet")
async def wallet(user=Depends(current_user)):
    uid = user["id"]

    async def total(coll, match, field):
        rows = await db[coll].aggregate([{"$match": match}, {"$group": {"_id": None, "s": {"$sum": f"${field}"}}}]).to_list(1)
        return float(rows[0]["s"]) if rows else 0.0
    deposits = await total("deposits", {"user_id": uid, "status": "Approved"}, "amount_tzs")
    spent = await total("orders", {"user_id": uid}, "charge_tzs")
    refunds = await total("orders", {"user_id": uid, "refunded": True}, "refund_tzs")
    pending = await db.deposits.count_documents({"user_id": uid, "status": "Pending"})
    return {"balance_tzs": round(float(user.get("balance_tzs", 0)), 2), "currency": "TZS", "total_deposits": deposits,
            "total_spent": spent - refunds, "pending_deposits": pending, "payments_enabled": bool(snippe_key())}


@api.get("/transactions")
async def transactions(user=Depends(current_user)):
    uid = user["id"]
    items = []
    for d in await db.deposits.find({"user_id": uid}, {"_id": 0}).sort("id", -1).limit(200).to_list(200):
        items.append({"key": f"d{d['id']}", "type": "deposit", "id": d["id"], "amount_tzs": d["amount_tzs"],
                      "status": d["status"], "title": "Wallet top-up", "subtitle": "Mobile money · Snippe",
                      "reference": d.get("provider_reference"), "created_at": d["created_at"]})
    for o in await db.orders.find({"user_id": uid}, {"_id": 0, "history": 0}).sort("id", -1).limit(200).to_list(200):
        items.append({"key": f"o{o['id']}", "type": "order", "id": o["id"], "amount_tzs": -o["charge_tzs"],
                      "status": "Completed", "title": f"Order #{o['id']}", "subtitle": o.get("service_name", ""),
                      "reference": o.get("techsmm_order_id"), "created_at": o["created_at"]})
        if o.get("refunded") and o.get("refund_tzs"):
            items.append({"key": f"r{o['id']}", "type": "refund", "id": o["id"], "amount_tzs": o["refund_tzs"],
                          "status": "Completed", "title": f"Refund · Order #{o['id']}", "subtitle": o.get("service_name", ""),
                          "reference": o.get("techsmm_order_id"), "created_at": o.get("updated_at", o["created_at"])})
    items.sort(key=lambda x: x["created_at"], reverse=True)
    return {"transactions": items}


@api.post("/deposit", status_code=201)
async def create_deposit(body: DepositIn, request: Request, user=Depends(current_user)):
    rate_limit(f"dep:{client_ip(request)}", 10, 3600)
    lo = max(MIN_DEPOSIT, SNIPPE_MIN)
    if body.amount < lo or body.amount > MAX_DEPOSIT:
        raise HTTPException(400, f"Amount must be a whole number between TSH {lo:,} and TSH {MAX_DEPOSIT:,}")
    if not snippe_key():
        raise HTTPException(503, "Mobile money payments are not connected yet. Please try again later.")
    phone = normalise_tz_phone(body.phone)
    if not phone:
        raise HTTPException(400, "Enter a valid Tanzanian phone number (e.g. 0712 345 678)")
    dep_id = await next_id("deposits")
    dep = {"id": dep_id, "user_id": user["id"], "amount_tzs": body.amount, "method": "snippe",
           "method_label": PAYMENT_METHODS[0]["label"], "provider": "snippe", "phone": phone, "status": "Pending",
           "provider_reference": None, "created_at": now_iso(), "updated_at": now_iso()}
    await db.deposits.insert_one(dict(dep))
    host = request.headers.get("x-forwarded-host") or request.headers.get("host")
    webhook = (os.environ.get("SNIPPE_WEBHOOK_URL") or "").strip() or f"https://{host}/api/webhooks/snippe"
    try:
        status, payload = await snippe_request("/v1/payments", "POST", idem=f"dep-{dep_id}-{secrets.token_hex(4)}", body={
            "payment_type": "mobile", "details": {"amount": body.amount, "currency": "TZS"}, "phone_number": phone,
            "customer": {"firstname": user["username"][:100], "lastname": BRAND, "email": user["email"]},
            "webhook_url": webhook, "metadata": {"deposit_id": str(dep_id), "user_id": str(user["id"])}})
    except httpx.HTTPError as e:
        await db.deposits.update_one({"id": dep_id}, {"$set": {"status": "Failed"}})
        logger.error("Snippe unreachable: %s", e)
        raise HTTPException(502, "The payment provider could not be reached. No money was taken.")
    created = snippe_payment(payload)
    if status >= 400 or not created:
        await db.deposits.update_one({"id": dep_id}, {"$set": {"status": "Failed"}})
        logger.warning("Snippe rejected deposit %s: %s %s", dep_id, status, str(payload)[:200])
        if status in (401, 403):
            raise HTTPException(502, "Payments are temporarily unavailable. Please contact support.")
        msg = payload.get("message") if isinstance(payload, dict) else None
        raise HTTPException(502, f"The payment provider rejected the request{': ' + str(msg)[:120] if msg else ''}")
    await db.deposits.update_one({"id": dep_id}, {"$set": {"provider_reference": created["reference"]}})
    await audit(user["id"], "deposit.requested", "deposit", dep_id)
    dep["provider_reference"] = created["reference"]
    return {"deposit": dep}


async def require_admin(user=Depends(current_user)) -> dict:
    if user.get("role") != "admin":
        raise HTTPException(403, "Admin access required")
    return user


@api.get("/referrals")
async def referrals(user=Depends(current_user)):
    code = user.get("referral_code")
    if not code:
        code = secrets.token_hex(3).upper()
        await db.users.update_one({"id": user["id"]}, {"$set": {"referral_code": code}})
    invited = await db.users.count_documents({"referred_by": user["id"]})
    rewarded = await db.users.count_documents({"referred_by": user["id"], "referral_rewarded": True})
    return {"code": code, "invited": invited, "rewarded": rewarded, "earned_tzs": float(user.get("referral_earned", 0)),
            "reward_tzs": REFERRAL_REWARD}


@api.get("/favorites")
async def favorites(user=Depends(current_user)):
    return {"favorites": user.get("favorites") or []}


@api.post("/favorites/{service_id}")
async def toggle_favorite(service_id: int, user=Depends(current_user)):
    favs = user.get("favorites") or []
    if service_id in favs:
        await db.users.update_one({"id": user["id"]}, {"$pull": {"favorites": service_id}})
        return {"favorite": False}
    try:
        exists = any(x["service"] == service_id for x in await get_services())
    except Exception as e:
        raise catalogue_error(e)
    if not exists:
        raise HTTPException(404, "Service not found")
    added = await db.users.update_one({"id": user["id"], "$expr": {"$lt": [{"$size": {"$ifNull": ["$favorites", []]}}, 50]}},
                                      {"$addToSet": {"favorites": service_id}})
    if added.matched_count != 1:
        raise HTTPException(400, "You can save up to 50 favourites")
    return {"favorite": True}


@api.get("/admin/overview")
async def admin_overview(admin=Depends(require_admin)):
    since = (datetime.now(timezone.utc) + TZ_OFFSET - timedelta(days=6)).date()
    days = [(since + timedelta(days=i)).isoformat() for i in range(7)]
    sales = {d: 0.0 for d in days}
    deps = {d: 0.0 for d in days}
    start_utc = (datetime.combine(since, datetime.min.time(), tzinfo=timezone.utc) - TZ_OFFSET).isoformat()
    today_count = 0
    async for o in db.orders.find({"created_at": {"$gte": start_utc}}, {"_id": 0, "created_at": 1, "charge_tzs": 1, "refund_tzs": 1}):
        d = tz_day(o["created_at"])
        today_count += d == days[-1]
        if d in sales:
            sales[d] += float(o["charge_tzs"]) - float(o.get("refund_tzs") or 0)
    async for x in db.deposits.find({"status": "Approved", "approved_at": {"$gte": start_utc}}, {"_id": 0, "approved_at": 1, "amount_tzs": 1}):
        d = tz_day(x["approved_at"])
        if d in deps:
            deps[d] += float(x["amount_tzs"])
    today = days[-1]
    return {"today_sales": sales[today], "today_deposits": deps[today],
            "today_orders": today_count,
            "users": await db.users.count_documents({}),
            "pending_deposits": await db.deposits.count_documents({"status": "Pending"}),
            "open_tickets": await db.tickets.count_documents({"status": {"$ne": "Closed"}}),
            "daily": [{"date": d, "sales": sales[d], "deposits": deps[d]} for d in days]}


@api.get("/admin/deposits")
async def admin_deposits(status: str = "Pending", admin=Depends(require_admin)):
    rows = await db.deposits.find({"status": status}, {"_id": 0}).sort("id", -1).limit(100).to_list(100)
    for r in rows:
        u = await db.users.find_one({"id": r["user_id"]}, {"_id": 0, "username": 1, "email": 1})
        r["username"] = (u or {}).get("username")
    return {"deposits": rows}


@api.post("/admin/deposits/{dep_id}/approve")
async def admin_approve(dep_id: int, admin=Depends(require_admin)):
    dep = await db.deposits.find_one({"id": dep_id}, {"_id": 0})
    if not dep:
        raise HTTPException(404, "Deposit not found")
    if dep["status"] != "Pending":
        raise HTTPException(409, f"Deposit is already {dep['status'].lower()}")
    res = await settle_deposit(dep, None, f"admin:{admin['id']}")
    if not res.get("ok") or res.get("duplicate"):
        raise HTTPException(409, "Deposit was already processed")
    await audit(admin["id"], "deposit.approved", "deposit", dep_id)
    return {"success": True}


@api.post("/admin/deposits/{dep_id}/reject")
async def admin_reject(dep_id: int, admin=Depends(require_admin)):
    upd = await db.deposits.update_one({"id": dep_id, "status": "Pending"}, {"$set": {"status": "Rejected", "updated_at": now_iso()}})
    if upd.modified_count != 1:
        raise HTTPException(409, "Deposit was already processed or not found")
    await audit(admin["id"], "deposit.rejected", "deposit", dep_id)
    return {"success": True}


@api.get("/admin/tickets")
async def admin_tickets(status: Optional[str] = None, admin=Depends(require_admin)):
    q = {"status": status} if status else {"status": {"$ne": "Closed"}}
    rows = await db.tickets.find(q, {"_id": 0}).sort("updated_at", -1).to_list(None)
    for r in rows:
        u = await db.users.find_one({"id": r["user_id"]}, {"_id": 0, "username": 1})
        r["username"] = (u or {}).get("username")
    return {"tickets": rows}


@api.post("/admin/tickets/{tid}/close")
async def admin_close_ticket(tid: int, admin=Depends(require_admin)):
    upd = await db.tickets.update_one({"id": tid}, {"$set": {"status": "Closed", "updated_at": now_iso()}})
    if upd.matched_count != 1:
        raise HTTPException(404, "Ticket not found")
    return {"success": True}


@api.post("/webhooks/snippe")
async def snippe_webhook(request: Request):
    raw = await request.body()
    if not verify_snippe_signature(raw, request.headers):
        raise HTTPException(401, "Invalid webhook signature")
    import json
    try:
        event = json.loads(raw)
    except ValueError:
        raise HTTPException(400, "Invalid JSON")
    data = event.get("data") or {}
    etype = str(event.get("type") or request.headers.get("x-webhook-event") or "")
    status = str(data.get("status") or "").lower()
    meta = data.get("metadata") or {}
    dep = None
    if str(meta.get("deposit_id", "")).isdigit():
        dep = await db.deposits.find_one({"id": int(meta["deposit_id"])}, {"_id": 0})
    if not dep and data.get("reference"):
        dep = await db.deposits.find_one({"provider_reference": str(data["reference"])}, {"_id": 0})
    if not dep:
        return {"received": True}
    if etype == "payment.completed" or status == "completed":
        amount = data.get("amount")
        paid = float(amount.get("value")) if isinstance(amount, dict) and amount.get("value") is not None else None
        await settle_deposit(dep, paid, "webhook")
    elif etype in ("payment.failed", "payment.voided", "payment.expired", "payment.cancelled"):
        await fail_deposit(dep)
    return {"received": True}


@api.get("/deposits")
async def list_deposits(user=Depends(current_user)):
    return {"deposits": await db.deposits.find({"user_id": user["id"]}, {"_id": 0}).sort("id", -1).to_list(300)}


@api.get("/deposits/{dep_id}")
async def deposit_detail(dep_id: int, user=Depends(current_user)):
    dep = await db.deposits.find_one({"id": dep_id, "user_id": user["id"]}, {"_id": 0})
    if not dep:
        raise HTTPException(404, "Deposit not found")
    if dep["status"] == "Pending" and dep.get("provider_reference") and snippe_key():
        try:
            code, payload = await snippe_request(f"/v1/payments/{dep['provider_reference']}")
            pay = snippe_payment(payload) if code < 400 else None
            if pay and pay["status"] == "completed":
                await settle_deposit(dep, pay["amount"], "poll")
            elif pay and pay["status"] in ("failed", "voided", "expired", "cancelled"):
                await fail_deposit(dep)
        except httpx.HTTPError as e:
            logger.warning("Snippe status check failed: %s", e)
        dep = await db.deposits.find_one({"id": dep_id}, {"_id": 0})
    return {"deposit": dep}


# ─── Notifications ───────────────────────────────────────────
@api.get("/notifications")
async def notifications(user=Depends(current_user)):
    rows = await db.notifications.find({"user_id": user["id"]}, {"_id": 0}).sort("created_at", -1).limit(200).to_list(200)
    return {"notifications": rows}


@api.post("/notifications/read-all")
async def read_all(user=Depends(current_user)):
    await db.notifications.update_many({"user_id": user["id"], "read": False}, {"$set": {"read": True}})
    return {"success": True}


# ─── Tickets ─────────────────────────────────────────────────
@api.post("/tickets", status_code=201)
async def create_ticket(body: TicketIn, request: Request, user=Depends(current_user)):
    rate_limit(f"ticket:{client_ip(request)}", 20, 3600)
    subject, message = body.subject.strip(), body.message.strip()
    if not 3 <= len(subject) <= 120:
        raise HTTPException(400, "Subject must be 3-120 characters")
    if not 3 <= len(message) <= 10000:
        raise HTTPException(400, "Message must be 3-10,000 characters")
    if body.related_order_id is not None and not await db.orders.find_one({"id": body.related_order_id, "user_id": user["id"]}):
        raise HTTPException(400, "That order ID was not found on your account")
    tid = await next_id("tickets")
    await db.tickets.insert_one({"id": tid, "user_id": user["id"], "subject": subject,
                                 "category": (body.category or "Other")[:80], "status": "Pending",
                                 "related_order_id": body.related_order_id, "created_at": now_iso(), "updated_at": now_iso()})
    await db.ticket_messages.insert_one({"id": secrets.token_hex(8), "ticket_id": tid, "author_user_id": user["id"],
                                         "author_username": user["username"], "message": message, "is_admin": False,
                                         "created_at": now_iso()})
    return {"ticket_id": tid, "status": "Pending"}


@api.get("/tickets")
async def list_tickets(user=Depends(current_user)):
    rows = await db.tickets.find({"user_id": user["id"]}, {"_id": 0}).sort("updated_at", -1).to_list(200)
    return {"tickets": rows}


@api.get("/tickets/{tid}")
async def ticket_detail(tid: int, user=Depends(current_user)):
    t = await db.tickets.find_one({"id": tid}, {"_id": 0})
    if not t or (t["user_id"] != user["id"] and user.get("role") != "admin"):
        raise HTTPException(404, "Ticket not found")
    msgs = await db.ticket_messages.find({"ticket_id": tid}, {"_id": 0}).sort("created_at", 1).to_list(500)
    return {"ticket": t, "messages": msgs}


@api.post("/tickets/{tid}/messages", status_code=201)
async def ticket_reply(tid: int, body: MessageIn, user=Depends(current_user)):
    msg = body.message.strip()
    if not 1 <= len(msg) <= 10000:
        raise HTTPException(400, "A valid message is required")
    t = await db.tickets.find_one({"id": tid}, {"_id": 0})
    is_admin = user.get("role") == "admin"
    if not t or (t["user_id"] != user["id"] and not is_admin):
        raise HTTPException(404, "Ticket not found")
    if t["status"] == "Closed":
        raise HTTPException(409, "This ticket is closed")
    await db.ticket_messages.insert_one({"id": secrets.token_hex(8), "ticket_id": tid, "author_user_id": user["id"],
                                         "author_username": user["username"], "message": msg, "is_admin": is_admin,
                                         "created_at": now_iso()})
    status = "Answered" if is_admin else "Pending"
    await db.tickets.update_one({"id": tid}, {"$set": {"status": status, "updated_at": now_iso()}})
    if is_admin:
        await notify(t["user_id"], "support", f"Reply on ticket #{tid}", t["subject"], {"type": "ticket", "id": tid})
    return {"success": True, "status": status}


# ─── Reseller ────────────────────────────────────────────────
@api.get("/reseller/overview")
async def reseller_overview(user=Depends(current_user)):
    uid = user["id"]
    api_orders = await db.orders.count_documents({"user_id": uid, "source": "api"})
    panels = await db.child_panels.count_documents({"parent_user_id": uid})
    return {"has_api_key": bool(user.get("api_key")), "masked_key": mask_key(user.get("api_key")),
            "api_orders": api_orders, "child_panels": panels, "multiplier": await reseller_multiplier(uid),
            "currency": "TZS", "endpoint": "/api/v2"}


@api.get("/child-panels")
async def child_panels(user=Depends(current_user)):
    panels = await db.child_panels.find({"parent_user_id": user["id"]}, {"_id": 0}).sort("id", -1).to_list(200)
    for p in panels:
        child = await db.users.find_one({"id": p["user_id"]}, {"_id": 0, "username": 1, "email": 1, "balance_tzs": 1, "status": 1})
        p.update(child or {})
    return {"panels": panels}


@api.post("/child-panels", status_code=201)
async def create_child_panel(body: ChildPanelIn, user=Depends(current_user)):
    username, email = body.username.strip(), body.email.strip().lower()
    if not re.fullmatch(r"[a-zA-Z0-9_]{3,30}", username):
        raise HTTPException(400, "Username must be 3-30 letters, numbers, or underscores")
    if not EMAIL_RE.match(email):
        raise HTTPException(400, "A valid email address is required")
    err = validate_password(body.password)
    if err:
        raise HTTPException(400, err)
    if body.password != body.password_confirmation:
        raise HTTPException(400, "Passwords do not match")
    mult = float(body.price_multiplier or 1)
    if not 1 <= mult <= 20:
        raise HTTPException(400, "Price multiplier must be between 1 and 20")
    if await db.users.find_one({"$or": [{"email": email}, {"username_lower": username.lower()}]}):
        raise HTTPException(409, "User already exists")
    uid = await next_id("users")
    await db.users.insert_one({"id": uid, "username": username, "username_lower": username.lower(), "email": email,
                               "password_hash": hash_pw(body.password), "balance_tzs": 0.0, "role": "reseller",
                               "status": "active", "language": "en", "timezone": 10800, "email_verified": False,
                               "token_version": 0, "parent_id": user["id"], "notification_prefs": default_prefs(),
                               "created_at": now_iso()})
    pid = await next_id("child_panels")
    await db.child_panels.insert_one({"id": pid, "parent_user_id": user["id"], "user_id": uid,
                                      "domain": (body.domain or "").strip()[:190] or None,
                                      "currency": (body.currency or "TZS").upper()[:8], "price_multiplier": mult,
                                      "created_at": now_iso()})
    await audit(user["id"], "child_panel.created", "user", uid)
    return {"panel_id": pid, "user_id": uid, "username": username, "email": email}


@api.post("/v2")
async def reseller_api(request: Request):
    """Standard SMM panel API (key + action), compatible with the web panel's /api/v2."""
    rate_limit(f"v2:{client_ip(request)}", 120, 60)
    ctype = request.headers.get("content-type", "")
    form = dict(await request.json()) if "json" in ctype else dict(await request.form())
    key = str(form.get("key") or "").strip()
    action = str(form.get("action") or "").strip().lower()
    if not key:
        return {"error": "No API key supplied"}
    owner = await db.users.find_one({"api_key": key}, {"_id": 0})
    if not owner:
        return {"error": "Invalid API key"}
    if owner.get("status") != "active":
        return {"error": "Account is suspended"}
    try:
        if action == "services":
            return convert_services(await get_services(), await stored_rate(), await reseller_multiplier(owner["id"]))
        if action == "balance":
            return {"balance": f"{float(owner.get('balance_tzs', 0)):.2f}", "currency": "TZS"}
        if action == "add":
            link = str(form.get("link") or "").strip()
            try:
                qty, sid = int(form.get("quantity")), int(form.get("service"))
            except (TypeError, ValueError):
                return {"error": "service and quantity must be whole numbers"}
            err = validate_order_input(link, qty)
            if err:
                return {"error": err}
            try:
                order = await place_order_for_user(owner["id"], sid, link, qty, source="api")
            except HTTPException as e:
                return {"error": e.detail}
            return {"order": order["techsmm_order_id"]}
        if action == "status":
            ids = [i.strip() for i in str(form.get("orders") or form.get("order") or "").split(",") if i.strip().isdigit()][:100]
            if not ids:
                return {"error": "No order supplied"}
            owned = [o["techsmm_order_id"] for o in await db.orders.find(
                {"user_id": owner["id"], "techsmm_order_id": {"$in": ids}}, {"techsmm_order_id": 1}).to_list(100)]
            if not owned:
                return {"error": "Incorrect order ID"}
            result = await provider_api("status", orders=",".join(owned))
            out = {i: (extract_entry(result, i) or {"error": "Incorrect order ID"}) for i in owned}
            return out[owned[0]] if form.get("order") and len(owned) == 1 else out
        return {"error": "Invalid action"}
    except ProviderNotConfigured:
        return {"error": "Provider is not configured"}
    except Exception as e:
        logger.error("Reseller API error: %s", e)
        return {"error": "Provider request failed"}


app.include_router(api)
app.add_middleware(CORSMiddleware, allow_credentials=True, allow_origins=["*"], allow_methods=["*"], allow_headers=["*"])


async def background_loop():
    tick = 0
    while True:
        try:
            if tick % 60 == 0:
                await refresh_rate()
            if provider_key():
                if tick % 360 == 0:
                    with suppress(Exception):
                        await get_services()
                open_orders = await db.orders.find({"status": {"$in": OPEN_STATUSES}}, {"_id": 0}).to_list(2000)
                if open_orders:
                    await sync_order_statuses(open_orders)
        except Exception as e:
            logger.warning("Background sync failed: %s", e)
        tick += 1
        await asyncio.sleep(ORDER_POLL_S)


@app.on_event("startup")
async def startup():
    await db.users.update_one({"email": ADMIN_EMAIL, "role": {"$ne": "admin"}}, {"$set": {"role": "admin"}})
    app.state.tasks = [asyncio.create_task(ensure_indexes()), asyncio.create_task(background_loop())]


@app.on_event("shutdown")
async def shutdown():
    for t in app.state.tasks:
        t.cancel()
        with suppress(asyncio.CancelledError):
            await t
    client.close()
