import os
import uuid
import json
from rest_framework import generics, status
from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework.permissions import IsAuthenticated
from rest_framework.parsers import MultiPartParser, FormParser
from django.core.files.storage import default_storage
from django.core.files.base import ContentFile
from django.shortcuts import get_object_or_404
from django.conf import settings
from .models import GameSession, Scene, SessionPlayer, TokenTemplate
from .serializers import GameSessionSerializer, SceneSerializer, SessionPlayerSerializer, TokenTemplateSerializer

class CreateSessionView(generics.CreateAPIView):
    serializer_class   = GameSessionSerializer
    permission_classes = [IsAuthenticated]

    def perform_create(self, serializer):
        session = serializer.save(master=self.request.user)
        # Автоматично створюємо першу сцену
        first_scene = Scene.objects.create(
            session=session,
            name='Сцена 1',
            order=0,
            is_visible=True,
        )
        session.active_scene = first_scene
        session.save()

class JoinSessionView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        code = request.data.get('code', '').upper()
        try:
            session = GameSession.objects.get(code=code, is_active=True)
            session.players.add(request.user)
            SessionPlayer.objects.get_or_create(session=session, user=request.user)

            from channels.layers import get_channel_layer
            from asgiref.sync import async_to_sync
            all_players = SessionPlayer.objects.filter(session=session).select_related('user', 'character')
            players_data = SessionPlayerSerializer(all_players, many=True, context={'request': request}).data
            async_to_sync(get_channel_layer().group_send)(
                f'table_{session.code}',
                {'type': 'broadcast', 'message': {'type': 'players_update', 'payload': list(players_data)}},
            )

            return Response(GameSessionSerializer(session).data)
        except GameSession.DoesNotExist:
            return Response({'error': 'Session not found'}, status=status.HTTP_404_NOT_FOUND)

class SessionDetailView(generics.RetrieveAPIView):
    serializer_class   = GameSessionSerializer
    permission_classes = [IsAuthenticated]

    def get_object(self):
        return get_object_or_404(
            GameSession.objects.prefetch_related('scenes'),
            code=self.kwargs['code']
        )

class SceneListCreateView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request, code):
        session = get_object_or_404(GameSession, code=code)
        if session.master != request.user:
            return Response({'error': 'Forbidden'}, status=status.HTTP_403_FORBIDDEN)
        order = session.scenes.count()
        scene = Scene.objects.create(
            session=session,
            name=request.data.get('name', f'Сцена {order + 1}'),
            order=order,
        )
        return Response(SceneSerializer(scene).data, status=status.HTTP_201_CREATED)

class SceneDetailView(APIView):
    permission_classes = [IsAuthenticated]

    def delete(self, request, code, scene_id):
        session = get_object_or_404(GameSession, code=code)
        if session.master != request.user:
            return Response({'error': 'Forbidden'}, status=status.HTTP_403_FORBIDDEN)
        Scene.objects.filter(id=scene_id, session=session).delete()
        return Response(status=status.HTTP_204_NO_CONTENT)

    def patch(self, request, code, scene_id):
        session = get_object_or_404(GameSession, code=code)
        if session.master != request.user:
            return Response({'error': 'Forbidden'}, status=status.HTTP_403_FORBIDDEN)
        scene = get_object_or_404(Scene, id=scene_id, session=session)
        serializer = SceneSerializer(scene, data=request.data, partial=True)
        if serializer.is_valid():
            serializer.save()
            return Response(serializer.data)
        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)

