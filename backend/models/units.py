"""
Unit definitions and training queue models for Empire Conquest (Phase 3).
Includes Scout unit, march speeds, tactical roles, and counter descriptions.
"""

from dataclasses import dataclass
from enum import Enum
from typing import Dict

from .buildings import BuildingCost


class UnitType(Enum):
    SCOUT = "scout"
    PEASANT = "peasant"
    WARRIOR = "warrior"
    PIKEMAN = "pikeman"
    ARCHER = "archer"
    KNIGHT = "knight"


@dataclass
class UnitStats:
    """Base stats, speed, role, and multi-resource cost for a unit type."""
    name: str
    role: str
    counter_note: str
    loot_capacity: int
    attack: int
    defense: int
    speed: float  # tiles per minute (determines march travel time)
    food_cost: int
    wood_cost: int
    stone_cost: int
    gold_cost: int
    training_time: int  # base seconds per unit
    required_building: str
    food_upkeep: int  # food consumed per hour per unit

    @property
    def cost(self) -> BuildingCost:
        return BuildingCost(
            food=self.food_cost,
            wood=self.wood_cost,
            stone=self.stone_cost,
            gold=self.gold_cost,
        )

    def total_cost(self, count: int) -> BuildingCost:
        return BuildingCost(
            food=self.food_cost * count,
            wood=self.wood_cost * count,
            stone=self.stone_cost * count,
            gold=self.gold_cost * count,
        )


UNIT_DEFINITIONS: Dict[UnitType, UnitStats] = {
    UnitType.SCOUT: UnitStats(
        name="Scout",
        role="recon",
        counter_note="Fast spy unit — reveals enemy garrisons, defenses, and loot before raiding",
        loot_capacity=2,
        attack=1,
        defense=2,
        speed=14.0,
        food_cost=35,
        wood_cost=15,
        stone_cost=0,
        gold_cost=10,
        training_time=12,
        required_building="barracks",
        food_upkeep=1,
    ),
    UnitType.PEASANT: UnitStats(
        name="Peasant",
        role="infantry",
        counter_note="High loot carrier for low-risk raids",
        loot_capacity=14,
        attack=2,
        defense=4,
        speed=4.5,
        food_cost=40,
        wood_cost=10,
        stone_cost=0,
        gold_cost=0,
        training_time=15,
        required_building="barracks",
        food_upkeep=1,
    ),
    UnitType.WARRIOR: UnitStats(
        name="Warrior",
        role="infantry",
        counter_note="Balanced frontline (+25% vs Archers in melee)",
        loot_capacity=8,
        attack=5,
        defense=6,
        speed=5.5,
        food_cost=75,
        wood_cost=30,
        stone_cost=0,
        gold_cost=10,
        training_time=30,
        required_building="barracks",
        food_upkeep=2,
    ),
    UnitType.PIKEMAN: UnitStats(
        name="Pikeman",
        role="anti_cavalry",
        counter_note="Anti-cavalry spearman (+60% vs Knights)",
        loot_capacity=6,
        attack=6,
        defense=9,
        speed=5.0,
        food_cost=80,
        wood_cost=40,
        stone_cost=20,
        gold_cost=5,
        training_time=40,
        required_building="barracks",
        food_upkeep=2,
    ),
    UnitType.ARCHER: UnitStats(
        name="Archer",
        role="ranged",
        counter_note="Fires in Opening Volley (+35% vs Infantry, ignores Moat)",
        loot_capacity=5,
        attack=9,
        defense=3,
        speed=6.0,
        food_cost=90,
        wood_cost=50,
        stone_cost=0,
        gold_cost=15,
        training_time=45,
        required_building="archery_range",
        food_upkeep=2,
    ),
    UnitType.KNIGHT: UnitStats(
        name="Knight",
        role="cavalry",
        counter_note="Fast heavy cavalry (+50% vs Archers, weak vs Pikemen)",
        loot_capacity=12,
        attack=14,
        defense=12,
        speed=9.0,
        food_cost=160,
        wood_cost=40,
        stone_cost=30,
        gold_cost=50,
        training_time=90,
        required_building="stable",
        food_upkeep=5,
    ),
}


@dataclass
class Unit:
    """Instance of a unit type in player's army."""
    unit_type: UnitType
    count: int = 0
    attack_bonus: int = 0
    defense_bonus: int = 0

    @property
    def total_attack(self) -> int:
        return UNIT_DEFINITIONS[self.unit_type].attack + self.attack_bonus

    @property
    def total_defense(self) -> int:
        return UNIT_DEFINITIONS[self.unit_type].defense + self.defense_bonus

    @property
    def total_loot_capacity(self) -> int:
        return UNIT_DEFINITIONS[self.unit_type].loot_capacity * self.count

    @property
    def food_consumption(self) -> int:
        """Food consumed per hour by all units of this type."""
        return UNIT_DEFINITIONS[self.unit_type].food_upkeep * self.count

    def to_dict(self) -> dict:
        return {
            "unit_type": self.unit_type.value,
            "count": self.count,
            "attack_bonus": self.attack_bonus,
            "defense_bonus": self.defense_bonus,
            "total_attack": self.total_attack,
            "total_defense": self.total_defense,
            "total_loot_capacity": self.total_loot_capacity,
            "food_consumption_per_hour": self.food_consumption,
            "speed": UNIT_DEFINITIONS[self.unit_type].speed,
        }

    @classmethod
    def from_dict(cls, data: dict) -> "Unit":
        return cls(
            unit_type=UnitType(data["unit_type"]),
            count=data.get("count", 0),
            attack_bonus=data.get("attack_bonus", 0),
            defense_bonus=data.get("defense_bonus", 0),
        )


@dataclass
class TrainingOrder:
    """Queued unit training order processed unit-by-unit."""
    order_id: str
    unit_type: UnitType
    building_type: str
    count: int
    completed_count: int
    time_per_unit: int
    started_at: int
    next_unit_finish_time: int
    finish_time: int

    @property
    def remaining_count(self) -> int:
        return max(0, self.count - self.completed_count)

    def to_dict(self) -> dict:
        return {
            "order_id": self.order_id,
            "unit_type": self.unit_type.value,
            "building_type": self.building_type,
            "count": self.count,
            "completed_count": self.completed_count,
            "remaining_count": self.remaining_count,
            "time_per_unit": self.time_per_unit,
            "started_at": self.started_at,
            "next_unit_finish_time": self.next_unit_finish_time,
            "finish_time": self.finish_time,
        }

    @classmethod
    def from_dict(cls, data: dict) -> "TrainingOrder":
        return cls(
            order_id=data["order_id"],
            unit_type=UnitType(data["unit_type"]),
            building_type=data["building_type"],
            count=data["count"],
            completed_count=data.get("completed_count", 0),
            time_per_unit=data["time_per_unit"],
            started_at=data["started_at"],
            next_unit_finish_time=data["next_unit_finish_time"],
            finish_time=data["finish_time"],
        )


def get_unit_cost(unit_type: UnitType) -> BuildingCost:
    """Get full resource cost for one unit."""
    return UNIT_DEFINITIONS[unit_type].cost


def get_training_time(unit_type: UnitType, speed_multiplier: float = 1.0) -> int:
    """Get training time in seconds, reduced by military building speed bonus."""
    base_time = UNIT_DEFINITIONS[unit_type].training_time
    effective_mult = max(1.0, float(speed_multiplier))
    return max(3, int(round(base_time / effective_mult)))


def get_required_building(unit_type: UnitType) -> str:
    """Get required building for training this unit."""
    return UNIT_DEFINITIONS[unit_type].required_building
