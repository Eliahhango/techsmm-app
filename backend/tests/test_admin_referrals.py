"""Iteration 2: admin area, referral rewards, Swahili preference."""
import os
import random
import string
import time

import pytest
import requests
from dotenv import load_dotenv
from pymongo import MongoClient

from .conftest import BASE_URL

API = f"{BASE_URL}/api"
PW = "TestPass123!"


def h(t):
    return {"Authorization": f"Bearer {t}"}


def _rand(n=6):
    return "".join(random.choices(string.ascii_lowercase + string.digits, k=n))


def _register(prefix, referral_code=None):
    u = f"TEST_{prefix}_{_rand()}"
    body = {"username": u, "email": f"{u.lower()}@example.com", "password": PW, "password_confirmation": PW}
    if referral_code is not None:
        body["referral_code"] = referral_code
    return requests.post(f"{API}/register", json=body, timeout=30)


@pytest.fixture(scope="module")
def admin_token():
    r = requests.post(f"{API}/login", json={"email": "demo@techsmm.app", "password": "Demo1234"}, timeout=30)
    assert r.status_code == 200, r.text
    assert r.json()["user"]["role"] == "admin"
    return r.json()["token"]


@pytest.fixture(scope="module")
def inviter():
    r = _register("inv")
    if r.status_code == 429:
        pytest.skip("register rate-limited")
    assert r.status_code == 200, r.text
    d = r.json()
    assert d["user"].get("referral_code")
    return d


@pytest.fixture(scope="module")
def mongo():
    load_dotenv("/app/backend/.env")
    c = MongoClient(os.environ["MONGO_URL"])
    return c[os.environ["DB_NAME"]]


# Admin role gating
class TestAdminGating:
    @pytest.mark.parametrize("method,path", [
        ("get", "/admin/overview"), ("get", "/admin/deposits?status=Pending"), ("get", "/admin/tickets"),
        ("post", "/admin/tickets/1/close"), ("post", "/admin/deposits/1/approve"), ("post", "/admin/deposits/1/reject")])
    def test_non_admin_403(self, inviter, method, path):
        r = getattr(requests, method)(f"{API}{path}", headers=h(inviter["token"]), timeout=30)
        assert r.status_code == 403, f"{path}: {r.status_code} {r.text}"

    def test_unauth_401(self):
        r = requests.get(f"{API}/admin/overview", timeout=30)
        assert r.status_code in (401, 403)


# Admin endpoints
class TestAdmin:
    def test_overview(self, admin_token):
        r = requests.get(f"{API}/admin/overview", headers=h(admin_token), timeout=30)
        assert r.status_code == 200, r.text
        d = r.json()
        for k in ("today_sales", "today_deposits", "today_orders", "users", "pending_deposits", "open_tickets"):
            assert isinstance(d[k], (int, float)), k
        assert len(d["daily"]) == 7 and {"date", "sales", "deposits"} <= set(d["daily"][0])

    def test_deposits_pending(self, admin_token):
        r = requests.get(f"{API}/admin/deposits", params={"status": "Pending"}, headers=h(admin_token), timeout=30)
        assert r.status_code == 200 and isinstance(r.json()["deposits"], list)
        assert all("_id" not in x for x in r.json()["deposits"])

    def test_tickets_and_close(self, admin_token, inviter):
        t = requests.post(f"{API}/tickets", json={"subject": "TEST_admin close", "message": "hello admin"},
                          headers=h(inviter["token"]), timeout=30)
        assert t.status_code == 201, t.text
        tid = t.json()["ticket_id"]
        lst = requests.get(f"{API}/admin/tickets", headers=h(admin_token), timeout=30).json()["tickets"]
        row = next(x for x in lst if x["id"] == tid)
        assert row["username"] == inviter["user"]["username"]
        # admin can open and reply on another user's thread
        d = requests.get(f"{API}/tickets/{tid}", headers=h(admin_token), timeout=30)
        assert d.status_code == 200
        rep = requests.post(f"{API}/tickets/{tid}/messages", json={"message": "TEST admin reply"}, headers=h(admin_token), timeout=30)
        assert rep.status_code == 201 and rep.json()["status"] == "Answered"
        c = requests.post(f"{API}/admin/tickets/{tid}/close", headers=h(admin_token), timeout=30)
        assert c.status_code == 200
        d = requests.get(f"{API}/tickets/{tid}", headers=h(inviter["token"]), timeout=30).json()
        assert d["ticket"]["status"] == "Closed"
        assert any(m["is_admin"] for m in d["messages"])

    def test_close_missing_ticket_404(self, admin_token):
        r = requests.post(f"{API}/admin/tickets/99999999/close", headers=h(admin_token), timeout=30)
        assert r.status_code == 404

    def test_approve_reject_missing(self, admin_token):
        a = requests.post(f"{API}/admin/deposits/99999999/approve", headers=h(admin_token), timeout=30)
        assert a.status_code == 404
        b = requests.post(f"{API}/admin/deposits/99999999/reject", headers=h(admin_token), timeout=30)
        assert b.status_code in (404, 409)


