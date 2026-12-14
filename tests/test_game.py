"""
Comprehensive test suite for Empire Conquest (Phase 1, Phase 2 & Phase 3).
Covers bugfixes, economy scaling, training queue, multi-round tactical combat,
timed army marches & recalls, espionage scouting, research tech tree, and HTTP API.
"""

import json
from pathlib import Path
import sys

from fastapi.testclient import TestClient
import pytest

REPO_ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(REPO_ROOT / "backend"))

from api import routes  # noqa: E402
from main import app  # noqa: E402
from models.buildings import BUILDING_DEFINITIONS, BuildingType  # noqa: E402
from models.combat import resolve_battle  # noqa: E402
from models.game_state import BASE_STORAGE_CAPACITY, GameState, Resources, Village  # noqa: E402
from models.research import TechType  # noqa: E402
from models.units import UNIT_DEFINITIONS, UnitType  # noqa: E402


# ---------------------------------------------------------------------------
# Phase 1 & 2 Tests
# ---------------------------------------------------------------------------

def test_building_effects_scale_beyond_level_1():
    farm_1 = BUILDING_DEFINITIONS[BuildingType.FARM].get_effects_at_level(1)
    farm_2 = BUILDING_DEFINITIONS[BuildingType.FARM].get_effects_at_level(2)
    farm_5 = BUILDING_DEFINITIONS[BuildingType.FARM].get_effects_at_level(5)
    assert farm_2.food_production > farm_1.food_production
    assert farm_5.food_production > farm_2.food_production
    assert farm_2.population_capacity > farm_1.population_capacity

    for btype, field in [
        (BuildingType.LUMBER_MILL, "wood_production"),
        (BuildingType.QUARRY, "stone_production"),
        (BuildingType.GOLD_MINE, "gold_production"),
        (BuildingType.WAREHOUSE, "storage_capacity"),
        (BuildingType.BARRACKS, "training_speed_bonus"),
        (BuildingType.BLACKSMITH, "unit_attack_bonus"),
        (BuildingType.ACADEMY, "research_speed_bonus"),
        (BuildingType.TOWER, "ranged_defense"),
    ]:
        e1 = getattr(BUILDING_DEFINITIONS[btype].get_effects_at_level(1), field)
        e3 = getattr(BUILDING_DEFINITIONS[btype].get_effects_at_level(3), field)
        assert e3 > e1, f"{btype.value}.{field} did not scale past level 1"

    moat_10 = BUILDING_DEFINITIONS[BuildingType.MOAT].get_effects_at_level(10)
    assert moat_10.melee_damage_reduction == pytest.approx(0.50)


def test_frequent_30s_ticks_accumulate_fractional_resources():
    t0 = 1_700_000_000
    v = Village(last_resource_update=t0)
    v.buildings[BuildingType.FARM].level = 1
    v.buildings[BuildingType.LUMBER_MILL].level = 1
    v.buildings[BuildingType.QUARRY].level = 1
    v.buildings[BuildingType.GOLD_MINE].level = 1

    start = (v.resources.food, v.resources.wood, v.resources.stone, v.resources.gold)
    for i in range(1, 121):
        v.update_resources(current_time=t0 + i * 30)

    rates = v.get_production_rates()
    assert v.resources.food == pytest.approx(start[0] + rates["food"], abs=0.05)
    assert v.resources.wood == pytest.approx(start[1] + rates["wood"], abs=0.05)
    assert v.resources.stone == pytest.approx(start[2] + rates["stone"], abs=0.05)
    assert v.resources.gold == pytest.approx(start[3] + rates["gold"], abs=0.05)


def test_storage_capacity_caps_production_without_erasing_overflow():
    t0 = 1_700_000_000
    v = Village(last_resource_update=t0)
    v.buildings[BuildingType.FARM].level = 5
    v.resources.food = 1900.0
    assert v.storage_capacity == BASE_STORAGE_CAPACITY

    v.update_resources(current_time=t0 + 36000)
    assert v.resources.food == pytest.approx(BASE_STORAGE_CAPACITY)

    v.buildings[BuildingType.WAREHOUSE].level = 1
    assert v.storage_capacity > BASE_STORAGE_CAPACITY
    v.update_resources(current_time=t0 + 39600)
    assert v.resources.food > BASE_STORAGE_CAPACITY


def test_moat_defense_uses_defensive_strength_not_attack_power():
    v = Village()
    v.buildings[BuildingType.TOWER].level = 1
    base_def = v.get_total_defense_power()
    v.buildings[BuildingType.MOAT].level = 4  # 20% reduction -> 1 / 0.8
    assert v.get_total_defense_power() == int(round(base_def / 0.8))


