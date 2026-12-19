from django.contrib.auth import get_user_model
from django.core.management import call_command
from rest_framework.test import APITestCase

from .models import Profile


class ProfileCreationTests(APITestCase):
    def test_createsuperuser_gets_a_profile(self):
        call_command("createsuperuser", interactive=False, username="boss", email="boss@example.com", verbosity=0)
        user = get_user_model().objects.get(username="boss")
        self.assertTrue(Profile.objects.filter(user=user).exists())

    def test_create_user_gets_exactly_one_profile(self):
        user = get_user_model().objects.create_user(username="p", email="p@example.com", password="pw")
        self.assertEqual(Profile.objects.filter(user=user).count(), 1)

    def test_profile_endpoint_recovers_a_missing_profile(self):
        user = get_user_model().objects.create_user(username="q", email="q@example.com", password="pw")
        Profile.objects.filter(user=user).delete()
        self.client.force_authenticate(user)
        res = self.client.get("/api/profile/")
        self.assertEqual(res.status_code, 200)
        self.assertTrue(Profile.objects.filter(user=user).exists())
