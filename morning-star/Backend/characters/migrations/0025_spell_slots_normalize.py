import characters.models
from django.db import migrations, models


def normalize_slots(apps, schema_editor):
    """Every character gets all levels 1-9 stored, and used never exceeds max.
    Characters that never saved slots ({}) start with none."""
    Character = apps.get_model("characters", "Character")
    for ch in Character.objects.all():
        old = ch.spell_slots or {}
        new = {}
        for lvl in range(1, 10):
            slot = old.get(str(lvl)) or {}
            mx = min(max(int(slot.get("max") or 0), 0), 9)
            used = min(max(int(slot.get("used") or 0), 0), mx)
            new[str(lvl)] = {"max": mx, "used": used}
        ch.spell_slots = new
        ch.save(update_fields=["spell_slots"])


class Migration(migrations.Migration):

    dependencies = [
        ("characters", "0024_character_spellcasting_ability"),
    ]

    operations = [
        migrations.AlterField(
            model_name="character",
            name="spell_slots",
            field=models.JSONField(blank=True, default=characters.models.default_spell_slots),
        ),
        migrations.RunPython(normalize_slots, migrations.RunPython.noop),
    ]
