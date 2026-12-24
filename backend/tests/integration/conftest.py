import socket
import threading
import time

import httpx
import pytest
import uvicorn
from helpers import bearer

from app.features.users.schemas import UserView
from app.integrations.mcp_client.toolbox import connect
from app.main import create_app


@pytest.fixture(scope="session")
def base():
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        port = sock.getsockname()[1]
    server = uvicorn.Server(uvicorn.Config(create_app(), host="127.0.0.1", port=port, log_level="warning"))
    thread = threading.Thread(target=server.run, daemon=True)
    thread.start()
    while not server.started:
        time.sleep(0.05)
    yield f"http://127.0.0.1:{port}"
    server.should_exit = True
    thread.join(timeout=10)


@pytest.fixture
def new_user(base):
    opened = []

    def make(diet="veg", allergens=(), city="Bengaluru"):
        profile = {"diet": diet, "allergens": list(allergens), "city": city}
        token = httpx.post(f"{base}/api/eval/token", json=profile).raise_for_status().json()["token"]
        me = httpx.get(f"{base}/api/me", headers=bearer(token)).raise_for_status().json()
        context = connect(f"{base}/mcp", token)
        opened.append(context)
        return context.__enter__(), UserView.model_validate(me), token

    yield make
    for context in opened:
        context.__exit__(None, None, None)
