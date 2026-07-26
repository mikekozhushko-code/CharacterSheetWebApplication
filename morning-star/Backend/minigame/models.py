from django.db import models
from accounts.models import CustomUser


class DungeonScore(models.Model):
    user       = models.ForeignKey(CustomUser, on_delete=models.CASCADE, related_name='dungeon_scores')
    gold       = models.PositiveIntegerField(default=0)
    floor      = models.PositiveIntegerField(default=1)
    level      = models.PositiveIntegerField(default=1)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-gold']

    def __str__(self):
        return f"{self.user.username}: {self.gold}g (floor {self.floor}, lvl {self.level})"
