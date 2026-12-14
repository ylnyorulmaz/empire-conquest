"""
Building definitions for Empire Conquest.
Resource, military, upgrade, and defensive buildings with formula-based level scaling.
"""

from dataclasses import dataclass, field
from enum import Enum
from typing import Callable, Dict


class BuildingType(Enum):
    # Resource buildings
    FARM = "farm"
    LUMBER_MILL = "lumber_mill"
    QUARRY = "quarry"
    GOLD_MINE = "gold_mine"
    WAREHOUSE = "warehouse"

    # Military buildings
    BARRACKS = "barracks"
    ARCHERY_RANGE = "archery_range"
    STABLE = "stable"

    # Upgrade buildings
    BLACKSMITH = "blacksmith"
    ACADEMY = "academy"

    # Defensive buildings
    TOWER = "tower"
    MOAT = "moat"


@dataclass
class BuildingCost:
    """Resource costs for building construction/upgrade."""
    food: int = 0
    wood: int = 0
    stone: int = 0
    gold: int = 0

    def to_dict(self) -> dict:
        return {
            "food": self.food,
            "wood": self.wood,
            "stone": self.stone,
            "gold": self.gold,
        }

    def scaled(self, factor: float) -> "BuildingCost":
        return BuildingCost(
            food=int(self.food * factor),
            wood=int(self.wood * factor),
            stone=int(self.stone * factor),
            gold=int(self.gold * factor),
        )


@dataclass
class BuildingEffect:
    """Effects provided by a building at a given level."""
    food_production: int = 0          # Farm (per hour)
    wood_production: int = 0          # Lumber Mill (per hour)
    stone_production: int = 0         # Quarry (per hour)
    gold_production: int = 0          # Gold Mine (per hour)
    storage_capacity: int = 0         # Warehouse (additional capacity per resource)
    population_capacity: int = 0      # Farm
    training_speed_bonus: float = 1.0 # Barracks/Archery Range/Stable multiplier
    unit_attack_bonus: int = 0        # Blacksmith
    unit_defense_bonus: int = 0       # Blacksmith
    research_speed_bonus: float = 1.0 # Academy
    ranged_defense: int = 0           # Watchtower
    melee_damage_reduction: float = 0.0  # Moat (0.0 - 0.5)
    recruitment_slots: int = 0        # Military buildings max queued orders

    def to_dict(self) -> dict:
        return {
            "food_production": self.food_production,
            "wood_production": self.wood_production,
            "stone_production": self.stone_production,
            "gold_production": self.gold_production,
            "storage_capacity": self.storage_capacity,
            "population_capacity": self.population_capacity,
            "training_speed_bonus": self.training_speed_bonus,
            "unit_attack_bonus": self.unit_attack_bonus,
            "unit_defense_bonus": self.unit_defense_bonus,
            "research_speed_bonus": self.research_speed_bonus,
            "ranged_defense": self.ranged_defense,
            "melee_damage_reduction": self.melee_damage_reduction,
            "recruitment_slots": self.recruitment_slots,
        }


EffectCalculator = Callable[[int], BuildingEffect]


@dataclass
class BuildingDefinition:
    """Complete building definition with costs and formula-based effects per level."""
    name: str
    category: str
    description: str
    base_cost: BuildingCost
    cost_multiplier: float = 1.5
    base_build_time: int = 60  # seconds
    time_multiplier: float = 1.4
    max_level: int = 20
    effect_calculator: EffectCalculator = field(default=lambda lvl: BuildingEffect())
    prerequisite_buildings: Dict[str, int] = field(default_factory=dict)

    def get_cost_at_level(self, level: int) -> BuildingCost:
        """Calculate cost for upgrading to a specific level."""
        if level <= 0:
            return BuildingCost()
        mult = self.cost_multiplier ** (level - 1)
        return BuildingCost(
            food=int(round(self.base_cost.food * mult)),
            wood=int(round(self.base_cost.wood * mult)),
            stone=int(round(self.base_cost.stone * mult)),
            gold=int(round(self.base_cost.gold * mult)),
        )

    def get_build_time(self, level: int) -> int:
        """Calculate build time in seconds for upgrading to a specific level."""
        if level <= 0:
            return 0
        return int(round(self.base_build_time * (self.time_multiplier ** (level - 1))))

    def get_effects_at_level(self, level: int) -> BuildingEffect:
        """Get cumulative building effects at a specific level."""
        if level <= 0:
            return BuildingEffect()
        return self.effect_calculator(level)


