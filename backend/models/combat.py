"""
Multi-round tactical combat engine for Empire Conquest (Phase 3).

Mechanics:
- Opening Volley (Round 0): Watchtowers and Archers deal ranged damage before melee clash.
- Rock-Paper-Scissors Counter Multipliers:
  * Pikeman vs Cavalry (Knight / Scout): +60% attack
  * Knight vs Ranged (Archer): +50% attack
  * Archer vs Infantry (Peasant / Warrior / Pikeman): +35% attack
  * Warrior vs Ranged (Archer): +25% attack in melee
- Moat Mitigation: Reduces incoming attacker melee damage by defender's moat_reduction (up to 50%).
- Up to 6 rounds of simultaneous resolution with exact per-unit casualties and round logs.
"""

from dataclasses import dataclass, field
from typing import Dict, List

from .units import UNIT_DEFINITIONS, UnitType


MAX_COMBAT_ROUNDS = 6

UNIT_ROLE: Dict[UnitType, str] = {
    UnitType.SCOUT: "cavalry",
    UnitType.PEASANT: "infantry",
    UnitType.WARRIOR: "infantry",
    UnitType.PIKEMAN: "anti_cavalry",
    UnitType.ARCHER: "ranged",
    UnitType.KNIGHT: "cavalry",
}

MELEE_UNITS = {UnitType.SCOUT, UnitType.PEASANT, UnitType.WARRIOR, UnitType.PIKEMAN, UnitType.KNIGHT}
RANGED_UNITS = {UnitType.ARCHER}


@dataclass
class CombatResult:
    result: str  # "victory" or "defeat"
    attacker_initial_power: int
    defender_initial_power: int
    attacker_initial: Dict[str, int]
    attacker_surviving: Dict[str, int]
    attacker_casualties: Dict[str, int]
    total_attacker_casualties: int
    defender_initial: Dict[str, int]
    defender_surviving: Dict[str, int]
    defender_casualties: Dict[str, int]
    total_defender_casualties: int
    tower_damage: int
    moat_reduction: float
    rounds: List[dict] = field(default_factory=list)


def _counter_multiplier(attacker_ut: UnitType, enemy_counts: Dict[UnitType, int]) -> float:
    """Compute weighted counter bonus based on enemy composition."""
    total_enemy = sum(enemy_counts.values())
    if total_enemy <= 0:
        return 1.0

    bonus = 0.0
    if attacker_ut == UnitType.PIKEMAN:
        cav = sum(c for ut, c in enemy_counts.items() if UNIT_ROLE[ut] == "cavalry")
        bonus = 0.60 * (cav / total_enemy)
    elif attacker_ut == UnitType.KNIGHT:
        ranged = sum(c for ut, c in enemy_counts.items() if UNIT_ROLE[ut] == "ranged")
        bonus = 0.50 * (ranged / total_enemy)
    elif attacker_ut == UnitType.ARCHER:
        inf = sum(c for ut, c in enemy_counts.items() if UNIT_ROLE[ut] in ("infantry", "anti_cavalry"))
        bonus = 0.35 * (inf / total_enemy)
    elif attacker_ut == UnitType.WARRIOR:
        ranged = sum(c for ut, c in enemy_counts.items() if UNIT_ROLE[ut] == "ranged")
        bonus = 0.25 * (ranged / total_enemy)

    return 1.0 + bonus


