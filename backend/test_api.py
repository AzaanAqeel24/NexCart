import os
os.environ["NEXCART_DATABASE_URL"] = "sqlite:///:memory:"
from fastapi.testclient import TestClient
from backend.main import app, engine, metadata, add_user
import pytest

@pytest.fixture()
def client():
    metadata.drop_all(engine)
    with TestClient(app) as c:
        yield c

def register(client, email="shopper@example.test"):
    return client.post("/api/auth/register", json={"name":"Test Shopper","email":email,"password":"sample-password-123"})

def test_catalogue(client):
    assert client.get("/api/health").json()["database"] == "sqlite"
    items = client.get("/api/products").json()["products"]
    assert len(items) >= 194 and items[0]["thumbnail"].startswith("https://cdn.dummyjson.com/")
    assert client.get("/api/products/1").json()["id"] == 1

def test_auth_and_persistence(client):
    assert client.get("/api/orders").status_code == 401
    r = register(client)
    assert r.status_code == 201 and "password" not in str(r.json())
    assert "httponly" in r.headers["set-cookie"].lower()
    assert client.get("/api/auth/me").json()["user"]["email"] == "shopper@example.test"
    assert client.put("/api/state",json={"cart":[{"id":1,"quantity":2}],"wishlist":[2]}).status_code == 200
    assert client.post("/api/auth/logout").status_code == 200
    assert client.post("/api/auth/login",json={"email":"shopper@example.test","password":"wrong"}).status_code == 401
    r = client.post("/api/auth/login",json={"email":"shopper@example.test","password":"sample-password-123"})
    assert r.json()["cart"][0]["quantity"] == 2
    assert r.json()["wishlist"][0]["id"] == 2
    assert client.get("/api/admin/products").status_code == 403
    assert client.get("/api/admin/orders").status_code == 403

def test_checkout_and_stock(client):
    register(client)
    item = client.get("/api/products/1").json()
    r = client.post("/api/orders",json={"items":[{"id":1,"quantity":1,"price":0}]})
    assert r.status_code == 201
    order = r.json()
    assert order["totalPkr"] > 350 and len(order["items"]) == 1
    assert client.get("/api/products/1").json()["stock"] == item["stock"]-1
    assert client.get("/api/orders").json()[0]["id"] == order["id"]
    assert client.get("/api/auth/me").json()["cart"] == []
    assert client.post("/api/orders",json={"items":[{"id":1,"quantity":100}]}).status_code == 409
    client.post("/api/auth/logout")
    register(client,"other@example.test")
    assert client.get("/api/orders").json() == []

def test_admin_and_origin(client):
    with engine.begin() as conn:
        add_user(conn, "Test Admin", "admin@example.test", "test-admin-password-123", admin=True)
    result = client.post("/api/auth/login",json={"email":"admin@example.test","password":"test-admin-password-123"})
    assert result.status_code == 200 and result.json()["user"]["admin"] is True
    assert client.get("/api/admin/products").status_code == 200
    assert client.get("/api/admin/orders").status_code == 200
    item = {"title":"New demo product","description":"A test-only product","category":"accessories","price":10,"stock":5,"thumbnail":""}
    r=client.post("/api/admin/products",json=item)
    assert r.status_code == 201
    pid=r.json()["id"]
    assert client.get(f"/api/products/{pid}").json()["stock"] == 5
    assert client.put(f"/api/admin/products/{pid}",json={**item,"stock":4,"active":False}).status_code == 200
    assert client.get(f"/api/products/{pid}").status_code == 404
    assert client.post("/api/auth/logout",headers={"Origin":"https://unrelated.example"}).status_code == 403
