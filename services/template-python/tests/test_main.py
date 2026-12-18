from fastapi.testclient import TestClient
from app.main import app
from app.grpc_server import create_grpc_server

client = TestClient(app)


def test_healthz_ok():
    res = client.get("/healthz")
    assert res.status_code == 200
    body = res.json()
    assert body["status"] == "ok"
    assert body["service"] == "template-python"


def test_healthz_invalid_uuid_returns_rfc7807():
    res = client.get("/healthz?vehicle_id=invalid-uuid")
    assert res.status_code == 422
    assert res.headers["content-type"] == "application/problem+json"
    body = res.json()
    assert body["title"] == "Validation Error"
    assert body["status"] == 422


def test_grpc_server_instantiation():
    server = create_grpc_server(port=0)
    assert server is not None
    server.stop(0)

