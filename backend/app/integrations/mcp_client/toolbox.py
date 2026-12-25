"""Genie's view of the MCP server: it uses the same tools as any other client."""

import json
from collections.abc import Iterator
from contextlib import asynccontextmanager, contextmanager
from dataclasses import dataclass
from typing import Any

import httpx2
from anyio.from_thread import start_blocking_portal
from mcp import Client
from mcp.client.streamable_http import streamable_http_client


@dataclass
class ToolResult:
    ok: bool
    data: dict[str, Any]


def _simplify(node: Any) -> Any:
    """Gemini rejects some JSON Schema keywords. The server still validates every call."""
    if isinstance(node, list):
        return [_simplify(item) for item in node]
    if not isinstance(node, dict):
        return node
    if "anyOf" in node:  # "X or null" becomes just X: the field is optional anyway
        options = [o for o in node["anyOf"] if o.get("type") != "null"]
        if len(options) == 1:
            node = {**{k: v for k, v in node.items() if k != "anyOf"}, **options[0]}
    return {
        k: _simplify(v) for k, v in node.items() if k not in ("$schema", "additionalProperties", "default", "title")
    }


class Toolbox:
    def __init__(self, client: Client, portal, specs: list[dict]):
        self._client = client
        self._portal = portal
        self.specs = specs

    def call(self, name: str, args: dict[str, Any]) -> ToolResult:
        result = self._portal.call(self._client.call_tool, name, args)
        data = result.structured_content
        if data is None:
            text = next((c.text for c in result.content if c.type == "text"), "")
            try:
                data = json.loads(text)
            except ValueError:
                data = {"error": {"code": "tool_error", "message": text}}
        return ToolResult(ok=not result.is_error, data=data)


@asynccontextmanager
async def _client(url: str, token: str):
    async with httpx2.AsyncClient(headers={"Authorization": f"Bearer {token}"}, timeout=30) as http:
        async with Client(streamable_http_client(url, http_client=http)) as client:
            yield client


@contextmanager
def connect(url: str, token: str) -> Iterator[Toolbox]:
    """A blocking wrapper around the async MCP client, for use from a worker thread."""
    with start_blocking_portal() as portal, portal.wrap_async_context_manager(_client(url, token)) as client:
        tools = portal.call(client.list_tools).tools
        specs = [
            {"name": t.name, "description": t.description or "", "parameters": _simplify(t.input_schema)} for t in tools
        ]
        failure = None
        try:
            yield Toolbox(client, portal, specs)
        except Exception as err:  # noqa: BLE001 - raised again below
            failure = err
    if failure:  # raised out here, because the client would wrap it in an exception group
        raise failure
