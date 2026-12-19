from django.contrib.auth import get_user_model
from django.contrib.auth.password_validation import validate_password
from characters.models import Character  # ← було accounts, стало characters
from rest_framework import serializers
from rest_framework_simplejwt.serializers import TokenObtainPairSerializer
from .models import Profile

User = get_user_model()

class RegisterSerializer(serializers.ModelSerializer):
    password1 = serializers.CharField(write_only=True, required=True)
    password2 = serializers.CharField(write_only=True, required=True)

    class Meta:
        model = User
        fields = ("username", "email", "password1", "password2", "is_player", "is_dm")

    def validate(self, attrs):
        if attrs["password1"] != attrs["password2"]:
            raise serializers.ValidationError({"password1": "Password not equal"})
        if User.objects.filter(username=attrs["username"]).exists():
            raise serializers.ValidationError({"username": "This username is already taken"})
        if User.objects.filter(email=attrs["email"]).exists():
            raise serializers.ValidationError({"email": "This email is already taken"})
        return attrs

    def create(self, validate_data):
        validate_data.pop("password2")
        user = User.objects.create_user(
            username=validate_data["username"],
            email=validate_data["email"],
            password=validate_data["password1"],
            is_player=validate_data.get("is_player", True),
            is_dm=validate_data.get("is_dm", False),
        )
        Profile.objects.get_or_create(user=user)  # the post_save signal normally made it already
        return user

class ProfileSerializer(serializers.ModelSerializer):
    username   = serializers.CharField(source='user.username')
    email      = serializers.EmailField(source='user.email', read_only=True)
    characters = serializers.SerializerMethodField()
    google_connected = serializers.SerializerMethodField()

    class Meta:
        model  = Profile
        fields = ('username', 'email', 'bio', 'avatar', "theme", 'created_at', 'characters',
                  'google_connected')

    def get_google_connected(self, obj):
        return bool(getattr(obj.user, 'google_sub', None))

    def get_characters(self, obj):
        chars = Character.objects.filter(owner=obj.user)
        return [
            {
                'id':         c.id,
                'name':       c.name,
                'class_type': c.class_type,
                'race':       c.race,
                'level':      c.level,
                'avatar':     c.avatar.url if c.avatar else None,
            }
            for c in chars
        ]

    def update(self, instance, validated_data):
        # Extract nested user fields before saving profile
        user_data = validated_data.pop('user', {})
        if 'username' in user_data:
            instance.user.username = user_data['username']
            instance.user.save()
        return super().update(instance, validated_data)


class CustomTokenObtainPairSerializer(TokenObtainPairSerializer):
    def validate(self, attrs):
        data = super().validate(attrs)
        if not self.user.is_email_verified:
            raise serializers.ValidationError(
                {"detail": "Email not verified", "code": "email_not_verified"}
            )
        return data


class PasswordResetRequestSerializer(serializers.Serializer):
    email = serializers.EmailField()


class PasswordResetConfirmSerializer(serializers.Serializer):
    uid = serializers.CharField()
    token = serializers.CharField()
    new_password1 = serializers.CharField(write_only=True)
    new_password2 = serializers.CharField(write_only=True)

    def validate(self, attrs):
        if attrs["new_password1"] != attrs["new_password2"]:
            raise serializers.ValidationError({"new_password1": "Password not equal"})
        validate_password(attrs["new_password1"])
        return attrs


class GoogleAuthSerializer(serializers.Serializer):
    credential = serializers.CharField()