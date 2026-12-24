from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.main import SpaFiles


def test_web_app_fallback_leaves_protocol_paths_alone(tmp_path):
    (tmp_path / "index.html").write_text("<!doctype html>")
    app = FastAPI()
    app.mount("/", SpaFiles(directory=tmp_path, html=True))
    client = TestClient(app)
    assert client.get("/profile").text == "<!doctype html>"
    for path in ("/.well-known/oauth-protected-resource", "/.well-known/oauth-authorization-server", "/api/nothing"):
        assert client.get(path).status_code == 404
