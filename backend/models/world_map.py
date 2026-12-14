"""
Persistent NPC world map for Empire Conquest (Phase 3).
Each NPC village has a real garrison composition, fortifications (Tower/Moat),
regenerating resources, raid cooldowns, and espionage intel state.
"""

from dataclasses import dataclass, field
import math
import time
from typing import Dict, List, Optional

from .buildings import BUILDING_DEFINITIONS, BuildingType
from .units import UNIT_DEFINITIONS, UnitType


@dataclass
class NPCVillage:
    """A persistent NPC village or fortress on the world map."""
    id: str
    name: str
    owner: str
    tier: int
    coordinates: tuple[int, int]
    garrison: Dict[str, int]
    tower_level: int
    moat_level: int
    max_resources: Dict[str, int]
    resources: Dict[str, float]
    regen_per_hour: Dict[str, int]
    cooldown_seconds: int = 90
    last_updated: int = field(default_factory=lambda: int(time.time()))
    cooldown_until: int = 0
    times_raided: int = 0
    # Espionage intel state (0 = unscouted, 1 = resources, 2 = +garrison, 3 = +fortifications)
    intel_level: int = 0
    last_scouted_at: int = 0

    @property
    def tower_defense(self) -> int:
        if self.tower_level <= 0:
            return 0
        return BUILDING_DEFINITIONS[BuildingType.TOWER].get_effects_at_level(self.tower_level).ranged_defense

    @property
    def moat_reduction(self) -> float:
        if self.moat_level <= 0:
            return 0.0
        return BUILDING_DEFINITIONS[BuildingType.MOAT].get_effects_at_level(self.moat_level).melee_damage_reduction

    @property
    def defense_power(self) -> int:
        """Estimated effective defense power of garrison + fortifications."""
        base = 0.0
        for ut_str, cnt in self.garrison.items():
            if cnt > 0:
                try:
                    ut = UnitType(ut_str)
                    base += UNIT_DEFINITIONS[ut].defense * cnt
                except ValueError:
                    continue
        base += self.tower_defense
        if 0 < self.moat_reduction < 1:
            base = base / (1.0 - self.moat_reduction)
        return int(round(base))

    def garrison_as_enum(self) -> Dict[UnitType, int]:
        out: Dict[UnitType, int] = {}
        for ut_str, cnt in self.garrison.items():
            if cnt > 0:
                out[UnitType(ut_str)] = cnt
        return out

    def regenerate(self, current_time: Optional[int] = None) -> None:
        """Regenerate NPC resources smoothly over elapsed time up to max_resources."""
        if current_time is None:
            current_time = int(time.time())
        elapsed = current_time - self.last_updated
        if elapsed <= 0:
            return

        hours = elapsed / 3600.0
        for res_key, max_val in self.max_resources.items():
            rate = self.regen_per_hour.get(res_key, 0)
            current_val = float(self.resources.get(res_key, 0.0))
            if current_val < max_val and rate > 0:
                self.resources[res_key] = min(float(max_val), current_val + rate * hours)
        self.last_updated = current_time

    def distance_from(self, coords: tuple[int, int]) -> float:
        dx = self.coordinates[0] - coords[0]
        dy = self.coordinates[1] - coords[1]
        return round(math.hypot(dx, dy), 1)

    def to_dict(
        self,
        origin: tuple[int, int] = (0, 0),
        current_time: Optional[int] = None,
        for_storage: bool = False,
    ) -> dict:
        if current_time is None:
            current_time = int(time.time())

        data = {
            "id": self.id,
            "name": self.name,
            "owner": self.owner,
            "tier": self.tier,
            "coordinates": list(self.coordinates),
            "distance": self.distance_from(origin),
            "defense_power": self.defense_power,
            "max_resources": dict(self.max_resources),
            "resources": {k: round(float(v), 2) for k, v in self.resources.items()},
            "regen_per_hour": dict(self.regen_per_hour),
            "cooldown_seconds": self.cooldown_seconds,
            "last_updated": self.last_updated,
            "cooldown_until": self.cooldown_until,
            "on_cooldown": current_time < self.cooldown_until,
            "cooldown_remaining": max(0, self.cooldown_until - current_time),
            "times_raided": self.times_raided,
            "intel_level": self.intel_level,
            "last_scouted_at": self.last_scouted_at,
        }

        # Always persist full garrison & fortifications in storage;
        # For API map display, reveal garrison & fortifications only once scouted (or Tier 1 lightly visible)
        if for_storage:
            data["garrison"] = dict(self.garrison)
            data["tower_level"] = self.tower_level
            data["moat_level"] = self.moat_level
        else:
            data["scouted"] = self.intel_level > 0
            data["garrison"] = dict(self.garrison) if self.intel_level >= 2 else None
            data["tower_level"] = self.tower_level if self.intel_level >= 3 else None
            data["moat_level"] = self.moat_level if self.intel_level >= 3 else None
            if self.intel_level == 0 and self.tier > 1:
                # Hide exact resource stash on unscouted Tier 2+ targets (still show approximate tier wealth)
                data["resources_hidden"] = True
            else:
                data["resources_hidden"] = False

        return data

    @classmethod
    def from_dict(cls, data: dict) -> "NPCVillage":
        coords = data.get("coordinates", [0, 0])
        garrison = data.get("garrison")
        if not garrison:
            # Backwards compatibility for Phase 2 saves without garrison dicts
            tier = int(data.get("tier", 1))
            garrison = _default_garrison_for_tier(tier)

        return cls(
            id=data["id"],
            name=data["name"],
            owner=data.get("owner", "Bandits"),
            tier=int(data.get("tier", 1)),
            coordinates=(int(coords[0]), int(coords[1])),
            garrison={k: int(v) for k, v in garrison.items()},
            tower_level=int(data.get("tower_level", 0)),
            moat_level=int(data.get("moat_level", 0)),
            max_resources=dict(data.get("max_resources", {"food": 300, "wood": 200, "stone": 100, "gold": 50})),
            resources={k: float(v) for k, v in data.get("resources", {}).items()},
            regen_per_hour=dict(data.get("regen_per_hour", {"food": 120, "wood": 80, "stone": 40, "gold": 20})),
            cooldown_seconds=int(data.get("cooldown_seconds", 90)),
            last_updated=int(data.get("last_updated", int(time.time()))),
            cooldown_until=int(data.get("cooldown_until", 0)),
            times_raided=int(data.get("times_raided", 0)),
            intel_level=int(data.get("intel_level", 0)),
            last_scouted_at=int(data.get("last_scouted_at", 0)),
        )


