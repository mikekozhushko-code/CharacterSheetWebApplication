from django.db import migrations


def create_missing_profiles(apps, schema_editor):
    """Users created outside registration (e.g. createsuperuser) never got a Profile."""
    User = apps.get_model("accounts", "CustomUser")
    Profile = apps.get_model("accounts", "Profile")
    for user in User.objects.filter(profile__isnull=True):
        Profile.objects.create(user=user)


class Migration(migrations.Migration):

    dependencies = [
        ("accounts", "0004_customuser_google_sub_customuser_is_email_verified"),
    ]

    operations = [
        migrations.RunPython(create_missing_profiles, migrations.RunPython.noop),
    ]
