import django.db.models.deletion
from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('table', '0011_scene_drawings'),
    ]

    operations = [
        migrations.CreateModel(
            name='TokenTemplate',
            fields=[
                ('id', models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name='ID')),
                ('name', models.CharField(default='Токен', max_length=100)),
                ('avatar', models.ImageField(blank=True, null=True, upload_to='token_templates/')),
                ('border_color', models.CharField(default='#ffc400', max_length=30)),
                ('str', models.IntegerField(default=10)),
                ('dex', models.IntegerField(default=10)),
                ('con', models.IntegerField(default=10)),
                ('int', models.IntegerField(default=10)),
                ('wis', models.IntegerField(default=10)),
                ('chr', models.IntegerField(default=10)),
                ('str_save', models.IntegerField(default=0)),
                ('dex_save', models.IntegerField(default=0)),
                ('con_save', models.IntegerField(default=0)),
                ('int_save', models.IntegerField(default=0)),
                ('wis_save', models.IntegerField(default=0)),
                ('chr_save', models.IntegerField(default=0)),
                ('ac', models.IntegerField(default=10)),
                ('speed', models.IntegerField(default=30)),
                ('prof', models.IntegerField(default=2)),
                ('hp_max', models.PositiveIntegerField(default=10)),
                ('attacks', models.JSONField(blank=True, default=list)),
                ('notes', models.TextField(blank=True, default='')),
                ('created_at', models.DateTimeField(auto_now_add=True)),
                ('session', models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name='token_templates', to='table.gamesession')),
            ],
        ),
    ]