def _farm_effect(level: int) -> BuildingEffect:
    return BuildingEffect(
        food_production=int(round(60 * (1.35 ** (level - 1)))),
        population_capacity=20 + (level - 1) * 15,
    )


def _lumber_mill_effect(level: int) -> BuildingEffect:
    return BuildingEffect(
        wood_production=int(round(45 * (1.35 ** (level - 1)))),
    )


def _quarry_effect(level: int) -> BuildingEffect:
    return BuildingEffect(
        stone_production=int(round(30 * (1.35 ** (level - 1)))),
    )


def _gold_mine_effect(level: int) -> BuildingEffect:
    return BuildingEffect(
        gold_production=int(round(20 * (1.35 ** (level - 1)))),
    )


def _warehouse_effect(level: int) -> BuildingEffect:
    # Base village storage is 2000; Warehouse adds scaling extra capacity
    return BuildingEffect(
        storage_capacity=int(round(1500 * (1.5 ** (level - 1)))),
    )


def _military_effect(level: int) -> BuildingEffect:
    return BuildingEffect(
        training_speed_bonus=round(1.0 + 0.15 * (level - 1), 2),
        recruitment_slots=level + 2,
    )


def _blacksmith_effect(level: int) -> BuildingEffect:
    return BuildingEffect(
        unit_attack_bonus=level,
        unit_defense_bonus=level,
    )


def _academy_effect(level: int) -> BuildingEffect:
    return BuildingEffect(
        research_speed_bonus=round(1.0 + 0.15 * (level - 1), 2),
    )


def _tower_effect(level: int) -> BuildingEffect:
    return BuildingEffect(
        ranged_defense=int(round(15 * (1.4 ** (level - 1)))),
    )


def _moat_effect(level: int) -> BuildingEffect:
    return BuildingEffect(
        melee_damage_reduction=min(0.50, round(0.05 * level, 2)),
    )


