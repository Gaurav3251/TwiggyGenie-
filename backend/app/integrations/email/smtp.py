"""Sends email through any SMTP account, using only the standard library. Off until SMTP_* is filled in."""

import smtplib
import ssl
from email.message import EmailMessage

from app.core.config import get_settings


def is_configured() -> bool:
    settings = get_settings()
    return bool(settings.smtp_host and settings.smtp_user and settings.smtp_password)


def send(to: str, subject: str, body: str) -> None:
    settings = get_settings()
    message = EmailMessage()
    message["From"] = settings.smtp_from or settings.smtp_user
    message["To"] = to
    message["Subject"] = subject
    message.set_content(body)
    with smtplib.SMTP(settings.smtp_host, settings.smtp_port, timeout=15) as server:
        server.starttls(context=ssl.create_default_context())  # checks the server's certificate
        server.login(settings.smtp_user, settings.smtp_password)
        server.send_message(message)
