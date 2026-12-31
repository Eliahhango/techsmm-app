import logging
import os
from html import escape

import httpx
from fastapi import HTTPException

from email_guard import _assert_safe_email

logger = logging.getLogger(__name__)
EMAIL_BASE = (os.environ.get("INTEGRATION_PROXY_URL") or "").strip() or "https://integrations.emergentagent.com"
EMAIL_FROM_NAME = "TechSMM"
EMAIL_REPLY_TO = None
BILLING_CODES = ("insufficient_credits", "integration_disabled", "daily_limit_reached")


async def send_email(*, to: list[str], subject: str, html: str, idempotency_key: str | None = None) -> str:
    _assert_safe_email(subject, html)
    key = os.environ.get("EMERGENT_EMAIL_KEY")
    if not key:
        raise HTTPException(503, "Email is not configured yet")
    payload = {"to": to, "subject": subject, "html": html, "from_name": EMAIL_FROM_NAME}
    if EMAIL_REPLY_TO:
        payload["contact_email"] = EMAIL_REPLY_TO
    if idempotency_key:
        payload["idempotency_key"] = idempotency_key
    async with httpx.AsyncClient(timeout=30) as client:
        resp = await client.post(f"{EMAIL_BASE.rstrip('/')}/api/v1/email/send",
                                 headers={"X-Email-Key": key}, json=payload)
    if resp.status_code == 202:
        return resp.json().get("id", "")
    try:
        err = resp.json()
    except ValueError:
        err = {}
    if err.get("code") in BILLING_CODES:
        logger.warning("Email paused: %s: %s", err.get("code"), err.get("message", ""))
        raise HTTPException(503, "Email is temporarily unavailable")
    if resp.status_code == 422:
        logger.warning("Email rejected: %s", err.get("error") or resp.text[:200])
        raise HTTPException(422, "This email could not be sent")
    if resp.status_code == 429:
        raise HTTPException(429, "Too many emails, try again in a few minutes")
    logger.error("Email send failed: %s %s", resp.status_code, resp.text[:200])
    raise HTTPException(502, "Failed to send email")


def code_email_html(username: str, code: str, purpose: str) -> str:
    return (
        '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f8f9fa">'
        '<tr><td align="center" style="padding:32px 16px">'
        '<table role="presentation" width="100%" style="max-width:480px;background:#ffffff;border-radius:16px">'
        '<tr><td style="padding:32px;font-family:Arial,Helvetica,sans-serif;color:#0c0d0e">'
        f'<p style="font-size:20px;font-weight:bold;margin:0 0 16px">{escape(EMAIL_FROM_NAME)}</p>'
        f'<p style="font-size:15px;margin:0 0 16px">Hi {escape(username)}, use this code to {escape(purpose)}:</p>'
        f'<p style="font-size:32px;letter-spacing:8px;font-weight:bold;background:#d5f74c;'
        f'border-radius:12px;padding:16px;text-align:center;margin:0 0 16px">{escape(code)}</p>'
        '<p style="font-size:13px;color:#6b7280;margin:0">Enter it in the app. The code expires in 30 minutes. '
        'If you did not request this, you can ignore this email.</p>'
        f'<p style="font-size:12px;color:#9ca3af;margin:24px 0 0">Sent by {escape(EMAIL_FROM_NAME)}. '
        'We never ask for your password or card details by email.</p>'
        '</td></tr></table></td></tr></table>'
    )
