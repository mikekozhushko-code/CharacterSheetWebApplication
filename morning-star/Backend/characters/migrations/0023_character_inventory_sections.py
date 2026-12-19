import characters.models
from django.db import migrations, models


def as_text(value):
    """inventory/treasure were JSON fields that in practice held plain strings."""
    if value is None:
        return ""
    if isinstance(value, str):
        return value
    if isinstance(value, list):
        return "\n".join(str(v) for v in value)
    return str(value)


def move_inventory_text(apps, schema_editor):
    """Equipment and Treasure textareas become ordinary sections, keeping their text."""
    Character = apps.get_model("characters", "Character")
    for ch in Character.objects.all():
        ch.inventory_sections = [
            {"id": "equipment", "title": "Спорядження", "content": as_text(ch.inventory)},
            {"id": "treasure", "title": "Скарби", "content": as_text(ch.treasure)},
        ]
        ch.save(update_fields=["inventory_sections"])


class Migration(migrations.Migration):

    dependencies = [
        ("characters", "0022_character_attack_sections"),
    ]

    operations = [
        migrations.AddField(
            model_name="character",
            name="inventory_sections",
            field=models.JSONField(blank=True, default=characters.models.default_inventory_sections),
        ),
        migrations.RunPython(move_inventory_text, migrations.RunPython.noop),
    ]
