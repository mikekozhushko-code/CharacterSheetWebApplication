from django.urls import path
from .views import SubmitScoreView, LeaderboardView

urlpatterns = [
    path('minigame/score/',       SubmitScoreView.as_view(), name='dungeon_submit_score'),
    path('minigame/leaderboard/', LeaderboardView.as_view(), name='dungeon_leaderboard'),
]
