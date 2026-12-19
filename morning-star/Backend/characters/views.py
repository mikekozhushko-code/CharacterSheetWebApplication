from rest_framework import generics, status
from rest_framework.response import Response
from rest_framework.permissions import IsAuthenticated, AllowAny
from rest_framework.exceptions import ValidationError
from rest_framework.views import APIView
from django.utils import timezone
from datetime import timedelta
from .models import Character, ShareToken
from .serializers import CharacterSerializer
from .export_import import (
    MAX_IMPORT_BYTES, ImportFileError, build_export, parse_import,
)
from rest_framework.parsers import MultiPartParser
from django.utils.text import slugify
import json

MAX_CHARACTERS_PER_USER = 12


# Create your views here.
class CharacterCreateView(generics.CreateAPIView):
    serializer_class = CharacterSerializer
    permission_classes = [IsAuthenticated]

    def perform_create(self, serializer):
        user = self.request.user
        if Character.objects.filter(owner=user).count() >= MAX_CHARACTERS_PER_USER:
            raise ValidationError({"error": f"Too many characters (max {MAX_CHARACTERS_PER_USER})"})
        serializer.save(owner=user)

class CharacterListView(generics.ListAPIView):
    serializer_class = CharacterSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        return Character.objects.filter(owner=self.request.user).select_related('owner')

class CharacterDetailView(generics.RetrieveUpdateDestroyAPIView):
    serializer_class = CharacterSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        return Character.objects.filter(owner=self.request.user).select_related('owner')

    def perform_update(self, serializer):
        instance = serializer.save()
        hp_fields = {'hp_current', 'hp_max'}
        if hp_fields & set(serializer.validated_data.keys()):
            from characters.signals import character_hp_changed
            character_hp_changed.send(sender=type(instance), character=instance)

class ShareTokenCreateView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request, pk):
        character = Character.objects.filter(pk=pk, owner=request.user).first()
        if not character:
            return Response({"error": "Not found"}, status=status.HTTP_404_NOT_FOUND)

        permission = request.data.get('permission', 'view')
        duration   = request.data.get('duration', '24h')

        # Map duration string to timedelta
        duration_map = {
            '1h':  timedelta(hours=1),
            '24h': timedelta(hours=24),
            '7d':  timedelta(days=7),
            '30d': timedelta(days=30),
        }
        delta = duration_map.get(duration, timedelta(hours=24))

        token = ShareToken.objects.create(
            character  = character,
            permission = permission,
            expires_at = timezone.now() + delta,
        )

        return Response({
            "token":      str(token.token),
            "permission": token.permission,
            "expires_at": token.expires_at,
            "url":        f"/shared/{token.token}/",
        }, status=status.HTTP_201_CREATED)


class SharedCharacterView(APIView):
    permission_classes = [AllowAny]

    def get(self, request, token):
        share = ShareToken.objects.filter(token=token).select_related('character').first()

        if not share:
            return Response({"error": "Invalid link"}, status=status.HTTP_404_NOT_FOUND)
        if share.is_expired():
            return Response({"error": "Link expired"}, status=status.HTTP_410_GONE)

        serializer = CharacterSerializer(share.character)
        return Response({
            "character":  serializer.data,
            "permission": share.permission,
        })

    def patch(self, request, token):
        share = ShareToken.objects.filter(token=token).select_related('character').first()

        if not share:
            return Response({"error": "Invalid link"}, status=status.HTTP_404_NOT_FOUND)
        if share.is_expired():
            return Response({"error": "Link expired"}, status=status.HTTP_410_GONE)
        if share.permission != 'edit':
            return Response({"error": "Read only"}, status=status.HTTP_403_FORBIDDEN)

        serializer = CharacterSerializer(share.character, data=request.data, partial=True)
        if serializer.is_valid():
            serializer.save()
            return Response(serializer.data)
        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)

class CharacterExportView(APIView):
    """GET → the character as a downloadable JSON file."""
    permission_classes = [IsAuthenticated]

    def get(self, request, pk):
        character = Character.objects.filter(owner=request.user, pk=pk).first()
        if character is None:
            return Response({"error": "Not found"}, status=status.HTTP_404_NOT_FOUND)
        response = Response(build_export(character))
        filename = slugify(character.name or "", allow_unicode=False) or f"character-{character.pk}"
        response["Content-Disposition"] = f'attachment; filename="{filename}.json"'
        return response


class CharacterImportView(APIView):
    """POST multipart `file` (an exported .json) → creates a new character for the user."""
    permission_classes = [IsAuthenticated]
    parser_classes = [MultiPartParser]

    def post(self, request):
        upload = request.FILES.get("file")
        if upload is None:
            return Response({"error": "No file uploaded."}, status=status.HTTP_400_BAD_REQUEST)
        if upload.size > MAX_IMPORT_BYTES:
            return Response({"error": "The file is too large."}, status=status.HTTP_400_BAD_REQUEST)
        if Character.objects.filter(owner=request.user).count() >= MAX_CHARACTERS_PER_USER:
            return Response({"error": f"Too many characters (max {MAX_CHARACTERS_PER_USER})"},
                            status=status.HTTP_400_BAD_REQUEST)
        try:
            payload = json.loads(upload.read().decode("utf-8"))
            data, avatar_file = parse_import(payload)
        except (UnicodeDecodeError, json.JSONDecodeError):
            return Response({"error": "The file is not valid JSON."}, status=status.HTTP_400_BAD_REQUEST)
        except ImportFileError as exc:
            return Response({"error": str(exc)}, status=status.HTTP_400_BAD_REQUEST)

        if avatar_file is not None:
            data["avatar"] = avatar_file
        serializer = CharacterSerializer(data=data)
        if not serializer.is_valid():
            return Response({"error": "The character data in the file is invalid.", "details": serializer.errors},
                            status=status.HTTP_400_BAD_REQUEST)
        character = serializer.save(owner=request.user)
        return Response(CharacterSerializer(character, context={"request": request}).data,
                        status=status.HTTP_201_CREATED)
