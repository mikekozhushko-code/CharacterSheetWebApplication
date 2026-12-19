from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ("characters", "0023_character_inventory_sections"),
    ]

    operations = [
        migrations.AddField(
            model_name="character",
            name="spellcasting_ability",
            field=models.CharField(
                blank=True, default="", max_length=3,
                choices=[("", "—"), ("str", "STR"), ("dex", "DEX"), ("con", "CON"),
                         ("int", "INT"), ("wis", "WIS"), ("chr", "CHA")],
            ),
        ),
    ]
