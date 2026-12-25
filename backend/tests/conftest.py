"""Database tests run when TEST_DATABASE_URL points at a set-up database."""

import os

if os.getenv("TEST_DATABASE_URL"):
    os.environ["DATABASE_URL"] = os.environ["TEST_DATABASE_URL"]
# Tests must never call a real model.
os.environ["GEMINI_API_KEY"] = ""
os.environ["GROQ_API_KEY"] = ""
os.environ["USE_WEATHER"] = "false"  # nor any other outside service
# Many test users come from one address; the limit tests lower these again.
for name in (
    "ACCOUNTS_PER_IP_HOUR",
    "LOGIN_ATTEMPTS_PER_IP",
    "CHAT_MESSAGES_PER_IP_DAY",
    "CHAT_MESSAGES_TOTAL_DAY",
    "GUEST_ITEMS_PER_IP_HOUR",
    "RESET_EMAILS_PER_IP_HOUR",
):
    os.environ[name] = "1000000"
for name in ("SMTP_HOST", "SMTP_USER", "SMTP_PASSWORD"):
    os.environ[name] = ""
