import secrets

from django.conf import settings
from django.contrib.auth import get_user_model
from django.contrib.auth.tokens import default_token_generator
from django.utils.encoding import force_str
from django.utils.http import urlsafe_base64_decode

from google.auth.transport import requests as google_auth_requests
from google.oauth2 import id_token as google_id_token

from rest_framework import generics, status
from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework_simplejwt.tokens import RefreshToken
from rest_framework_simplejwt.views import TokenObtainPairView

from .emails import send_password_reset_email, send_verification_email
from .models import Profile
from .serializers import (
    CustomTokenObtainPairSerializer,
    GoogleAuthSerializer,
    PasswordResetConfirmSerializer,
    PasswordResetRequestSerializer,
    ProfileSerializer,
    RegisterSerializer,
)
from .tokens import email_verification_token

User = get_user_model()

GENERIC_RESET_MESSAGE = "If an account with that email exists, a reset link has been sent."
GENERIC_RESEND_MESSAGE = "If your account exists and is not yet verified, a new email has been sent."


def _get_user_from_uid(uidb64):
    try:
        uid = force_str(urlsafe_base64_decode(uidb64))
        return User.objects.get(pk=uid)
    except (TypeError, ValueError, OverflowError, User.DoesNotExist):
        return None


def _unique_username(email):
    base = (email.split("@")[0] or "user")
    base = "".join(ch for ch in base if ch.isalnum() or ch in "_-") or "user"
    username = base
    while User.objects.filter(username=username).exists():
        username = f"{base}{secrets.token_hex(3)}"
    return username


# Create your views here.
class RegisterView(generics.CreateAPIView):
    queryset = User.objects.all()
    serializer_class = RegisterSerializer
    permission_classes = [AllowAny]

    def perform_create(self, serializer):
        user = serializer.save()
        send_verification_email(user)

class ProfileView(generics.RetrieveUpdateAPIView):
    serializer_class = ProfileSerializer
    permission_classes = [IsAuthenticated]

    def get_object(self):
        # Users made outside registration (createsuperuser, admin) may predate the signal.
        profile, _ = Profile.objects.get_or_create(user=self.request.user)
        return profile

class CheckUniqueView(APIView):
    permission_classes = [AllowAny]

    def get(self, request):
        username = request.query_params.get("username")
        email = request.query_params.get("email")

        if username and User.objects.filter(username=username).exists():
            return Response({"username": "This username is already taken"}, status=400)

        if email and User.objects.filter(email=email).exists():
            return Response({"email": "This email is already taken"}, status=400)

        return Response({"ok": True})


class CustomTokenObtainPairView(TokenObtainPairView):
    serializer_class = CustomTokenObtainPairSerializer


class VerifyEmailView(APIView):
    permission_classes = [AllowAny]

    def post(self, request):
        uid = request.data.get("uid")
        token = request.data.get("token")
        user = _get_user_from_uid(uid) if uid else None

        if user is None or not email_verification_token.check_token(user, token):
            return Response({"detail": "Invalid or expired link"}, status=400)

        user.is_email_verified = True
        user.save(update_fields=["is_email_verified"])
        return Response({"detail": "Email verified"})


class ResendVerificationEmailView(APIView):
    permission_classes = [AllowAny]

    def post(self, request):
        username = request.data.get("username")
        email = request.data.get("email")

        user = None
        if username:
            user = User.objects.filter(username=username).first()
        elif email:
            user = User.objects.filter(email=email).first()

        if user and not user.is_email_verified:
            send_verification_email(user)

        return Response({"detail": GENERIC_RESEND_MESSAGE})


class PasswordResetRequestView(APIView):
    permission_classes = [AllowAny]

    def post(self, request):
        serializer = PasswordResetRequestSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        user = User.objects.filter(email=serializer.validated_data["email"]).first()
        if user:
            send_password_reset_email(user)

        return Response({"detail": GENERIC_RESET_MESSAGE})


class PasswordResetConfirmView(APIView):
    permission_classes = [AllowAny]

    def post(self, request):
        serializer = PasswordResetConfirmSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        user = _get_user_from_uid(data["uid"])
        if user is None or not default_token_generator.check_token(user, data["token"]):
            return Response({"detail": "Invalid or expired link"}, status=400)

        user.set_password(data["new_password1"])
        user.is_email_verified = True
        user.save()
        return Response({"detail": "Password has been reset"})


class GoogleAuthView(APIView):
    permission_classes = [AllowAny]

    def post(self, request):
        serializer = GoogleAuthSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        credential = serializer.validated_data["credential"]

        try:
            idinfo = google_id_token.verify_oauth2_token(
                credential, google_auth_requests.Request(), settings.GOOGLE_CLIENT_ID
            )
        except ValueError:
            return Response({"detail": "Invalid Google token"}, status=status.HTTP_400_BAD_REQUEST)

        email = idinfo.get("email")
        sub = idinfo.get("sub")
        if not email or not sub:
            return Response({"detail": "Invalid Google token"}, status=status.HTTP_400_BAD_REQUEST)

        user = User.objects.filter(google_sub=sub).first()
        if user is None:
            user = User.objects.filter(email=email).first()
            if user:
                user.google_sub = sub
                user.is_email_verified = True
                user.save(update_fields=["google_sub", "is_email_verified"])
            else:
                user = User.objects.create(
                    username=_unique_username(email),
                    email=email,
                    google_sub=sub,
                    is_email_verified=True,
                )
                user.set_unusable_password()
                user.save()
                Profile.objects.get_or_create(user=user)  # the post_save signal normally made it already

        refresh = RefreshToken.for_user(user)
        return Response({"access": str(refresh.access_token), "refresh": str(refresh)})
