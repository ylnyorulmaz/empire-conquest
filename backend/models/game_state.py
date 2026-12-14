"""
Game state management for Empire Conquest (Phase 3).
Handles player village, float resources, storage caps, real-time buildings,
unit training queues, technology research, army marches (attack & scout),
multi-round tactical combat, espionage, and persistent NPC world map.
"""

from dataclasses import dataclass, field
import json
import math
import os
from pathlib import Path
import time
from typing import Dict, List, Optional
import uuid

from .buildings import (
    BUILDING_DEFINITIONS,
    Building,
    BuildingType,
    check_prerequisites,
)
from .combat import resolve_battle
from .research import (
    TECH_DEFINITIONS,
    ActiveResearch,
    TechType,
    check_tech_prerequisites,
)
from .units import (
    UNIT_DEFINITIONS,
    TrainingOrder,
    Unit,
    UnitType,
    get_training_time,
)
from .world_map import NPCVillage, WorldMap


BASE_STORAGE_CAPACITY = 2000
BASE_POPULATION_CAPACITY = 10
CANCEL_REFUND_RATE = 0.80
MAX_BATTLE_REPORTS = 25
MAX_SCOUT_REPORTS = 25
MIN_MARCH_SECONDS = 5


@dataclass
class Resources:
    """Player resources stored as floats to prevent fractional truncation on frequent ticks."""
    food: float = 600.0
    wood: float = 400.0
    stone: float = 250.0
    gold: float = 150.0

    def can_afford(self, cost) -> bool:
        eps = 1e-9
        return (
            self.food + eps >= cost.food
            and self.wood + eps >= cost.wood
            and self.stone + eps >= cost.stone
            and self.gold + eps >= cost.gold
        )

    def deduct(self, cost) -> None:
        self.food = max(0.0, self.food - cost.food)
        self.wood = max(0.0, self.wood - cost.wood)
        self.stone = max(0.0, self.stone - cost.stone)
        self.gold = max(0.0, self.gold - cost.gold)

    def add_capped(
        self,
        food: float = 0.0,
        wood: float = 0.0,
        stone: float = 0.0,
        gold: float = 0.0,
        cap: Optional[int] = None,
    ) -> Dict[str, float]:
        """Add resources respecting storage cap without erasing existing overflow."""
        added = {}
        for attr, delta in (("food", food), ("wood", wood), ("stone", stone), ("gold", gold)):
            current = getattr(self, attr)
            if delta > 0:
                if cap is not None:
                    new_val = current if current >= cap else min(float(cap), current + delta)
                else:
                    new_val = current + delta
                added[attr] = new_val - current
                setattr(self, attr, new_val)
            elif delta < 0:
                new_val = max(0.0, current + delta)
                added[attr] = new_val - current
                setattr(self, attr, new_val)
            else:
                added[attr] = 0.0
        return added

    def to_dict(self) -> dict:
        return {
            "food": round(self.food, 4),
            "wood": round(self.wood, 4),
            "stone": round(self.stone, 4),
            "gold": round(self.gold, 4),
        }

    @classmethod
    def from_dict(cls, data: dict) -> "Resources":
        return cls(
            food=float(data.get("food", 600.0)),
            wood=float(data.get("wood", 400.0)),
            stone=float(data.get("stone", 250.0)),
            gold=float(data.get("gold", 150.0)),
        )


@dataclass
class BattleReport:
    """Stored record of a completed multi-round tactical battle."""
    report_id: str
    timestamp: int
    target_id: str
    target_name: str
    target_tier: int
    result: str  # "victory" or "defeat"
    attacker_power: int
    defender_power: int
    sent_units: Dict[str, int]
    casualties: int
    casualties_by_unit: Dict[str, int]
    loot: Dict[str, int]
    defender_initial: Dict[str, int] = field(default_factory=dict)
    defender_casualties: Dict[str, int] = field(default_factory=dict)
    tower_damage: int = 0
    moat_reduction: float = 0.0
    rounds: List[dict] = field(default_factory=list)

    def to_dict(self) -> dict:
        return {
            "report_id": self.report_id,
            "timestamp": self.timestamp,
            "target_id": self.target_id,
            "target_name": self.target_name,
            "target_tier": self.target_tier,
            "result": self.result,
            "attacker_power": self.attacker_power,
            "defender_power": self.defender_power,
            "sent_units": dict(self.sent_units),
            "casualties": self.casualties,
            "casualties_by_unit": dict(self.casualties_by_unit),
            "loot": dict(self.loot),
            "defender_initial": dict(self.defender_initial),
            "defender_casualties": dict(self.defender_casualties),
            "tower_damage": self.tower_damage,
            "moat_reduction": self.moat_reduction,
            "rounds": list(self.rounds),
        }

    @classmethod
    def from_dict(cls, data: dict) -> "BattleReport":
        return cls(
            report_id=data["report_id"],
            timestamp=int(data["timestamp"]),
            target_id=data.get("target_id", ""),
            target_name=data["target_name"],
            target_tier=int(data.get("target_tier", 1)),
            result=data["result"],
            attacker_power=int(data["attacker_power"]),
            defender_power=int(data["defender_power"]),
            sent_units=dict(data.get("sent_units", {})),
            casualties=int(data.get("casualties", 0)),
            casualties_by_unit=dict(data.get("casualties_by_unit", {})),
            loot=dict(data.get("loot", {})),
            defender_initial=dict(data.get("defender_initial", {})),
            defender_casualties=dict(data.get("defender_casualties", {})),
            tower_damage=int(data.get("tower_damage", 0)),
            moat_reduction=float(data.get("moat_reduction", 0.0)),
            rounds=list(data.get("rounds", [])),
        )


