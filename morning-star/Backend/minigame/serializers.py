from rest_framework import serializers
from .models import DungeonScore


class DungeonScoreSerializer(serializers.ModelSerializer):
    class Meta:
        model = DungeonScore
        fields = ['id', 'gold', 'floor', 'level', 'created_at']
        read_only_fields = fields
