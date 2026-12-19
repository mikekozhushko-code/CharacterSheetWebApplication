from django.db import migrations, models

ABILITIES = ["str", "dex", "con", "int", "wis", "chr"]


def mark_existing_proficiencies(apps, schema_editor):
    """Old sheets stored a hand-typed save bonus. If it already includes the
    proficiency bonus (save >= modifier + prof), mark that save as proficient.
    0 is the untouched default, so it never counts."""
    Character = apps.get_model("characters", "Character")
    for ch in Character.objects.all():
        profs = []
        for ab in ABILITIES:
            mod = (getattr(ch, ab) - 10) // 2
            saved = getattr(ch, f"{ab}_save")
            if saved != 0 and ch.prof > 0 and saved >= mod + ch.prof:
                profs.append(ab)
        if profs:
            ch.save_proficiencies = profs
            ch.save(update_fields=["save_proficiencies"])


class Migration(migrations.Migration):

    dependencies = [
        ("characters", "0017_sharetoken"),
    ]

    operations = [
        migrations.AddField(
            model_name="character",
            name="save_proficiencies",
            field=models.JSONField(blank=True, default=list),
        ),
        migrations.RunPython(mark_existing_proficiencies, migrations.RunPython.noop),
    ]