def test_training_queue_unit_by_unit_and_cancellation():
    t0 = 1_700_000_000
    v = Village(last_resource_update=t0)
    v.buildings[BuildingType.FARM].level = 2
    v.buildings[BuildingType.BARRACKS].level = 1
    v.resources = Resources(food=1500, wood=1500, stone=1500, gold=1500)

    ok, _ = v.train_unit(UnitType.PEASANT, count=4, current_time=t0)
    assert ok
    order = v.training_queue[0]
    tpu = order.time_per_unit
    assert v.population == 4

    done = v.process_training_queue(current_time=t0 + tpu * 2)
    assert done == 2
    assert v.army[UnitType.PEASANT].count == 2

    food_before = v.resources.food
    ok, _ = v.cancel_training(order.order_id, current_time=t0 + tpu * 2 + 1)
    assert ok
    assert v.population == 2
    assert v.resources.food == pytest.approx(food_before + int(UNIT_DEFINITIONS[UnitType.PEASANT].food_cost * 2 * 0.8))


def test_legacy_game_state_json_loads_safely(tmp_path):
    legacy = {
        "name": "OldSave",
        "coordinates": [0, 0],
        "resources": {"food": 500, "wood": 300, "stone": 100, "gold": 50},
        "last_resource_update": 9_999_999_999,
        "buildings": {
            "farm": {"building_type": "farm", "level": 2, "is_building": False, "build_finish_time": 0}
        },
        "army": {},
    }
    (tmp_path / "game_state.json").write_text(json.dumps(legacy), encoding="utf-8")

    gs = GameState(data_dir=str(tmp_path))
    assert gs.village is not None
    assert BuildingType.ACADEMY in gs.village.buildings
    assert UnitType.SCOUT in gs.village.army
    assert TechType.WEAPONS in gs.village.research
    assert len(gs.village.world_map.villages) == 12


# ---------------------------------------------------------------------------
# Phase 3: Multi-Round Tactical Counter Combat Tests
# ---------------------------------------------------------------------------

def test_combat_pikemen_counter_knights_and_opening_volley():
    """Pikemen (+60% vs cavalry) must perform dramatically better than Warriors against Knights."""
    vs_knights_pikemen = resolve_battle(
        attacker_force={UnitType.PIKEMAN: 12},
        defender_force={UnitType.KNIGHT: 6},
    )
    vs_knights_warriors = resolve_battle(
        attacker_force={UnitType.WARRIOR: 12},
        defender_force={UnitType.KNIGHT: 6},
    )
    assert vs_knights_pikemen.result == "victory"
    assert vs_knights_pikemen.total_attacker_casualties < vs_knights_warriors.total_attacker_casualties
    assert len(vs_knights_pikemen.rounds) >= 1

    # Archers & Watchtowers trigger Opening Volley (Round 0)
    volley_res = resolve_battle(
        attacker_force={UnitType.ARCHER: 10},
        defender_force={UnitType.WARRIOR: 6},
        defender_tower_defense=20,
    )
    assert volley_res.rounds[0]["round"] == 0
    assert volley_res.rounds[0]["phase"] == "Opening Volley"
    assert volley_res.tower_damage > 0


def test_combat_moat_reduces_melee_but_not_archers():
    """Moat reduces melee damage against fortifications while ranged Archers bypass Moat."""
    melee_no_moat = resolve_battle(
        attacker_force={UnitType.WARRIOR: 10},
        defender_force={UnitType.WARRIOR: 8},
        defender_moat_reduction=0.0,
    )
    melee_with_moat = resolve_battle(
        attacker_force={UnitType.WARRIOR: 10},
        defender_force={UnitType.WARRIOR: 8},
        defender_moat_reduction=0.40,
    )
    assert melee_with_moat.rounds[0]["attacker_damage"] < melee_no_moat.rounds[0]["attacker_damage"]

    archers_no_moat = resolve_battle(
        attacker_force={UnitType.ARCHER: 10},
        defender_force={UnitType.WARRIOR: 8},
        defender_moat_reduction=0.0,
    )
    archers_with_moat = resolve_battle(
        attacker_force={UnitType.ARCHER: 10},
        defender_force={UnitType.WARRIOR: 8},
        defender_moat_reduction=0.40,
    )
    # Round 1 damage from pure Archers is unaffected by Moat
    assert archers_with_moat.rounds[1]["attacker_damage"] == archers_no_moat.rounds[1]["attacker_damage"]


# ---------------------------------------------------------------------------
# Phase 3: Timed Army Marches, Recall, Espionage & Research Tests
# ---------------------------------------------------------------------------

