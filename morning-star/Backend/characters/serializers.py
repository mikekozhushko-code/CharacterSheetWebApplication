from rest_framework import serializers
from math import floor
from .models import Character, MAX_SLOTS_PER_LEVEL

class CharacterSerializer(serializers.ModelSerializer):
    stats = serializers.SerializerMethodField()
    char = serializers.SerializerMethodField()
    skills = serializers.SerializerMethodField()

    class Meta:
        model = Character
        # fields = [
        #     "id", 
        #     "name", 
        #     "race", 
        #     "class_type", 
        #     "level", 
        #     "stats",
        #     "char",
        #     "str",
        # ]
        exclude = ["owner", "created_at", "update_at"]

    MAX_CUSTOM_TABS = 100
    MAX_TAB_SECTIONS = 100
    MAX_TITLE = 60

    def _clean_sections(self, sections):
        if not isinstance(sections, list):
            raise serializers.ValidationError("Tab sections must be a list.")
        if len(sections) > self.MAX_TAB_SECTIONS:
            raise serializers.ValidationError(f"At most {self.MAX_TAB_SECTIONS} sections per tab.")
        cleaned = []
        for sec in sections:
            if not isinstance(sec, dict) or not str(sec.get("id", "")).strip():
                raise serializers.ValidationError("Each section needs an id.")
            cleaned.append({
                "id": str(sec["id"])[:40],
                "title": str(sec.get("title") or "")[:self.MAX_TITLE],
                "content": str(sec.get("content") or ""),
            })
        return cleaned

    def validate_spell_slots(self, value):
        """Always all levels 1-9, 0 <= max <= MAX_SLOTS_PER_LEVEL, 0 <= used <= max."""
        if not isinstance(value, dict):
            raise serializers.ValidationError("Expected an object.")
        cleaned = {}
        for lvl in range(1, 10):
            slot = value.get(str(lvl)) or value.get(lvl) or {}
            if not isinstance(slot, dict):
                slot = {}
            try:
                mx = int(slot.get("max") or 0)
                used = int(slot.get("used") or 0)
            except (TypeError, ValueError):
                raise serializers.ValidationError(f"Level {lvl}: max/used must be numbers.")
            mx = min(max(mx, 0), MAX_SLOTS_PER_LEVEL)
            cleaned[str(lvl)] = {"max": mx, "used": min(max(used, 0), mx)}
        return cleaned

    def validate_attack_sections(self, value):
        return self._clean_sections(value)

    def validate_inventory_sections(self, value):
        return self._clean_sections(value)

    def validate_custom_tabs(self, value):
        """Keep only well-formed {id, title, sections: [{id, title, content}]} entries."""
        if not isinstance(value, list):
            raise serializers.ValidationError("Expected a list.")
        if len(value) > self.MAX_CUSTOM_TABS:
            raise serializers.ValidationError(f"At most {self.MAX_CUSTOM_TABS} tabs.")
        cleaned = []
        for tab in value:
            if not isinstance(tab, dict) or not str(tab.get("id", "")).strip():
                raise serializers.ValidationError("Each tab needs an id.")
            cleaned.append({
                "id": str(tab["id"])[:40],
                "title": str(tab.get("title") or "")[:self.MAX_TITLE],
                "sections": self._clean_sections(tab.get("sections") or []),
            })
        return cleaned

    def get_modifier(self, value: int) -> int:
        return floor((value - 10) // 2)

    def get_skills(self, obj):
        skills = [
            {"id": "str", "n": "Athletics", "v": self.get_modifier(obj.str)},
            
            {"id": "dex", "n": "Acrobatics", "v": self.get_modifier(obj.dex)},
            {"id": "dex", "n": "Sleight of Hand", "v": self.get_modifier(obj.dex)},
            {"id": "dex", "n": "Stealth", "v": self.get_modifier(obj.dex)},
            
            {"id": "int", "n": "Arcana", "v": self.get_modifier(obj.int)},
            {"id": "int", "n": "History", "v": self.get_modifier(obj.int)},
            {"id": "int", "n": "Investigation", "v": self.get_modifier(obj.int)},
            {"id": "int", "n": "Nature", "v": self.get_modifier(obj.int)},
            {"id": "int", "n": "Religion", "v": self.get_modifier(obj.int)},
            
            {"id": "wis", "n": "Animal Handling", "v": self.get_modifier(obj.wis)},
            {"id": "wis", "n": "Insight", "v": self.get_modifier(obj.wis)},
            {"id": "wis", "n": "Medicine", "v": self.get_modifier(obj.wis)},
            {"id": "wis", "n": "Perception", "v": self.get_modifier(obj.wis)},
            {"id": "wis", "n": "Survival", "v": self.get_modifier(obj.wis)},
            
            {"id": "chr", "n": "Deception", "v": self.get_modifier(obj.chr)},
            {"id": "chr", "n": "Intimidation", "v": self.get_modifier(obj.chr)},
            {"id": "chr", "n": "Performance", "v": self.get_modifier(obj.chr)},
            {"id": "chr", "n": "Persuasion", "v": self.get_modifier(obj.chr)},
        ]

        result = []

        for skill in skills:
            proof = skill["n"] in obj.proficiencies
            value = skill["v"] + (obj.prof if proof else 0)
            result.append({
                "id": skill["id"],
                "n": skill["n"],
                "v": value,
                "proof": proof
            })

        return result

    def get_save(self, obj, ability: str) -> int:
        """Saving throw = ability modifier + proficiency bonus if the character is proficient in it."""
        bonus = obj.prof if ability in (obj.save_proficiencies or []) else 0
        return self.get_modifier(getattr(obj, ability)) + bonus

    def get_stats(self, obj):
        return [
            {
                "id": "str",
                "name": "Strength",
                "val": obj.str,
                "save": self.get_save(obj, "str"),
                "proof": "str" in (obj.save_proficiencies or []),
                "mod": self.get_modifier(obj.str),
            },
            {
                "id": "dex",
                "name": "Dexterity",
                "val": obj.dex,
                "save": self.get_save(obj, "dex"),
                "proof": "dex" in (obj.save_proficiencies or []),
                "mod": self.get_modifier(obj.dex),
            },
            {
                "id": "con",
                "name": "Constitution",
                "val": obj.con,
                "save": self.get_save(obj, "con"),
                "proof": "con" in (obj.save_proficiencies or []),
                "mod": self.get_modifier(obj.con),
            },
            {
                "id": "int",
                "name": "Intelligence",
                "val": obj.int,
                "save": self.get_save(obj, "int"),
                "proof": "int" in (obj.save_proficiencies or []),
                "mod": self.get_modifier(obj.int),
            },
            {
                "id": "wis",
                "name": "Wisdom",
                "val": obj.wis,
                "save": self.get_save(obj, "wis"),
                "proof": "wis" in (obj.save_proficiencies or []),
                "mod": self.get_modifier(obj.wis),
            },
            {
                "id": "chr",
                "name": "Charisma",
                "val": obj.chr,
                "save": self.get_save(obj, "chr"),
                "proof": "chr" in (obj.save_proficiencies or []),
                "mod": self.get_modifier(obj.chr),
            },
        ]

    def get_spellcasting(self, obj):
        """Spell save DC = 8 + prof + mod, spell attack = prof + mod; None until an ability is chosen."""
        ability = obj.spellcasting_ability
        if not ability:
            return None, None
        mod = self.get_modifier(getattr(obj, ability))
        return 8 + obj.prof + mod, obj.prof + mod

    def get_char(self, obj):
        spell_dc, spell_attack = self.get_spellcasting(obj)
        return {
            "spellAbility": obj.spellcasting_ability,
            "spellSaveDc": spell_dc,
            "spellAttack": spell_attack,
            "ac": obj.ac, 
            "speed": obj.speed, 
            "prof": obj.prof, 
            "wallet": obj.wallet, 
            "hpCurrent": obj.hp_current, 
            "hpMax": obj.hp_max, 
            "initiative": obj.initiative, 
            "inspiration": obj.inspiration, 
            "exhaustion": obj.exhaustion, 
            "xp": obj.xp, 
            "maxXp": obj.max_xp, 
            "level": obj.level,
        }