# Complete building registry
BUILDING_DEFINITIONS: Dict[BuildingType, BuildingDefinition] = {
    BuildingType.FARM: BuildingDefinition(
        name="Farm",
        category="resource",
        description="Produces food every hour and increases village population capacity.",
        base_cost=BuildingCost(food=0, wood=50, stone=20, gold=10),
        cost_multiplier=1.5,
        base_build_time=20,
        time_multiplier=1.35,
        max_level=20,
        effect_calculator=_farm_effect,
        prerequisite_buildings={},
    ),
    BuildingType.LUMBER_MILL: BuildingDefinition(
        name="Lumber Mill",
        category="resource",
        description="Harvests timber to produce wood every hour for buildings and weapons.",
        base_cost=BuildingCost(food=40, wood=30, stone=20, gold=10),
        cost_multiplier=1.5,
        base_build_time=20,
        time_multiplier=1.35,
        max_level=20,
        effect_calculator=_lumber_mill_effect,
        prerequisite_buildings={},
    ),
    BuildingType.QUARRY: BuildingDefinition(
        name="Quarry",
        category="resource",
        description="Extracts stone every hour for fortifications and advanced structures.",
        base_cost=BuildingCost(food=50, wood=60, stone=15, gold=15),
        cost_multiplier=1.5,
        base_build_time=25,
        time_multiplier=1.35,
        max_level=20,
        effect_calculator=_quarry_effect,
        prerequisite_buildings={BuildingType.LUMBER_MILL.value: 1},
    ),
    BuildingType.GOLD_MINE: BuildingDefinition(
        name="Gold Mine",
        category="resource",
        description="Mines gold ore every hour to fund elite troops and upgrades.",
        base_cost=BuildingCost(food=80, wood=80, stone=60, gold=20),
        cost_multiplier=1.55,
        base_build_time=35,
        time_multiplier=1.38,
        max_level=20,
        effect_calculator=_gold_mine_effect,
        prerequisite_buildings={BuildingType.FARM.value: 1, BuildingType.QUARRY.value: 1},
    ),
    BuildingType.WAREHOUSE: BuildingDefinition(
        name="Warehouse",
        category="resource",
        description="Expands storage capacity for food, wood, stone, and gold.",
        base_cost=BuildingCost(food=40, wood=80, stone=60, gold=20),
        cost_multiplier=1.55,
        base_build_time=25,
        time_multiplier=1.35,
        max_level=20,
        effect_calculator=_warehouse_effect,
        prerequisite_buildings={},
    ),
    BuildingType.BARRACKS: BuildingDefinition(
        name="Barracks",
        category="military",
        description="Trains peasants, warriors, and pikemen. Higher levels speed up training.",
        base_cost=BuildingCost(food=80, wood=100, stone=50, gold=20),
        cost_multiplier=1.55,
        base_build_time=45,
        time_multiplier=1.35,
        max_level=20,
        effect_calculator=_military_effect,
        prerequisite_buildings={BuildingType.FARM.value: 1},
    ),
    BuildingType.ARCHERY_RANGE: BuildingDefinition(
        name="Archery Range",
        category="military",
        description="Trains long-range archers. Higher levels speed up archer training.",
        base_cost=BuildingCost(food=120, wood=140, stone=60, gold=40),
        cost_multiplier=1.6,
        base_build_time=60,
        time_multiplier=1.38,
        max_level=20,
        effect_calculator=_military_effect,
        prerequisite_buildings={BuildingType.BARRACKS.value: 2, BuildingType.LUMBER_MILL.value: 2},
    ),
    BuildingType.STABLE: BuildingDefinition(
        name="Stable",
        category="military",
        description="Breeds warhorses and trains heavy knights.",
        base_cost=BuildingCost(food=220, wood=180, stone=100, gold=80),
        cost_multiplier=1.65,
        base_build_time=90,
        time_multiplier=1.4,
        max_level=20,
        effect_calculator=_military_effect,
        prerequisite_buildings={BuildingType.BARRACKS.value: 4, BuildingType.FARM.value: 4},
    ),
    BuildingType.BLACKSMITH: BuildingDefinition(
        name="Blacksmith",
        category="upgrade",
        description="Forges better weapons and armor, adding +1 attack and +1 defense per level to all units.",
        base_cost=BuildingCost(food=150, wood=100, stone=140, gold=60),
        cost_multiplier=1.6,
        base_build_time=75,
        time_multiplier=1.38,
        max_level=20,
        effect_calculator=_blacksmith_effect,
        prerequisite_buildings={BuildingType.BARRACKS.value: 2, BuildingType.QUARRY.value: 2},
    ),
    BuildingType.ACADEMY: BuildingDefinition(
        name="Academy",
        category="upgrade",
        description="Unlocks Logistics, Forced March, and Espionage research. Higher levels speed up all research.",
        base_cost=BuildingCost(food=120, wood=150, stone=120, gold=80),
        cost_multiplier=1.6,
        base_build_time=60,
        time_multiplier=1.38,
        max_level=15,
        effect_calculator=_academy_effect,
        prerequisite_buildings={BuildingType.FARM.value: 2, BuildingType.LUMBER_MILL.value: 2},
    ),
    BuildingType.TOWER: BuildingDefinition(
        name="Watchtower",
        category="defense",
        description="Provides ranged defense against attackers.",
        base_cost=BuildingCost(food=50, wood=100, stone=180, gold=30),
        cost_multiplier=1.5,
        base_build_time=50,
        time_multiplier=1.35,
        max_level=10,
        effect_calculator=_tower_effect,
        prerequisite_buildings={BuildingType.QUARRY.value: 2},
    ),
    BuildingType.MOAT: BuildingDefinition(
        name="Moat",
        category="defense",
        description="Reduces effectiveness of enemy melee attacks by 5% per level (up to 50%).",
        base_cost=BuildingCost(food=40, wood=60, stone=240, gold=30),
        cost_multiplier=1.55,
        base_build_time=65,
        time_multiplier=1.35,
        max_level=10,
        effect_calculator=_moat_effect,
        prerequisite_buildings={BuildingType.TOWER.value: 1, BuildingType.FARM.value: 3},
    ),
}


