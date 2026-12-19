import base64
import io
import json
import shutil
import tempfile

from django.contrib.auth import get_user_model
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import override_settings
from PIL import Image
from rest_framework.test import APITestCase

from .export_import import FILE_FORMAT
from .models import Character

TMP_MEDIA = tempfile.mkdtemp()


def png_bytes():
    buf = io.BytesIO()
    Image.new("RGB", (4, 4), (200, 100, 0)).save(buf, format="PNG")
    return buf.getvalue()


@override_settings(MEDIA_ROOT=TMP_MEDIA)
class ExportImportTests(APITestCase):
    @classmethod
    def tearDownClass(cls):
        super().tearDownClass()
        shutil.rmtree(TMP_MEDIA, ignore_errors=True)

    def setUp(self):
        User = get_user_model()
        self.user = User.objects.create_user(username="a", email="a@example.com", password="pw")
        self.other = User.objects.create_user(username="b", email="b@example.com", password="pw")
        self.client.force_authenticate(self.user)
        self.char = Character.objects.create(
            owner=self.user, name="Мука", class_type="Кобзар", chr=20,
            save_proficiencies=["dex", "chr"], spellcasting_ability="chr",
            custom_tabs=[{"id": "t1", "title": "Вигляд", "sections": [{"id": "s1", "title": "", "content": "текст"}]}],
            my_spells=["Fire Bolt"],
            avatar=SimpleUploadedFile("face.png", png_bytes(), content_type="image/png"),
        )

    def export(self, pk):
        return self.client.get(f"/api/characters/{pk}/export/")

    def import_file(self, content, name="c.json"):
        if not isinstance(content, bytes):
            content = json.dumps(content).encode()
        upload = SimpleUploadedFile(name, content, content_type="application/json")
        return self.client.post("/api/characters/import/", {"file": upload}, format="multipart")

    def test_round_trip_creates_a_copy_with_avatar(self):
        res = self.export(self.char.pk)
        self.assertEqual(res.status_code, 200)
        payload = res.json()
        self.assertEqual(payload["format"], FILE_FORMAT)
        self.assertNotIn("id", payload["character"])
        self.assertNotIn("owner", payload["character"])
        self.assertEqual(base64.b64decode(payload["avatar"]["data"]), png_bytes())

        res = self.import_file(payload)
        self.assertEqual(res.status_code, 201, res.content)
        copy = Character.objects.get(pk=res.json()["id"])
        self.assertNotEqual(copy.pk, self.char.pk)
        self.assertEqual(copy.owner, self.user)
        for field in ("name", "chr", "save_proficiencies", "spellcasting_ability", "custom_tabs", "my_spells"):
            self.assertEqual(getattr(copy, field), getattr(self.char, field), field)
        self.assertTrue(copy.avatar)
        with copy.avatar.open("rb") as fh:
            self.assertEqual(fh.read(), png_bytes())

    def test_cannot_export_someone_elses_character(self):
        other_char = Character.objects.create(owner=self.other, name="x")
        self.assertEqual(self.export(other_char.pk).status_code, 404)

    def test_rejects_non_json_and_foreign_files(self):
        self.assertEqual(self.import_file(b"not json").status_code, 400)
        self.assertEqual(self.import_file({"hello": 1}).status_code, 400)
        self.assertEqual(self.import_file({"format": FILE_FORMAT, "version": 99, "character": {}}).status_code, 400)
        self.assertEqual(Character.objects.filter(owner=self.user).count(), 1)

    def test_invalid_field_values_are_rejected(self):
        res = self.import_file({"format": FILE_FORMAT, "version": 1, "character": {"name": "x", "str": "abc"}})
        self.assertEqual(res.status_code, 400)

    def test_unknown_and_protected_fields_are_ignored(self):
        res = self.import_file({"format": FILE_FORMAT, "version": 1,
                                "character": {"name": "x", "id": self.char.pk, "owner": self.other.pk, "junk": 1}})
        self.assertEqual(res.status_code, 201, res.content)
        created = Character.objects.get(pk=res.json()["id"])
        self.assertEqual(created.owner, self.user)
        self.assertNotEqual(created.pk, self.char.pk)

    def test_character_limit_applies(self):
        for i in range(11):
            Character.objects.create(owner=self.user, name=f"c{i}")
        res = self.import_file({"format": FILE_FORMAT, "version": 1, "character": {"name": "x"}})
        self.assertEqual(res.status_code, 400)
        self.assertEqual(Character.objects.filter(owner=self.user).count(), 12)
