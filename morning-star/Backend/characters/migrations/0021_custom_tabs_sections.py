from django.db import migrations


def content_to_sections(apps, schema_editor):
    """Tabs used to hold a single text; now they hold a list of titled sections.
    Non-empty text becomes the tab's first (untitled) section."""
    Character = apps.get_model("characters", "Character")
    for ch in Character.objects.all():
        tabs = ch.custom_tabs or []
        changed = False
        for tab in tabs:
            if "sections" in tab:
                continue
            content = tab.pop("content", "") or ""
            tab["sections"] = (
                [{"id": f"{tab['id']}-s1", "title": "", "content": content}] if content.strip() else []
            )
            changed = True
        if changed:
            ch.custom_tabs = tabs
            ch.save(update_fields=["custom_tabs"])


class Migration(migrations.Migration):

    dependencies = [
        ("characters", "0020_alter_character_custom_tabs"),
    ]

    operations = [
        migrations.RunPython(content_to_sections, migrations.RunPython.noop),
    ]
