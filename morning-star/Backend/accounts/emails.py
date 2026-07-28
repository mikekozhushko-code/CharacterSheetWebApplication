import logging

from django.conf import settings
from django.contrib.auth.tokens import default_token_generator
from django.core.mail import EmailMultiAlternatives
from django.template.loader import render_to_string
from django.utils.encoding import force_bytes
from django.utils.http import urlsafe_base64_encode

from .tokens import email_verification_token

logger = logging.getLogger(__name__)


def _send(subject, template_base, context, to_email):
    try:
        text_body = render_to_string(f"{template_base}.txt", context)
        html_body = render_to_string(f"{template_base}.html", context)
        email = EmailMultiAlternatives(subject, text_body, settings.DEFAULT_FROM_EMAIL, [to_email])
        email.attach_alternative(html_body, "text/html")
        email.send()
    except Exception:
        logger.exception("Failed to send email '%s' to %s", subject, to_email)


def send_verification_email(user):
    uid = urlsafe_base64_encode(force_bytes(user.pk))
    token = email_verification_token.make_token(user)
    link = f"{settings.FRONTEND_URL}/verify-email/{uid}/{token}"
    _send(
        "Підтвердіть свою пошту — Morning Star",
        "accounts/emails/verify_email",
        {"user": user, "link": link},
        user.email,
    )


def send_password_reset_email(user):
    uid = urlsafe_base64_encode(force_bytes(user.pk))
    token = default_token_generator.make_token(user)
    link = f"{settings.FRONTEND_URL}/reset-password/{uid}/{token}"
    _send(
        "Скидання пароля — Morning Star",
        "accounts/emails/reset_password",
        {"user": user, "link": link},
        user.email,
    )
