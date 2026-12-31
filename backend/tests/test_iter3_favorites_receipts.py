"""Iteration 3: favourites, admin overview TZ/open tickets, deposit approve w/ receipt, receipts pref."""
import os
import random
import string
from datetime import datetime, timedelta, timezone

import pytest
import requests
from dotenv import load_dotenv
from pymongo import MongoClient

from .conftest import BASE_URL

API = f"{BASE_URL}/api"
PW = "TestPass123!"


def h(t):
    return {"Authorization": f"Bearer {t}"}


@pytest.fixture(scope="module")
def mongo():
    load_dotenv("/app/backend/.env")
    c = MongoClient(os.environ["MONGO_URL"])
    return c[os.environ["DB_NAME"]]


@pytest.fixture(scope="module")
def admin_token():
    r = requests.post(f"{API}/login", json={"email": "demo@techsmm.app", "password": "Demo1234"}, timeout=30)
    if r.status_code == 429:
        pytest.skip("login rate-limited")
    assert r.status_code == 200, r.text
    return r.json()["token"]


@pytest.fixture(scope="module")
def test_user(mongo):
    rnd = "".join(random.choices(string.ascii_lowercase + string.digits, k=6))
    u = f"TEST_fav_{rnd}"
    r = requests.post(f"{API}/register", json={"username": u, "email": f"delivered+{u.lower()}@resend.dev",
                                               "password": PW, "password_confirmation": PW}, timeout=30)
    if r.status_code == 429:
        pytest.skip("register rate-limited")
    assert r.status_code == 200, r.text
    d = r.json()
    yield d
    mongo.users.delete_one({"id": d["user"]["id"]})


@pytest.fixture(scope="module")
def service_ids():
    r = requests.get(f"{API}/services", timeout=60)
    assert r.status_code == 200, r.text
    ids = [s["service"] for s in r.json()["services"]]
    assert len(ids) > 1000
    return ids


# Favourites
class TestFavorites:
    def test_requires_auth(self):
        assert requests.get(f"{API}/favorites", timeout=30).status_code == 401
        assert requests.post(f"{API}/favorites/1", timeout=30).status_code == 401

    def test_toggle_on_off(self, test_user, service_ids):
        t = test_user["token"]
        sid = service_ids[0]
        r = requests.get(f"{API}/favorites", headers=h(t), timeout=30)
        assert r.status_code == 200 and r.json()["favorites"] == []
        r = requests.post(f"{API}/favorites/{sid}", headers=h(t), timeout=30)
        assert r.status_code == 200 and r.json() == {"favorite": True}
        assert sid in requests.get(f"{API}/favorites", headers=h(t), timeout=30).json()["favorites"]
        r = requests.post(f"{API}/favorites/{sid}", headers=h(t), timeout=30)
        assert r.json() == {"favorite": False}
        assert sid not in requests.get(f"{API}/favorites", headers=h(t), timeout=30).json()["favorites"]

    def test_invalid_id_422(self, test_user):
        r = requests.post(f"{API}/favorites/abc", headers=h(test_user["token"]), timeout=30)
        assert r.status_code == 422

    def test_nonexistent_service_rejected(self, test_user):
        # A service id that does not exist in the catalogue should not be storable
        r = requests.post(f"{API}/favorites/999999999", headers=h(test_user["token"]), timeout=30)
        if r.status_code == 200 and r.json().get("favorite"):
            requests.post(f"{API}/favorites/999999999", headers=h(test_user["token"]), timeout=30)
        assert r.status_code in (400, 404), f"nonexistent service accepted: {r.status_code} {r.text}"

    def test_max_50(self, test_user, service_ids):
        t = test_user["token"]
        for sid in service_ids[1:51]:
            assert requests.post(f"{API}/favorites/{sid}", headers=h(t), timeout=30).json()["favorite"] is True
        assert len(requests.get(f"{API}/favorites", headers=h(t), timeout=30).json()["favorites"]) == 50
        r = requests.post(f"{API}/favorites/{service_ids[60]}", headers=h(t), timeout=30)
        assert r.status_code == 400 and "50" in r.json()["detail"]
        # toggling off still works at cap
        assert requests.post(f"{API}/favorites/{service_ids[1]}", headers=h(t), timeout=30).json()["favorite"] is False


