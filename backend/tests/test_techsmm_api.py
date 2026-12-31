"""TechSMM backend regression tests (auth, account, catalogue/deposit gating, orders, tickets,
notifications, API key + /api/v2, child panels, webhook). Run serially: pytest -n 0 this_file.
Note: /register is rate limited to 5/hour/IP and /login to 10/15min/IP, so tokens are module-scoped."""
import uuid
import pytest
import requests

from tests.conftest import resolve_base_url

BASE = resolve_base_url().rstrip("/") + "/api"
DEMO = {"email": "demo@techsmm.app", "password": "Demo1234"}
PW = "Testpass123"


def _register(prefix):
    u = f"TEST_{prefix}_{uuid.uuid4().hex[:6]}"
    r = requests.post(f"{BASE}/register", json={"username": u, "email": f"delivered+{u.lower()}@resend.dev",
                                                "password": PW, "password_confirmation": PW})
    assert r.status_code == 200, r.text
    d = r.json()
    return {"username": u, "email": d["user"]["email"], "token": d["token"], "data": d}


def h(t):
    return {"Authorization": f"Bearer {t}"}


@pytest.fixture(scope="module")
def demo_token():
    r = requests.post(f"{BASE}/login", json=DEMO)
    if r.status_code != 200:
        pytest.skip(f"demo login failed {r.status_code} {r.text}")
    return r.json()["token"]


@pytest.fixture(scope="module")
def user_a():
    return _register("a")


@pytest.fixture(scope="module")
def user_b():
    return _register("b")


# Auth: register / login / me
class TestAuth:
    def test_register_validation(self):
        bad_user = requests.post(f"{BASE}/register", json={"username": "a b!", "email": "x@y.com",
                                                           "password": PW, "password_confirmation": PW})
        assert bad_user.status_code in (400, 429)
        if bad_user.status_code == 400:
            assert "Username" in bad_user.json()["detail"]
        weak = requests.post(f"{BASE}/register", json={"username": "TEST_weak1", "email": "w@y.com",
                                                       "password": "short", "password_confirmation": "short"})
        assert weak.status_code in (400, 429)

    def test_register_success_and_email(self, user_a):
        d = user_a["data"]
        assert d["user"]["username"] == user_a["username"]
        assert d["user"]["email_verified"] is False
        assert "password_hash" not in d["user"] and "_id" not in d["user"]
        print("verification_sent:", d.get("verification_sent"), "keys:", list(d.keys()))

    def test_register_duplicate_409(self, user_a):
        r = requests.post(f"{BASE}/register", json={"username": user_a["username"], "email": user_a["email"],
                                                    "password": PW, "password_confirmation": PW})
        assert r.status_code in (409, 429), r.text

    def test_login_email_and_username(self, user_a):
        r1 = requests.post(f"{BASE}/login", json={"email": user_a["email"], "password": PW})
        assert r1.status_code == 200 and r1.json()["token"]
        r2 = requests.post(f"{BASE}/login", json={"email": user_a["username"], "password": PW})
        assert r2.status_code == 200 and r2.json()["user"]["username"] == user_a["username"]
        r3 = requests.post(f"{BASE}/login", json={"email": user_a["email"], "password": "Wrong1234"})
        assert r3.status_code in (400, 401)

    def test_me_and_bad_token(self, demo_token):
        r = requests.get(f"{BASE}/me", headers=h(demo_token))
        assert r.status_code == 200 and r.json()["user"]["email"] == DEMO["email"]
        assert requests.get(f"{BASE}/me", headers=h("garbage")).status_code == 401
        assert requests.get(f"{BASE}/me").status_code == 401


