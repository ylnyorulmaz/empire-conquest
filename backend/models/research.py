"""
Research / Technology tree definitions for Empire Conquest (Phase 3).
"""

from dataclasses import dataclass, field
from enum import Enum
from typing import Dict

from .buildings import BuildingCost, BuildingType, BUILDING_DEFINITIONS


class TechType(Enum):
    WEAPONS = "weapons"
    ARMOR = "armor"
    LOGISTICS = "logistics"
    MARCHING = "marching"
    ESPIONAGE = "espionage"


@dataclass
class TechDefinition:
    """Definition of a researchable technology."""
    tech_type: TechType
    name: str
    description: str
    effect_label: str
    base_cost: BuildingCost
    cost_multiplier: float
    base_time: int  # seconds
    time_multiplier: float
    max_level: int
    prerequisite_buildings: Dict[str, int] = field(default_factory=dict)

    def get_cost_at_level(self, level: int) -> BuildingCost:
        if level <= 0:
            return BuildingCost()
        mult = self.cost_multiplier ** (level - 1)
        return BuildingCost(
            food=int(round(self.base_cost.food * mult)),
            wood=int(round(self.base_cost.wood * mult)),
            stone=int(round(self.base_cost.stone * mult)),
            gold=int(round(self.base_cost.gold * mult)),
        )

    def get_research_time(self, level: int) -> int:
        if level <= 0:
            return 0
        return int(round(self.base_time * (self.time_multiplier ** (level - 1))))


TECH_DEFINITIONS: Dict[TechType, TechDefinition] = {
    TechType.WEAPONS: TechDefinition(
        tech_type=TechType.WEAPONS,
        name="Weapon Forging",
        description="Improves blades, arrowheads, and lances across your entire army.",
        effect_label="+8% Unit Attack per level",
        base_cost=BuildingCost(food=120, wood=100, stone=80, gold=60),
        cost_multiplier=1.65,
        base_time=45,
        time_multiplier=1.45,
        max_level=10,
        prerequisite_buildings={BuildingType.BLACKSMITH.value: 1},
    ),
    TechType.ARMOR: TechDefinition(
        tech_type=TechType.ARMOR,
        name="Reinforced Armor",
        description="Hardens shields and mail, improving survivability in battle.",
        effect_label="+8% Unit Defense per level",
        base_cost=BuildingCost(food=120, wood=80, stone=120, gold=60),
        cost_multiplier=1.65,
        base_time=45,
        time_multiplier=1.45,
        max_level=10,
        prerequisite_buildings={BuildingType.BLACKSMITH.value: 1},
    ),
    TechType.LOGISTICS: TechDefinition(
        tech_type=TechType.LOGISTICS,
        name="Supply Wagons",
        description="Equips raiding parties with carts and pack animals to carry more plunder.",
        effect_label="+15% Loot Capacity per level",
        base_cost=BuildingCost(food=100, wood=140, stone=40, gold=50),
        cost_multiplier=1.6,
        base_time=40,
        time_multiplier=1.4,
        max_level=10,
        prerequisite_buildings={"academy": 1},
    ),
    TechType.MARCHING: TechDefinition(
        tech_type=TechType.MARCHING,
        name="Forced March",
        description="Trains commanders in faster road discipline to shorten march & return times.",
        effect_label="+10% March Speed per level",
        base_cost=BuildingCost(food=140, wood=80, stone=40, gold=70),
        cost_multiplier=1.6,
        base_time=40,
        time_multiplier=1.4,
        max_level=10,
        prerequisite_buildings={"academy": 1},
    ),
    TechType.ESPIONAGE: TechDefinition(
        tech_type=TechType.ESPIONAGE,
        name="Spy Network",
        description="Sharpens scouts to uncover full enemy garrisons and defenses with fewer losses.",
        effect_label="+1 Intel Depth & safer scouting per level",
        base_cost=BuildingCost(food=90, wood=90, stone=40, gold=80),
        cost_multiplier=1.65,
        base_time=35,
        time_multiplier=1.4,
        max_level=10,
        prerequisite_buildings={"academy": 1},
    ),
}


@dataclass
class ActiveResearch:
    """In-progress research job (one active at a time per village)."""
    tech_type: TechType
    target_level: int
    started_at: int
    finish_time: int

    def to_dict(self) -> dict:
        return {
            "tech_type": self.tech_type.value,
            "target_level": self.target_level,
            "started_at": self.started_at,
            "finish_time": self.finish_time,
        }

    @classmethod
    def from_dict(cls, data: dict) -> "ActiveResearch":
        return cls(
            tech_type=TechType(data["tech_type"]),
            target_level=int(data["target_level"]),
            started_at=int(data["started_at"]),
            finish_time=int(data["finish_time"]),
        )


def check_tech_prerequisites(player_buildings: dict, tech_type: TechType) -> tuple[bool, str]:
    """Check if village meets building prerequisites for a technology."""
    defn = TECH_DEFINITIONS[tech_type]
    for req_str, min_lvl in defn.prerequisite_buildings.items():
        btype = BuildingType(req_str)
        bname = BUILDING_DEFINITIONS[btype].name
        b = player_buildings.get(btype)
        if not b or b.level < min_lvl:
            cur = b.level if b else 0
            return False, f"Requires {bname} level {min_lvl} (current: {cur})"
    return True, "OK"
