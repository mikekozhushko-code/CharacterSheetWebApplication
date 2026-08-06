from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('table', '0010_gamesession_calendar_data'),
    ]

    operations = [
        migrations.AddField(
            model_name='scene',
            name='drawings',
            field=models.JSONField(default=list),
        ),
    ]
