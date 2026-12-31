"""Iteration 4: admin overview deposits grouped by approved_at (EAT), admin tickets list uncapped == open_tickets."""
import os
from datetime import datetime, timedelta, timezone

import pytest
import requests
from dotenv import load_dotenv
from pymongo import MongoClient

from .conftest import BASE_URL

API = f"{BASE_URL}/api"
EAT = timedelta(hours=3)
DEP_IDS = [9800001, 9800002]
TICKET_IDS = list(range(9900001, 9900106))  # 105 tickets to exceed old 100 cap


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


def overview(tok):
    r = requests.get(f"{API}/admin/overview", headers=h(tok), timeout=30)
    assert r.status_code == 200, r.text
    return r.json()


# Admin overview: deposits counted on approval day (approved_at), not creation day
class TestDepositsByApprovalDay:
    def test_today_deposits_uses_approved_at(self, mongo, admin_token):
        before = overview(admin_token)
        now = datetime.now(timezone.utc)
        today_eat_start = datetime.combine((now + EAT).date(), datetime.min.time(), tzinfo=timezone.utc) - EAT
        yesterday_mid = today_eat_start - timedelta(hours=6)
        try:
            # created 3 days ago, approved now -> counts today
            mongo.deposits.insert_one({"id": DEP_IDS[0], "user_id": 999999, "amount_tzs": 777.0, "status": "Approved",
                                       "method": "snippe", "phone": "TEST_", "created_at": (now - timedelta(days=3)).isoformat(),
                                       "approved_at": now.isoformat(), "updated_at": now.isoformat()})
            # created now, approved yesterday (EAT) -> must NOT count today
            mongo.deposits.insert_one({"id": DEP_IDS[1], "user_id": 999999, "amount_tzs": 5000.0, "status": "Approved",
                                       "method": "snippe", "phone": "TEST_", "created_at": now.isoformat(),
                                       "approved_at": yesterday_mid.isoformat(), "updated_at": now.isoformat()})
            after = overview(admin_token)
            assert after["today_deposits"] - before["today_deposits"] == pytest.approx(777.0)
            assert after["daily"][-1]["deposits"] == after["today_deposits"]
            assert after["daily"][-2]["deposits"] - before["daily"][-2]["deposits"] == pytest.approx(5000.0)
            assert len(after["daily"]) == 7
        finally:
            mongo.deposits.delete_many({"id": {"$in": DEP_IDS}})


# Admin tickets list: every non-Closed ticket, no 100 cap, equals open_tickets
class TestTicketsUncapped:
    def test_tickets_len_matches_open_count(self, admin_token):
        d = overview(admin_token)
        tl = requests.get(f"{API}/admin/tickets", headers=h(admin_token), timeout=30).json()["tickets"]
        assert len(tl) == d["open_tickets"]
        assert all(t["status"] != "Closed" for t in tl)
        assert all("_id" not in t for t in tl)

    def test_more_than_100_open_tickets(self, mongo, admin_token):
        now = datetime.now(timezone.utc).isoformat()
        try:
            mongo.tickets.insert_many([{"id": i, "user_id": 999999, "subject": f"TEST_ticket_{i}", "category": "Other",
                                        "status": "Pending", "related_order_id": None, "created_at": now, "updated_at": now}
                                       for i in TICKET_IDS])
            d = overview(admin_token)
            tl = requests.get(f"{API}/admin/tickets", headers=h(admin_token), timeout=60).json()["tickets"]
            assert d["open_tickets"] >= 105
            assert len(tl) == d["open_tickets"]
            assert set(TICKET_IDS).issubset({t["id"] for t in tl})
        finally:
            mongo.tickets.delete_many({"id": {"$in": TICKET_IDS}})

    def test_tickets_requires_admin(self):
        assert requests.get(f"{API}/admin/tickets", timeout=30).status_code in (401, 403)