# Receipts preference
class TestReceiptsPref:
    def test_receipts_false_persists(self, test_user):
        t = test_user["token"]
        assert test_user["user"]["notification_prefs"].get("receipts") is True
        r = requests.put(f"{API}/account/preferences", headers=h(t),
                         json={"notification_prefs": {**test_user["user"]["notification_prefs"], "receipts": False}}, timeout=30)
        assert r.status_code == 200, r.text
        me = requests.get(f"{API}/me", headers=h(t), timeout=30).json()
        user = me.get("user", me)
        assert user["notification_prefs"]["receipts"] is False
        assert user["notification_prefs"]["orders"] is True
        # restore for the approve test so the receipt send path runs
        requests.put(f"{API}/account/preferences", headers=h(t),
                     json={"notification_prefs": {**test_user["user"]["notification_prefs"], "receipts": True}}, timeout=30)


# Admin overview
class TestAdminOverview:
    def test_open_tickets_and_daily(self, admin_token):
        r = requests.get(f"{API}/admin/overview", headers=h(admin_token), timeout=30)
        assert r.status_code == 200, r.text
        d = r.json()
        tl = requests.get(f"{API}/admin/tickets", headers=h(admin_token), timeout=30).json()["tickets"]
        assert d["open_tickets"] == len(tl)
        assert all(t["status"] != "Closed" for t in tl)
        assert len(d["daily"]) == 7
        today_eat = (datetime.now(timezone.utc) + timedelta(hours=3)).date()
        assert d["daily"][-1]["date"] == today_eat.isoformat()
        assert d["daily"][0]["date"] == (today_eat - timedelta(days=6)).isoformat()
        assert d["today_sales"] == d["daily"][-1]["sales"]

    def test_closed_filter(self, admin_token):
        r = requests.get(f"{API}/admin/tickets?status=Closed", headers=h(admin_token), timeout=30)
        assert r.status_code == 200
        assert all(t["status"] == "Closed" for t in r.json()["tickets"])


# Admin approve with receipt email
class TestApproveWithReceipt:
    def test_approve_pending(self, admin_token, test_user, mongo):
        uid = test_user["user"]["id"]
        dep_id = 900000000 + random.randint(1, 99999)
        now = datetime.now(timezone.utc).isoformat()
        mongo.deposits.insert_one({"id": dep_id, "user_id": uid, "amount_tzs": 1000, "method": "snippe",
                                   "method_label": "TEST", "provider": "snippe", "phone": "255700000000",
                                   "status": "Pending", "provider_reference": "TEST_ref", "created_at": now, "updated_at": now})
        try:
            r = requests.post(f"{API}/admin/deposits/{dep_id}/approve", headers=h(admin_token), timeout=30)
            assert r.status_code == 200, r.text
            assert r.json() == {"success": True}
            assert mongo.deposits.find_one({"id": dep_id})["status"] == "Approved"
            me = requests.get(f"{API}/me", headers=h(test_user["token"]), timeout=30).json()
            assert me.get("user", me)["balance_tzs"] == 1000
            r2 = requests.post(f"{API}/admin/deposits/{dep_id}/approve", headers=h(admin_token), timeout=30)
            assert r2.status_code == 409
        finally:
            mongo.deposits.delete_one({"id": dep_id})
            mongo.notifications.delete_many({"user_id": uid})


# Approve must still succeed when receipt email fails (undeliverable recipient)
class TestApproveReceiptFailure:
    def test_approve_when_email_fails(self, admin_token, mongo):
        rnd = "".join(random.choices(string.ascii_lowercase + string.digits, k=6))
        u = f"TEST_rcf_{rnd}"
        r = requests.post(f"{API}/register", json={"username": u, "email": f"{u.lower()}@example.com",
                                                   "password": PW, "password_confirmation": PW}, timeout=30)
        if r.status_code == 429:
            pytest.skip("register rate-limited")
        assert r.status_code == 200, r.text
        uid = r.json()["user"]["id"]
        dep_id = 900000000 + random.randint(100000, 199999)
        now = datetime.now(timezone.utc).isoformat()
        mongo.deposits.insert_one({"id": dep_id, "user_id": uid, "amount_tzs": 2000, "method": "snippe",
                                   "method_label": "TEST", "provider": "snippe", "phone": "255700000000",
                                   "status": "Pending", "provider_reference": None, "created_at": now, "updated_at": now})
        try:
            r = requests.post(f"{API}/admin/deposits/{dep_id}/approve", headers=h(admin_token), timeout=30)
            assert r.status_code == 200, r.text
            assert mongo.users.find_one({"id": uid})["balance_tzs"] == 2000
        finally:
            mongo.deposits.delete_one({"id": dep_id})
            mongo.notifications.delete_many({"user_id": uid})
            mongo.users.delete_one({"id": uid})