def _apply_damage_to_force(
    force: Dict[UnitType, int],
    damage: float,
    defense_bonus: int,
    defense_multiplier: float,
    priority_order: List[UnitType],
) -> Dict[UnitType, int]:
    """
    Distribute incoming damage across defending units in tactical front-to-back order.
    Frontline absorbs damage first (Pikemen/Warriors/Peasants -> Knights -> Archers -> Scouts).
    Each unit absorbs `effective_defense * 2.5` HP before dying (so battles last multiple rounds).
    """
    losses: Dict[UnitType, int] = {}
    remaining_damage = max(0.0, damage)

    # First pass: split damage proportionally weighted by frontline exposure
    present = [ut for ut in priority_order if force.get(ut, 0) > 0]
    if not present or remaining_damage <= 0:
        return losses

    # Frontline takes higher share of damage than backline archers
    weights = {
        UnitType.PIKEMAN: 1.4,
        UnitType.WARRIOR: 1.3,
        UnitType.PEASANT: 1.2,
        UnitType.KNIGHT: 1.1,
        UnitType.ARCHER: 0.65,
        UnitType.SCOUT: 0.6,
    }
    total_weight = sum(force[ut] * weights.get(ut, 1.0) for ut in present)
    if total_weight <= 0:
        return losses

    leftover_damage = 0.0
    for ut in present:
        cnt = force[ut]
        share = remaining_damage * ((cnt * weights.get(ut, 1.0)) / total_weight)
        hp_per_unit = max(2.0, (UNIT_DEFINITIONS[ut].defense + defense_bonus) * defense_multiplier * 2.4)
        killed = int(share // hp_per_unit)
        # Probabilistic-free fractional carry: if share >= 0.65 * hp and still >0 damage, kill 1
        if killed == 0 and share >= hp_per_unit * 0.65 and cnt > 0:
            killed = 1
        killed = min(cnt, killed)
        if killed > 0:
            force[ut] -= killed
            losses[ut] = losses.get(ut, 0) + killed
        used = killed * hp_per_unit
        if share > used and force[ut] == 0:
            leftover_damage += (share - used)

    # Spillover damage if frontline wiped out
    if leftover_damage > 0:
        for ut in present:
            cnt = force.get(ut, 0)
            if cnt <= 0:
                continue
            hp_per_unit = max(2.0, (UNIT_DEFINITIONS[ut].defense + defense_bonus) * defense_multiplier * 2.4)
            extra = min(cnt, int(leftover_damage // hp_per_unit))
            if extra > 0:
                force[ut] -= extra
                losses[ut] = losses.get(ut, 0) + extra
                leftover_damage -= extra * hp_per_unit

    return losses


def _total_attack_power(
    force: Dict[UnitType, int],
    atk_bonus: int,
    atk_mult: float,
) -> int:
    total = 0.0
    for ut, cnt in force.items():
        if cnt > 0:
            total += (UNIT_DEFINITIONS[ut].attack + atk_bonus) * atk_mult * cnt
    return int(round(total))


def _total_defense_power(
    force: Dict[UnitType, int],
    def_bonus: int,
    def_mult: float,
    tower_defense: int = 0,
    moat_reduction: float = 0.0,
) -> int:
    base = sum((UNIT_DEFINITIONS[ut].defense + def_bonus) * def_mult * cnt for ut, cnt in force.items() if cnt > 0)
    base += tower_defense
    if 0 < moat_reduction < 1:
        base = base / (1.0 - moat_reduction)
    return int(round(base))


def resolve_battle(
    attacker_force: Dict[UnitType, int],
    defender_force: Dict[UnitType, int],
    attacker_atk_bonus: int = 0,
    attacker_def_bonus: int = 0,
    attacker_atk_mult: float = 1.0,
    attacker_def_mult: float = 1.0,
    defender_atk_bonus: int = 0,
    defender_def_bonus: int = 0,
    defender_tower_defense: int = 0,
    defender_moat_reduction: float = 0.0,
) -> CombatResult:
    """Resolve a multi-round tactical battle between two unit compositions."""
    atk = {ut: cnt for ut, cnt in attacker_force.items() if cnt > 0}
    dfn = {ut: cnt for ut, cnt in defender_force.items() if cnt > 0}

    atk_initial = {ut.value: cnt for ut, cnt in atk.items()}
    dfn_initial = {ut.value: cnt for ut, cnt in dfn.items()}

    atk_initial_power = _total_attack_power(atk, attacker_atk_bonus, attacker_atk_mult)
    dfn_initial_power = _total_defense_power(
        dfn,
        defender_def_bonus,
        1.0,
        tower_defense=defender_tower_defense,
        moat_reduction=defender_moat_reduction,
    )

    priority = [
        UnitType.PIKEMAN,
        UnitType.WARRIOR,
        UnitType.PEASANT,
        UnitType.KNIGHT,
        UnitType.ARCHER,
        UnitType.SCOUT,
    ]

    rounds: List[dict] = []
    tower_damage_total = 0

    # --- Round 0: Opening Ranged Volley (Watchtowers + Archers) ---
    atk_archers = atk.get(UnitType.ARCHER, 0)
    dfn_archers = dfn.get(UnitType.ARCHER, 0)
    if defender_tower_defense > 0 or atk_archers > 0 or dfn_archers > 0:
        atk_volley = 0.0
        if atk_archers > 0:
            mult = _counter_multiplier(UnitType.ARCHER, dfn)
            atk_volley = atk_archers * (UNIT_DEFINITIONS[UnitType.ARCHER].attack + attacker_atk_bonus) * attacker_atk_mult * mult * 0.75

        dfn_volley = float(defender_tower_defense) * 0.9
        tower_damage_total = int(round(dfn_volley))
        if dfn_archers > 0:
            mult = _counter_multiplier(UnitType.ARCHER, atk)
            dfn_volley += dfn_archers * (UNIT_DEFINITIONS[UnitType.ARCHER].attack + defender_atk_bonus) * mult * 0.75

        dfn_losses = _apply_damage_to_force(dfn, atk_volley, defender_def_bonus, 1.0, priority)
        atk_losses = _apply_damage_to_force(atk, dfn_volley, attacker_def_bonus, attacker_def_mult, priority)

        rounds.append({
            "round": 0,
            "phase": "Opening Volley",
            "attacker_damage": int(round(atk_volley)),
            "defender_damage": int(round(dfn_volley)),
            "attacker_losses": {ut.value: c for ut, c in atk_losses.items()},
            "defender_losses": {ut.value: c for ut, c in dfn_losses.items()},
            "attacker_remaining": sum(atk.values()),
            "defender_remaining": sum(dfn.values()),
        })

    # --- Rounds 1..6: Main Tactical Clash ---
    for r in range(1, MAX_COMBAT_ROUNDS + 1):
        if sum(atk.values()) <= 0 or sum(dfn.values()) <= 0:
            break

        # Attacker damage (melee reduced by Moat, ranged unaffected by Moat)
        atk_damage = 0.0
        for ut, cnt in atk.items():
            if cnt <= 0:
                continue
            base = (UNIT_DEFINITIONS[ut].attack + attacker_atk_bonus) * attacker_atk_mult * cnt
            counter = _counter_multiplier(ut, dfn)
            dmg = base * counter
            if ut in MELEE_UNITS and defender_moat_reduction > 0:
                dmg *= (1.0 - defender_moat_reduction)
            atk_damage += dmg

        # Defender damage (units + ongoing tower fire)
        dfn_damage = float(defender_tower_defense) * 0.35
        for ut, cnt in dfn.items():
            if cnt <= 0:
                continue
            # Defenders fight using a blend of defense and attack stats
            u_def = UNIT_DEFINITIONS[ut]
            eff_stat = (u_def.defense * 0.65 + u_def.attack * 0.35) + defender_atk_bonus
            counter = _counter_multiplier(ut, atk)
            dfn_damage += eff_stat * cnt * counter

        # Simultaneous damage application
        dfn_losses = _apply_damage_to_force(dfn, atk_damage, defender_def_bonus, 1.0, priority)
        atk_losses = _apply_damage_to_force(atk, dfn_damage, attacker_def_bonus, attacker_def_mult, priority)

        # Ensure battle doesn't stall at 0 losses when both sides are weak
        if not dfn_losses and not atk_losses:
            if atk_damage >= dfn_damage and sum(dfn.values()) > 0:
                target_ut = next(ut for ut in priority if dfn.get(ut, 0) > 0)
                dfn[target_ut] -= 1
                dfn_losses[target_ut] = 1
            elif sum(atk.values()) > 0:
                target_ut = next(ut for ut in priority if atk.get(ut, 0) > 0)
                atk[target_ut] -= 1
                atk_losses[target_ut] = 1

        rounds.append({
            "round": r,
            "phase": f"Round {r}",
            "attacker_damage": int(round(atk_damage)),
            "defender_damage": int(round(dfn_damage)),
            "attacker_losses": {ut.value: c for ut, c in atk_losses.items()},
            "defender_losses": {ut.value: c for ut, c in dfn_losses.items()},
            "attacker_remaining": sum(atk.values()),
            "defender_remaining": sum(dfn.values()),
        })

    # Victory if defender garrison is eliminated (or attacker still stands with >2x remaining strength after 6 rounds)
    atk_rem_total = sum(atk.values())
    dfn_rem_total = sum(dfn.values())
    if dfn_rem_total == 0 and atk_rem_total > 0:
        result = "victory"
    elif atk_rem_total > 0 and _total_attack_power(atk, attacker_atk_bonus, attacker_atk_mult) > _total_defense_power(dfn, defender_def_bonus, 1.0) * 1.5:
        result = "victory"
    else:
        result = "defeat"

    atk_surviving = {ut.value: cnt for ut, cnt in atk.items() if cnt > 0}
    dfn_surviving = {ut.value: cnt for ut, cnt in dfn.items() if cnt > 0}

    atk_casualties = {
        ut_str: atk_initial[ut_str] - atk_surviving.get(ut_str, 0)
        for ut_str in atk_initial
        if atk_initial[ut_str] - atk_surviving.get(ut_str, 0) > 0
    }
    dfn_casualties = {
        ut_str: dfn_initial[ut_str] - dfn_surviving.get(ut_str, 0)
        for ut_str in dfn_initial
        if dfn_initial[ut_str] - dfn_surviving.get(ut_str, 0) > 0
    }

    return CombatResult(
        result=result,
        attacker_initial_power=atk_initial_power,
        defender_initial_power=dfn_initial_power,
        attacker_initial=atk_initial,
        attacker_surviving=atk_surviving,
        attacker_casualties=atk_casualties,
        total_attacker_casualties=sum(atk_casualties.values()),
        defender_initial=dfn_initial,
        defender_surviving=dfn_surviving,
        defender_casualties=dfn_casualties,
        total_defender_casualties=sum(dfn_casualties.values()),
        tower_damage=tower_damage_total,
        moat_reduction=defender_moat_reduction,
        rounds=rounds,
    )
