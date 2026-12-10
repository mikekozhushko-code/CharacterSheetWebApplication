import uuid
from django.db import models
from accounts.models import CustomUser
from django.conf import settings

class GameSession(models.Model):
    code         = models.CharField(max_length=8, unique=True, editable=False)
    name         = models.CharField(max_length=100)
    master       = models.ForeignKey(CustomUser, on_delete=models.CASCADE, related_name='sessions')
    players      = models.ManyToManyField(CustomUser, related_name='joined_sessions', blank=True)
    is_active    = models.BooleanField(default=True)
    created_at   = models.DateTimeField(auto_now_add=True)
    active_scene = models.ForeignKey(
        'Scene', on_delete=models.SET_NULL,
        null=True, blank=True, related_name='+'
    )

    initiative_data = models.JSONField(default=dict)
    music_data      = models.JSONField(default=dict, blank=True)
    calendar_data   = models.JSONField(default=dict, blank=True)

    def save(self, *args, **kwargs):
        if not self.code:
            self.code = uuid.uuid4().hex[:8].upper()
        super().save(*args, **kwargs)

    def __str__(self):
        return f"{self.name} [{self.code}]"


class Scene(models.Model):
    session    = models.ForeignKey(GameSession, on_delete=models.CASCADE, related_name='scenes')
    name       = models.CharField(max_length=100, default='Нова сцена')
    tokens     = models.JSONField(default=list)
    map_image  = models.ImageField(upload_to='maps/', blank=True, null=True)
    order      = models.PositiveIntegerField(default=0)
    is_visible = models.BooleanField(default=False)  # чи бачать гравці цю сцену
    created_at = models.DateTimeField(auto_now_add=True)
    grid_enabled = models.BooleanField(default=False)
    grid_snap    = models.BooleanField(default=False)
    grid_type    = models.CharField(
        max_length=10,
        choices=[('square', 'Square'), ('hex', 'Hex')],
        default='square'
    )
    grid_size    = models.IntegerField(default=60)
    grid_color   = models.CharField(max_length=30, default='rgba(255,255,255,0.15)')
    fog_zones    = models.JSONField(default=list)
    walls        = models.JSONField(default=list)
    drawings     = models.JSONField(default=list)
    background   = models.CharField(max_length=500, blank=True, default='')  # URL фонового зображення сцени

    class Meta:
        ordering = ['order']

    def __str__(self):
        return f"{self.session.name} — {self.name}"


class TokenTemplate(models.Model):
    session      = models.ForeignKey(GameSession, on_delete=models.CASCADE, related_name='token_templates')
    name         = models.CharField(max_length=100, default='Токен')
    avatar       = models.ImageField(upload_to='token_templates/', blank=True, null=True)
    border_color = models.CharField(max_length=30, default='#ffc400')

    # Ability scores
    str = models.IntegerField(default=10)
    dex = models.IntegerField(default=10)
    con = models.IntegerField(default=10)
    int = models.IntegerField(default=10)
    wis = models.IntegerField(default=10)
    chr = models.IntegerField(default=10)

    # Saving throw bonuses
    str_save = models.IntegerField(default=0)
    dex_save = models.IntegerField(default=0)
    con_save = models.IntegerField(default=0)
    int_save = models.IntegerField(default=0)
    wis_save = models.IntegerField(default=0)
    chr_save = models.IntegerField(default=0)

    # Battle stats
    ac     = models.IntegerField(default=10)
    speed  = models.IntegerField(default=30)
    prof   = models.IntegerField(default=2)
    hp_max = models.PositiveIntegerField(default=10)

    attacks = models.JSONField(default=list, blank=True)
    notes   = models.TextField(blank=True, default='')

    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return f"{self.name} [{self.session.code}]"


class SessionPlayer(models.Model):
    session   = models.ForeignKey(GameSession, on_delete=models.CASCADE, related_name='session_players')
    user      = models.ForeignKey(CustomUser, on_delete=models.CASCADE)
    character = models.ForeignKey(
        'characters.Character', on_delete=models.SET_NULL,
        null=True, blank=True
    )

    class Meta:
        unique_together = ('session', 'user')

    def __str__(self):
        char_name = self.character.name if self.character else '—'
        return f"{self.user.username} → {char_name} [{self.session.code}]"