class TableImageUploadView(APIView):
    permission_classes = [IsAuthenticated]
    parser_classes     = [MultiPartParser]
    MAX_MB             = 10
    ALLOWED_TYPES      = {'image/jpeg', 'image/png', 'image/gif', 'image/webp'}

    def post(self, request):
        file = request.FILES.get('image')
        if not file:
            return Response({'error': 'No file provided'}, status=status.HTTP_400_BAD_REQUEST)
        if file.content_type not in self.ALLOWED_TYPES:
            return Response({'error': 'Invalid file type'}, status=status.HTTP_400_BAD_REQUEST)
        if file.size > self.MAX_MB * 1024 * 1024:
            return Response({'error': f'File too large (max {self.MAX_MB}MB)'}, status=status.HTTP_400_BAD_REQUEST)

        ext  = os.path.splitext(file.name)[1].lower()
        name = f'{uuid.uuid4().hex}{ext}'
        path = default_storage.save(f'table_images/{name}', ContentFile(file.read()))
        # Relative, not absolute_uri: an absolute URL bakes in today's host, which
        # goes stale forever if the domain/IP ever changes (e.g. after a backup
        # restored onto a different host) since this gets frozen into Scene.tokens JSON.
        url  = settings.MEDIA_URL + path
        return Response({'url': url}, status=status.HTTP_201_CREATED)


class SessionPlayersView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request, code):
        session = get_object_or_404(GameSession, code=code)
        players = SessionPlayer.objects.filter(session=session).select_related('user', 'character')
        return Response(SessionPlayerSerializer(players, many=True, context={'request': request}).data)

    def post(self, request, code):
        """Player selects or deselects their character for this session."""
        session      = get_object_or_404(GameSession, code=code)
        character_id = request.data.get('character_id')

        sp, _ = SessionPlayer.objects.get_or_create(session=session, user=request.user)

        if character_id:
            from characters.models import Character
            character = get_object_or_404(Character, id=character_id, owner=request.user)
            sp.character = character
        else:
            sp.character = None
        sp.save()

        # Broadcast updated player list to all clients in the session
        from channels.layers import get_channel_layer
        from asgiref.sync import async_to_sync
        all_players = SessionPlayer.objects.filter(session=session).select_related('user', 'character')
        players_data = SessionPlayerSerializer(all_players, many=True, context={'request': request}).data
        channel_layer = get_channel_layer()
        async_to_sync(channel_layer.group_send)(
            f'table_{session.code}',
            {
                'type':    'broadcast',
                'message': {'type': 'players_update', 'payload': list(players_data)},
            }
        )

        return Response(SessionPlayerSerializer(sp, context={'request': request}).data)


class KickPlayerView(APIView):
    permission_classes = [IsAuthenticated]

    def delete(self, request, code, user_id):
        session = get_object_or_404(GameSession, code=code)
        if session.master != request.user:
            return Response({'error': 'Forbidden'}, status=status.HTTP_403_FORBIDDEN)
        if user_id == session.master_id:
            return Response({'error': 'Cannot kick the master'}, status=status.HTTP_400_BAD_REQUEST)

        SessionPlayer.objects.filter(session=session, user_id=user_id).delete()
        session.players.remove(user_id)

        from channels.layers import get_channel_layer
        from asgiref.sync import async_to_sync
        channel_layer = get_channel_layer()
        all_players = SessionPlayer.objects.filter(session=session).select_related('user', 'character')
        players_data = SessionPlayerSerializer(all_players, many=True, context={'request': request}).data
        async_to_sync(channel_layer.group_send)(
            f'table_{session.code}',
            {'type': 'broadcast', 'message': {'type': 'players_update', 'payload': list(players_data)}},
        )
        async_to_sync(channel_layer.group_send)(
            f'table_{session.code}',
            {'type': 'broadcast', 'message': {'type': 'player_kicked', 'payload': {'user_id': user_id}}},
        )

        return Response(status=status.HTTP_204_NO_CONTENT)


class MasterCharacterView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request, code, character_id):
        session = get_object_or_404(GameSession, code=code)
        if session.master != request.user:
            return Response({'error': 'Forbidden'}, status=status.HTTP_403_FORBIDDEN)
        if not SessionPlayer.objects.filter(session=session, character_id=character_id).exists():
            return Response({'error': 'Not found'}, status=status.HTTP_404_NOT_FOUND)
        from characters.models import Character
        from characters.serializers import CharacterSerializer
        character = get_object_or_404(Character, id=character_id)
        return Response({
            'character': CharacterSerializer(character, context={'request': request}).data,
            'permission': 'view',
        })


