import json
import uuid
from channels.generic.websocket import AsyncWebsocketConsumer
from channels.db import database_sync_to_async
from django.conf import settings
from django.db.models import Q
from .models import GameSession, Scene, SessionPlayer


def _normalize_walls(walls):
    """Convert legacy rect walls {x,y,w,h} to polyline format {id, pts}."""
    result = []
    for w in walls:
        if w.get('pts'):
            result.append(w)
        else:
            result.append({
                'id': w.get('id', str(uuid.uuid4())),
                'pts': [
                    {'x': w['x'],           'y': w['y']},
                    {'x': w['x'] + w['w'],  'y': w['y']},
                    {'x': w['x'] + w['w'],  'y': w['y'] + w['h']},
                    {'x': w['x'],           'y': w['y'] + w['h']},
                    {'x': w['x'],           'y': w['y']},
                ],
            })
    return result

class TableConsumer(AsyncWebsocketConsumer):
    async def connect(self):
        self.session_code = self.scope['url_route']['kwargs']['code']
        self.room_group   = f'table_{self.session_code}'
        self.user         = self.scope.get('user')

        if not self.user or not self.user.is_authenticated:
            await self.close()
            return

        if not await self.can_access_session():
            await self.close()
            return

        await self.channel_layer.group_add(self.room_group, self.channel_name)
        await self.accept()

        state = await self.get_session_state()
        await self.send(text_data=json.dumps({'type': 'state', 'payload': state}))

    async def disconnect(self, close_code):
        await self.channel_layer.group_discard(self.room_group, self.channel_name)

    async def receive(self, text_data):
        try:
            data = json.loads(text_data)
        except (json.JSONDecodeError, TypeError):
            return
        if not isinstance(data, dict):
            return

        msg_type = data.get('type')
        payload  = data.get('payload', {})
        if not isinstance(payload, dict):
            payload = {}

        handlers = {
            'drag_preview':  self.handle_drag_preview,
            'move_token':    self.handle_move_token,
            'add_image':     self.handle_add_image,
            'delete_image':  self.handle_delete_image,
            'roll_dice':     self.handle_roll_dice,
            # ── Сцени ──
            'add_scene':     self.handle_add_scene,
            'switch_scene':  self.handle_switch_scene,
            'reveal_scene':  self.handle_reveal_scene,
            'delete_scene':  self.handle_delete_scene,
            'rename_scene':  self.handle_rename_scene,
            'update_grid':   self.handle_update_grid,
            # ── Туман ──
            'update_fog':    self.handle_update_fog,
            # ── Стіни ──
            'update_walls':  self.handle_update_walls,
            # ── Малюнки (олівець) ──
            'update_drawings': self.handle_update_drawings,
            # ── Ініціатива ──
            'update_initiative': self.handle_update_initiative,
            # ── Музика ──
            'update_music': self.handle_update_music,
            # ── Календар ──
            'update_calendar': self.handle_update_calendar,
            # ── Пінг ──
            'ping_map': self.handle_ping_map,
        }
        # character_hp_changed is only sent server→client (from characters/views.py), not client→server
        handler = handlers.get(msg_type)
        if handler:
            await handler(payload)

    # ── Існуючі handlers ──────────────────────────────────────────────────────

    async def handle_drag_preview(self, payload):
        # Ephemeral in-flight position — no DB write, not echoed back to sender.
        await self.channel_layer.group_send(self.room_group, {
            'type':           'broadcast_except_sender',
            'sender_channel': self.channel_name,
            'message':        {'type': 'drag_preview', 'payload': payload},
        })

    async def handle_move_token(self, payload):
        await self.persist_token_move(payload.get('id'), payload.get('x'), payload.get('y'))
        await self.channel_layer.group_send(self.room_group, {
            'type':    'broadcast',
            'message': {'type': 'move_token', 'payload': payload}
        })

    @database_sync_to_async
    def persist_token_move(self, token_id, x, y):
        try:
            session = GameSession.objects.select_related('active_scene').get(code=self.session_code)
            scene = session.active_scene
            if not scene:
                return
            tokens = list(scene.tokens)
            for token in tokens:
                if token.get('id') == token_id:
                    token['x'] = x
                    token['y'] = y
                    break
            Scene.objects.filter(id=scene.id).update(tokens=tokens)
        except GameSession.DoesNotExist:
            pass

    async def handle_add_image(self, payload):
        if not await self.is_master():
            return
        await self.save_tokens(payload.get('scene_id'), payload.get('tokens', []))
        # Sender already applied this locally — echoing it back mid-typing (e.g. token
        # notes) would overwrite the in-progress local edit with a stale snapshot.
        await self.channel_layer.group_send(self.room_group, {
            'type':           'broadcast_except_sender',
            'sender_channel': self.channel_name,
            'message':        {'type': 'add_image', 'payload': payload}
        })

    async def handle_delete_image(self, payload):
        if not await self.is_master():
            return
        await self.save_tokens(payload.get('scene_id'), payload.get('tokens', []))
        await self.channel_layer.group_send(self.room_group, {
            'type':           'broadcast_except_sender',
            'sender_channel': self.channel_name,
            'message':        {'type': 'delete_image', 'payload': payload}
        })

    async def handle_ping_map(self, payload):
        payload['username'] = await self.get_display_name()
        await self.channel_layer.group_send(self.room_group, {
            'type':    'broadcast',
            'message': {'type': 'ping_map', 'payload': payload}
        })

    async def handle_roll_dice(self, payload):
        payload['user'] = await self.get_display_name()
        payload['user_id'] = self.user.id   # lets clients tell their own rolls from others' (3D popup)
        message = {'type': 'roll_dice', 'payload': payload}
        if await self.is_master():
            # DM rolls are private by default — only the DM sees them.
            await self.send(text_data=json.dumps(message))
        else:
            await self.channel_layer.group_send(self.room_group, {
                'type':    'broadcast',
                'message': message,
            })

    @database_sync_to_async
    def get_display_name(self):
        from .models import SessionPlayer
        try:
            sp = SessionPlayer.objects.select_related('character').get(
                session__code=self.session_code, user=self.user
            )
            if sp.character:
                return sp.character.name
        except SessionPlayer.DoesNotExist:
            pass
        return self.user.username

    # ── Нові handlers для сцен ────────────────────────────────────────────────

    async def handle_add_scene(self, payload):
        if not await self.is_master():
            return
        scene = await self.create_scene(payload.get('name', 'Нова сцена'))
        await self.channel_layer.group_send(self.room_group, {
            'type':    'broadcast',
            'message': {'type': 'add_scene', 'payload': {
                'id': scene.id, 'name': scene.name,
                'tokens': scene.tokens, 'order': scene.order,
                'is_visible': scene.is_visible,
            }}
        })

    async def handle_switch_scene(self, payload):
        if not await self.is_master():
            return
        scene_id = payload.get('scene_id')
        current_scene_id = payload.get('current_scene_id')
        current_tokens   = payload.get('current_tokens', [])

        # Зберігаємо токени поточної сцени
        if current_scene_id:
            await self.save_tokens(current_scene_id, current_tokens)

        # Отримуємо токени, туман і грід нової сцени
        result = await self.set_active_scene(scene_id)
        if result is None:
            return
        tokens, fog_zones, walls, drawings, grid = result

        await self.channel_layer.group_send(self.room_group, {
            'type':    'broadcast',
            'message': {'type': 'switch_scene', 'payload': {
                'scene_id':   scene_id,
                'is_visible': False,
                'tokens':     tokens,
                'fog_zones':  fog_zones,
                'walls':      walls,
                'drawings':   drawings,
                'grid':       grid,
            }}
        })

    async def handle_reveal_scene(self, payload):
        """DM показує поточну сцену гравцям."""
        if not await self.is_master():
            return
        scene_id = payload.get('scene_id')
        tokens   = await self.reveal_scene(scene_id)
        await self.channel_layer.group_send(self.room_group, {
            'type':    'broadcast',
            'message': {'type': 'reveal_scene', 'payload': {
                'scene_id': scene_id,
                'tokens':   tokens,
            }}
        })

    async def handle_delete_scene(self, payload):
        if not await self.is_master():
            return
        scene_id = payload.get('scene_id')
        await self.delete_scene(scene_id)
        await self.channel_layer.group_send(self.room_group, {
            'type':    'broadcast',
            'message': {'type': 'delete_scene', 'payload': {'scene_id': scene_id}}
        })

    async def handle_rename_scene(self, payload):
        if not await self.is_master():
            return
        scene_id = payload.get('scene_id')
        name     = payload.get('name', 'Нова сцена')
        await self.rename_scene(scene_id, name)
        await self.channel_layer.group_send(self.room_group, {
            'type':    'broadcast',
            'message': {'type': 'rename_scene', 'payload': {
                'scene_id': scene_id, 'name': name
            }}
        })

    async def handle_update_grid(self, payload):
        if not await self.is_master():
            return
        # Зберігаємо в БД
        await self.save_grid(payload.get('scene_id'), payload.get('grid', {}))
        # Розсилаємо всім
        await self.channel_layer.group_send(self.room_group, {
            'type':    'broadcast',
            'message': {'type': 'update_grid', 'payload': payload}
        })

    async def handle_update_fog(self, payload):
        if not await self.is_master():
            return
        scene_id  = payload.get('scene_id')
        fog_zones = payload.get('fog_zones', [])
        await self.save_fog(scene_id, fog_zones)
        await self.channel_layer.group_send(self.room_group, {
            'type':    'broadcast',
            'message': {'type': 'update_fog', 'payload': payload}
        })

    async def handle_update_walls(self, payload):
        if not await self.is_master():
            return
        scene_id = payload.get('scene_id')
        walls    = payload.get('walls', [])
        await self.save_walls(scene_id, walls)
        await self.channel_layer.group_send(self.room_group, {
            'type':    'broadcast',
            'message': {'type': 'update_walls', 'payload': payload}
        })

    async def handle_update_drawings(self, payload):
        if not await self.is_master():
            return
        scene_id = payload.get('scene_id')
        drawings = payload.get('drawings', [])
        await self.save_drawings(scene_id, drawings)
        await self.channel_layer.group_send(self.room_group, {
            'type':    'broadcast',
            'message': {'type': 'update_drawings', 'payload': payload}
        })

    async def handle_update_initiative(self, payload):
        if not await self.is_master():
            return
        await self.save_initiative(payload)
        await self.channel_layer.group_send(self.room_group, {
            'type':    'broadcast',
            'message': {'type': 'update_initiative', 'payload': payload}
        })

    async def handle_update_music(self, payload):
        if not await self.is_master():
            return
        await self.save_music(payload)
        await self.channel_layer.group_send(self.room_group, {
            'type':    'broadcast',
            'message': {'type': 'music_update', 'payload': payload}
        })

    async def handle_update_calendar(self, payload):
        if not await self.is_master():
            return
        await self.save_calendar(payload)
        await self.channel_layer.group_send(self.room_group, {
            'type':    'broadcast',
            'message': {'type': 'update_calendar', 'payload': payload}
        })

    @database_sync_to_async
    def save_music(self, music_data):
        GameSession.objects.filter(code=self.session_code).update(music_data=music_data)

    @database_sync_to_async
    def save_calendar(self, calendar_data):
        GameSession.objects.filter(code=self.session_code).update(calendar_data=calendar_data)

    @database_sync_to_async
    def save_initiative(self, data):
        GameSession.objects.filter(code=self.session_code).update(initiative_data=data)

    @database_sync_to_async
    def save_fog(self, scene_id, fog_zones):
        if scene_id is not None:
            Scene.objects.filter(id=scene_id, session__code=self.session_code).update(fog_zones=fog_zones)

    @database_sync_to_async
    def save_walls(self, scene_id, walls):
        if scene_id is not None:
            Scene.objects.filter(id=scene_id, session__code=self.session_code).update(walls=walls)

    @database_sync_to_async
    def save_drawings(self, scene_id, drawings):
        if scene_id is not None:
            Scene.objects.filter(id=scene_id, session__code=self.session_code).update(drawings=drawings)

    @database_sync_to_async
    def save_grid(self, scene_id, grid):
        if not scene_id or not grid:
            return
        Scene.objects.filter(id=scene_id, session__code=self.session_code).update(
            grid_enabled = grid.get('enabled', True),
            grid_snap    = grid.get('snap', False),
            grid_size    = grid.get('size', 60),
            grid_color   = grid.get('color', 'rgba(255,255,255,0.08)'),
            grid_type    = grid.get('type', 'square'),
            **({'background': (grid.get('background') or '')[:500]} if 'background' in grid else {}),
        )

    # ── Broadcast ─────────────────────────────────────────────────────────────

    async def broadcast(self, event):
        await self.send(text_data=json.dumps(event['message']))

    async def broadcast_except_sender(self, event):
        if self.channel_name != event['sender_channel']:
            await self.send(text_data=json.dumps(event['message']))

    # ── DB helpers ────────────────────────────────────────────────────────────

    @database_sync_to_async
    def get_session_state(self):
        try:
            session = GameSession.objects.prefetch_related(
                'scenes', 'session_players__user', 'session_players__character'
            ).get(code=self.session_code)
            active = session.active_scene

            # Build players list
            players = []
            for sp in session.session_players.all():
                char = sp.character
                avatar_url = None
                if char and char.avatar:
                    avatar_url = f'{settings.MEDIA_URL}{char.avatar.name}'
                players.append({
                    'user_id':        sp.user.id,
                    'username':       sp.user.username,
                    'character_id':   char.id if char else None,
                    'character_name': char.name if char else None,
                    'character_avatar': avatar_url,
                    'hp_current':     char.hp_current if char else None,
                    'hp_max':         char.hp_max if char else None,
                })

            # Inject fresh HP into character-linked tokens
            tokens = list(active.tokens) if active else []
            char_ids = [t['character_id'] for t in tokens if t.get('character_id')]
            if char_ids:
                from characters.models import Character
                chars_hp = {c.id: c for c in Character.objects.filter(id__in=char_ids).only('id', 'hp_current', 'hp_max')}
                tokens = [
                    {**t, 'hp_current': chars_hp[t['character_id']].hp_current,
                           'hp_max':    chars_hp[t['character_id']].hp_max}
                    if t.get('character_id') and t['character_id'] in chars_hp else t
                    for t in tokens
                ]

            return {
                'scenes': [
                    {'id': s.id, 'name': s.name, 'tokens': s.tokens,
                     'order': s.order, 'is_visible': s.is_visible}
                    for s in session.scenes.all()
                ],
                'active_scene_id': active.id if active else None,
                'is_visible':      active.is_visible if active else False,
                'tokens':          tokens,
                'players':         players,
                'fog_zones':       list(active.fog_zones) if active else [],
                'walls':           _normalize_walls(list(active.walls)) if active else [],
                'drawings':        list(active.drawings) if active else [],
                'initiative':      session.initiative_data or {},
                'music':           session.music_data or {},
                'calendar':        session.calendar_data or {},
                'grid': {
                    'enabled': active.grid_enabled,
                    'snap':    active.grid_snap,
                    'size':    active.grid_size,
                    'color':   active.grid_color,
                    'type':    active.grid_type,
                    'background': active.background,
                } if active else None,
            }
        except GameSession.DoesNotExist:
            return {'scenes': [], 'active_scene_id': None, 'tokens': [], 'players': []}

    @database_sync_to_async
    def can_access_session(self):
        return GameSession.objects.filter(
            Q(code=self.session_code) & (Q(master=self.user) | Q(players=self.user))
        ).exists()

    @database_sync_to_async
    def is_master(self):
        try:
            session = GameSession.objects.get(code=self.session_code)
            return session.master == self.user
        except GameSession.DoesNotExist:
            return False

    @database_sync_to_async
    def save_tokens(self, scene_id, tokens):
        if scene_id:
            Scene.objects.filter(id=scene_id, session__code=self.session_code).update(tokens=tokens)
        else:
            # fallback — зберігаємо в активну сцену
            session = GameSession.objects.get(code=self.session_code)
            if session.active_scene:
                session.active_scene.tokens = tokens
                session.active_scene.save()

    @database_sync_to_async
    def create_scene(self, name):
        session = GameSession.objects.get(code=self.session_code)
        order   = session.scenes.count()
        return Scene.objects.create(session=session, name=name, order=order)

    @database_sync_to_async
    def set_active_scene(self, scene_id):
        scene = Scene.objects.filter(id=scene_id, session__code=self.session_code).first()
        if not scene:
            return None
        GameSession.objects.filter(code=self.session_code).update(active_scene_id=scene_id)
        Scene.objects.filter(id=scene_id).update(is_visible=False)
        return scene.tokens, list(scene.fog_zones), _normalize_walls(list(scene.walls)), list(scene.drawings), {
            'enabled': scene.grid_enabled,
            'snap':    scene.grid_snap,
            'size':    scene.grid_size,
            'color':   scene.grid_color,
            'type':    scene.grid_type,
            'background': scene.background,
        }

    @database_sync_to_async
    def reveal_scene(self, scene_id):
        scene = Scene.objects.filter(id=scene_id, session__code=self.session_code).first()
        if not scene:
            return []
        scene.is_visible = True
        scene.save(update_fields=['is_visible'])
        return scene.tokens

    @database_sync_to_async
    def delete_scene(self, scene_id):
        Scene.objects.filter(id=scene_id, session__code=self.session_code).delete()

    @database_sync_to_async
    def rename_scene(self, scene_id, name):
        Scene.objects.filter(id=scene_id, session__code=self.session_code).update(name=name)