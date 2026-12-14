"""
API routes for Empire Conquest (Phase 3) using FastAPI APIRouter.
"""

from pathlib import Path
import sys
from typing import Dict, Optional

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

# Add backend root to path
sys.path.insert(0, str(Path(__file__).parent.parent))

from models.buildings import BUILDING_DEFINITIONS, BuildingType
from models.game_state import GameState
from models.research import TECH_DEFINITIONS, TechType
from models.units import UNIT_DEFINITIONS, UnitType

# Initialize game state (absolute path so cwd changes do not break saves)
_data_dir = Path(__file__).resolve().parent.parent.parent / "data"
game_state = GameState(data_dir=str(_data_dir))

router = APIRouter()


# Request models
class BuildRequest(BaseModel):
    building_type: str


class TrainRequest(BaseModel):
    unit_type: str
    count: int = Field(default=1, ge=1, le=500)


class CancelTrainRequest(BaseModel):
    order_id: str


class ResearchRequest(BaseModel):
    tech_type: str


class AttackRequest(BaseModel):
    target_village: Optional[str] = None
    target_id: Optional[str] = None
    units: Optional[Dict[str, int]] = None


class ScoutRequest(BaseModel):
    target_village: Optional[str] = None
    target_id: Optional[str] = None
    count: int = Field(default=1, ge=1, le=100)


class RecallMarchRequest(BaseModel):
    march_id: str


class NewGameRequest(BaseModel):
    village_name: str = "My Village"


def _require_village():
    if not game_state.village:
        raise HTTPException(
            status_code=404,
            detail="No active game. Create one with POST /api/new-game",
        )
    return game_state.village


# API Routes
@router.get("/")
async def root():
    return {"game": "Empire Conquest", "version": "0.3.0", "status": "running"}


@router.get("/state")
async def get_state():
    """Get current village state (updates resources, builds, training, research, and marches)."""
    village = _require_village()
    if village.process_all():
        game_state.save()
    return village.to_dict()


@router.post("/new-game")
async def new_game(request: NewGameRequest = NewGameRequest()):
    """Create a fresh village and persistent NPC world map."""
    village = game_state.new_game(request.village_name)
    return village.to_dict()


# --- Buildings ---
@router.post("/build")
async def build(request: BuildRequest):
    village = _require_village()
    try:
        building_type = BuildingType(request.building_type)
    except ValueError:
        raise HTTPException(status_code=400, detail=f"Invalid building type: {request.building_type}")

    success, msg = village.start_building(building_type)
    if not success:
        raise HTTPException(status_code=400, detail=msg)

    game_state.save()
    return {"success": True, "message": msg, "state": village.to_dict()}


@router.post("/build/cancel")
async def cancel_build(request: BuildRequest):
    village = _require_village()
    try:
        building_type = BuildingType(request.building_type)
    except ValueError:
        raise HTTPException(status_code=400, detail=f"Invalid building type: {request.building_type}")

    success, msg = village.cancel_building(building_type)
    if not success:
        raise HTTPException(status_code=400, detail=msg)

    game_state.save()
    return {"success": True, "message": msg, "state": village.to_dict()}


@router.get("/buildings")
async def list_buildings():
    return {
        btype.value: {
            "name": defn.name,
            "category": defn.category,
            "description": defn.description,
            "base_cost": defn.base_cost.to_dict(),
            "cost_multiplier": defn.cost_multiplier,
            "base_build_time": defn.base_build_time,
            "max_level": defn.max_level,
            "prerequisites": defn.prerequisite_buildings,
        }
        for btype, defn in BUILDING_DEFINITIONS.items()
    }


@router.get("/building/{building_type}")
async def get_building_info(building_type: str):
    try:
        btype = BuildingType(building_type)
    except ValueError:
        raise HTTPException(status_code=404, detail="Building not found")

    defn = BUILDING_DEFINITIONS[btype]
    return {
        "name": defn.name,
        "category": defn.category,
        "description": defn.description,
        "levels": {
            level: {
                "cost": defn.get_cost_at_level(level).to_dict(),
                "build_time": defn.get_build_time(level),
                "effects": defn.get_effects_at_level(level).to_dict(),
            }
            for level in range(1, defn.max_level + 1)
        },
        "prerequisites": defn.prerequisite_buildings,
    }


# --- Research / Tech Tree ---
@router.get("/research")
async def list_research():
    """List all technologies with current levels, next-level costs, and active research."""
    village = _require_village()
    if village.process_all():
        game_state.save()

    techs = {}
    for ttype, defn in TECH_DEFINITIONS.items():
        cur_lvl = village.research.get(ttype, 0)
        next_lvl = cur_lvl + 1 if cur_lvl < defn.max_level else defn.max_level
        can_start, reason = village.can_research(ttype)
        techs[ttype.value] = {
            "tech_type": ttype.value,
            "name": defn.name,
            "description": defn.description,
            "effect_label": defn.effect_label,
            "level": cur_lvl,
            "max_level": defn.max_level,
            "next_level_cost": defn.get_cost_at_level(next_lvl).to_dict() if cur_lvl < defn.max_level else {},
            "next_level_time": village.get_research_time(ttype, next_lvl) if cur_lvl < defn.max_level else 0,
            "prerequisites": defn.prerequisite_buildings,
            "can_research": can_start,
            "block_reason": None if can_start else reason,
        }

    return {
        "technologies": techs,
        "active_research": village.active_research.to_dict() if village.active_research else None,
    }