@dataclass
class ScoutReport:
    """Stored record of an espionage/scout mission."""
    report_id: str
    timestamp: int
    target_id: str
    target_name: str
    target_tier: int
    scouts_sent: int
    scouts_lost: int
    intel_level: int  # 0=failed, 1=resources, 2=+garrison, 3=+fortifications
    resources: Optional[Dict[str, int]] = None
    garrison: Optional[Dict[str, int]] = None
    tower_level: Optional[int] = None
    moat_level: Optional[int] = None
    estimated_defense: Optional[int] = None

    def to_dict(self) -> dict:
        return {
            "report_id": self.report_id,
            "timestamp": self.timestamp,
            "target_id": self.target_id,
            "target_name": self.target_name,
            "target_tier": self.target_tier,
            "scouts_sent": self.scouts_sent,
            "scouts_lost": self.scouts_lost,
            "intel_level": self.intel_level,
            "resources": dict(self.resources) if self.resources is not None else None,
            "garrison": dict(self.garrison) if self.garrison is not None else None,
            "tower_level": self.tower_level,
            "moat_level": self.moat_level,
            "estimated_defense": self.estimated_defense,
        }

    @classmethod
    def from_dict(cls, data: dict) -> "ScoutReport":
        return cls(
            report_id=data["report_id"],
            timestamp=int(data["timestamp"]),
            target_id=data.get("target_id", ""),
            target_name=data["target_name"],
            target_tier=int(data.get("target_tier", 1)),
            scouts_sent=int(data.get("scouts_sent", 1)),
            scouts_lost=int(data.get("scouts_lost", 0)),
            intel_level=int(data.get("intel_level", 0)),
            resources=dict(data["resources"]) if data.get("resources") is not None else None,
            garrison=dict(data["garrison"]) if data.get("garrison") is not None else None,
            tower_level=data.get("tower_level"),
            moat_level=data.get("moat_level"),
            estimated_defense=data.get("estimated_defense"),
        )


@dataclass
class ArmyMarch:
    """An active outbound or returning army/scout march."""
    march_id: str
    mission: str  # "attack" or "scout"
    status: str   # "outbound" or "returning"
    target_id: str
    target_name: str
    target_tier: int
    target_coordinates: tuple[int, int]
    units: Dict[str, int]
    departed_at: int
    arrives_at: int
    returns_at: int
    travel_seconds: int
    loot: Dict[str, int] = field(default_factory=lambda: {"food": 0, "wood": 0, "stone": 0, "gold": 0})
    report_id: Optional[str] = None

    def to_dict(self) -> dict:
        return {
            "march_id": self.march_id,
            "mission": self.mission,
            "status": self.status,
            "target_id": self.target_id,
            "target_name": self.target_name,
            "target_tier": self.target_tier,
            "target_coordinates": list(self.target_coordinates),
            "units": dict(self.units),
            "departed_at": self.departed_at,
            "arrives_at": self.arrives_at,
            "returns_at": self.returns_at,
            "travel_seconds": self.travel_seconds,
            "loot": dict(self.loot),
            "report_id": self.report_id,
        }

    @classmethod
    def from_dict(cls, data: dict) -> "ArmyMarch":
        coords = data.get("target_coordinates", [0, 0])
        return cls(
            march_id=data["march_id"],
            mission=data.get("mission", "attack"),
            status=data.get("status", "outbound"),
            target_id=data["target_id"],
            target_name=data["target_name"],
            target_tier=int(data.get("target_tier", 1)),
            target_coordinates=(int(coords[0]), int(coords[1])),
            units={k: int(v) for k, v in data.get("units", {}).items()},
            departed_at=int(data["departed_at"]),
            arrives_at=int(data["arrives_at"]),
            returns_at=int(data["returns_at"]),
            travel_seconds=int(data.get("travel_seconds", MIN_MARCH_SECONDS)),
            loot={k: int(v) for k, v in data.get("loot", {"food": 0, "wood": 0, "stone": 0, "gold": 0}).items()},
            report_id=data.get("report_id"),
        )