def test_timed_attack_march_lifecycle_and_recall():
    t0 = 1_700_000_000
    v = Village(last_resource_update=t0)
    v.buildings[BuildingType.FARM].level = 3
    v.buildings[BuildingType.BARRACKS].level = 1
    v.army[UnitType.WARRIOR].count = 10

    # Recall test first
    ok, _, march = v.dispatch_attack("Bandit Outpost", sent_units={"warrior": 6}, current_time=t0)
    assert ok and march is not None
    assert v.army[UnitType.WARRIOR].count == 4
    assert v.population == 10  # Marching troops still count toward population

    ok_rec, _ = v.recall_march(march.march_id, current_time=t0 + 10)
    assert ok_rec
    assert march.status == "returning"
    v.process_marches(current_time=march.returns_at)
    assert len(v.marches) == 0
    assert v.army[UnitType.WARRIOR].count == 10
    assert len(v.battle_reports) == 0  # Recall avoided combat

    # Full raid lifecycle: outbound -> battle -> returning with loot -> home deposit
    ok, _, raid = v.dispatch_attack("Bandit Outpost", sent_units={"warrior": 10}, current_time=t0 + 100)
    assert ok and raid is not None
    food_after_dispatch = v.resources.food

    # Arrive at target -> combat resolves, march transitions to returning with loot
    v.process_marches(current_time=raid.arrives_at)
    assert len(v.battle_reports) == 1
    report = v.battle_reports[0]
    assert report.result == "victory"
    assert sum(report.loot.values()) > 0
    assert len(v.marches) == 1
    assert v.marches[0].status == "returning"
    assert v.resources.food == pytest.approx(food_after_dispatch)  # Loot not deposited until troops return home!

    # Return home -> surviving troops rejoin army & loot is deposited
    v.process_marches(current_time=v.marches[0].returns_at)
    assert len(v.marches) == 0
    assert v.army[UnitType.WARRIOR].count == 10 - report.casualties
    assert v.population == 10 - report.casualties
    assert v.resources.food == pytest.approx(food_after_dispatch + report.loot["food"])


def test_espionage_scouting_reveals_fog_of_war():
    t0 = 1_700_000_000
    v = Village(last_resource_update=t0)
    v.buildings[BuildingType.FARM].level = 3
    v.buildings[BuildingType.BARRACKS].level = 1
    v.army[UnitType.SCOUT].count = 6
    v.research[TechType.ESPIONAGE] = 2

    # Before scouting, Tier 3 Ironhold garrison & fortifications are hidden in API view
    ironhold = v.world_map.find_target("Ironhold Village")
    assert ironhold is not None
    public_before = ironhold.to_dict(origin=v.coordinates, current_time=t0, for_storage=False)
    assert public_before["garrison"] is None
    assert public_before["tower_level"] is None
    assert public_before["resources_hidden"] is True

    # Dispatch Scouts -> arrive -> return
    ok, _, scout_march = v.dispatch_scout("Ironhold Village", scout_count=5, current_time=t0)
    assert ok and scout_march is not None
    assert v.army[UnitType.SCOUT].count == 1

    # Advance past full round trip
    v.process_marches(current_time=scout_march.returns_at + 1)
    assert len(v.marches) == 0
    assert len(v.scout_reports) == 1
    sr = v.scout_reports[0]
    assert sr.intel_level == 3
    assert sr.garrison is not None and len(sr.garrison) > 0
    assert sr.tower_level == ironhold.tower_level
    assert v.army[UnitType.SCOUT].count == 6 - sr.scouts_lost

    # World map now reveals full garrison & fortifications!
    public_after = ironhold.to_dict(origin=v.coordinates, current_time=scout_march.returns_at + 1, for_storage=False)
    assert public_after["garrison"] == ironhold.garrison
    assert public_after["tower_level"] == ironhold.tower_level
    assert public_after["resources_hidden"] is False


