import os
import smtplib
from email.message import EmailMessage


class EmailNotConfiguredError(Exception):
    """EMAIL_MODE=smtp but SMTP settings are missing, or EMAIL_MODE is unknown."""


SUBJECTS = {
    "signin": "Your sign-in code",
    "verify_email": "Your verification code",
    "reset": "Your password reset code",
}


def send_code(email: str, code: str, purpose: str) -> None:
    mode = os.getenv("EMAIL_MODE", "console").lower()

    if mode == "console":
        # Dev transport: print the code to the backend terminal (like Django's
        # console email backend). Configure EMAIL_MODE=smtp for real delivery.
        print(f"[DEV OTP] purpose={purpose} email={email} code={code}", flush=True)
        return

    if mode == "smtp":
        host = os.getenv("SMTP_HOST")
        if not host:
            raise EmailNotConfiguredError(
                "EMAIL_MODE=smtp but SMTP_HOST is not set. "
                "Add SMTP settings to backend/.env, or set EMAIL_MODE=console for dev."
            )
        port = int(os.getenv("SMTP_PORT", "587"))
        msg = EmailMessage()
        msg["From"] = os.getenv("SMTP_FROM") or os.getenv("SMTP_USER") or "no-reply@localhost"
        msg["To"] = email
        msg["Subject"] = SUBJECTS.get(purpose, "Your verification code")
        msg.set_content(
            f"Your code is: {code}\n\nIt expires in10 minutes.\n"
            "If you didn't request this, you can ignore this email."
        )
        with smtplib.SMTP(host, port, timeout=30) as server:
            server.ehlo()
            server.starttls()
            server.ehlo()
            user = os.getenv("SMTP_USER")
            password = os.getenv("SMTP_PASSWORD")
            if user and password:
                server.login(user, password)
            server.send_message(msg)
        return

    raise EmailNotConfiguredError(
        f"Unknown EMAIL_MODE '{mode}' — use 'console' or 'smtp'."
    )
