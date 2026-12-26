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
    # Tried in this order. Each has its own free quota. Models without a key are skipped.
    llm_models: str = (
        "gemini:gemini-3.5-flash-lite,gemini:gemini-3.1-flash-lite,groq:openai/gpt-oss-120b,groq:qwen/qwen3.8-27b"
    )
    llm_strong_model: str = "groq:openai/gpt-oss-120b"  # goes first when a turn is taking many steps
    use_weather: bool = True  # suggestions ask open-meteo.com for the weather in the user's area
    enforce_open_hours: bool = False
    order_step_seconds: int = 60
    confirmation_ttl_seconds: int = 600
    daily_message_limit: int = 40  # chat messages per user
    chat_messages_per_ip_day: int = 80
    chat_messages_total_day: int = 150  # keeps one day's use inside the free LLM quota
    accounts_per_ip_hour: int = 60
    eval_accounts_per_ip_hour: int = 300  # automated tests create one user per task
    login_attempts_per_account: int = 10  # per address and account, in 15 minutes
    login_attempts_per_ip: int = 60  # in 15 minutes
    guest_items_per_ip_hour: int = 60
    reset_emails_per_ip_hour: int = 10
    # Voice input: Whisper on Groq, tried in this order. The browser's own engine takes over when it is unavailable.
    speech_models: str = "whisper-large-v3,whisper-large-v3-turbo"
    voice_per_user_day: int = 40
    voice_total_day: int = 180
    # Password reset emails. Any SMTP account works; without one the feature is off.
    smtp_host: str = ""
    smtp_port: int = 587
    smtp_user: str = ""
    smtp_password: str = ""
    smtp_from: str = ""
    public_url: str = ""  # used in emailed links; never taken from the request, which can be forged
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

    @property
    def web_url(self) -> str:
        if self.public_url:
            return self.public_url.rstrip("/")
        if self.vercel_project_production_url:
            return f"https://{self.vercel_project_production_url}"
        return "http://localhost:5173"

    def require_database_url(self) -> str:
        if not self.database_url:
            raise RuntimeError("DATABASE_URL is not set. See .env.example.")
        return self.database_url


@lru_cache
def get_settings() -> Settings:
    return Settings()
