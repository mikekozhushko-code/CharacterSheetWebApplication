"""Character export / import as a self-contained JSON file.

File shape:
    {
      "format": "morning-star-character",
      "version": 1,
      "exported_at": "...",
      "character": {<EXPORT_FIELDS>},
      "avatar": {"name": "x.png", "data": "<base64>"} | null
    }

Import always creates a NEW character for the requesting user; it goes through
CharacterSerializer, so the same validation as normal edits applies.
"""
import base64
import binascii
import os

from django.core.files.base import ContentFile
from django.utils import timezone

FILE_FORMAT = "morning-star-character"
FILE_VERSION = 1

MAX_IMPORT_BYTES = 8 * 1024 * 1024   # whole .json file (nginx allows 10m on /api/)
MAX_AVATAR_BYTES = 5 * 1024 * 1024   # decoded avatar

# Everything a player can edit. Legacy columns (*_save, attack_notes, inventory, ...)
# are not exported: their data now lives in the newer fields.
EXPORT_FIELDS = [
    "name", "race", "class_type", "level",
    "str", "dex", "con", "int", "wis", "chr",
    "save_proficiencies", "spellcasting_ability",
    "ac", "speed", "prof", "proficiencies",
    "hp_current", "hp_max", "initiative", "inspiration", "exhaustion",
    "xp", "max_xp", "wallet",
    "custom_tabs", "attacks", "attack_sections",
    "inventory_capacity", "creature_size", "inventory_sections",
    "my_spells", "spell_slots",
]


class ImportFileError(ValueError):
    """The uploaded file is not a character export we can read."""


def build_export(character):
    data = {field: getattr(character, field) for field in EXPORT_FIELDS}
    avatar = None
    if character.avatar:
        try:
            with character.avatar.open("rb") as fh:
                raw = fh.read()
            if len(raw) <= MAX_AVATAR_BYTES:
                avatar = {
                    "name": os.path.basename(character.avatar.name),
                    "data": base64.b64encode(raw).decode("ascii"),
                }
        except (OSError, ValueError):
            avatar = None  # missing file on disk — export without it
    return {
        "format": FILE_FORMAT,
        "version": FILE_VERSION,
        "exported_at": timezone.now().isoformat(),
        "character": data,
        "avatar": avatar,
    }


def parse_import(payload):
    """Returns (serializer data dict, avatar ContentFile or None). Raises ImportFileError."""
    if not isinstance(payload, dict) or payload.get("format") != FILE_FORMAT:
        raise ImportFileError("This is not a character file.")
    version = payload.get("version")
    if not isinstance(version, int) or version > FILE_VERSION:
        raise ImportFileError("This file was made by a newer version of the site.")
    character = payload.get("character")
    if not isinstance(character, dict):
        raise ImportFileError("The file has no character data.")

    data = {k: v for k, v in character.items() if k in EXPORT_FIELDS and v is not None}

    avatar_file = None
    avatar = payload.get("avatar")
    if isinstance(avatar, dict) and avatar.get("data"):
        try:
            raw = base64.b64decode(avatar["data"], validate=True)
        except (binascii.Error, ValueError, TypeError):
            raise ImportFileError("The avatar in the file is damaged.")
        if len(raw) > MAX_AVATAR_BYTES:
            raise ImportFileError("The avatar in the file is too large.")
        name = os.path.basename(str(avatar.get("name") or "avatar.png"))[:100] or "avatar.png"
        avatar_file = ContentFile(raw, name=name)
    return data, avatar_file
