from django.urls import include, path
from .views import (
    CharacterCreateView, CharacterListView, CharacterDetailView, ShareTokenCreateView, SharedCharacterView,
    CharacterExportView, CharacterImportView,
)

urlpatterns = [
    path("characters/create/", CharacterCreateView.as_view(), name="character_create"),
    path("characters/", CharacterListView.as_view(), name="character_list"),
    path("characters/import/", CharacterImportView.as_view(), name="character_import"),
    path("characters/<int:pk>/export/", CharacterExportView.as_view(), name="character_export"),
    path("character-info/<int:pk>/", CharacterDetailView.as_view(), name="character_info"),
    path("characters/<int:pk>/share/", ShareTokenCreateView.as_view(), name="character_share"),
    path("shared/<uuid:token>/", SharedCharacterView.as_view(), name="shared_character"),
]
