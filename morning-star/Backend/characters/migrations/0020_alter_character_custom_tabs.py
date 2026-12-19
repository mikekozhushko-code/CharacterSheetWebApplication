import characters.models
from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ("characters", "0019_character_custom_tabs"),
    ]

    operations = [
        migrations.AlterField(
            model_name="character",
            name="custom_tabs",
            field=models.JSONField(blank=True, default=characters.models.default_custom_tabs),
        ),
    ]