@router.post("/research")
async def start_research(request: ResearchRequest):
    village = _require_village()
    try:
        tech_type = TechType(request.tech_type)
    except ValueError:
        raise HTTPException(status_code=400, detail=f"Invalid technology: {request.tech_type}")

    success, msg = village.start_research(tech_type)
    if not success:
        raise HTTPException(status_code=400, detail=msg)

    game_state.save()
    return {"success": True, "message": msg, "state": village.to_dict()}


@router.post("/research/cancel")
async def cancel_research():
    village = _require_village()
    success, msg = village.cancel_research()
    if not success:
        raise HTTPException(status_code=400, detail=msg)

    game_state.save()
    return {"success": True, "message": msg, "state": village.to_dict()}


# --- Units & Training ---
@router.post("/train")
async def train(request: TrainRequest):
    village = _require_village()
    try:
        unit_type = UnitType(request.unit_type)
    except ValueError:
        raise HTTPException(status_code=400, detail=f"Invalid unit type: {request.unit_type}")

    success, msg = village.train_unit(unit_type, request.count)
    if not success:
        raise HTTPException(status_code=400, detail=msg)

    game_state.save()
    return {"success": True, "message": msg, "state": village.to_dict()}


@router.post("/train/cancel")
async def cancel_train(request: CancelTrainRequest):
    village = _require_village()
    success, msg = village.cancel_training(request.order_id)
    if not success:
        raise HTTPException(status_code=400, detail=msg)

    game_state.save()
    return {"success": True, "message": msg, "state": village.to_dict()}


@router.get("/units")
async def list_units():
    return {
        utype.value: {
            "name": defn.name,
            "role": defn.role,
            "counter_note": defn.counter_note,
            "loot_capacity": defn.loot_capacity,
            "attack": defn.attack,
            "defense": defn.defense,
            "speed": defn.speed,
            "food_cost": defn.food_cost,
            "wood_cost": defn.wood_cost,
            "stone_cost": defn.stone_cost,
            "gold_cost": defn.gold_cost,
            "cost": defn.cost.to_dict(),
            "food_upkeep": defn.food_upkeep,
            "training_time": defn.training_time,
            "required_building": defn.required_building,
        }
        for utype, defn in UNIT_DEFINITIONS.items()
    }


@router.get("/army")
async def get_army():
    village = _require_village()
    if village.process_all():
        game_state.save()

    army_data = {
        utype.value: unit.to_dict()
        for utype, unit in village.army.items()
        if unit.count > 0
    }
    return {
        "units": army_data,
        "training_queue": [o.to_dict() for o in village.training_queue],
        "marches": [m.to_dict() for m in village.marches],
        "summary": {
            "total_attack": village.get_total_attack_power(),
            "total_defense": village.get_total_defense_power(),
            "total_loot_capacity": village.get_total_loot_capacity(),
            "total_population": village.population,
        },
    }


# --- Marches, Raids, Espionage & Reports ---
@router.post("/attack")
async def attack(request: AttackRequest):
    """Dispatch an army march to attack a persistent NPC village."""
    village = _require_village()
    target_key = (request.target_id or request.target_village or "").strip()
    if not target_key:
        raise HTTPException(status_code=400, detail="Specify target_id or target_village")

    success, msg, march = village.dispatch_attack(target_key, sent_units=request.units)
    if not success:
        raise HTTPException(status_code=400, detail=msg)

    game_state.save()
    return {
        "success": True,
        "message": msg,
        "march": march.to_dict(),
        "state": village.to_dict(),
    }


@router.post("/scout")
async def scout(request: ScoutRequest):
    """Dispatch Scouts on an espionage mission to reveal an NPC village."""
    village = _require_village()
    target_key = (request.target_id or request.target_village or "").strip()
    if not target_key:
        raise HTTPException(status_code=400, detail="Specify target_id or target_village")

    success, msg, march = village.dispatch_scout(target_key, scout_count=request.count)
    if not success:
        raise HTTPException(status_code=400, detail=msg)

    game_state.save()
    return {
        "success": True,
        "message": msg,
        "march": march.to_dict(),
        "state": village.to_dict(),
    }


@router.post("/march/recall")
async def recall_march(request: RecallMarchRequest):
    """Recall an outbound march back to the village."""
    village = _require_village()
    success, msg = village.recall_march(request.march_id)
    if not success:
        raise HTTPException(status_code=400, detail=msg)

    game_state.save()
    return {"success": True, "message": msg, "state": village.to_dict()}


@router.get("/marches")
async def get_marches():
    village = _require_village()
    if village.process_all():
        game_state.save()
    return {"marches": [m.to_dict() for m in village.marches]}


@router.get("/map")
async def get_map():
    village = _require_village()
    if village.process_all():
        game_state.save()

    return {
        "current_village": {
            "name": village.name,
            "coordinates": list(village.coordinates),
        },
        "nearby_villages": village.world_map.to_dict(origin=village.coordinates, for_storage=False),
    }


@router.get("/reports")
async def get_reports():
    village = _require_village()
    if village.process_all():
        game_state.save()
    return {
        "reports": [r.to_dict() for r in village.battle_reports],
        "scout_reports": [s.to_dict() for s in village.scout_reports],
    }


@router.post("/tick")
async def manual_tick():
    village = _require_village()
    game_state.tick()
    return {"success": True, "message": "Game tick processed", "state": village.to_dict()}
