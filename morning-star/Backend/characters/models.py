from django.db import models
from django.conf import settings
import math

def default_wallet():
    return {"pp": 0, "gp": 0, "sp": 0, "cp": 0}


def default_attack_sections():
    """Text sections under the attack table; the player can rename, delete or add more."""
    return [
        {"id": "attack-notes", "title": "Атаки та закляття", "content": ""},
        {"id": "features", "title": "Риси та особливості", "content": ""},
    ]


def default_inventory_sections():
    """Text sections on the Inventory tab; the player can rename, delete or add more."""
    return [
        {"id": "equipment", "title": "Спорядження", "content": ""},
        {"id": "treasure", "title": "Скарби", "content": ""},
    ]


MAX_SLOTS_PER_LEVEL = 9


def default_spell_slots():
    """Spell slots per level 1-9: {"1": {"max": 0, "used": 0}, ...}. Players set max themselves."""
    return {str(lvl): {"max": 0, "used": 0} for lvl in range(1, 10)}


def default_custom_tabs():
    """Tabs every new character starts with; the player can rename or delete them."""
    return [
        {"id": "default-appearance", "title": "Вигляд", "sections": []},
        {"id": "default-goals", "title": "Цілі", "sections": []},
        {"id": "default-notes", "title": "Нотатки", "sections": []},
    ]

# Create your models here.
class Character(models.Model):
    # Base Info
    owner = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="character"
    )
    avatar = models.ImageField(upload_to="avatars/", blank=True, null=True)
    name = models.CharField(max_length=100, blank=True, null=True)
    race = models.CharField(max_length=50, blank=True, null=True)
    class_type = models.CharField(max_length=50, blank=True, null=True)
    level = models.PositiveIntegerField(default=1)

    # Stats
    str = models.IntegerField(default=10)
    dex = models.IntegerField(default=10)
    con = models.IntegerField(default=10)
    int = models.IntegerField(default=10)
    wis = models.IntegerField(default=10)
    chr = models.IntegerField(default=10)

    # Saving throw proficiencies: ability ids ("str", "dex", ...) whose save adds `prof`.
    save_proficiencies = models.JSONField(default=list, blank=True)

    # Legacy manual save bonuses — no longer used, the save is computed in the serializer.
    str_save = models.IntegerField(default=0)
    dex_save = models.IntegerField(default=0)
    con_save = models.IntegerField(default=0)
    int_save = models.IntegerField(default=0)
    wis_save = models.IntegerField(default=0)
    chr_save = models.IntegerField(default=0)

    # Spellcasting ability ("str".."chr", "" = not chosen); DC and attack bonus are computed
    spellcasting_ability = models.CharField(
        max_length=3, blank=True, default="",
        choices=[("", "—"), ("str", "STR"), ("dex", "DEX"), ("con", "CON"),
                 ("int", "INT"), ("wis", "WIS"), ("chr", "CHA")],
    )

    # Battle Stats
    ac = models.IntegerField(default=10)
    speed = models.IntegerField(default=30)
    prof = models.IntegerField(default=2)
    proficiencies = models.JSONField(default=list)

    # HP
    hp_current = models.PositiveIntegerField(default=10)
    hp_max = models.PositiveIntegerField(default=10)

    # Another
    initiative = models.PositiveIntegerField(default=0)
    inspiration = models.PositiveIntegerField(default=0) 
    exhaustion = models.PositiveIntegerField(default=0)

    # XP
    xp = models.PositiveIntegerField(default=0)
    max_xp = models.PositiveIntegerField(default=300)

    # Coins
    wallet = models.JSONField(default=default_wallet)

    # Player-defined tabs: [{"id", "title", "sections": [{"id", "title", "content"}, ...]}, ...]
    custom_tabs = models.JSONField(default=default_custom_tabs, blank=True)

    # Personal Notes
    # Attacks Tab 
    attacks = models.JSONField(default=list, blank=True, null=True)
    # Titled text sections under the attack table: [{"id", "title", "content"}, ...]
    attack_sections = models.JSONField(default=default_attack_sections, blank=True)
    # Legacy — moved into attack_sections, no longer shown.
    attack_notes = models.TextField(blank=True, null=True)
    features_notes = models.TextField(blank=True, null=True)

    # Inventory
    inventory_capacity = models.CharField(max_length=50, blank=True, default='')
    creature_size = models.CharField(max_length=20, blank=True, default='Medium')
    # Titled text sections on the Inventory tab: [{"id", "title", "content"}, ...]
    inventory_sections = models.JSONField(default=default_inventory_sections, blank=True)
    # Legacy — moved into inventory_sections, no longer shown.
    inventory = models.JSONField(blank=True, null=True)
    treasure = models.JSONField(blank=True, null=True)

    # Notes
    notes = models.TextField(blank=True, null=True)

    #Appearce
    appearance = models.TextField(blank=True, default='')

    # Goals
    goals = models.TextField(blank=True, default='')

    # Spell
    my_spells = models.JSONField(default=list, blank=True)
    spell_slots = models.JSONField(default=default_spell_slots, blank=True)

    created_at = models.DateTimeField(auto_now_add=True)
    update_at = models.DateTimeField(auto_now=True)

    def __str__(self):
        return f"{self.name} ({self.owner.username})"

import uuid
from datetime import timedelta
from django.utils import timezone

class ShareToken(models.Model):
    PERMISSION_CHOICES = [('view', 'View'), ('edit', 'Edit')]
    DURATION_CHOICES   = [
        ('1h',  '1 Hour'),
        ('24h', '24 Hours'),
        ('7d',  '7 Days'),
        ('30d', '30 Days'),
    ]

    character  = models.ForeignKey(Character, on_delete=models.CASCADE, related_name='share_tokens')
    token      = models.UUIDField(default=uuid.uuid4, unique=True, editable=False)
    permission = models.CharField(max_length=10, choices=PERMISSION_CHOICES, default='view')
    created_at = models.DateTimeField(auto_now_add=True)
    expires_at = models.DateTimeField()

    def is_expired(self):
        return timezone.now() > self.expires_at

    def __str__(self):
        return f"{self.character.name} — {self.permission} — expires {self.expires_at}"
