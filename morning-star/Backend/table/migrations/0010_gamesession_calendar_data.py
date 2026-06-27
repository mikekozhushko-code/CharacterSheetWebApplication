from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('table', '0009_gamesession_music_data'),
    ]

    operations = [
        migrations.AddField(
            model_name='gamesession',
            name='calendar_data',
            field=models.JSONField(blank=True, default=dict),
        ),
    ]
