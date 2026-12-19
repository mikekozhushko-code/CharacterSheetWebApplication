import characters.models
from django.db import migrations, models


def move_attack_notes(apps, schema_editor):
    """The two fixed textareas on the Attacks tab become ordinary sections, keeping their text."""
    Character = apps.get_model("characters", "Character")
    for ch in Character.objects.all():
        ch.attack_sections = [
            {"id": "attack-notes", "title": "Атаки та закляття", "content": ch.attack_notes or ""},
            {"id": "features", "title": "Риси та особливості", "content": ch.features_notes or ""},
        ]
        ch.save(update_fields=["attack_sections"])


class Migration(migrations.Migration):

    dependencies = [
        ("characters", "0021_custom_tabs_sections"),
    ]

    operations = [
        migrations.AddField(
            model_name="character",
            name="attack_sections",
            field=models.JSONField(blank=True, default=characters.models.default_attack_sections),
        ),
        migrations.RunPython(move_attack_notes, migrations.RunPython.noop),
    ]
