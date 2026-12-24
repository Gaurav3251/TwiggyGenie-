"""Settings come from environment variables, or the .env file at the repository root."""

from functools import lru_cache
from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict

ROOT = Path(__file__).resolve().parents[3]


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=ROOT / ".env", extra="ignore")

    database_url: str = ""
    gemini_api_key: str = ""
    groq_api_key: str = ""
    gemini_model: str = "gemini-3.5-flash-lite"
    groq_model: str = "openai/gpt-oss-20b"
    enforce_open_hours: bool = False
    order_step_seconds: int = 60
    confirmation_ttl_seconds: int = 600
    daily_message_limit: int = 40  # chat messages per user
    chat_messages_per_ip_day: int = 80
    chat_messages_total_day: int = 150  # keeps one day's use inside the free LLM quota
    accounts_per_ip_hour: int = 60
    login_attempts_per_account: int = 10  # per address and account, in 15 minutes
    login_attempts_per_ip: int = 60  # in 15 minutes
    api_docs: bool = True  # never served on Vercel
    vercel: str = ""  # set by Vercel itself
    token_days: int = 30
    port: int = 8000
    mcp_url: str = ""
    vercel_project_production_url: str = ""

    @property
    def mcp_endpoint(self) -> str:
        """Where Genie reaches the MCP server."""
        if self.mcp_url:
            return self.mcp_url
        if self.vercel_project_production_url:
            return f"https://{self.vercel_project_production_url}/mcp"
        return f"http://127.0.0.1:{self.port}/mcp"

    def require_database_url(self) -> str:
        if not self.database_url:
            raise RuntimeError("DATABASE_URL is not set. See .env.example.")
        return self.database_url


@lru_cache
def get_settings() -> Settings:
    return Settings()