# Auth: email codes (forgot / reset / verify / resend)
class TestEmailCodes:
    def test_forgot_password_always_200(self, user_b):
        r = requests.post(f"{BASE}/auth/forgot-password", json={"email": "nobody_x@example.com"})
        assert r.status_code == 200 and r.json()["success"] is True
        r2 = requests.post(f"{BASE}/auth/forgot-password", json={"email": user_b["email"], "to": "evil@x.com",
                                                                 "html": "<b>x</b>", "subject": "pwn"})
        assert r2.status_code == 200

    def test_reset_invalid_code(self, user_b):
        r = requests.post(f"{BASE}/auth/reset-password", json={"email": user_b["email"], "code": "000000",
                                                               "password": "Newpass123", "password_confirmation": "Newpass123"})
        assert r.status_code == 400

    def test_verify_wrong_code_and_resend_429(self, user_a):
        r = requests.post(f"{BASE}/auth/verify-email", json={"code": "000000"}, headers=h(user_a["token"]))
        assert r.status_code == 400
        rs = requests.post(f"{BASE}/auth/resend-verification", headers=h(user_a["token"]))
        assert rs.status_code == 429, rs.text  # registered < 60s ago
        assert requests.post(f"{BASE}/auth/resend-verification").status_code == 401


# Config, catalogue and payment gating (keys intentionally missing)
class TestGating:
    def test_config_and_methods(self):
        c = requests.get(f"{BASE}/config").json()
        assert c["currency"] == "TZS" and c["payments_enabled"] is False and c["catalogue_enabled"] is False
        pm = requests.get(f"{BASE}/payment-methods")
        assert pm.status_code == 200
        print("payment-methods:", pm.text[:300])
        assert "false" in pm.text.lower()

    def test_services_503(self):
        r = requests.get(f"{BASE}/services")
        assert r.status_code == 503 and r.json()["detail"]

    def test_deposit(self, demo_token):
        lo = requests.post(f"{BASE}/deposit", json={"amount": 500, "phone": "0712345678"}, headers=h(demo_token))
        assert lo.status_code == 400
        ok = requests.post(f"{BASE}/deposit", json={"amount": 5000, "phone": "0712345678"}, headers=h(demo_token))
        assert ok.status_code == 503

    def test_webhook_no_signature(self):
        r = requests.post(f"{BASE}/webhooks/snippe", json={"type": "payment.completed", "data": {}})
        assert r.status_code == 401


# Dashboard, wallet, orders
class TestOrders:
    def test_dashboard_wallet_tx_orders(self, user_a):
        t = h(user_a["token"])
        d = requests.get(f"{BASE}/dashboard", headers=t).json()
        assert d["total_orders"] == 0 and d["recent_orders"] == []
        w = requests.get(f"{BASE}/wallet", headers=t)
        assert w.status_code == 200
        assert requests.get(f"{BASE}/transactions", headers=t).status_code == 200
        o = requests.get(f"{BASE}/orders", headers=t)
        assert o.status_code == 200 and o.json()["orders"] == []
        assert requests.get(f"{BASE}/orders/999", headers=t).status_code == 404

    def test_order_validation(self, user_a):
        t = h(user_a["token"])
        bad = requests.post(f"{BASE}/order", json={"service_id": 1, "link": "notalink", "quantity": 100}, headers=t)
        assert bad.status_code == 400
        ok = requests.post(f"{BASE}/order", json={"service_id": 1, "link": "https://instagram.com/test", "quantity": 100}, headers=t)
        assert ok.status_code == 503, ok.text