# Referrals + rewards
class TestReferrals:
    def test_get_referrals(self, inviter):
        r = requests.get(f"{API}/referrals", headers=h(inviter["token"]), timeout=30)
        assert r.status_code == 200
        d = r.json()
        assert d["code"] == inviter["user"]["referral_code"]
        assert d["invited"] == 0 and d["rewarded"] == 0 and d["earned_tzs"] == 0 and d["reward_tzs"] == 1000

    def test_invalid_code_400(self):
        r = _register("bad", referral_code="ZZZZZZZZ")
        if r.status_code == 429:
            pytest.skip("rate limited")
        assert r.status_code == 400 and "referral" in r.text.lower()

    def test_valid_code_and_reward_once(self, inviter, admin_token, mongo):
        code = inviter["user"]["referral_code"].lower()  # also checks case-insensitivity
        r = _register("ref", referral_code=code)
        if r.status_code == 429:
            pytest.skip("rate limited")
        assert r.status_code == 200, r.text
        invitee = r.json()["user"]
        d = requests.get(f"{API}/referrals", headers=h(inviter["token"]), timeout=30).json()
        assert d["invited"] == 1 and d["rewarded"] == 0
        # Seed two pending TEST deposits for invitee and approve via admin
        base = 900000000 + random.randint(0, 99999) * 10
        ids = [base, base + 1]
        for i in ids:
            mongo.deposits.insert_one({"id": i, "user_id": invitee["id"], "amount_tzs": 2000.0, "status": "Pending",
                                       "method": "TEST", "created_at": time.strftime("%Y-%m-%dT%H:%M:%S+00:00", time.gmtime())})
        try:
            a = requests.post(f"{API}/admin/deposits/{ids[0]}/approve", headers=h(admin_token), timeout=30)
            assert a.status_code == 200, a.text
            again = requests.post(f"{API}/admin/deposits/{ids[0]}/approve", headers=h(admin_token), timeout=30)
            assert again.status_code == 409
            a2 = requests.post(f"{API}/admin/deposits/{ids[1]}/approve", headers=h(admin_token), timeout=30)
            assert a2.status_code == 200
            d = requests.get(f"{API}/referrals", headers=h(inviter["token"]), timeout=30).json()
            assert d["rewarded"] == 1 and d["earned_tzs"] == 1000
            w = requests.get(f"{API}/wallet", headers=h(inviter["token"]), timeout=30).json()
            bal = w.get("balance_tzs", w.get("wallet", {}).get("balance_tzs") if isinstance(w.get("wallet"), dict) else None)
            assert bal == 1000, w
        finally:
            mongo.deposits.delete_many({"id": {"$in": ids}})

    def test_reject_pending(self, admin_token, inviter, mongo):
        i = 900000000 + random.randint(0, 99999) * 10 + 5
        mongo.deposits.insert_one({"id": i, "user_id": inviter["user"]["id"], "amount_tzs": 1500.0, "status": "Pending",
                                   "method": "TEST", "created_at": "2026-12-01T00:00:00+00:00"})
        try:
            pend = requests.get(f"{API}/admin/deposits", params={"status": "Pending"}, headers=h(admin_token), timeout=30).json()
            assert any(x["id"] == i and x["username"] == inviter["user"]["username"] for x in pend["deposits"])
            r = requests.post(f"{API}/admin/deposits/{i}/reject", headers=h(admin_token), timeout=30)
            assert r.status_code == 200
            r2 = requests.post(f"{API}/admin/deposits/{i}/approve", headers=h(admin_token), timeout=30)
            assert r2.status_code == 409
        finally:
            mongo.deposits.delete_many({"id": i})


# Language preference
class TestLanguage:
    def test_sw_preference(self, inviter):
        r = requests.put(f"{API}/account/preferences", json={"language": "sw"}, headers=h(inviter["token"]), timeout=30)
        assert r.status_code == 200 and r.json()["user"]["language"] == "sw"
        me = requests.get(f"{API}/me", headers=h(inviter["token"]), timeout=30).json()
        assert (me.get("user") or me)["language"] == "sw"
        bad = requests.put(f"{API}/account/preferences", json={"language": "xx"}, headers=h(inviter["token"]), timeout=30)
        assert bad.status_code == 400
