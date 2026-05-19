from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('table', '0006_sessionplayer'),
    ]

    operations = [
        migrations.AddField(
            model_name='scene',
            name='walls',
            field=models.JSONField(default=list),
        ),
    ]