def _default_garrison_for_tier(tier: int) -> Dict[str, int]:
    defaults = {
        1: {"peasant": 3},
        2: {"warrior": 5, "archer": 3},
        3: {"warrior": 8, "pikeman": 6, "archer": 6},
        4: {"pikeman": 12, "archer": 10, "knight": 6},
        5: {"pikeman": 18, "archer": 16, "knight": 14},
    }
    return dict(defaults.get(tier, defaults[1]))


def create_default_npc_villages(now: Optional[int] = None) -> List[NPCVillage]:
    """Create 12 persistent medieval NPC villages with varied tactical garrisons & defenses."""
    if now is None:
        now = int(time.time())

    # (id, name, owner, tier, coords, garrison, tower_lvl, moat_lvl, max_res, cooldown)
    templates = [
        # Tier 1: Starter raid camps (no fortifications, soft garrisons)
        ("npc-bandit-outpost", "Bandit Outpost", "Redfang Bandits", 1, (3, 2),
         {"peasant": 3}, 0, 0,
         {"food": 260, "wood": 180, "stone": 90, "gold": 45}, 60),
        ("npc-timber-hamlet", "Timber Hamlet", "Forest Outlaws", 1, (-4, 3),
         {"peasant": 3, "warrior": 2}, 0, 0,
         {"food": 220, "wood": 320, "stone": 110, "gold": 55}, 60),
        ("npc-millbrook", "Millbrook Crossing", "Rogue Militia", 1, (2, -5),
         {"warrior": 3, "archer": 2}, 0, 0,
         {"food": 380, "wood": 220, "stone": 140, "gold": 70}, 75),

        # Tier 2: Local settlements (varied counter targets!)
        ("npc-stone-crossing", "Stone Crossing", "Ironpick Clan", 2, (-7, -4),
         {"warrior": 5, "pikeman": 3}, 1, 0,
         {"food": 420, "wood": 360, "stone": 380, "gold": 110}, 90),
        ("npc-raider-camp", "Raider Encampment", "Blackaxe Raiders", 2, (8, 5),
         {"warrior": 4, "archer": 6}, 1, 0,
         {"food": 550, "wood": 450, "stone": 280, "gold": 160}, 90),
        ("npc-amber-farm", "Amber Valley Hold", "Baron Vance", 2, (-5, 9),
         {"peasant": 4, "knight": 4}, 1, 1,
         {"food": 780, "wood": 420, "stone": 320, "gold": 190}, 100),

        # Tier 3: Fortified towns
        ("npc-ironhold", "Ironhold Village", "Lord Kaelen", 3, (12, -8),
         {"warrior": 8, "pikeman": 6, "archer": 6}, 2, 1,
         {"food": 900, "wood": 800, "stone": 650, "gold": 320}, 120),
        ("npc-wolfs-keep", "Wolf's Keep", "House Fenrir", 3, (-14, 7),
         {"pikeman": 8, "knight": 6, "archer": 5}, 2, 2,
         {"food": 1150, "wood": 950, "stone": 820, "gold": 420}, 120),
        ("npc-silver-mine", "Silvervein Post", "Guild of Crowns", 3, (6, 15),
         {"warrior": 6, "archer": 14, "pikeman": 4}, 3, 2,
         {"food": 950, "wood": 850, "stone": 900, "gold": 680}, 150),

        # Tier 4: Strongholds
        ("npc-blackwater-fort", "Blackwater Fort", "Dread Marshals", 4, (-18, -14),
         {"pikeman": 14, "archer": 12, "knight": 8}, 4, 3,
         {"food": 1600, "wood": 1400, "stone": 1300, "gold": 850}, 180),
        ("npc-crimson-bastion", "Crimson Bastion", "Crimson Order", 4, (22, 11),
         {"warrior": 12, "pikeman": 12, "archer": 16, "knight": 12}, 5, 4,
         {"food": 2100, "wood": 1800, "stone": 1650, "gold": 1150}, 210),

        # Tier 5: Citadel
        ("npc-dragonspire", "Dragonspire Citadel", "Emperor Malakor", 5, (-26, 22),
         {"pikeman": 22, "archer": 20, "knight": 18}, 6, 5,
         {"food": 3200, "wood": 2800, "stone": 2600, "gold": 2000}, 300),
    ]

    villages: List[NPCVillage] = []
    for vid, name, owner, tier, coords, garrison, t_lvl, m_lvl, max_res, cd in templates:
        regen = {k: max(20, int(v * 0.4)) for k, v in max_res.items()}
        villages.append(
            NPCVillage(
                id=vid,
                name=name,
                owner=owner,
                tier=tier,
                coordinates=coords,
                garrison=garrison,
                tower_level=t_lvl,
                moat_level=m_lvl,
                max_resources=max_res,
                resources={k: float(v) for k, v in max_res.items()},
                regen_per_hour=regen,
                cooldown_seconds=cd,
                last_updated=now,
            )
        )
    return villages


