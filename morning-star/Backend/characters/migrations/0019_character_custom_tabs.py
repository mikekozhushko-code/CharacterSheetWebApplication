from django.db import migrations, models

# The fixed Look / Goals / Notes tabs were replaced by player-made tabs.
# Existing text moves into tabs with the same names so nothing is lost.
LEGACY_TABS = [
    ("appearance", "Вигляд"),
    ("goals", "Цілі"),
    ("notes", "Нотатки"),
]


def move_legacy_text_to_tabs(apps, schema_editor):
    Character = apps.get_model("characters", "Character")
    for ch in Character.objects.all():
        tabs = []
        for field, title in LEGACY_TABS:
            text = getattr(ch, field) or ""
            if text.strip():
                tabs.append({"id": f"legacy-{field}", "title": title, "content": text})
        if tabs:
            ch.custom_tabs = tabs
            ch.save(update_fields=["custom_tabs"])


class Migration(migrations.Migration):

    dependencies = [
        ("characters", "0018_character_save_proficiencies"),
    ]

    operations = [
        migrations.AddField(
            model_name="character",
            name="custom_tabs",
            field=models.JSONField(blank=True, default=list),
        ),
        migrations.RunPython(move_legacy_text_to_tabs, migrations.RunPython.noop),
    ]