class MySessionsView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        master_sessions = GameSession.objects.filter(
            master=request.user
        ).prefetch_related('scenes').order_by('-created_at')

        joined_sessions = GameSession.objects.filter(
            players=request.user
        ).prefetch_related('scenes').order_by('-created_at')

        joined_data = []
        for session in joined_sessions:
            s_data = GameSessionSerializer(session).data
            try:
                sp = SessionPlayer.objects.select_related('character').get(
                    session=session, user=request.user
                )
                char = sp.character
                s_data['my_character'] = {
                    'id':     char.id if char else None,
                    'name':   char.name if char else None,
                    'avatar': request.build_absolute_uri(char.avatar.url) if char and char.avatar else None,
                }
            except SessionPlayer.DoesNotExist:
                s_data['my_character'] = None
            joined_data.append(s_data)

        return Response({
            'master': GameSessionSerializer(master_sessions, many=True).data,
            'joined': joined_data,
        })

    def delete(self, request, pk=None):
        try:
            session = GameSession.objects.get(pk=pk, master=request.user)
            session.delete()
            return Response(status=status.HTTP_204_NO_CONTENT)
        except GameSession.DoesNotExist:
            return Response({'error': 'Not found'}, status=status.HTTP_404_NOT_FOUND)


def _parse_template_data(request):
    """Multipart form data can't carry a real JSON array — the 'attacks' field
    arrives as a JSON-encoded string and needs decoding before it reaches the
    serializer's JSONField, or it gets stored as a double-encoded string."""
    data = request.data.copy()
    if isinstance(data.get('attacks'), str):
        try:
            data['attacks'] = json.loads(data['attacks'])
        except (TypeError, ValueError):
            data['attacks'] = []
    return data


class TokenTemplateListCreateView(APIView):
    permission_classes = [IsAuthenticated]
    parser_classes     = [MultiPartParser, FormParser]

    def get(self, request, code):
        session = get_object_or_404(GameSession, code=code)
        if session.master != request.user:
            return Response({'error': 'Forbidden'}, status=status.HTTP_403_FORBIDDEN)
        templates = session.token_templates.all().order_by('-created_at')
        return Response(TokenTemplateSerializer(templates, many=True, context={'request': request}).data)

    def post(self, request, code):
        session = get_object_or_404(GameSession, code=code)
        if session.master != request.user:
            return Response({'error': 'Forbidden'}, status=status.HTTP_403_FORBIDDEN)
        serializer = TokenTemplateSerializer(data=_parse_template_data(request), context={'request': request})
        if serializer.is_valid():
            serializer.save(session=session)
            return Response(serializer.data, status=status.HTTP_201_CREATED)
        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)


class TokenTemplateDetailView(APIView):
    permission_classes = [IsAuthenticated]
    parser_classes     = [MultiPartParser, FormParser]

    def patch(self, request, code, template_id):
        session = get_object_or_404(GameSession, code=code)
        if session.master != request.user:
            return Response({'error': 'Forbidden'}, status=status.HTTP_403_FORBIDDEN)
        template = get_object_or_404(TokenTemplate, id=template_id, session=session)
        serializer = TokenTemplateSerializer(template, data=_parse_template_data(request), partial=True, context={'request': request})
        if serializer.is_valid():
            serializer.save()
            return Response(serializer.data)
        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)

    def delete(self, request, code, template_id):
        session = get_object_or_404(GameSession, code=code)
        if session.master != request.user:
            return Response({'error': 'Forbidden'}, status=status.HTTP_403_FORBIDDEN)
        TokenTemplate.objects.filter(id=template_id, session=session).delete()
        return Response(status=status.HTTP_204_NO_CONTENT)