# Support tickets incl. cross-user isolation
class TestTickets:
    def test_ticket_flow(self, user_a, user_b):
        t = h(user_a["token"])
        bad = requests.post(f"{BASE}/tickets", json={"subject": "TEST_x", "message": "hello there", "related_order_id": 1}, headers=t)
        assert bad.status_code == 400
        r = requests.post(f"{BASE}/tickets", json={"subject": "TEST_ticket", "message": "Need help", "category": "Order"}, headers=t)
        assert r.status_code == 201
        tid = r.json()["ticket_id"]
        assert any(x["id"] == tid for x in requests.get(f"{BASE}/tickets", headers=t).json()["tickets"])
        rep = requests.post(f"{BASE}/tickets/{tid}/messages", json={"message": "TEST follow up"}, headers=t)
        assert rep.status_code == 201
        det = requests.get(f"{BASE}/tickets/{tid}", headers=t).json()
        assert len(det["messages"]) == 2 and det["messages"][1]["message"] == "TEST follow up"
        assert requests.get(f"{BASE}/tickets/{tid}", headers=h(user_b["token"])).status_code == 404
        assert requests.post(f"{BASE}/tickets/{tid}/messages", json={"message": "x"}, headers=h(user_b["token"])).status_code == 404


# Notifications + preferences
class TestAccount:
    def test_notifications(self, user_a):
        t = h(user_a["token"])
        n = requests.get(f"{BASE}/notifications", headers=t)
        assert n.status_code == 200
        print("notifications:", n.text[:200])
        assert requests.post(f"{BASE}/notifications/read-all", headers=t).status_code == 200
        assert requests.get(f"{BASE}/dashboard", headers=t).json()["unread_notifications"] == 0

    def test_preferences(self, user_a):
        t = h(user_a["token"])
        assert requests.put(f"{BASE}/account/preferences", json={"language": "xx"}, headers=t).status_code == 400
        r = requests.put(f"{BASE}/account/preferences", json={"language": "ru", "notification_prefs": {"announcements": False}}, headers=t)
        assert r.status_code == 200, r.text
        assert requests.get(f"{BASE}/me", headers=t).json()["user"]["language"] == "ru"

    def test_change_email_requires_password(self, user_b):
        t = h(user_b["token"])
        r = requests.put(f"{BASE}/account/email", json={"email": "delivered+x1@resend.dev", "password": "Wrong999"}, headers=t)
        assert r.status_code == 400

    def test_change_password_rotates_token(self, user_b):
        old = user_b["token"]
        r = requests.put(f"{BASE}/account/password", json={"current_password": PW, "password": "Newpass123",
                                                          "confirm_password": "Newpass123"}, headers=h(old))
        assert r.status_code == 200 and r.json()["token"]
        assert requests.get(f"{BASE}/me", headers=h(old)).status_code == 401
        assert requests.get(f"{BASE}/me", headers=h(r.json()["token"])).status_code == 200


# API key + /api/v2 + child panels
class TestReseller:
    def test_api_key_and_v2(self, user_a):
        t = h(user_a["token"])
        assert requests.get(f"{BASE}/account/api-key", headers=t).json()["has_key"] is False
        c = requests.post(f"{BASE}/account/api-key", headers=t).json()
        key = c["api_key"]
        assert len(key) == 64
        g = requests.get(f"{BASE}/account/api-key", headers=t).json()
        assert g["has_key"] and key not in str(g) and g["masked"].endswith(key[-4:])
        v = requests.post(f"{BASE}/v2", data={"key": key, "action": "balance"})
        assert v.status_code == 200 and v.json()["balance"] == "0.00", v.text
        assert "error" in requests.post(f"{BASE}/v2", data={"key": "bad", "action": "balance"}).json()
        assert requests.delete(f"{BASE}/account/api-key", headers=t).status_code == 200
        assert "error" in requests.post(f"{BASE}/v2", data={"key": key, "action": "balance"}).json()

    def test_child_panels(self, user_a):
        t = h(user_a["token"])
        cu = f"TEST_cp{uuid.uuid4().hex[:5]}"
        r = requests.post(f"{BASE}/child-panels", json={"username": cu, "email": f"delivered+{cu.lower()}@resend.dev",
                                                        "password": PW, "password_confirmation": PW}, headers=t)
        print("child panel:", r.status_code, r.text[:300])
        assert r.status_code == 201
        lst = requests.get(f"{BASE}/child-panels", headers=t)
        assert lst.status_code == 200 and cu in lst.text
