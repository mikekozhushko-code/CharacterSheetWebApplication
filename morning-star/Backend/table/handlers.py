from channels.layers import get_channel_layer
from asgiref.sync import async_to_sync
from characters.signals import character_hp_changed


def _on_character_hp_changed(sender, character, **kwargs):
    from .models import SessionPlayer
    channel_layer = get_channel_layer()
    linked = SessionPlayer.objects.filter(character=character).select_related('session')
    for sp in linked:
        async_to_sync(channel_layer.group_send)(
            f'table_{sp.session.code}',
            {
                'type':    'broadcast',
                'message': {
                    'type': 'character_hp_changed',
                    'payload': {
                        'character_id': character.id,
                        'hp_current':   character.hp_current,
                        'hp_max':       character.hp_max,
                    },
                },
            }
        )


character_hp_changed.connect(_on_character_hp_changed)
