from django.db.models import Max
from rest_framework import status
from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework.permissions import IsAuthenticated
from .models import DungeonScore
from .serializers import DungeonScoreSerializer


class SubmitScoreView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        try:
            gold  = max(0, int(request.data.get('gold', 0)))
            floor = max(1, int(request.data.get('floor', 1)))
            level = max(1, int(request.data.get('level', 1)))
        except (TypeError, ValueError):
            return Response({'error': 'Invalid score data'}, status=status.HTTP_400_BAD_REQUEST)

        score = DungeonScore.objects.create(
            user=request.user, gold=gold, floor=floor, level=level,
        )
        return Response(DungeonScoreSerializer(score).data, status=status.HTTP_201_CREATED)


class LeaderboardView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        best_per_user = (
            DungeonScore.objects
            .values('user')
            .annotate(best_gold=Max('gold'))
            .order_by('-best_gold')[:5]
        )

        results = []
        for row in best_per_user:
            entry = (
                DungeonScore.objects
                .filter(user_id=row['user'], gold=row['best_gold'])
                .select_related('user')
                .order_by('-created_at')
                .first()
            )
            if entry:
                results.append({
                    'username': entry.user.username,
                    'gold':     entry.gold,
                    'floor':    entry.floor,
                    'level':    entry.level,
                })

        return Response(results)