def test_research_tree_prerequisites_cancel_and_bonuses():
    t0 = 1_700_000_000
    v = Village(last_resource_update=t0)
    v.resources = Resources(food=1800, wood=1800, stone=1800, gold=1800)

    # Blocked without Blacksmith / Academy
    ok, msg = v.start_research(TechType.WEAPONS, current_time=t0)
    assert not ok and "blacksmith" in msg.lower()
    ok, msg = v.start_research(TechType.MARCHING, current_time=t0)
    assert not ok and "academy" in msg.lower()

    v.buildings[BuildingType.BLACKSMITH].level = 1
    v.buildings[BuildingType.ACADEMY].level = 2

    # Start & cancel Weapons -> 80% refund
    gold_before = v.resources.gold
    ok, _ = v.start_research(TechType.WEAPONS, current_time=t0)
    assert ok and v.active_research is not None
    ok, _ = v.cancel_research(current_time=t0 + 5)
    assert ok and v.active_research is None
    assert v.resources.gold > gold_before - 60  # got 80% back

    # Complete Forced March -> travel time shrinks!
    ok, _ = v.start_research(TechType.MARCHING, current_time=t0 + 10)
    assert ok
    target = v.world_map.find_target("Dragonspire Citadel")
    slow_time = v.calculate_travel_time({UnitType.PEASANT: 5}, target.coordinates)

    v.process_research(current_time=v.active_research.finish_time)
    assert v.research[TechType.MARCHING] == 1
    fast_time = v.calculate_travel_time({UnitType.PEASANT: 5}, target.coordinates)
    assert fast_time < slow_time


# ---------------------------------------------------------------------------
# FastAPI End-to-End Integration Test (Phase 1 + 2 + 3)
# ---------------------------------------------------------------------------

def test_fastapi_phase3_full_flow(tmp_path, monkeypatch):
    isolated_state = GameState(data_dir=str(tmp_path))
    monkeypatch.setattr(routes, "game_state", isolated_state)

    client = TestClient(app)

    assert client.get("/health").json()["version"] == "0.3.0"
    assert client.get("/").status_code == 200

    # Definitions include Academy, Scout & counter notes
    assert "academy" in client.get("/api/buildings").json()
    units = client.get("/api/units").json()
    assert "scout" in units and "speed" in units["knight"]

    # New game
    ng = client.post("/api/new-game", json={"village_name": "Stormwatch"})
    assert ng.status_code == 200

    # Research endpoint lists all 5 techs
    res_list = client.get("/api/research").json()
    assert set(res_list["technologies"].keys()) == {"weapons", "armor", "logistics", "marching", "espionage"}

    # Unlock Blacksmith & Academy directly for integration flow
    v = isolated_state.village
    v.buildings[BuildingType.BARRACKS].level = 1
    v.buildings[BuildingType.BLACKSMITH].level = 1
    v.buildings[BuildingType.ACADEMY].level = 1
    v.resources = Resources(food=1500, wood=1500, stone=1500, gold=1500)
    v.army[UnitType.SCOUT].count = 3
    v.army[UnitType.WARRIOR].count = 10

    # Start & complete Weapon Forging research via HTTP
    r_start = client.post("/api/research", json={"tech_type": "weapons"})
    assert r_start.status_code == 200
    v.active_research.finish_time = 1
    st = client.get("/api/state").json()
    assert st["research"]["weapons"] == 1
    assert st["attack_level"] == 1

    # Dispatch Scout mission via HTTP and resolve
    sc = client.post("/api/scout", json={"target_id": "npc-stone-crossing", "count": 3})
    assert sc.status_code == 200
    v.marches[0].arrives_at = 1
    v.marches[0].returns_at = 2
    reports = client.get("/api/reports").json()
    assert len(reports["scout_reports"]) == 1
    assert reports["scout_reports"][0]["intel_level"] >= 1

    # Dispatch Attack march via HTTP, verify active march, then resolve
    atk = client.post("/api/attack", json={"target_id": "npc-bandit-outpost", "units": {"warrior": 8}})
    assert atk.status_code == 200
    assert len(client.get("/api/marches").json()["marches"]) == 1

    v.marches[0].arrives_at = 1
    v.marches[0].returns_at = 2
    final_reports = client.get("/api/reports").json()
    assert len(final_reports["reports"]) == 1
    assert final_reports["reports"][0]["result"] == "victory"
    assert len(final_reports["reports"][0]["rounds"]) >= 1


def test_unit_svg_assets_valid_and_served():
    """Every UnitType and BuildingType must have a well-formed SVG served over HTTP."""
    import xml.etree.ElementTree as ET

    client = TestClient(app)
    for utype in UnitType:
        res = client.get(f"/assets/units/{utype.value}.svg")
        assert res.status_code == 200, f"Missing SVG for unit {utype.value}"
        assert "svg" in res.headers.get("content-type", "").lower()
        root = ET.fromstring(res.text)
        assert root.tag.endswith("svg")

    for btype in BuildingType:
        res = client.get(f"/assets/buildings/{btype.value}.svg")
        assert res.status_code == 200, f"Missing SVG for building {btype.value}"
        assert "svg" in res.headers.get("content-type", "").lower()
        root = ET.fromstring(res.text)
        assert root.tag.endswith("svg")

