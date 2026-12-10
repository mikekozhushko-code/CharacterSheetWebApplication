from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('table', '0012_tokentemplate'),
    ]

    operations = [
        migrations.AddField(
            model_name='scene',
            name='background',
            field=models.CharField(blank=True, default='', max_length=500),
        ),
    ]
