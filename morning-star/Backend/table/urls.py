from django.urls import path
from .views import (
    CreateSessionView, JoinSessionView, SessionDetailView,
    SceneListCreateView, SceneDetailView, MySessionsView,
    TableImageUploadView, SessionPlayersView, MasterCharacterView,
    KickPlayerView, TokenTemplateListCreateView, TokenTemplateDetailView,
)

urlpatterns = [
    path('table/upload/',                                           TableImageUploadView.as_view(), name='table_upload'),
    path('table/create/',                                           CreateSessionView.as_view(),    name='table_create'),
    path('table/join/',                                             JoinSessionView.as_view(),      name='table_join'),
    path('table/my/',                                               MySessionsView.as_view(),       name='my_sessions'),
    path('table/my/<int:pk>/',                                      MySessionsView.as_view(),       name='delete_session'),
    path('table/<str:code>/players/',                               SessionPlayersView.as_view(),   name='session_players'),
    path('table/<str:code>/players/<int:user_id>/kick/',            KickPlayerView.as_view(),       name='kick_player'),
    path('table/<str:code>/character/<int:character_id>/',          MasterCharacterView.as_view(),  name='master_character_view'),
    path('table/<str:code>/templates/',                             TokenTemplateListCreateView.as_view(), name='token_template_list_create'),
    path('table/<str:code>/templates/<int:template_id>/',           TokenTemplateDetailView.as_view(),     name='token_template_detail'),
    path('table/<str:code>/',                                       SessionDetailView.as_view(),    name='table_detail'),
    path('table/<str:code>/scenes/',                                SceneListCreateView.as_view(),  name='scene_list_create'),
    path('table/<str:code>/scenes/<int:scene_id>/',                 SceneDetailView.as_view(),      name='scene_detail'),
]