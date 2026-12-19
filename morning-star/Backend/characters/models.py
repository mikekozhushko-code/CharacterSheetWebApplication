from django.db import models
from django.conf import settings
import math

def default_wallet():
    return {"pp": 0, "gp": 0, "sp": 0, "cp": 0}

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

    # Personal Notes
    # Attacks Tab 
    attacks = models.JSONField(default=list, blank=True, null=True)
    attack_notes = models.TextField(blank=True, null=True)
    features_notes = models.TextField(blank=True, null=True)

    # Inventory
    inventory_capacity = models.CharField(max_length=50, blank=True, default='')
    creature_size = models.CharField(max_length=20, blank=True, default='Medium')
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
    spell_slots = models.JSONField(default=dict, blank=True)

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
