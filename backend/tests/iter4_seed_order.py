"""Helper (not a pytest module): insert/delete TEST order 990001 for demo user. Usage: python iter4_seed_order.py insert|delete"""
import os
import sys
from datetime import datetime, timezone

import requests
from dotenv import load_dotenv
from pymongo import MongoClient

load_dotenv("/app/backend/.env")
load_dotenv("/app/frontend/.env")
db = MongoClient(os.environ["MONGO_URL"])[os.environ["DB_NAME"]]
API = os.environ["EXPO_PUBLIC_BACKEND_URL"].rstrip("/") + "/api"
OID = 990001

if sys.argv[1] == "insert":
    r = requests.get(f"{API}/services/6497", timeout=30)
    print("service status", r.status_code, r.text[:400])
    svc = r.json().get("service", {}) if r.ok else {}
    now = datetime.now(timezone.utc).isoformat()
    demo = db.users.find_one({"email": "demo@techsmm.app"}, {"_id": 0, "id": 1, "language": 1, "favorites": 1})
    print("demo", demo)
    if db.orders.find_one({"id": OID}):
        print("already exists")
    else:
        db.orders.insert_one({"id": OID, "user_id": demo["id"], "techsmm_order_id": "0", "service_id": 6497,
                              "service_name": svc.get("name", "TEST_ Instagram Followers"), "category": svc.get("category", "Instagram Followers"),
                              "link": "https://instagram.com/test", "quantity": 1000, "charge_tzs": 1374, "status": "Completed",
                              "start_count": "0", "remains": "0", "refunded": False, "refund_tzs": 0, "source": "app",
                              "history": [{"status": "Completed", "at": now}], "created_at": now, "updated_at": now})
        print("inserted", OID)
else:
    print("deleted", db.orders.delete_one({"id": OID}).deleted_count)
