from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('table', '0007_scene_walls'),
    ]

    operations = [
        migrations.AddField(
            model_name='gamesession',
            name='initiative_data',
            field=models.JSONField(default=dict),
        ),
    ]