@dataclass
class Village:
    """Player's village state."""
    name: str = "My Village"
    coordinates: tuple[int, int] = (0, 0)

    # Resources
    resources: Resources = field(default_factory=Resources)
    last_resource_update: int = field(default_factory=lambda: int(time.time()))

    # Buildings, Army & Queues
    buildings: Dict[BuildingType, Building] = field(default_factory=dict)
    army: Dict[UnitType, Unit] = field(default_factory=dict)
    training_queue: List[TrainingOrder] = field(default_factory=list)
    marches: List[ArmyMarch] = field(default_factory=list)

    # Research / Tech Tree
    research: Dict[TechType, int] = field(default_factory=dict)
    active_research: Optional[ActiveResearch] = None

    # Persistent World & History
    world_map: WorldMap = field(default_factory=WorldMap)
    battle_reports: List[BattleReport] = field(default_factory=list)
    scout_reports: List[ScoutReport] = field(default_factory=list)

    # Backwards-compatible mirrors of research[WEAPONS] / research[ARMOR]
    attack_level: int = 0
    defense_level: int = 0

    def __post_init__(self):
        for btype in BuildingType:
            if btype not in self.buildings:
                self.buildings[btype] = Building(building_type=btype)

        for utype in UnitType:
            if utype not in self.army:
                self.army[utype] = Unit(unit_type=utype)

        for ttype in TechType:
            if ttype not in self.research:
                self.research[ttype] = 0

        self.attack_level = self.research[TechType.WEAPONS]
        self.defense_level = self.research[TechType.ARMOR]

    # --- Tech Multipliers ---
    @property
    def attack_multiplier(self) -> float:
        return round(1.0 + 0.08 * self.research.get(TechType.WEAPONS, 0), 4)

    @property
    def defense_multiplier(self) -> float:
        return round(1.0 + 0.08 * self.research.get(TechType.ARMOR, 0), 4)

    @property
    def loot_multiplier(self) -> float:
        return round(1.0 + 0.15 * self.research.get(TechType.LOGISTICS, 0), 4)

    @property
    def march_speed_multiplier(self) -> float:
        return round(1.0 + 0.10 * self.research.get(TechType.MARCHING, 0), 4)

    @property
    def espionage_level(self) -> int:
        return self.research.get(TechType.ESPIONAGE, 0)

    # --- Core Derived Stats ---
    @property
    def population(self) -> int:
        """Total population: standing army + queued units + units out on marches."""
        army_pop = sum(u.count for u in self.army.values())
        queued_pop = sum(o.remaining_count for o in self.training_queue)
        marching_pop = sum(sum(m.units.values()) for m in self.marches)
        return army_pop + queued_pop + marching_pop

    @property
    def max_population(self) -> int:
        farm = self.buildings.get(BuildingType.FARM)
        if farm and farm.level > 0:
            return farm.current_effects.population_capacity
        return BASE_POPULATION_CAPACITY

    @property
    def storage_capacity(self) -> int:
        warehouse = self.buildings.get(BuildingType.WAREHOUSE)
        bonus = warehouse.current_effects.storage_capacity if warehouse and warehouse.level > 0 else 0
        return BASE_STORAGE_CAPACITY + bonus

    def get_production_rates(self) -> Dict[str, float]:
        """Calculate gross and net hourly resource production rates."""
        farm = self.buildings.get(BuildingType.FARM)
        lumber = self.buildings.get(BuildingType.LUMBER_MILL)
        quarry = self.buildings.get(BuildingType.QUARRY)
        gold_mine = self.buildings.get(BuildingType.GOLD_MINE)

        gross_food = farm.current_effects.food_production if farm and farm.level > 0 else 0
        wood_rate = lumber.current_effects.wood_production if lumber and lumber.level > 0 else 0
        stone_rate = quarry.current_effects.stone_production if quarry and quarry.level > 0 else 0
        gold_rate = gold_mine.current_effects.gold_production if gold_mine and gold_mine.level > 0 else 0

        # Upkeep includes standing and marching troops
        food_upkeep = sum(u.food_consumption for u in self.army.values())
        for m in self.marches:
            for ut_str, cnt in m.units.items():
                try:
                    food_upkeep += UNIT_DEFINITIONS[UnitType(ut_str)].food_upkeep * cnt
                except ValueError:
                    pass

        return {
            "food_gross": float(gross_food),
            "food_upkeep": float(food_upkeep),
            "food": float(gross_food - food_upkeep),
            "wood": float(wood_rate),
            "stone": float(stone_rate),
            "gold": float(gold_rate),
        }

    def update_resources(self, current_time: Optional[int] = None) -> bool:
        if current_time is None:
            current_time = int(time.time())

        elapsed = current_time - self.last_resource_update
        if elapsed <= 0:
            return False

        hours = elapsed / 3600.0
        rates = self.get_production_rates()
        cap = self.storage_capacity

        self.resources.add_capped(
            food=rates["food"] * hours,
            wood=rates["wood"] * hours,
            stone=rates["stone"] * hours,
            gold=rates["gold"] * hours,
            cap=cap,
        )
        self.last_resource_update = current_time
        self.world_map.regenerate_all(current_time)
        return True

    def get_total_attack_power(self) -> int:
        raw = sum(unit.total_attack * unit.count for unit in self.army.values())
        return int(round(raw * self.attack_multiplier))

    def get_total_defense_power(self) -> int:
        army_defense = sum(u.total_defense * u.count for u in self.army.values()) * self.defense_multiplier
        tower = self.buildings.get(BuildingType.TOWER)
        moat = self.buildings.get(BuildingType.MOAT)

        tower_defense = tower.current_effects.ranged_defense if tower and tower.level > 0 else 0
        base_defense = army_defense + tower_defense

        if moat and moat.level > 0:
            reduction = moat.current_effects.melee_damage_reduction
            if 0 < reduction < 1:
                return int(round(base_defense / (1.0 - reduction)))
        return int(round(base_defense))

    def get_total_loot_capacity(self) -> int:
        raw = sum(u.total_loot_capacity for u in self.army.values())
        return int(round(raw * self.loot_multiplier))

    # --- Research ---
    def get_research_time(self, tech_type: TechType, target_level: int) -> int:
        base_time = TECH_DEFINITIONS[tech_type].get_research_time(target_level)
        academy = self.buildings.get(BuildingType.ACADEMY)
        speed = academy.current_effects.research_speed_bonus if academy and academy.level > 0 else 1.0
        return max(5, int(round(base_time / max(1.0, speed))))

    def can_research(self, tech_type: TechType) -> tuple[bool, str]:
        if self.active_research is not None:
            cur_name = TECH_DEFINITIONS[self.active_research.tech_type].name
            return False, f"Already researching {cur_name} Lv.{self.active_research.target_level}"

        defn = TECH_DEFINITIONS[tech_type]
        current_lvl = self.research.get(tech_type, 0)
        if current_lvl >= defn.max_level:
            return False, f"{defn.name} is already at maximum level"

        ok, msg = check_tech_prerequisites(self.buildings, tech_type)
        if not ok:
            return False, msg

        cost = defn.get_cost_at_level(current_lvl + 1)
        if not self.resources.can_afford(cost):
            return (
                False,
                f"Not enough resources (food: {cost.food}, wood: {cost.wood}, stone: {cost.stone}, gold: {cost.gold})",
            )
        return True, "OK"

    def start_research(self, tech_type: TechType, current_time: Optional[int] = None) -> tuple[bool, str]:
        if current_time is None:
            current_time = int(time.time())
        self.process_all(current_time)

        can, msg = self.can_research(tech_type)
        if not can:
            return False, msg

        defn = TECH_DEFINITIONS[tech_type]
        target_lvl = self.research.get(tech_type, 0) + 1
        cost = defn.get_cost_at_level(target_lvl)
        duration = self.get_research_time(tech_type, target_lvl)

        self.resources.deduct(cost)
        self.active_research = ActiveResearch(
            tech_type=tech_type,
            target_level=target_lvl,
            started_at=current_time,
            finish_time=current_time + duration,
        )
        return True, f"Researching {defn.name} Lv.{target_lvl} ({duration}s)"

    def cancel_research(self, current_time: Optional[int] = None) -> tuple[bool, str]:
        if current_time is None:
            current_time = int(time.time())
        self.process_research(current_time)

        if self.active_research is None:
            return False, "No active research to cancel"

        job = self.active_research
        self.active_research = None
        defn = TECH_DEFINITIONS[job.tech_type]
        refund = defn.get_cost_at_level(job.target_level).scaled(CANCEL_REFUND_RATE)
        self.resources.add_capped(
            food=refund.food,
            wood=refund.wood,
            stone=refund.stone,
            gold=refund.gold,
            cap=self.storage_capacity,
        )
        return True, f"Cancelled {defn.name} Lv.{job.target_level} (80% refunded)"

    def process_research(self, current_time: Optional[int] = None) -> bool:
        if current_time is None:
            current_time = int(time.time())
        if self.active_research and current_time >= self.active_research.finish_time:
            ttype = self.active_research.tech_type
            self.research[ttype] = self.active_research.target_level
            self.active_research = None
            self.attack_level = self.research[TechType.WEAPONS]
            self.defense_level = self.research[TechType.ARMOR]
            return True
        return False

    # --- Unit Training ---
    def can_train_unit(self, unit_type: UnitType, count: int = 1) -> tuple[bool, str]:
        if count <= 0:
            return False, "Count must be positive"

        unit_def = UNIT_DEFINITIONS[unit_type]
        required_building_type = BuildingType(unit_def.required_building)
        building = self.buildings.get(required_building_type)
        if not building or building.level == 0:
            return False, f"Requires {BUILDING_DEFINITIONS[required_building_type].name} level 1+"

        active_for_building = sum(
            1 for o in self.training_queue if o.building_type == required_building_type.value
        )
        max_slots = building.current_effects.recruitment_slots
        if active_for_building >= max_slots:
            return False, f"{building.name} training queue is full ({max_slots} max orders)"

        if self.population + count > self.max_population:
            available = max(0, self.max_population - self.population)
            return False, f"Not enough population space (need {count}, available {available})"

        total_cost = unit_def.total_cost(count)
        if not self.resources.can_afford(total_cost):
            missing = []
            if self.resources.food + 1e-9 < total_cost.food:
                missing.append(f"{total_cost.food} food")
            if self.resources.wood + 1e-9 < total_cost.wood:
                missing.append(f"{total_cost.wood} wood")
            if self.resources.stone + 1e-9 < total_cost.stone:
                missing.append(f"{total_cost.stone} stone")
            if self.resources.gold + 1e-9 < total_cost.gold:
                missing.append(f"{total_cost.gold} gold")
            return False, f"Not enough resources (need {', '.join(missing)})"

        return True, "OK"

    def train_unit(self, unit_type: UnitType, count: int = 1, current_time: Optional[int] = None) -> tuple[bool, str]:
        if current_time is None:
            current_time = int(time.time())
        self.process_all(current_time)

        can, msg = self.can_train_unit(unit_type, count)
        if not can:
            return False, msg

        unit_def = UNIT_DEFINITIONS[unit_type]
        required_building_type = BuildingType(unit_def.required_building)
        building = self.buildings[required_building_type]

        self.resources.deduct(unit_def.total_cost(count))
        time_per_unit = get_training_time(unit_type, building.current_effects.training_speed_bonus)

        same_building_orders = [
            o for o in self.training_queue if o.building_type == required_building_type.value
        ]
        started_at = same_building_orders[-1].finish_time if same_building_orders else current_time
        order = TrainingOrder(
            order_id=uuid.uuid4().hex[:8],
            unit_type=unit_type,
            building_type=required_building_type.value,
            count=count,
            completed_count=0,
            time_per_unit=time_per_unit,
            started_at=started_at,
            next_unit_finish_time=started_at + time_per_unit,
            finish_time=started_at + time_per_unit * count,
        )
        self.training_queue.append(order)
        self.apply_blacksmith_bonuses()
        return True, f"Queued {count} {unit_def.name}(s) ({time_per_unit * count}s total)"

    def cancel_training(self, order_id: str, current_time: Optional[int] = None) -> tuple[bool, str]:
        if current_time is None:
            current_time = int(time.time())
        self.process_training_queue(current_time)

        target_idx = next((i for i, o in enumerate(self.training_queue) if o.order_id == order_id), None)
        if target_idx is None:
            return False, "Training order not found or already completed"

        order = self.training_queue.pop(target_idx)
        remaining = order.remaining_count
        if remaining > 0:
            unit_def = UNIT_DEFINITIONS[order.unit_type]
            refund_cost = unit_def.total_cost(remaining).scaled(CANCEL_REFUND_RATE)
            self.resources.add_capped(
                food=refund_cost.food,
                wood=refund_cost.wood,
                stone=refund_cost.stone,
                gold=refund_cost.gold,
                cap=self.storage_capacity,
            )

        self._repack_building_queue(order.building_type, current_time)
        return True, f"Cancelled {remaining} {UNIT_DEFINITIONS[order.unit_type].name}(s) (80% refunded)"

    def _repack_building_queue(self, building_type: str, current_time: int) -> None:
        cursor = current_time
        for order in self.training_queue:
            if order.building_type != building_type:
                continue
            rem = order.remaining_count
            if order.started_at < current_time and order.next_unit_finish_time > current_time:
                cursor = order.finish_time
            else:
                order.started_at = cursor
                order.next_unit_finish_time = cursor + order.time_per_unit
                order.finish_time = cursor + order.time_per_unit * rem
                cursor = order.finish_time

    def process_training_queue(self, current_time: Optional[int] = None) -> int:
        if current_time is None:
            current_time = int(time.time())

        total_completed = 0
        remaining_orders: List[TrainingOrder] = []

        for order in self.training_queue:
            if current_time >= order.next_unit_finish_time and order.remaining_count > 0:
                units_done = 1 + (current_time - order.next_unit_finish_time) // order.time_per_unit
                units_done = min(units_done, order.remaining_count)

                order.completed_count += units_done
                self.army[order.unit_type].count += units_done
                total_completed += units_done
                order.next_unit_finish_time += units_done * order.time_per_unit

            if order.remaining_count > 0:
                remaining_orders.append(order)

        self.training_queue = remaining_orders
        if total_completed > 0:
            self.apply_blacksmith_bonuses()
        return total_completed

    # --- Buildings ---
    def can_build(self, building_type: BuildingType) -> tuple[bool, str]:
        building = self.buildings.get(building_type) or Building(building_type=building_type)

        if building.is_building:
            return False, f"{building.name} is already under construction"
        if building.level >= building.definition.max_level:
            return False, f"{building.name} is already at maximum level"

        can, msg = check_prerequisites(self.buildings, building_type)
        if not can:
            return False, msg

        cost = building.next_level_cost
        if not self.resources.can_afford(cost):
            return (
                False,
                f"Not enough resources (food: {cost.food}, wood: {cost.wood}, stone: {cost.stone}, gold: {cost.gold})",
            )
        return True, "OK"

    def start_building(self, building_type: BuildingType, current_time: Optional[int] = None) -> tuple[bool, str]:
        if current_time is None:
            current_time = int(time.time())
        self.process_all(current_time)

        can, msg = self.can_build(building_type)
        if not can:
            return False, msg

        building = self.buildings[building_type]
        self.resources.deduct(building.next_level_cost)
        building.is_building = True
        building.build_start_time = current_time
        building.build_finish_time = current_time + building.next_level_time
        return True, f"Building {building.name} to level {building.level + 1}"

    def cancel_building(self, building_type: BuildingType, current_time: Optional[int] = None) -> tuple[bool, str]:
        if current_time is None:
            current_time = int(time.time())
        self.process_all_buildings(current_time)

        building = self.buildings.get(building_type)
        if not building or not building.is_building:
            return False, "Building is not currently under construction"

        refund = building.next_level_cost.scaled(CANCEL_REFUND_RATE)
        building.is_building = False
        building.build_start_time = 0
        building.build_finish_time = 0
        self.resources.add_capped(
            food=refund.food,
            wood=refund.wood,
            stone=refund.stone,
            gold=refund.gold,
            cap=self.storage_capacity,
        )
        return True, f"Cancelled {building.name} construction (80% refunded)"

    def complete_building(self, building_type: BuildingType, current_time: Optional[int] = None) -> bool:
        if current_time is None:
            current_time = int(time.time())

        building = self.buildings.get(building_type)
        if not building or not building.is_building:
            return False

        if current_time >= building.build_finish_time:
            building.level += 1
            building.is_building = False
            building.build_start_time = 0
            building.build_finish_time = 0
            if building_type == BuildingType.BLACKSMITH:
                self.apply_blacksmith_bonuses()
            return True
        return False

    def process_all_buildings(self, current_time: Optional[int] = None) -> bool:
        if current_time is None:
            current_time = int(time.time())
        changed = False
        for btype in BuildingType:
            if self.complete_building(btype, current_time):
                changed = True
        return changed

    def apply_blacksmith_bonuses(self) -> None:
        blacksmith = self.buildings.get(BuildingType.BLACKSMITH)
        atk_bonus = blacksmith.current_effects.unit_attack_bonus if blacksmith and blacksmith.level > 0 else 0
        def_bonus = blacksmith.current_effects.unit_defense_bonus if blacksmith and blacksmith.level > 0 else 0
        for unit in self.army.values():
            unit.attack_bonus = atk_bonus
            unit.defense_bonus = def_bonus

    # --- Marches, Combat & Espionage ---
    def calculate_travel_time(self, force: Dict[UnitType, int], target_coords: tuple[int, int]) -> int:
        """Compute one-way travel time in seconds from slowest dispatched unit & Forced March tech."""
        if not force:
            return MIN_MARCH_SECONDS
        slowest_speed = min(UNIT_DEFINITIONS[ut].speed for ut in force.keys())
        distance = math.hypot(target_coords[0] - self.coordinates[0], target_coords[1] - self.coordinates[1])
        seconds = (distance / max(0.5, slowest_speed)) * 60.0 / self.march_speed_multiplier
        return max(MIN_MARCH_SECONDS, int(round(seconds)))

    def dispatch_attack(
        self,
        target_identifier: str,
        sent_units: Optional[Dict[str, int]] = None,
        current_time: Optional[int] = None,
    ) -> tuple[bool, str, Optional[ArmyMarch]]:
        """Dispatch an attack march to a persistent NPC village (with travel + return timers)."""
        if current_time is None:
            current_time = int(time.time())
        self.process_all(current_time)

        target = self.world_map.find_target(target_identifier)
        if not target:
            return False, f"Target village '{target_identifier}' not found on the world map", None

        if current_time < target.cooldown_until:
            wait_sec = target.cooldown_until - current_time
            return False, f"{target.name} is recovering from a recent raid ({wait_sec}s remaining)", None

        force: Dict[UnitType, int] = {}
        if sent_units:
            for utype_str, qty in sent_units.items():
                if qty <= 0:
                    continue
                try:
                    utype = UnitType(utype_str)
                except ValueError:
                    return False, f"Invalid unit type: {utype_str}", None
                available = self.army[utype].count
                if qty > available:
                    return False, f"Not enough {UNIT_DEFINITIONS[utype].name}s (requested {qty}, available {available})", None
                force[utype] = qty
        else:
            # Default to all standing combat units (excluding scouts unless only scouts exist)
            for utype, unit in self.army.items():
                if utype != UnitType.SCOUT and unit.count > 0:
                    force[utype] = unit.count
            if not force and self.army[UnitType.SCOUT].count > 0:
                force[UnitType.SCOUT] = self.army[UnitType.SCOUT].count

        if sum(force.values()) <= 0:
            return False, "You need at least 1 trained unit to launch an attack", None

        # Deduct dispatched units from standing army
        for utype, qty in force.items():
            self.army[utype].count -= qty

        travel_sec = self.calculate_travel_time(force, target.coordinates)
        march = ArmyMarch(
            march_id=uuid.uuid4().hex[:8],
            mission="attack",
            status="outbound",
            target_id=target.id,
            target_name=target.name,
            target_tier=target.tier,
            target_coordinates=target.coordinates,
            units={ut.value: qty for ut, qty in force.items()},
            departed_at=current_time,
            arrives_at=current_time + travel_sec,
            returns_at=current_time + travel_sec * 2,
            travel_seconds=travel_sec,
        )
        self.marches.append(march)
        return True, f"Army marching on {target.name} (arrives in {travel_sec}s)", march

    def dispatch_scout(
        self,
        target_identifier: str,
        scout_count: int = 1,
        current_time: Optional[int] = None,
    ) -> tuple[bool, str, Optional[ArmyMarch]]:
        """Dispatch Scouts to gather espionage intel on an NPC village."""
        if current_time is None:
            current_time = int(time.time())
        self.process_all(current_time)

        if scout_count <= 0:
            return False, "Must send at least 1 Scout", None

        target = self.world_map.find_target(target_identifier)
        if not target:
            return False, f"Target village '{target_identifier}' not found on the world map", None

        available = self.army[UnitType.SCOUT].count
        if available < scout_count:
            return False, f"Not enough Scouts (need {scout_count}, available {available})", None

        self.army[UnitType.SCOUT].count -= scout_count
        force = {UnitType.SCOUT: scout_count}
        travel_sec = self.calculate_travel_time(force, target.coordinates)

        march = ArmyMarch(
            march_id=uuid.uuid4().hex[:8],
            mission="scout",
            status="outbound",
            target_id=target.id,
            target_name=target.name,
            target_tier=target.tier,
            target_coordinates=target.coordinates,
            units={UnitType.SCOUT.value: scout_count},
            departed_at=current_time,
            arrives_at=current_time + travel_sec,
            returns_at=current_time + travel_sec * 2,
            travel_seconds=travel_sec,
        )
        self.marches.append(march)
        return True, f"Dispatched {scout_count} Scout(s) to {target.name} (arrives in {travel_sec}s)", march

    def recall_march(self, march_id: str, current_time: Optional[int] = None) -> tuple[bool, str]:
        """Recall an outbound march back to the village."""
        if current_time is None:
            current_time = int(time.time())
        self.process_marches(current_time)

        march = next((m for m in self.marches if m.march_id == march_id), None)
        if not march:
            return False, "March not found or already completed"
        if march.status != "outbound":
            return False, "March is already returning home"

        elapsed = max(3, current_time - march.departed_at)
        march.status = "returning"
        march.departed_at = current_time
        march.arrives_at = current_time
        march.returns_at = current_time + elapsed
        return True, f"Recalled march from {march.target_name} (returning in {elapsed}s)"

    def _resolve_attack_march(self, march: ArmyMarch, arrive_time: int) -> BattleReport:
        """Resolve an arriving attack march using the multi-round tactical combat engine."""
        target = self.world_map.find_target(march.target_id)
        if target is None:
            # Fallback if target vanished
            report = BattleReport(
                report_id=uuid.uuid4().hex[:8],
                timestamp=arrive_time,
                target_id=march.target_id,
                target_name=march.target_name,
                target_tier=march.target_tier,
                result="defeat",
                attacker_power=0,
                defender_power=0,
                sent_units=dict(march.units),
                casualties=0,
                casualties_by_unit={},
                loot={"food": 0, "wood": 0, "stone": 0, "gold": 0},
            )
            return report

        target.regenerate(arrive_time)

        blacksmith = self.buildings.get(BuildingType.BLACKSMITH)
        bs_atk = blacksmith.current_effects.unit_attack_bonus if blacksmith and blacksmith.level > 0 else 0
        bs_def = blacksmith.current_effects.unit_defense_bonus if blacksmith and blacksmith.level > 0 else 0

        atk_force = {UnitType(k): v for k, v in march.units.items() if v > 0}
        dfn_force = target.garrison_as_enum()

        combat = resolve_battle(
            attacker_force=atk_force,
            defender_force=dfn_force,
            attacker_atk_bonus=bs_atk,
            attacker_def_bonus=bs_def,
            attacker_atk_mult=self.attack_multiplier,
            attacker_def_mult=self.defense_multiplier,
            defender_tower_defense=target.tower_defense,
            defender_moat_reduction=target.moat_reduction,
        )

        # Loot calculation on victory (carried back by surviving troops!)
        loot = {"food": 0, "wood": 0, "stone": 0, "gold": 0}
        if combat.result == "victory" and combat.attacker_surviving:
            raw_loot_cap = sum(
                UNIT_DEFINITIONS[UnitType(ut_str)].loot_capacity * qty
                for ut_str, qty in combat.attacker_surviving.items()
            )
            surviving_loot_cap = int(round(raw_loot_cap * self.loot_multiplier))

            avail_res = {k: int(math.floor(target.resources.get(k, 0.0))) for k in loot}
            total_avail = sum(avail_res.values())
            take_total = min(surviving_loot_cap, total_avail)

            if total_avail > 0 and take_total > 0:
                remaining_cap = take_total
                for k in ("food", "wood", "stone", "gold"):
                    share = min(avail_res[k], int(avail_res[k] * (take_total / total_avail)))
                    loot[k] = share
                    remaining_cap -= share
                for k in ("gold", "stone", "wood", "food"):
                    if remaining_cap <= 0:
                        break
                    room = avail_res[k] - loot[k]
                    if room > 0:
                        extra = min(room, remaining_cap)
                        loot[k] += extra
                        remaining_cap -= extra

                for k, amt in loot.items():
                    target.resources[k] = max(0.0, target.resources.get(k, 0.0) - amt)

            target.times_raided += 1

        # Battle reveals full enemy intel on target!
        target.intel_level = max(target.intel_level, 3)
        target.last_scouted_at = arrive_time
        target.last_updated = arrive_time
        target.cooldown_until = arrive_time + target.cooldown_seconds

        march.units = dict(combat.attacker_surviving)
        march.loot = dict(loot)

        report = BattleReport(
            report_id=uuid.uuid4().hex[:8],
            timestamp=arrive_time,
            target_id=target.id,
            target_name=target.name,
            target_tier=target.tier,
            result=combat.result,
            attacker_power=combat.attacker_initial_power,
            defender_power=combat.defender_initial_power,
            sent_units=dict(combat.attacker_initial),
            casualties=combat.total_attacker_casualties,
            casualties_by_unit=dict(combat.attacker_casualties),
            loot=dict(loot),
            defender_initial=dict(combat.defender_initial),
            defender_casualties=dict(combat.defender_casualties),
            tower_damage=combat.tower_damage,
            moat_reduction=combat.moat_reduction,
            rounds=combat.rounds,
        )
        march.report_id = report.report_id
        self.battle_reports.insert(0, report)
        self.battle_reports = self.battle_reports[:MAX_BATTLE_REPORTS]
        return report

    def _resolve_scout_march(self, march: ArmyMarch, arrive_time: int) -> ScoutReport:
        """Resolve an arriving espionage mission."""
        target = self.world_map.find_target(march.target_id)
        scouts_sent = march.units.get(UnitType.SCOUT.value, 0)

        if target is None:
            return ScoutReport(
                report_id=uuid.uuid4().hex[:8],
                timestamp=arrive_time,
                target_id=march.target_id,
                target_name=march.target_name,
                target_tier=march.target_tier,
                scouts_sent=scouts_sent,
                scouts_lost=0,
                intel_level=0,
            )

        target.regenerate(arrive_time)

        # Intel score = scouts_sent + espionage_level * 2 vs target difficulty (tier + tower_level)
        spy_score = scouts_sent + self.espionage_level * 2
        counter_spy = target.tier + target.tower_level

        if spy_score >= counter_spy + 2:
            intel_level = 3  # Full: resources + garrison + tower/moat
            scouts_lost = 0
        elif spy_score >= counter_spy:
            intel_level = 2  # Resources + garrison
            scouts_lost = 1 if (target.tower_level >= 3 and scouts_sent > 1) else 0
        elif spy_score >= max(1, counter_spy - 2):
            intel_level = 1  # Resources only
            scouts_lost = min(scouts_sent, max(1, scouts_sent // 2))
        else:
            intel_level = 0  # Caught!
            scouts_lost = scouts_sent

        surviving_scouts = max(0, scouts_sent - scouts_lost)
        march.units = {UnitType.SCOUT.value: surviving_scouts} if surviving_scouts > 0 else {}

        if intel_level > 0:
            target.intel_level = max(target.intel_level, intel_level)
            target.last_scouted_at = arrive_time

        report = ScoutReport(
            report_id=uuid.uuid4().hex[:8],
            timestamp=arrive_time,
            target_id=target.id,
            target_name=target.name,
            target_tier=target.tier,
            scouts_sent=scouts_sent,
            scouts_lost=scouts_lost,
            intel_level=intel_level,
            resources={k: int(math.floor(v)) for k, v in target.resources.items()} if intel_level >= 1 else None,
            garrison=dict(target.garrison) if intel_level >= 2 else None,
            tower_level=target.tower_level if intel_level >= 3 else None,
            moat_level=target.moat_level if intel_level >= 3 else None,
            estimated_defense=target.defense_power if intel_level >= 2 else None,
        )
        march.report_id = report.report_id
        self.scout_reports.insert(0, report)
        self.scout_reports = self.scout_reports[:MAX_SCOUT_REPORTS]
        return report

    def process_marches(self, current_time: Optional[int] = None) -> bool:
        """Advance all outbound and returning marches up to current_time."""
        if current_time is None:
            current_time = int(time.time())

        changed = False
        active: List[ArmyMarch] = []

        for march in self.marches:
            # Step 1: Outbound arrival
            if march.status == "outbound" and current_time >= march.arrives_at:
                changed = True
                if march.mission == "scout":
                    self._resolve_scout_march(march, march.arrives_at)
                else:
                    self._resolve_attack_march(march, march.arrives_at)

                if sum(march.units.values()) > 0:
                    march.status = "returning"
                    march.departed_at = march.arrives_at
                    march.returns_at = march.arrives_at + march.travel_seconds
                else:
                    # All units perished; march ends
                    continue

            # Step 2: Returning home arrival
            if march.status == "returning" and current_time >= march.returns_at:
                changed = True
                for ut_str, qty in march.units.items():
                    if qty > 0:
                        self.army[UnitType(ut_str)].count += qty
                if any(v > 0 for v in march.loot.values()):
                    self.resources.add_capped(
                        food=march.loot.get("food", 0),
                        wood=march.loot.get("wood", 0),
                        stone=march.loot.get("stone", 0),
                        gold=march.loot.get("gold", 0),
                        cap=self.storage_capacity,
                    )
                self.apply_blacksmith_bonuses()
                continue

            active.append(march)

        self.marches = active
        return changed

    def process_all(self, current_time: Optional[int] = None) -> bool:
        """Run full village catch-up: resources, buildings, training, research, marches."""
        if current_time is None:
            current_time = int(time.time())
        res_changed = self.update_resources(current_time)
        bld_changed = self.process_all_buildings(current_time)
        trn_changed = self.process_training_queue(current_time) > 0
        tch_changed = self.process_research(current_time)
        mrc_changed = self.process_marches(current_time)
        self.apply_blacksmith_bonuses()
        return res_changed or bld_changed or trn_changed or tch_changed or mrc_changed

    def to_dict(self, for_storage: bool = False) -> dict:
        rates = self.get_production_rates()
        now = int(time.time())
        return {
            "name": self.name,
            "coordinates": list(self.coordinates),
            "resources": self.resources.to_dict(),
            "production_per_hour": rates,
            "storage_capacity": self.storage_capacity,
            "last_resource_update": self.last_resource_update,
            "population": self.population,
            "max_population": self.max_population,
            "total_attack": self.get_total_attack_power(),
            "total_defense": self.get_total_defense_power(),
            "total_loot_capacity": self.get_total_loot_capacity(),
            "bonuses": {
                "attack_multiplier": self.attack_multiplier,
                "defense_multiplier": self.defense_multiplier,
                "loot_multiplier": self.loot_multiplier,
                "march_speed_multiplier": self.march_speed_multiplier,
                "espionage_level": self.espionage_level,
            },
            "buildings": {k.value: v.to_dict() for k, v in self.buildings.items()},
            "army": {k.value: v.to_dict() for k, v in self.army.items()},
            "training_queue": [o.to_dict() for o in self.training_queue],
            "marches": [m.to_dict() for m in self.marches],
            "research": {k.value: v for k, v in self.research.items()},
            "active_research": self.active_research.to_dict() if self.active_research else None,
            "world_map": self.world_map.to_dict(origin=self.coordinates, current_time=now, for_storage=for_storage),
            "battle_reports": [r.to_dict() for r in self.battle_reports],
            "scout_reports": [r.to_dict() for r in self.scout_reports],
            "attack_level": self.attack_level,
            "defense_level": self.defense_level,
        }

    @classmethod
    def from_dict(cls, data: dict) -> "Village":
        coords = data.get("coordinates", [0, 0])
        now = int(time.time())
        last_update = int(data.get("last_resource_update", now))
        if last_update > now:
            last_update = now

        research_map: Dict[TechType, int] = {}
        for ttype_str, lvl in data.get("research", {}).items():
            try:
                research_map[TechType(ttype_str)] = int(lvl)
            except ValueError:
                continue

        active_res_data = data.get("active_research")
        active_research = ActiveResearch.from_dict(active_res_data) if active_res_data else None

        village = cls(
            name=data.get("name", "My Village"),
            coordinates=(int(coords[0]), int(coords[1])),
            resources=Resources.from_dict(data.get("resources", {})),
            last_resource_update=last_update,
            research=research_map,
            active_research=active_research,
            world_map=WorldMap.from_list(data.get("world_map")),
            battle_reports=[BattleReport.from_dict(r) for r in data.get("battle_reports", [])],
            scout_reports=[ScoutReport.from_dict(r) for r in data.get("scout_reports", [])],
            marches=[ArmyMarch.from_dict(m) for m in data.get("marches", [])],
        )

        for btype_str, bdata in data.get("buildings", {}).items():
            try:
                btype = BuildingType(btype_str)
                village.buildings[btype] = Building.from_dict(bdata)
            except ValueError:
                continue

        for utype_str, udata in data.get("army", {}).items():
            try:
                utype = UnitType(utype_str)
                village.army[utype] = Unit.from_dict(udata)
            except ValueError:
                continue

        for odata in data.get("training_queue", []):
            try:
                village.training_queue.append(TrainingOrder.from_dict(odata))
            except (KeyError, ValueError):
                continue

        village.apply_blacksmith_bonuses()
        return village


class GameState:
    """Global game state manager with atomic JSON persistence."""

    def __init__(self, data_dir: str = "data"):
        self.data_dir = Path(data_dir)
        self.data_dir.mkdir(parents=True, exist_ok=True)
        self.state_file = self.data_dir / "game_state.json"
        self.village: Optional[Village] = None
        self.load()

    def load(self) -> bool:
        if self.state_file.exists():
            try:
                with open(self.state_file, "r", encoding="utf-8") as f:
                    data = json.load(f)
                self.village = Village.from_dict(data)
                return True
            except Exception as e:
                print(f"Failed to load game state: {e}")
        return False

    def save(self) -> None:
        if not self.village:
            return
        tmp_file = self.state_file.with_suffix(".json.tmp")
        try:
            with open(tmp_file, "w", encoding="utf-8") as f:
                json.dump(self.village.to_dict(for_storage=True), f, indent=2)
            os.replace(tmp_file, self.state_file)
        except Exception as e:
            print(f"Failed to save game state: {e}")
            if tmp_file.exists():
                tmp_file.unlink(missing_ok=True)

    def new_game(self, village_name: str = "My Village") -> Village:
        now = int(time.time())
        self.village = Village(
            name=village_name.strip() or "My Village",
            last_resource_update=now,
            world_map=WorldMap(),
        )
        self.village.buildings[BuildingType.FARM] = Building(building_type=BuildingType.FARM, level=1)
        self.village.buildings[BuildingType.LUMBER_MILL] = Building(building_type=BuildingType.LUMBER_MILL, level=1)
        self.village.buildings[BuildingType.QUARRY] = Building(building_type=BuildingType.QUARRY, level=1)
        self.save()
        return self.village

    def tick(self, current_time: Optional[int] = None) -> None:
        if self.village:
            self.village.process_all(current_time)
            self.save()