@dataclass
class Building:
    """Instance of a building in player's village."""
    building_type: BuildingType
    level: int = 0
    is_building: bool = False
    build_start_time: int = 0   # Unix timestamp
    build_finish_time: int = 0  # Unix timestamp

    @property
    def definition(self) -> BuildingDefinition:
        return BUILDING_DEFINITIONS[self.building_type]

    @property
    def name(self) -> str:
        return self.definition.name

    @property
    def next_level_cost(self) -> BuildingCost:
        if self.level >= self.definition.max_level:
            return BuildingCost()
        return self.definition.get_cost_at_level(self.level + 1)

    @property
    def next_level_time(self) -> int:
        if self.level >= self.definition.max_level:
            return 0
        return self.definition.get_build_time(self.level + 1)

    @property
    def current_effects(self) -> BuildingEffect:
        return self.definition.get_effects_at_level(self.level)

    @property
    def next_level_effects(self) -> BuildingEffect:
        if self.level >= self.definition.max_level:
            return self.current_effects
        return self.definition.get_effects_at_level(self.level + 1)

    @property
    def can_upgrade(self) -> bool:
        return self.level < self.definition.max_level and not self.is_building

    def to_dict(self) -> dict:
        cost = self.next_level_cost
        effects = self.current_effects
        next_effects = self.next_level_effects
        return {
            "building_type": self.building_type.value,
            "level": self.level,
            "is_building": self.is_building,
            "build_start_time": self.build_start_time,
            "build_finish_time": self.build_finish_time,
            "next_level_cost": cost.to_dict(),
            "next_level_time": self.next_level_time,
            "current_effects": effects.to_dict(),
            "next_level_effects": next_effects.to_dict(),
        }

    @classmethod
    def from_dict(cls, data: dict) -> "Building":
        return cls(
            building_type=BuildingType(data["building_type"]),
            level=data.get("level", 0),
            is_building=data.get("is_building", False),
            build_start_time=data.get("build_start_time", 0),
            build_finish_time=data.get("build_finish_time", 0),
        )


def get_building_definition(building_type: BuildingType) -> BuildingDefinition:
    return BUILDING_DEFINITIONS[building_type]


def check_prerequisites(
    player_buildings: Dict[BuildingType, Building],
    building_type: BuildingType,
) -> tuple[bool, str]:
    """Check if player meets prerequisites for building."""
    definition = BUILDING_DEFINITIONS[building_type]
    for prereq_type_str, min_level in definition.prerequisite_buildings.items():
        prereq_type = BuildingType(prereq_type_str)
        prereq_name = BUILDING_DEFINITIONS[prereq_type].name
        if prereq_type not in player_buildings:
            return False, f"Requires {prereq_name} level {min_level}"
        current_lvl = player_buildings[prereq_type].level
        if current_lvl < min_level:
            return False, f"Requires {prereq_name} level {min_level} (current: {current_lvl})"
    return True, "OK"