@dataclass
class WorldMap:
    """Container for all persistent NPC villages."""
    villages: List[NPCVillage] = field(default_factory=create_default_npc_villages)

    def regenerate_all(self, current_time: Optional[int] = None) -> None:
        if current_time is None:
            current_time = int(time.time())
        for v in self.villages:
            v.regenerate(current_time)

    def find_target(self, identifier: str) -> Optional[NPCVillage]:
        """Find NPC village by id, name (case-insensitive), or coordinates '(x, y)' / 'x,y'."""
        cleaned = identifier.strip()
        lowered = cleaned.lower()

        for v in self.villages:
            if v.id.lower() == lowered or v.name.lower() == lowered:
                return v

        coord_str = cleaned.strip("()[] ")
        if "," in coord_str:
            parts = [p.strip() for p in coord_str.split(",")]
            if len(parts) == 2:
                try:
                    tx, ty = int(parts[0]), int(parts[1])
                    for v in self.villages:
                        if v.coordinates == (tx, ty):
                            return v
                except ValueError:
                    pass
        return None

    def to_dict(
        self,
        origin: tuple[int, int] = (0, 0),
        current_time: Optional[int] = None,
        for_storage: bool = False,
    ) -> List[dict]:
        return [
            v.to_dict(origin=origin, current_time=current_time, for_storage=for_storage)
            for v in self.villages
        ]

    @classmethod
    def from_list(cls, data: Optional[List[dict]]) -> "WorldMap":
        if not data:
            return cls(villages=create_default_npc_villages())
        return cls(villages=[NPCVillage.from_dict(item) for item in data])
