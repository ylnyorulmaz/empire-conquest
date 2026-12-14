/**
 * Empire Conquest - Frontend Application (v0.3 — Phase 3)
 * Tactical multi-round combat, army march & return timers, espionage scouting, and tech tree.
 */

const API_BASE = '/api';

const BuildingType = {
    FARM: 'farm',
    LUMBER_MILL: 'lumber_mill',
    QUARRY: 'quarry',
    GOLD_MINE: 'gold_mine',
    WAREHOUSE: 'warehouse',
    BARRACKS: 'barracks',
    ARCHERY_RANGE: 'archery_range',
    STABLE: 'stable',
    BLACKSMITH: 'blacksmith',
    ACADEMY: 'academy',
    TOWER: 'tower',
    MOAT: 'moat',
};

const UnitType = {
    SCOUT: 'scout',
    PEASANT: 'peasant',
    WARRIOR: 'warrior',
    PIKEMAN: 'pikeman',
    ARCHER: 'archer',
    KNIGHT: 'knight',
};

const BUILDING_ORDER = [
    BuildingType.FARM,
    BuildingType.LUMBER_MILL,
    BuildingType.QUARRY,
    BuildingType.GOLD_MINE,
    BuildingType.WAREHOUSE,
    BuildingType.BARRACKS,
    BuildingType.ARCHERY_RANGE,
    BuildingType.STABLE,
    BuildingType.BLACKSMITH,
    BuildingType.ACADEMY,
    BuildingType.TOWER,
    BuildingType.MOAT,
];

const BUILDING_CATEGORIES = {
    resource: [
        BuildingType.FARM,
        BuildingType.LUMBER_MILL,
        BuildingType.QUARRY,
        BuildingType.GOLD_MINE,
        BuildingType.WAREHOUSE,
    ],
    military: [
        BuildingType.BARRACKS,
        BuildingType.ARCHERY_RANGE,
        BuildingType.STABLE,
    ],
    upgrade: [BuildingType.BLACKSMITH, BuildingType.ACADEMY],
    defense: [BuildingType.TOWER, BuildingType.MOAT],
};

// Application State
const state = {
    village: null,
    buildings: {},
    units: {},
    lastSyncMs: Date.now(),
    syncing: false,
    openBuildingType: null,
    reportTab: 'battles',
    knownBattleIds: new Set(),
    knownScoutIds: new Set(),
};

let currentCategory = 'resource';

// DOM Elements
const elements = {
    villageName: document.getElementById('village-name'),
    villageUpkeep: document.getElementById('village-upkeep'),
    villageCoords: document.getElementById('village-coords'),
    resources: {
        food: document.getElementById('food'),
        wood: document.getElementById('wood'),
        stone: document.getElementById('stone'),
        gold: document.getElementById('gold'),
        foodRate: document.getElementById('food-rate'),
        woodRate: document.getElementById('wood-rate'),
        stoneRate: document.getElementById('stone-rate'),
        goldRate: document.getElementById('gold-rate'),
        storageCap: document.getElementById('storage-cap'),
        population: document.getElementById('population'),
        maxPopulation: document.getElementById('max-population'),
    },
    buildingsList: document.getElementById('buildings-list'),
    buildingSlots: document.getElementById('building-slots'),
    marchesPanel: document.getElementById('marches-panel'),
    marchesList: document.getElementById('marches-list'),
    activeResearchPanel: document.getElementById('active-research-panel'),
    activeResearchList: document.getElementById('active-research-list'),
    activeBuildsPanel: document.getElementById('active-builds-panel'),
    activeBuildsList: document.getElementById('active-builds-list'),
    trainingQueuePanel: document.getElementById('training-queue-panel'),
    trainingQueueList: document.getElementById('training-queue-list'),
    techBonusesBar: document.getElementById('tech-bonuses-bar'),
    armyUnits: document.getElementById('army-units'),
    unitsList: document.getElementById('units-list'),
    totalAttack: document.getElementById('total-attack'),
    totalDefense: document.getElementById('total-defense'),
    totalLoot: document.getElementById('total-loot'),
    armyPop: document.getElementById('army-pop'),
    categoryBtns: document.querySelectorAll('.category-btn'),
    reportTabBtns: document.querySelectorAll('[data-report-tab]'),
    btnResearch: document.getElementById('btn-research'),
    btnReports: document.getElementById('btn-reports'),
    btnTick: document.getElementById('btn-tick'),
    btnNewGame: document.getElementById('btn-new-game'),
    btnMap: document.getElementById('btn-map'),
    btnScout: document.getElementById('btn-scout'),
    btnAttack: document.getElementById('btn-attack'),
    attackTargetSelect: document.getElementById('attack-target-select'),
    attackTarget: document.getElementById('attack-target'),
    modalMap: document.getElementById('modal-map'),
    modalBuilding: document.getElementById('modal-building'),
    modalResearch: document.getElementById('modal-research'),
    modalDispatch: document.getElementById('modal-dispatch'),
    modalReports: document.getElementById('modal-reports'),
    closeMap: document.getElementById('close-map'),
    closeBuilding: document.getElementById('close-building'),
    closeResearch: document.getElementById('close-research'),
    closeDispatch: document.getElementById('close-dispatch'),
    closeReports: document.getElementById('close-reports'),
    mapContent: document.getElementById('map-content'),
    modalBuildingTitle: document.getElementById('modal-building-title'),
    modalBuildingContent: document.getElementById('modal-building-content'),
    researchContent: document.getElementById('research-content'),
    modalDispatchTitle: document.getElementById('modal-dispatch-title'),
    dispatchContent: document.getElementById('dispatch-content'),
    reportsContent: document.getElementById('reports-content'),
    notifications: document.getElementById('notifications'),
};

// Initialize
async function init() {
    setupEventListeners();
    await Promise.all([loadUnits(), loadBuildings()]);
    await loadState(true);
    startLiveLoop();
    showNotification('Welcome to Empire Conquest v0.3!', 'info');
}

function isTypingInInput(target) {
    if (!target) return false;
    const tag = target.tagName;
    return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable;
}

function setupEventListeners() {
    elements.categoryBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            elements.categoryBtns.forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            currentCategory = btn.dataset.category;
            renderBuildings();
        });
    });

    elements.reportTabBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            elements.reportTabBtns.forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            state.reportTab = btn.dataset.reportTab;
            openReportsModal(false);
        });
    });

    elements.btnResearch.addEventListener('click', openResearchModal);
    elements.btnReports.addEventListener('click', () => openReportsModal(true));
    elements.btnTick.addEventListener('click', () => doTick(true));
    elements.btnNewGame.addEventListener('click', promptNewGame);
    elements.btnMap.addEventListener('click', openMap);
    elements.btnScout.addEventListener('click', () => quickScout());
    elements.btnAttack.addEventListener('click', () => openQuickDispatch());

    elements.attackTargetSelect.addEventListener('change', () => {
        if (elements.attackTargetSelect.value) {
            elements.attackTarget.value = elements.attackTargetSelect.value;
        }
    });

    elements.closeMap.addEventListener('click', () => closeModal(elements.modalMap));
    elements.closeBuilding.addEventListener('click', () => {
        state.openBuildingType = null;
        closeModal(elements.modalBuilding);
    });
    elements.closeResearch.addEventListener('click', () => closeModal(elements.modalResearch));
    elements.closeDispatch.addEventListener('click', () => closeModal(elements.modalDispatch));
    elements.closeReports.addEventListener('click', () => closeModal(elements.modalReports));

    [
        elements.modalMap,
        elements.modalBuilding,
        elements.modalResearch,
        elements.modalDispatch,
        elements.modalReports,
    ].forEach(modal => {
        modal.addEventListener('click', (e) => {
            if (e.target === modal) {
                if (modal === elements.modalBuilding) state.openBuildingType = null;
                closeModal(modal);
            }
        });
    });

    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') {
            state.openBuildingType = null;
            closeAllModals();
            return;
        }
        if (isTypingInInput(e.target)) return;
        if (e.key === 't' || e.key === 'T') doTick(true);
        if ((e.key === 's' || e.key === 'S') && (e.ctrlKey || e.metaKey)) {
            e.preventDefault();
            doTick(true);
        }
    });
}

// API Helper
async function api(endpoint, options = {}) {
    const response = await fetch(`${API_BASE}${endpoint}`, {
        headers: { 'Content-Type': 'application/json' },
        ...options,
    });
    if (!response.ok) {
        const err = await response.json().catch(() => ({ detail: 'Unknown error' }));
        throw new Error(err.detail || `HTTP ${response.status}`);
    }
    return response.json();
}

async function loadUnits() {
    try {
        state.units = await api('/units');
    } catch (e) {
        console.error('Failed to load units:', e);
    }
}

async function loadBuildings() {
    try {
        state.buildings = await api('/buildings');
    } catch (e) {
        console.error('Failed to load buildings:', e);
    }
}

function applyVillageState(village, isInitial = false) {
    // Notify player when new battle or scout reports arrive while playing
    const battles = village.battle_reports || [];
    const scouts = village.scout_reports || [];

    if (isInitial) {
        state.knownBattleIds = new Set(battles.map(r => r.report_id));
        state.knownScoutIds = new Set(scouts.map(r => r.report_id));
    } else {
        battles.forEach(r => {
            if (!state.knownBattleIds.has(r.report_id)) {
                state.knownBattleIds.add(r.report_id);
                const win = r.result === 'victory';
                showNotification(
                    win
                        ? `🏆 Victory at ${r.target_name}! Troops returning with loot.`
                        : `💀 Defeat at ${r.target_name} (${r.casualties} casualties).`,
                    win ? 'success' : 'error'
                );
            }
        });
        scouts.forEach(s => {
            if (!state.knownScoutIds.has(s.report_id)) {
                state.knownScoutIds.add(s.report_id);
                showNotification(
                    s.intel_level > 0
                        ? `👁️ Scout report ready for ${s.target_name} (Intel Lv.${s.intel_level})!`
                        : `⚠️ Scouts were caught at ${s.target_name}!`,
                    s.intel_level > 0 ? 'info' : 'error'
                );
            }
        });
    }

    state.village = village;
    state.lastSyncMs = Date.now();
    renderAll();

    if (state.openBuildingType && !elements.modalBuilding.classList.contains('hidden')) {
        openBuildingModal(state.openBuildingType);
    }
    if (!elements.modalResearch.classList.contains('hidden')) {
        openResearchModal();
    }
}

async function loadState(isInitial = false) {
    try {
        const village = await api('/state');
        applyVillageState(village, isInitial);
    } catch (e) {
        await startNewGame('My Village');
    }
}

async function syncStateQuietly() {
    if (state.syncing || !state.village) return;
    state.syncing = true;
    try {
        const village = await api('/state');
        applyVillageState(village, false);
    } catch (e) {
        console.error('Background sync failed:', e);
    } finally {
        state.syncing = false;
    }
}

function getEstimatedResources() {
    if (!state.village) return { food: 0, wood: 0, stone: 0, gold: 0 };
    const elapsedHours = Math.max(0, (Date.now() - state.lastSyncMs) / 3600000);
    const r = state.village.resources;
    const rates = state.village.production_per_hour || { food: 0, wood: 0, stone: 0, gold: 0 };
    const cap = state.village.storage_capacity || 2000;

    const project = (base, rate) => {
        if (rate > 0) return base >= cap ? base : Math.min(cap, base + rate * elapsedHours);
        return Math.max(0, base + rate * elapsedHours);
    };

    return {
        food: project(r.food, rates.food || 0),
        wood: project(r.wood, rates.wood || 0),
        stone: project(r.stone, rates.stone || 0),
        gold: project(r.gold, rates.gold || 0),
    };
}

// Rendering
function renderAll() {
    if (!state.village) return;
    renderResources();
    renderVillageInfo();
    renderMarches();
    renderActiveResearch();
    renderActiveBuilds();
    renderBuildings();
    renderBuildingSlots();
    renderArmy();
    renderTrainingQueue();
    renderUnits();
    renderQuickTargetSelect();
}

function renderResources() {
    if (!state.village) return;
    const est = getEstimatedResources();
    const rates = state.village.production_per_hour || {};
    const cap = state.village.storage_capacity || 2000;

    const updateRes = (key, el, rateEl) => {
        const val = Math.floor(est[key] + 1e-9);
        el.textContent = formatNumber(val);
        el.classList.toggle('capped', val >= cap);

        const rate = Math.round(rates[key] || 0);
        rateEl.textContent = `${rate >= 0 ? '+' : ''}${formatNumber(rate)}/h`;
        rateEl.classList.toggle('negative', rate < 0);
        rateEl.classList.toggle('muted', rate === 0);
    };

    updateRes('food', elements.resources.food, elements.resources.foodRate);
    updateRes('wood', elements.resources.wood, elements.resources.woodRate);
    updateRes('stone', elements.resources.stone, elements.resources.stoneRate);
    updateRes('gold', elements.resources.gold, elements.resources.goldRate);

    elements.resources.storageCap.textContent = formatNumber(cap);
    elements.resources.population.textContent = state.village.population;
    elements.resources.maxPopulation.textContent = state.village.max_population;
}

function renderVillageInfo() {
    elements.villageName.textContent = state.village.name;
    elements.villageCoords.textContent = `(${state.village.coordinates[0]}, ${state.village.coordinates[1]})`;
    const upkeep = Math.round(state.village.production_per_hour?.food_upkeep || 0);
    elements.villageUpkeep.textContent = `Army Upkeep: ${upkeep} food/h · Storage Cap: ${formatNumber(state.village.storage_capacity)}`;
}

function renderMarches() {
    const marches = state.village.marches || [];
    if (marches.length === 0) {
        elements.marchesPanel.classList.add('hidden');
        elements.marchesList.innerHTML = '';
        return;
    }

    elements.marchesPanel.classList.remove('hidden');
    elements.marchesList.innerHTML = '';
    const nowSec = Date.now() / 1000;

    marches.forEach(m => {
        const isOut = m.status === 'outbound';
        const targetTime = isOut ? m.arrives_at : m.returns_at;
        const totalDur = Math.max(1, targetTime - m.departed_at);
        const pct = Math.min(100, Math.max(0, ((nowSec - m.departed_at) / totalDur) * 100));

        const item = document.createElement('div');
        item.className = 'queue-item';

        const header = document.createElement('div');
        header.className = 'queue-item-header';

        const icon = m.mission === 'scout' ? '👁️' : '⚔️';
        const dirText = isOut ? `Marching to ${m.target_name}` : `Returning from ${m.target_name}`;
        const title = document.createElement('strong');
        title.textContent = `${icon} ${dirText}`;

        const meta = document.createElement('div');
        meta.className = 'queue-item-meta';

        const cd = document.createElement('span');
        cd.dataset.countdownTo = String(targetTime);
        cd.textContent = formatTimeRemaining(targetTime);
        meta.appendChild(cd);

        if (isOut) {
            const recallBtn = document.createElement('button');
            recallBtn.className = 'btn-cancel-sm';
            recallBtn.textContent = 'Recall';
            recallBtn.addEventListener('click', () => recallMarch(m.march_id));
            meta.appendChild(recallBtn);
        }

        header.append(title, meta);

        const unitSummary = Object.entries(m.units || {})
            .filter(([, c]) => c > 0)
            .map(([u, c]) => `${c}× ${formatUnitName(u)}`)
            .join(', ');

        const sub = document.createElement('div');
        sub.className = 'queue-item-sub';
        let subText = `Units: ${unitSummary}`;
        if (!isOut && m.loot) {
            const totalLoot = Object.values(m.loot).reduce((a, b) => a + b, 0);
            if (totalLoot > 0) {
                subText += ` · Loot: 🌾${m.loot.food} 🪵${m.loot.wood} 🪨${m.loot.stone} 💰${m.loot.gold}`;
            }
        }
        sub.textContent = subText;

        const track = document.createElement('div');
        track.className = 'progress-track';
        const fill = document.createElement('div');
        fill.className = `progress-fill ${isOut ? 'march-out' : 'march-ret'}`;
        fill.style.width = `${pct.toFixed(1)}%`;
        fill.dataset.progressStart = String(m.departed_at);
        fill.dataset.progressEnd = String(targetTime);
        track.appendChild(fill);

        item.append(header, sub, track);
        elements.marchesList.appendChild(item);
    });
}

function renderActiveResearch() {
    const active = state.village.active_research;
    if (!active) {
        elements.activeResearchPanel.classList.add('hidden');
        elements.activeResearchList.innerHTML = '';
        elements.btnResearch.textContent = '🔬 Research';
        return;
    }

    elements.activeResearchPanel.classList.remove('hidden');
    elements.activeResearchList.innerHTML = '';
    elements.btnResearch.textContent = '🔬 Researching...';

    const nowSec = Date.now() / 1000;
    const totalDur = Math.max(1, active.finish_time - active.started_at);
    const pct = Math.min(100, Math.max(0, ((nowSec - active.started_at) / totalDur) * 100));

    const item = document.createElement('div');
    item.className = 'queue-item';

    const header = document.createElement('div');
    header.className = 'queue-item-header';

    const title = document.createElement('strong');
    title.textContent = `🔬 ${formatTechName(active.tech_type)} → Lv.${active.target_level}`;

    const meta = document.createElement('div');
    meta.className = 'queue-item-meta';

    const cd = document.createElement('span');
    cd.dataset.countdownTo = String(active.finish_time);
    cd.textContent = formatTimeRemaining(active.finish_time);

    const cancelBtn = document.createElement('button');
    cancelBtn.className = 'btn-cancel-sm';
    cancelBtn.textContent = 'Cancel (80%)';
    cancelBtn.addEventListener('click', cancelResearch);

    meta.append(cd, cancelBtn);
    header.append(title, meta);

    const track = document.createElement('div');
    track.className = 'progress-track';
    const fill = document.createElement('div');
    fill.className = 'progress-fill research';
    fill.style.width = `${pct.toFixed(1)}%`;
    fill.dataset.progressStart = String(active.started_at);
    fill.dataset.progressEnd = String(active.finish_time);
    track.appendChild(fill);

    item.append(header, track);
    elements.activeResearchList.appendChild(item);
}

function renderActiveBuilds() {
    const active = BUILDING_ORDER
        .map(btype => state.village.buildings[btype])
        .filter(b => b && b.is_building);

    if (active.length === 0) {
        elements.activeBuildsPanel.classList.add('hidden');
        elements.activeBuildsList.innerHTML = '';
        return;
    }

    elements.activeBuildsPanel.classList.remove('hidden');
    elements.activeBuildsList.innerHTML = '';
    const nowSec = Date.now() / 1000;

    active.forEach(building => {
        const btype = building.building_type;
        const defn = state.buildings[btype];
        const totalDur = Math.max(1, building.build_finish_time - building.build_start_time);
        const pct = Math.min(100, Math.max(0, ((nowSec - building.build_start_time) / totalDur) * 100));

        const item = document.createElement('div');
        item.className = 'queue-item';

        const header = document.createElement('div');
        header.className = 'queue-item-header';

        const title = document.createElement('strong');
        title.textContent = `${getBuildingIcon(btype)} ${defn?.name || btype} → Lv.${building.level + 1}`;

        const meta = document.createElement('div');
        meta.className = 'queue-item-meta';

        const timer = document.createElement('span');
        timer.dataset.countdownTo = String(building.build_finish_time);
        timer.textContent = formatTimeRemaining(building.build_finish_time);

        const cancelBtn = document.createElement('button');
        cancelBtn.className = 'btn-cancel-sm';
        cancelBtn.textContent = 'Cancel (80%)';
        cancelBtn.addEventListener('click', () => cancelBuilding(btype));

        meta.append(timer, cancelBtn);
        header.append(title, meta);

        const track = document.createElement('div');
        track.className = 'progress-track';
        const fill = document.createElement('div');
        fill.className = 'progress-fill';
        fill.style.width = `${pct.toFixed(1)}%`;
        fill.dataset.progressStart = String(building.build_start_time);
        fill.dataset.progressEnd = String(building.build_finish_time);
        track.appendChild(fill);

        item.append(header, track);
        elements.activeBuildsList.appendChild(item);
    });
}

function renderBuildings() {
    const categoryBuildings = BUILDING_CATEGORIES[currentCategory] || [];
    elements.buildingsList.innerHTML = '';
    const est = getEstimatedResources();

    categoryBuildings.forEach(btype => {
        const building = state.village.buildings[btype];
        const defn = state.buildings[btype];
        if (!building || !defn) return;

        const prereqIssue = getPrerequisiteIssue(btype);
        const card = document.createElement('div');
        card.className = `building-card${building.is_building ? ' building' : ''}${prereqIssue ? ' locked' : ''}`;

        const h3 = document.createElement('h3');
        const nameSpan = document.createElement('span');
        nameSpan.textContent = `${getBuildingIcon(btype)} ${defn.name}`;
        const lvlSpan = document.createElement('span');
        lvlSpan.className = `building-level${building.level === 0 ? ' empty' : ''}`;
        lvlSpan.textContent = building.level > 0 ? `Lv. ${building.level}` : 'Not Built';
        h3.append(nameSpan, lvlSpan);
        card.appendChild(h3);

        const info = document.createElement('div');
        info.className = 'building-info';

        if (building.level < defn.max_level) {
            const timeBadge = document.createElement('span');
            timeBadge.className = 'building-time';
            timeBadge.textContent = `⏱️ ${formatTime(building.next_level_time)}`;
            info.appendChild(timeBadge);

            [['food', '🌾'], ['wood', '🪵'], ['stone', '🪨'], ['gold', '💰']].forEach(([key, icon]) => {
                const amt = building.next_level_cost[key];
                if (amt > 0) {
                    const badge = document.createElement('span');
                    badge.className = `building-cost${est[key] + 1e-9 < amt ? ' insufficient' : ''}`;
                    badge.textContent = `${icon} ${formatNumber(amt)}`;
                    info.appendChild(badge);
                }
            });
        } else {
            const maxSpan = document.createElement('span');
            maxSpan.style.color = 'var(--accent-green)';
            maxSpan.textContent = 'Max Level';
            info.appendChild(maxSpan);
        }
        card.appendChild(info);

        if (prereqIssue && !building.is_building) {
            const lockDiv = document.createElement('div');
            lockDiv.className = 'building-lock-reason';
            lockDiv.textContent = `🔒 ${prereqIssue}`;
            card.appendChild(lockDiv);
        }

        if (building.is_building) {
            const status = document.createElement('div');
            status.style.cssText = 'margin-top: 0.45rem; font-size: 0.74rem; color: var(--accent-blue);';
            status.textContent = '🏗️ Upgrading... ';
            const cd = document.createElement('span');
            cd.dataset.countdownTo = String(building.build_finish_time);
            cd.textContent = formatTimeRemaining(building.build_finish_time);
            status.appendChild(cd);
            card.appendChild(status);
        }

        card.addEventListener('click', () => openBuildingModal(btype));
        elements.buildingsList.appendChild(card);
    });
}

function renderBuildingSlots() {
    elements.buildingSlots.innerHTML = '';

    BUILDING_ORDER.forEach(btype => {
        const building = state.village.buildings[btype];
        const defn = state.buildings[btype];
        if (!building || !defn) return;

        const slot = document.createElement('div');
        slot.className = `building-slot${building.level > 0 ? ' occupied' : ''}${building.is_building ? ' constructing' : ''}`;

        const icon = document.createElement('div');
        icon.className = 'slot-icon';
        icon.textContent = getBuildingIcon(btype);

        const name = document.createElement('div');
        name.className = 'slot-name';
        name.textContent = defn.name;

        const level = document.createElement('div');
        level.className = 'slot-level';
        level.textContent = building.level > 0 ? `Level ${building.level}` : 'Empty';

        slot.append(icon, name, level);

        if (building.is_building) {
            const status = document.createElement('div');
            status.className = 'slot-status';
            status.dataset.countdownTo = String(building.build_finish_time);
            status.textContent = formatTimeRemaining(building.build_finish_time);
            slot.appendChild(status);
        }

        slot.addEventListener('click', () => openBuildingModal(btype));
        elements.buildingSlots.appendChild(slot);
    });
}

function renderArmy() {
    if (!state.village) return;

    elements.totalAttack.textContent = formatNumber(state.village.total_attack || 0);
    elements.totalDefense.textContent = formatNumber(state.village.total_defense || 0);
    elements.totalLoot.textContent = formatNumber(state.village.total_loot_capacity || 0);

    // Tech bonus pills
    const b = state.village.bonuses || {};
    elements.techBonusesBar.innerHTML = '';
    const pills = [];
    if (b.attack_multiplier > 1) pills.push(`⚔️ Atk +${Math.round((b.attack_multiplier - 1) * 100)}%`);
    if (b.defense_multiplier > 1) pills.push(`🛡️ Def +${Math.round((b.defense_multiplier - 1) * 100)}%`);
    if (b.loot_multiplier > 1) pills.push(`📦 Loot +${Math.round((b.loot_multiplier - 1) * 100)}%`);
    if (b.march_speed_multiplier > 1) pills.push(`🏃 Speed +${Math.round((b.march_speed_multiplier - 1) * 100)}%`);
    if (b.espionage_level > 0) pills.push(`👁️ Espionage Lv.${b.espionage_level}`);
    pills.forEach(text => {
        const span = document.createElement('span');
        span.className = 'tech-bonus-pill';
        span.textContent = text;
        elements.techBonusesBar.appendChild(span);
    });

    let standingTroops = 0;
    elements.armyUnits.innerHTML = '';

    Object.entries(state.village.army).forEach(([utype, unit]) => {
        if (unit.count > 0) {
            standingTroops += unit.count;
            const div = document.createElement('div');
            div.className = 'army-unit';

            const avatar = createUnitAvatar(utype, 'sm');

            const countSpan = document.createElement('span');
            countSpan.className = 'unit-count';
            countSpan.textContent = unit.count;

            const nameSpan = document.createElement('span');
            nameSpan.textContent = formatUnitName(utype);

            const statSpan = document.createElement('span');
            statSpan.style.cssText = 'color: var(--text-muted); font-size: 0.72rem;';
            statSpan.textContent = `Atk ${unit.total_attack} · Def ${unit.total_defense}`;

            div.append(avatar, countSpan, nameSpan, statSpan);
            elements.armyUnits.appendChild(div);
        }
    });

    if (standingTroops === 0) {
        const empty = document.createElement('div');
        empty.className = 'army-empty';
        empty.textContent = 'No standing troops in village. Train Scouts or soldiers to spy and raid!';
        elements.armyUnits.appendChild(empty);
    }

    elements.armyPop.textContent = standingTroops;
}

function renderTrainingQueue() {
    const queue = state.village.training_queue || [];
    if (queue.length === 0) {
        elements.trainingQueuePanel.classList.add('hidden');
        elements.trainingQueueList.innerHTML = '';
        return;
    }

    elements.trainingQueuePanel.classList.remove('hidden');
    elements.trainingQueueList.innerHTML = '';
    const nowSec = Date.now() / 1000;

    queue.forEach(order => {
        const item = document.createElement('div');
        item.className = 'queue-item';

        const header = document.createElement('div');
        header.className = 'queue-item-header';

        const titleWrap = document.createElement('div');
        titleWrap.style.cssText = 'display:flex; align-items:center; gap:0.45rem;';
        titleWrap.appendChild(createUnitAvatar(order.unit_type, 'sm'));
        const title = document.createElement('strong');
        title.textContent = `${order.remaining_count}× ${formatUnitName(order.unit_type)} (${order.completed_count}/${order.count} done)`;
        titleWrap.appendChild(title);

        const meta = document.createElement('div');
        meta.className = 'queue-item-meta';

        const nextLabel = document.createElement('span');
        nextLabel.textContent = 'Total: ';
        const cd = document.createElement('span');
        cd.dataset.countdownTo = String(order.finish_time);
        cd.textContent = formatTimeRemaining(order.finish_time);
        nextLabel.appendChild(cd);

        const cancelBtn = document.createElement('button');
        cancelBtn.className = 'btn-cancel-sm';
        cancelBtn.textContent = 'Cancel';
        cancelBtn.addEventListener('click', () => cancelTraining(order.order_id));

        meta.append(nextLabel, cancelBtn);
        header.append(titleWrap, meta);

        const totalDur = Math.max(1, order.finish_time - order.started_at);
        const pct = Math.min(100, Math.max(0, ((nowSec - order.started_at) / totalDur) * 100));

        const track = document.createElement('div');
        track.className = 'progress-track';
        const fill = document.createElement('div');
        fill.className = 'progress-fill training';
        fill.style.width = `${pct.toFixed(1)}%`;
        fill.dataset.progressStart = String(order.started_at);
        fill.dataset.progressEnd = String(order.finish_time);
        track.appendChild(fill);

        item.append(header, track);
        elements.trainingQueueList.appendChild(item);
    });
}

function getEffectiveTrainingTime(utype) {
    const defn = state.units[utype];
    if (!defn || !state.village) return 0;
    const reqB = state.village.buildings[defn.required_building];
    const speed = reqB && reqB.level > 0 ? (reqB.current_effects.training_speed_bonus || 1.0) : 1.0;
    return Math.max(3, Math.round(defn.training_time / Math.max(1.0, speed)));
}

function getMaxTrainable(utype) {
    const defn = state.units[utype];
    if (!defn || !state.village) return 0;
    const reqB = state.village.buildings[defn.required_building];
    if (!reqB || reqB.level === 0) return 0;

    const est = getEstimatedResources();
    let maxCount = Math.max(0, state.village.max_population - state.village.population);
    const cost = defn.cost || { food: defn.food_cost, wood: 0, stone: 0, gold: 0 };
    if (cost.food > 0) maxCount = Math.min(maxCount, Math.floor((est.food + 1e-9) / cost.food));
    if (cost.wood > 0) maxCount = Math.min(maxCount, Math.floor((est.wood + 1e-9) / cost.wood));
    if (cost.stone > 0) maxCount = Math.min(maxCount, Math.floor((est.stone + 1e-9) / cost.stone));
    if (cost.gold > 0) maxCount = Math.min(maxCount, Math.floor((est.gold + 1e-9) / cost.gold));
    return Math.max(0, maxCount);
}

function getUnitBlockReason(utype, count = 1) {
    if (!state.village) return 'Loading...';
    const defn = state.units[utype];
    if (!defn) return 'Unknown unit';

    const reqB = state.village.buildings[defn.required_building];
    if (!reqB || reqB.level === 0) return `Requires ${formatBuildingName(defn.required_building)} Lv.1`;

    const activeOrders = (state.village.training_queue || []).filter(o => o.building_type === defn.required_building).length;
    const maxSlots = reqB.current_effects.recruitment_slots || 1;
    if (activeOrders >= maxSlots) return `${formatBuildingName(defn.required_building)} queue full (${maxSlots}/${maxSlots})`;

    const freePop = state.village.max_population - state.village.population;
    if (freePop < count) return `Population full (${freePop} free — upgrade Farm)`;

    const est = getEstimatedResources();
    const cost = defn.cost || { food: defn.food_cost, wood: 0, stone: 0, gold: 0 };
    const missing = [];
    if (est.food + 1e-9 < cost.food * count) missing.push(`${Math.ceil(cost.food * count - est.food)} food`);
    if (est.wood + 1e-9 < cost.wood * count) missing.push(`${Math.ceil(cost.wood * count - est.wood)} wood`);
    if (est.stone + 1e-9 < cost.stone * count) missing.push(`${Math.ceil(cost.stone * count - est.stone)} stone`);
    if (est.gold + 1e-9 < cost.gold * count) missing.push(`${Math.ceil(cost.gold * count - est.gold)} gold`);
    return missing.length > 0 ? `Need ${missing.join(', ')}` : null;
}

function renderUnits() {
    elements.unitsList.innerHTML = '';

    Object.entries(state.units).forEach(([utype, defn]) => {
        const card = document.createElement('div');
        card.className = 'unit-card';

        const header = document.createElement('div');
        header.className = 'unit-header';

        const headerMain = document.createElement('div');
        headerMain.className = 'unit-header-main';
        headerMain.appendChild(createUnitAvatar(utype, 'lg'));

        const headerText = document.createElement('div');
        headerText.className = 'unit-header-text';

        const h3 = document.createElement('h3');
        h3.textContent = formatUnitName(utype);

        const note = document.createElement('div');
        note.className = 'unit-counter-note';
        note.textContent = defn.counter_note || '';

        headerText.append(h3, note);
        headerMain.appendChild(headerText);

        const timeBadge = document.createElement('span');
        timeBadge.className = 'unit-time';
        timeBadge.textContent = `⏱️ ${formatTime(getEffectiveTrainingTime(utype))}`;
        header.append(headerMain, timeBadge);

        const costs = document.createElement('div');
        costs.className = 'unit-costs';
        const costObj = defn.cost || { food: defn.food_cost, wood: 0, stone: 0, gold: 0 };
        [['food', '🌾'], ['wood', '🪵'], ['stone', '🪨'], ['gold', '💰']].forEach(([key, icon]) => {
            if (costObj[key] > 0) {
                const s = document.createElement('span');
                s.textContent = `${icon} ${costObj[key]}`;
                costs.appendChild(s);
            }
        });

        const stats = document.createElement('div');
        stats.className = 'unit-stats';
        const bsAtk = state.village.army[utype]?.attack_bonus || 0;
        const bsDef = state.village.army[utype]?.defense_bonus || 0;
        [
            `⚔️ ${defn.attack}${bsAtk ? `+${bsAtk}` : ''}`,
            `🛡️ ${defn.defense}${bsDef ? `+${bsDef}` : ''}`,
            `💰 ${defn.loot_capacity}`,
            `🏃 ${defn.speed}/m`,
            `🌾 -${defn.food_upkeep}/h`,
        ].forEach(label => {
            const s = document.createElement('span');
            s.textContent = label;
            stats.appendChild(s);
        });

        const controls = document.createElement('div');
        controls.className = 'unit-train-controls';

        const qtyInput = document.createElement('input');
        qtyInput.type = 'number';
        qtyInput.min = '1';
        qtyInput.max = '500';
        qtyInput.value = '1';
        qtyInput.className = 'unit-qty-input';

        const preset5 = document.createElement('button');
        preset5.className = 'qty-preset-btn';
        preset5.textContent = '×5';
        preset5.addEventListener('click', () => {
            qtyInput.value = '5';
            updateCardState();
        });

        const presetMax = document.createElement('button');
        presetMax.className = 'qty-preset-btn';
        presetMax.textContent = 'Max';
        presetMax.addEventListener('click', () => {
            qtyInput.value = String(Math.max(1, getMaxTrainable(utype)));
            updateCardState();
        });

        const trainBtn = document.createElement('button');
        trainBtn.className = 'train-btn';

        const reasonDiv = document.createElement('div');
        reasonDiv.className = 'unit-reason';

        const updateCardState = () => {
            const count = Math.max(1, parseInt(qtyInput.value, 10) || 1);
            const reason = getUnitBlockReason(utype, count);
            trainBtn.disabled = Boolean(reason);
            trainBtn.textContent = reason ? 'Locked' : `Train ×${count}`;
            reasonDiv.textContent = reason || '';
            reasonDiv.classList.toggle('hidden', !reason);
        };

        qtyInput.addEventListener('input', updateCardState);
        trainBtn.addEventListener('click', () => {
            const count = Math.max(1, parseInt(qtyInput.value, 10) || 1);
            trainUnit(utype, count);
        });

        controls.append(qtyInput, preset5, presetMax, trainBtn);
        card.append(header, costs, stats, controls, reasonDiv);
        updateCardState();
        elements.unitsList.appendChild(card);
    });
}

function renderQuickTargetSelect() {
    const villages = state.village.world_map || [];
    const previous = elements.attackTargetSelect.value;
    elements.attackTargetSelect.innerHTML = '<option value="">Select target from map...</option>';

    villages.forEach(v => {
        const opt = document.createElement('option');
        opt.value = v.name;
        const cdLabel = v.on_cooldown ? ` [CD ${formatTime(v.cooldown_remaining)}]` : '';
        opt.textContent = `T${v.tier} · ${v.name} (${v.distance}t, Def ${v.defense_power})${cdLabel}`;
        elements.attackTargetSelect.appendChild(opt);
    });

    if (previous) elements.attackTargetSelect.value = previous;
}

// Building Modal
function formatEffectsList(effects) {
    const lines = [];
    if (effects.food_production) lines.push(`🌾 Food Production: +${effects.food_production}/hr`);
    if (effects.wood_production) lines.push(`🪵 Wood Production: +${effects.wood_production}/hr`);
    if (effects.stone_production) lines.push(`🪨 Stone Production: +${effects.stone_production}/hr`);
    if (effects.gold_production) lines.push(`💰 Gold Production: +${effects.gold_production}/hr`);
    if (effects.storage_capacity) lines.push(`📦 Extra Storage: +${formatNumber(effects.storage_capacity)}`);
    if (effects.population_capacity) lines.push(`👥 Population Capacity: ${effects.population_capacity}`);
    if (effects.training_speed_bonus > 1.0) lines.push(`⚡ Training Speed: ${effects.training_speed_bonus.toFixed(2)}x`);
    if (effects.research_speed_bonus > 1.0) lines.push(`🔬 Research Speed: ${effects.research_speed_bonus.toFixed(2)}x`);
    if (effects.recruitment_slots) lines.push(`📋 Training Queue Slots: ${effects.recruitment_slots}`);
    if (effects.unit_attack_bonus) lines.push(`⚔️ Unit Attack Bonus: +${effects.unit_attack_bonus}`);
    if (effects.unit_defense_bonus) lines.push(`🛡️ Unit Defense Bonus: +${effects.unit_defense_bonus}`);
    if (effects.ranged_defense) lines.push(`🗼 Ranged Defense: +${effects.ranged_defense}`);
    if (effects.melee_damage_reduction) lines.push(`🌊 Melee Damage Reduction: ${(effects.melee_damage_reduction * 100).toFixed(0)}%`);
    return lines;
}

function openBuildingModal(btype) {
    const building = state.village.buildings[btype];
    const defn = state.buildings[btype];
    if (!building || !defn) return;

    state.openBuildingType = btype;
    elements.modalBuildingTitle.textContent = `${getBuildingIcon(btype)} ${defn.name}`;
    elements.modalBuildingContent.innerHTML = '';

    const est = getEstimatedResources();

    const desc = document.createElement('p');
    desc.style.cssText = 'color: var(--text-secondary); margin-bottom: 0.9rem; font-size: 0.9rem;';
    desc.textContent = defn.description;
    elements.modalBuildingContent.appendChild(desc);

    const lvlRow = document.createElement('div');
    lvlRow.style.marginBottom = '0.9rem';
    lvlRow.innerHTML = `<strong>Current Level:</strong> ${building.level} / ${defn.max_level}`;
    elements.modalBuildingContent.appendChild(lvlRow);

    if (building.level < defn.max_level) {
        const box = document.createElement('div');
        box.className = 'modal-box';

        const h4 = document.createElement('h4');
        h4.style.color = 'var(--accent-gold)';
        h4.textContent = `Next Level (${building.level + 1})`;
        box.appendChild(h4);

        const costGrid = document.createElement('div');
        costGrid.className = 'modal-cost-grid';
        [['food', '🌾 Food'], ['wood', '🪵 Wood'], ['stone', '🪨 Stone'], ['gold', '💰 Gold']].forEach(([key, label]) => {
            const need = building.next_level_cost[key];
            const span = document.createElement('span');
            span.className = est[key] + 1e-9 >= need ? 'cost-ok' : 'cost-missing';
            span.textContent = `${label}: ${formatNumber(need)}`;
            costGrid.appendChild(span);
        });
        box.appendChild(costGrid);

        const timeDiv = document.createElement('div');
        timeDiv.style.cssText = 'margin-bottom: 0.65rem; font-size: 0.85rem;';
        timeDiv.innerHTML = `<strong>Build Time:</strong> ${formatTime(building.next_level_time)}`;
        box.appendChild(timeDiv);

        const nextLines = formatEffectsList(building.next_level_effects || {});
        if (nextLines.length > 0) {
            const nextEffDiv = document.createElement('div');
            nextEffDiv.style.cssText = 'margin-bottom: 0.65rem; font-size: 0.8rem; color: var(--accent-green);';
            nextEffDiv.innerHTML = `<strong>At Level ${building.level + 1}:</strong><br>${nextLines.map(escapeHtml).join('<br>')}`;
            box.appendChild(nextEffDiv);
        }

        const prereqs = defn.prerequisites || {};
        if (Object.keys(prereqs).length > 0) {
            const prereqDiv = document.createElement('div');
            prereqDiv.style.cssText = 'margin-bottom: 0.75rem; font-size: 0.8rem;';
            const strong = document.createElement('strong');
            strong.textContent = 'Prerequisites:';
            prereqDiv.appendChild(strong);
            Object.entries(prereqs).forEach(([reqId, lvl]) => {
                const reqDef = state.buildings[reqId];
                const reqBuilding = state.village.buildings[reqId];
                const met = reqBuilding && reqBuilding.level >= lvl;
                const line = document.createElement('div');
                line.className = met ? 'cost-ok' : 'cost-missing';
                line.textContent = `${reqDef?.name || reqId} Lv.${lvl} ${met ? '✓' : `(current Lv.${reqBuilding?.level || 0}) ✗`}`;
                prereqDiv.appendChild(line);
            });
            box.appendChild(prereqDiv);
        }

        if (building.is_building) {
            const cancelBtn = document.createElement('button');
            cancelBtn.className = 'btn btn-danger btn-full';
            cancelBtn.textContent = `Cancel Upgrade (${formatTimeRemaining(building.build_finish_time)} left — 80% refund)`;
            cancelBtn.addEventListener('click', () => cancelBuilding(btype));
            box.appendChild(cancelBtn);
        } else {
            const buildBtn = document.createElement('button');
            buildBtn.className = 'btn btn-primary btn-full';
            buildBtn.disabled = !canBuild(btype);
            buildBtn.textContent = building.level === 0 ? 'Construct Level 1' : `Upgrade to Level ${building.level + 1}`;
            buildBtn.addEventListener('click', () => startBuilding(btype));
            box.appendChild(buildBtn);
        }

        elements.modalBuildingContent.appendChild(box);
    } else {
        const maxBox = document.createElement('div');
        maxBox.className = 'modal-box';
        maxBox.style.cssText = 'text-align: center; color: var(--accent-green); border-color: var(--accent-green);';
        maxBox.innerHTML = '<strong>Maximum Level Reached!</strong>';
        elements.modalBuildingContent.appendChild(maxBox);
    }

    const currentLines = formatEffectsList(building.current_effects || {});
    const effBox = document.createElement('div');
    const effTitle = document.createElement('h4');
    effTitle.style.cssText = 'color: var(--accent-gold); margin-bottom: 0.45rem;';
    effTitle.textContent = 'Current Effects';
    effBox.appendChild(effTitle);

    const effGrid = document.createElement('div');
    effGrid.className = 'effects-grid';
    if (currentLines.length === 0) {
        effGrid.textContent = 'Not built yet.';
    } else {
        currentLines.forEach(line => {
            const d = document.createElement('div');
            d.textContent = line;
            effGrid.appendChild(d);
        });
    }
    effBox.appendChild(effGrid);
    elements.modalBuildingContent.appendChild(effBox);

    openModal(elements.modalBuilding);
}

// Research Modal
async function openResearchModal() {
    try {
        const data = await api('/research');
        const techs = data.technologies || {};
        const active = data.active_research;
        const est = getEstimatedResources();

        elements.researchContent.innerHTML = '';

        if (active) {
            const banner = document.createElement('div');
            banner.className = 'modal-box';
            banner.style.borderColor = 'var(--accent-purple)';
            banner.innerHTML = `
                <div style="display:flex; justify-content:space-between; align-items:center; gap:0.5rem; flex-wrap:wrap;">
                    <strong>🔬 Currently researching ${escapeHtml(formatTechName(active.tech_type))} Lv.${active.target_level}</strong>
                    <span data-countdown-to="${active.finish_time}">${formatTimeRemaining(active.finish_time)}</span>
                </div>
            `;
            const cancelBtn = document.createElement('button');
            cancelBtn.className = 'btn btn-danger';
            cancelBtn.style.cssText = 'margin-top:0.6rem; padding:0.35rem 0.75rem; font-size:0.78rem;';
            cancelBtn.textContent = 'Cancel Research (80% Refund)';
            cancelBtn.addEventListener('click', cancelResearch);
            banner.appendChild(cancelBtn);
            elements.researchContent.appendChild(banner);
        }

        const list = document.createElement('div');
        list.className = 'tech-list';

        Object.values(techs).forEach(t => {
            const card = document.createElement('div');
            card.className = 'tech-card';

            const info = document.createElement('div');
            info.className = 'tech-card-info';
            info.innerHTML = `
                <div class="map-card-title">
                    <strong>${getTechIcon(t.tech_type)} ${escapeHtml(t.name)}</strong>
                    <span class="tier-badge">Lv. ${t.level} / ${t.max_level}</span>
                </div>
                <div style="font-size:0.8rem; color:var(--text-secondary); margin-bottom:0.25rem;">${escapeHtml(t.description)}</div>
                <div style="font-size:0.78rem; color:var(--accent-green); margin-bottom:0.35rem;">${escapeHtml(t.effect_label)}</div>
            `;

            if (t.level < t.max_level) {
                const c = t.next_level_cost;
                const costRow = document.createElement('div');
                costRow.className = 'building-info';
                costRow.innerHTML = `
                    <span class="building-time">⏱️ ${formatTime(t.next_level_time)}</span>
                    <span class="building-cost${est.food + 1e-9 < c.food ? ' insufficient' : ''}">🌾 ${formatNumber(c.food)}</span>
                    <span class="building-cost${est.wood + 1e-9 < c.wood ? ' insufficient' : ''}">🪵 ${formatNumber(c.wood)}</span>
                    <span class="building-cost${est.stone + 1e-9 < c.stone ? ' insufficient' : ''}">🪨 ${formatNumber(c.stone)}</span>
                    <span class="building-cost${est.gold + 1e-9 < c.gold ? ' insufficient' : ''}">💰 ${formatNumber(c.gold)}</span>
                `;
                info.appendChild(costRow);

                if (t.block_reason) {
                    const lock = document.createElement('div');
                    lock.className = 'building-lock-reason';
                    lock.textContent = `🔒 ${t.block_reason}`;
                    info.appendChild(lock);
                }
            }

            const btn = document.createElement('button');
            btn.className = 'btn btn-primary';
            btn.disabled = !t.can_research;
            btn.textContent = t.level >= t.max_level ? 'Maxed' : `Research Lv.${t.level + 1}`;
            btn.addEventListener('click', () => startResearch(t.tech_type));

            card.append(info, btn);
            list.appendChild(card);
        });

        elements.researchContent.appendChild(list);
        openModal(elements.modalResearch);
    } catch (e) {
        showNotification(e.message, 'error');
    }
}

// Dispatch Army Modal (Custom Unit Selection + Live Travel Time Preview)
function openDispatchModal(targetVillage) {
    elements.modalDispatchTitle.textContent = `⚔️ Raid ${targetVillage.name} (Tier ${targetVillage.tier})`;
    elements.dispatchContent.innerHTML = '';

    const standing = Object.entries(state.village.army).filter(([, u]) => u.count > 0);
    if (standing.length === 0) {
        elements.dispatchContent.innerHTML = '<p style="color:var(--text-muted);">No standing troops available in village.</p>';
        openModal(elements.modalDispatch);
        return;
    }

    const infoBox = document.createElement('div');
    infoBox.className = 'modal-box';
    let intelSummary = targetVillage.garrison
        ? Object.entries(targetVillage.garrison).map(([u, c]) => `${c}× ${formatUnitName(u)}`).join(', ')
        : 'Unscouted garrison — send Scouts first for tactical counters!';
    infoBox.innerHTML = `
        <div><strong>Target:</strong> ${escapeHtml(targetVillage.name)} (${targetVillage.coordinates[0]}, ${targetVillage.coordinates[1]}) · ${targetVillage.distance} tiles</div>
        <div style="font-size:0.82rem; color:var(--text-secondary); margin-top:0.25rem;"><strong>Intel:</strong> ${escapeHtml(intelSummary)}</div>
    `;
    elements.dispatchContent.appendChild(infoBox);

    const inputs = {};
    const rowsContainer = document.createElement('div');

    standing.forEach(([utype, unit]) => {
        const row = document.createElement('div');
        row.className = 'dispatch-unit-row';

        const left = document.createElement('div');
        left.style.cssText = 'display:flex; align-items:center; gap:0.6rem;';
        left.appendChild(createUnitAvatar(utype, 'md'));
        const leftText = document.createElement('div');
        leftText.innerHTML = `<strong>${escapeHtml(formatUnitName(utype))}</strong><br><span style="color:var(--text-muted); font-size:0.75rem;">avail: ${unit.count} · speed ${unit.speed}/m</span>`;
        left.appendChild(leftText);

        const right = document.createElement('div');
        right.style.cssText = 'display:flex; align-items:center; gap:0.4rem;';

        const inp = document.createElement('input');
        inp.type = 'number';
        inp.min = '0';
        inp.max = String(unit.count);
        inp.value = utype === UnitType.SCOUT ? '0' : String(unit.count);
        inp.className = 'unit-qty-input';
        inputs[utype] = inp;

        const maxBtn = document.createElement('button');
        maxBtn.className = 'qty-preset-btn';
        maxBtn.textContent = 'Max';
        maxBtn.addEventListener('click', () => {
            inp.value = String(unit.count);
            updatePreview();
        });

        inp.addEventListener('input', updatePreview);
        right.append(inp, maxBtn);
        row.append(left, right);
        rowsContainer.appendChild(row);
    });

    elements.dispatchContent.appendChild(rowsContainer);

    const previewBox = document.createElement('div');
    previewBox.className = 'modal-box';
    previewBox.style.marginTop = '0.75rem';
    elements.dispatchContent.appendChild(previewBox);

    const launchBtn = document.createElement('button');
    launchBtn.className = 'btn btn-danger btn-full';
    launchBtn.textContent = '⚔️ Dispatch Attack March';

    function collectSelection() {
        const selected = {};
        Object.entries(inputs).forEach(([utype, inp]) => {
            const val = Math.max(0, Math.min(state.village.army[utype].count, parseInt(inp.value, 10) || 0));
            if (val > 0) selected[utype] = val;
        });
        return selected;
    }

    function updatePreview() {
        const sel = collectSelection();
        const totalUnits = Object.values(sel).reduce((a, b) => a + b, 0);
        const bonuses = state.village.bonuses || {};
        const atkMult = bonuses.attack_multiplier || 1.0;
        const lootMult = bonuses.loot_multiplier || 1.0;
        const spdMult = bonuses.march_speed_multiplier || 1.0;

        let atkPower = 0;
        let lootCap = 0;
        let slowest = Infinity;
        Object.entries(sel).forEach(([utype, cnt]) => {
            const u = state.village.army[utype];
            const defn = state.units[utype];
            atkPower += u.total_attack * cnt * atkMult;
            lootCap += (defn?.loot_capacity || 0) * cnt * lootMult;
            slowest = Math.min(slowest, defn?.speed || 5);
        });

        const travelSec = totalUnits > 0
            ? Math.max(5, Math.round((targetVillage.distance / Math.max(0.5, slowest)) * 60 / spdMult))
            : 0;

        previewBox.innerHTML = `
            <div style="display:grid; grid-template-columns:1fr 1fr; gap:0.5rem; font-size:0.84rem;">
                <div>⚔️ <strong>Attack Power:</strong> ${formatNumber(Math.round(atkPower))}</div>
                <div>💰 <strong>Loot Capacity:</strong> ${formatNumber(Math.round(lootCap))}</div>
                <div>⏱️ <strong>One-Way March:</strong> ${totalUnits > 0 ? formatTime(travelSec) : '-'}</div>
                <div>🔄 <strong>Round Trip:</strong> ${totalUnits > 0 ? formatTime(travelSec * 2) : '-'}</div>
            </div>
        `;
        launchBtn.disabled = totalUnits <= 0;
    }

    launchBtn.addEventListener('click', async () => {
        const sel = collectSelection();
        await dispatchAttack(targetVillage.id, sel);
        closeModal(elements.modalDispatch);
        closeModal(elements.modalMap);
    });

    elements.dispatchContent.appendChild(launchBtn);
    updatePreview();
    openModal(elements.modalDispatch);
}

// World Map Modal
async function openMap() {
    try {
        const data = await api('/map');
        const myAttack = state.village?.total_attack || 0;
        const scoutCount = state.village?.army?.scout?.count || 0;

        elements.mapContent.innerHTML = '';

        const intro = document.createElement('div');
        intro.style.cssText = 'margin-bottom: 0.85rem; display: flex; justify-content: space-between; flex-wrap: wrap; gap: 0.5rem; font-size: 0.86rem;';
        intro.innerHTML = `
            <span><strong>Your Village:</strong> ${escapeHtml(data.current_village.name)} (${data.current_village.coordinates[0]}, ${data.current_village.coordinates[1]})</span>
            <span><strong>Standing Attack:</strong> <span style="color: var(--accent-gold);">${formatNumber(myAttack)}</span> · <strong>Scouts:</strong> ${scoutCount}</span>
        `;
        elements.mapContent.appendChild(intro);

        const list = document.createElement('div');
        list.className = 'map-list';

        data.nearby_villages.forEach(v => {
            const card = document.createElement('div');
            card.className = 'map-card';

            const info = document.createElement('div');
            info.className = 'map-card-info';

            const diffClass = myAttack > v.defense_power * 1.25
                ? 'easy'
                : (myAttack > v.defense_power ? 'medium' : 'hard');

            const intelBadgeHtml = v.intel_level > 0
                ? `<span class="intel-badge">👁️ Intel Lv.${v.intel_level}</span>`
                : `<span class="intel-badge unscouted">🌫️ Unscouted</span>`;

            const titleRow = document.createElement('div');
            titleRow.className = 'map-card-title';
            titleRow.innerHTML = `
                <span class="tier-badge">Tier ${v.tier}</span>
                <strong>${escapeHtml(v.name)}</strong>
                <span style="color: var(--text-muted); font-size: 0.76rem;">(${v.coordinates[0]}, ${v.coordinates[1]}) · ${v.distance}t</span>
                <span class="power-badge ${diffClass}">🛡️ Def ${v.intel_level >= 2 || v.tier === 1 ? formatNumber(v.defense_power) : '~' + formatNumber(Math.round(v.defense_power / 10) * 10)}</span>
                ${intelBadgeHtml}
            `;

            const ownerRow = document.createElement('div');
            ownerRow.style.cssText = 'font-size: 0.75rem; color: var(--text-muted);';
            ownerRow.textContent = `${v.owner} · Raided ${v.times_raided}×`;

            const lootRow = document.createElement('div');
            lootRow.className = 'map-loot-row';
            if (v.resources_hidden) {
                lootRow.innerHTML = '<span style="color:var(--text-muted);">🔒 Send Scouts to reveal exact resource stockpile &amp; garrison</span>';
            } else {
                lootRow.innerHTML = `
                    <span>🌾 ${formatNumber(Math.floor(v.resources.food))}</span>
                    <span>🪵 ${formatNumber(Math.floor(v.resources.wood))}</span>
                    <span>🪨 ${formatNumber(Math.floor(v.resources.stone))}</span>
                    <span>💰 ${formatNumber(Math.floor(v.resources.gold))}</span>
                `;
            }

            info.append(titleRow, ownerRow, lootRow);

            if (v.garrison) {
                const garRow = document.createElement('div');
                garRow.className = 'map-garrison-row';
                const garText = Object.entries(v.garrison).map(([u, c]) => `${c}× ${formatUnitName(u)}`).join(', ');
                let fortText = '';
                if (v.tower_level !== null && v.moat_level !== null) {
                    fortText = ` · 🗼 Tower Lv.${v.tower_level} · 🌊 Moat Lv.${v.moat_level}`;
                }
                garRow.textContent = `Garrison: ${garText}${fortText}`;
                info.appendChild(garRow);
            }

            const actions = document.createElement('div');
            actions.className = 'map-actions';

            const scoutBtn = document.createElement('button');
            scoutBtn.className = 'btn btn-secondary';
            scoutBtn.style.cssText = 'padding: 0.38rem 0.65rem; font-size: 0.78rem;';
            scoutBtn.disabled = scoutCount <= 0;
            scoutBtn.textContent = '👁️ Scout';
            scoutBtn.title = scoutCount > 0 ? 'Send Scout(s) to gather intel' : 'Train Scouts in Barracks first';
            scoutBtn.addEventListener('click', () => dispatchScout(v.id, Math.min(scoutCount, Math.max(1, v.tier))));

            const raidBtn = document.createElement('button');
            raidBtn.className = 'btn btn-danger';
            raidBtn.style.cssText = 'padding: 0.38rem 0.72rem; font-size: 0.78rem;';
            if (v.on_cooldown) {
                raidBtn.disabled = true;
                raidBtn.textContent = `⏳ ${formatTime(v.cooldown_remaining)}`;
            } else if (myAttack <= 0) {
                raidBtn.disabled = true;
                raidBtn.textContent = 'No Troops';
            } else {
                raidBtn.textContent = '⚔️ Attack';
                raidBtn.addEventListener('click', () => openDispatchModal(v));
            }

            actions.append(scoutBtn, raidBtn);
            card.append(info, actions);
            list.appendChild(card);
        });

        elements.mapContent.appendChild(list);
        openModal(elements.modalMap);
    } catch (e) {
        showNotification(e.message, 'error');
    }
}

// Reports Modal (Battles with Round-by-Round Logs + Espionage Reports)
async function openReportsModal(openNow = true) {
    try {
        const data = await api('/reports');
        const battles = data.reports || [];
        const scouts = data.scout_reports || [];
        elements.reportsContent.innerHTML = '';

        const list = document.createElement('div');
        list.className = 'reports-list';

        if (state.reportTab === 'battles') {
            if (battles.length === 0) {
                elements.reportsContent.innerHTML = '<p style="color: var(--text-muted); text-align: center; padding: 1.5rem;">No battles resolved yet. Launch a raid from the World Map!</p>';
            } else {
                battles.forEach(r => {
                    const card = document.createElement('div');
                    card.className = 'report-card';
                    const win = r.result === 'victory';
                    const when = new Date(r.timestamp * 1000).toLocaleTimeString();

                    const top = document.createElement('div');
                    top.className = 'report-card-top';
                    top.innerHTML = `
                        <div>
                            <span class="power-badge ${win ? 'easy' : 'hard'}">${win ? '🏆 Victory' : '💀 Defeat'}</span>
                            <strong> ${escapeHtml(r.target_name)}</strong>
                            <span class="tier-badge">T${r.target_tier}</span>
                            <span style="color: var(--text-muted); font-size: 0.74rem;">${when}</span>
                        </div>
                        <div class="map-loot-row" style="margin-top:0;">
                            <span>🌾 ${formatNumber(r.loot.food)}</span>
                            <span>🪵 ${formatNumber(r.loot.wood)}</span>
                            <span>🪨 ${formatNumber(r.loot.stone)}</span>
                            <span>💰 ${formatNumber(r.loot.gold)}</span>
                        </div>
                    `;

                    const atkLost = Object.entries(r.casualties_by_unit || {}).map(([u, c]) => `${c}× ${formatUnitName(u)}`).join(', ') || 'None';
                    const dfnLost = Object.entries(r.defender_casualties || {}).map(([u, c]) => `${c}× ${formatUnitName(u)}`).join(', ') || 'None';

                    const summary = document.createElement('div');
                    summary.style.cssText = 'font-size: 0.78rem; color: var(--text-secondary);';
                    summary.innerHTML = `
                        Atk ${formatNumber(r.attacker_power)} vs Def ${formatNumber(r.defender_power)} ·
                        Your Losses: <span style="color:${r.casualties > 0 ? 'var(--accent-red)' : 'var(--accent-green)'}">${escapeHtml(atkLost)}</span> ·
                        Enemy Losses: ${escapeHtml(dfnLost)}
                        ${r.tower_damage > 0 ? ` · 🗼 Tower Dmg: ${r.tower_damage}` : ''}
                        ${r.moat_reduction > 0 ? ` · 🌊 Moat: -${Math.round(r.moat_reduction * 100)}% melee` : ''}
                    `;

                    card.append(top, summary);

                    if (r.rounds && r.rounds.length > 0) {
                        const rLog = document.createElement('div');
                        rLog.className = 'round-log';
                        r.rounds.forEach(rd => {
                            const row = document.createElement('div');
                            row.className = 'round-row';
                            row.innerHTML = `
                                <span><strong>${escapeHtml(rd.phase)}:</strong> You dealt ${rd.attacker_damage} dmg · Enemy dealt ${rd.defender_damage} dmg</span>
                                <span>Remaining: You ${rd.attacker_remaining} vs Enemy ${rd.defender_remaining}</span>
                            `;
                            rLog.appendChild(row);
                        });
                        card.appendChild(rLog);
                    }

                    list.appendChild(card);
                });
                elements.reportsContent.appendChild(list);
            }
        } else {
            if (scouts.length === 0) {
                elements.reportsContent.innerHTML = '<p style="color: var(--text-muted); text-align: center; padding: 1.5rem;">No espionage missions completed yet. Train Scouts and spy on NPC villages!</p>';
            } else {
                scouts.forEach(s => {
                    const card = document.createElement('div');
                    card.className = 'report-card';
                    const when = new Date(s.timestamp * 1000).toLocaleTimeString();

                    const top = document.createElement('div');
                    top.className = 'report-card-top';
                    top.innerHTML = `
                        <div>
                            <span class="intel-badge">👁️ Intel Lv.${s.intel_level}</span>
                            <strong> ${escapeHtml(s.target_name)}</strong>
                            <span class="tier-badge">T${s.target_tier}</span>
                            <span style="color: var(--text-muted); font-size: 0.74rem;">${when}</span>
                        </div>
                        <span style="font-size:0.78rem; color:${s.scouts_lost > 0 ? 'var(--accent-red)' : 'var(--accent-green)'}">
                            Scouts: ${s.scouts_sent} sent, ${s.scouts_lost} lost
                        </span>
                    `;
                    card.appendChild(top);

                    const body = document.createElement('div');
                    body.style.cssText = 'font-size: 0.79rem; color: var(--text-secondary);';
                    if (s.intel_level === 0) {
                        body.textContent = 'Mission failed — scouts were intercepted before gathering intelligence. Send more scouts or research Spy Network.';
                    } else {
                        const parts = [];
                        if (s.resources) {
                            parts.push(`Resources: 🌾 ${s.resources.food} · 🪵 ${s.resources.wood} · 🪨 ${s.resources.stone} · 💰 ${s.resources.gold}`);
                        }
                        if (s.garrison) {
                            const gStr = Object.entries(s.garrison).map(([u, c]) => `${c}× ${formatUnitName(u)}`).join(', ');
                            parts.push(`Garrison: ${gStr} (Est. Def ${s.estimated_defense})`);
                        }
                        if (s.tower_level !== null && s.moat_level !== null) {
                            parts.push(`Fortifications: 🗼 Watchtower Lv.${s.tower_level} · 🌊 Moat Lv.${s.moat_level}`);
                        }
                        body.innerHTML = parts.map(escapeHtml).join('<br>');
                    }
                    card.appendChild(body);
                    list.appendChild(card);
                });
                elements.reportsContent.appendChild(list);
            }
        }

        if (openNow) openModal(elements.modalReports);
    } catch (e) {
        showNotification(e.message, 'error');
    }
}

// Game Actions
async function doTick(showToast = false) {
    try {
        elements.btnTick.disabled = true;
        elements.btnTick.textContent = '⏱️ Syncing...';
        const result = await api('/tick', { method: 'POST' });
        applyVillageState(result.state);
        if (showToast) showNotification('Village synced & saved', 'success');
    } catch (e) {
        showNotification(e.message, 'error');
    } finally {
        elements.btnTick.disabled = false;
        elements.btnTick.textContent = '⏱️ Sync';
    }
}

async function startBuilding(btype) {
    try {
        const result = await api('/build', {
            method: 'POST',
            body: JSON.stringify({ building_type: btype }),
        });
        state.openBuildingType = null;
        closeModal(elements.modalBuilding);
        applyVillageState(result.state);
        showNotification(result.message, 'success');
    } catch (e) {
        showNotification(e.message, 'error');
    }
}

async function cancelBuilding(btype) {
    try {
        const result = await api('/build/cancel', {
            method: 'POST',
            body: JSON.stringify({ building_type: btype }),
        });
        applyVillageState(result.state);
        showNotification(result.message, 'info');
    } catch (e) {
        showNotification(e.message, 'error');
    }
}

async function startResearch(techType) {
    try {
        const result = await api('/research', {
            method: 'POST',
            body: JSON.stringify({ tech_type: techType }),
        });
        applyVillageState(result.state);
        showNotification(result.message, 'success');
    } catch (e) {
        showNotification(e.message, 'error');
    }
}

async function cancelResearch() {
    try {
        const result = await api('/research/cancel', { method: 'POST' });
        applyVillageState(result.state);
        showNotification(result.message, 'info');
    } catch (e) {
        showNotification(e.message, 'error');
    }
}

async function trainUnit(utype, count = 1) {
    try {
        const result = await api('/train', {
            method: 'POST',
            body: JSON.stringify({ unit_type: utype, count }),
        });
        applyVillageState(result.state);
        showNotification(result.message, 'success');
    } catch (e) {
        showNotification(e.message, 'error');
    }
}

async function cancelTraining(orderId) {
    try {
        const result = await api('/train/cancel', {
            method: 'POST',
            body: JSON.stringify({ order_id: orderId }),
        });
        applyVillageState(result.state);
        showNotification(result.message, 'info');
    } catch (e) {
        showNotification(e.message, 'error');
    }
}

async function dispatchAttack(targetKey, units = null) {
    try {
        const body = { target_village: targetKey };
        if (units) body.units = units;
        const result = await api('/attack', {
            method: 'POST',
            body: JSON.stringify(body),
        });
        applyVillageState(result.state);
        showNotification(result.message, 'success');
    } catch (e) {
        showNotification(e.message, 'error');
    }
}

async function dispatchScout(targetKey, count = 1) {
    try {
        const result = await api('/scout', {
            method: 'POST',
            body: JSON.stringify({ target_village: targetKey, count }),
        });
        applyVillageState(result.state);
        closeModal(elements.modalMap);
        showNotification(result.message, 'info');
    } catch (e) {
        showNotification(e.message, 'error');
    }
}

async function recallMarch(marchId) {
    try {
        const result = await api('/march/recall', {
            method: 'POST',
            body: JSON.stringify({ march_id: marchId }),
        });
        applyVillageState(result.state);
        showNotification(result.message, 'info');
    } catch (e) {
        showNotification(e.message, 'error');
    }
}

function resolveQuickTarget() {
    const query = (elements.attackTarget.value || elements.attackTargetSelect.value || '').trim();
    if (!query) {
        showNotification('Select or enter a target village first', 'error');
        return null;
    }
    const found = (state.village?.world_map || []).find(
        v => v.name.toLowerCase() === query.toLowerCase() || v.id.toLowerCase() === query.toLowerCase()
    );
    return found || query;
}

function openQuickDispatch() {
    const target = resolveQuickTarget();
    if (!target) return;
    if (typeof target === 'object') {
        openDispatchModal(target);
    } else {
        dispatchAttack(target, null);
    }
}

function quickScout() {
    const target = resolveQuickTarget();
    if (!target) return;
    const key = typeof target === 'object' ? target.id : target;
    dispatchScout(key, 1);
}

function promptNewGame() {
    const name = prompt('Start a new village? Current progress will be reset.\nEnter village name:', state.village?.name || 'My Village');
    if (name && name.trim()) {
        startNewGame(name.trim());
    }
}

async function startNewGame(name) {
    try {
        const village = await api('/new-game', {
            method: 'POST',
            body: JSON.stringify({ village_name: name }),
        });
        applyVillageState(village, true);
        showNotification(`Founded ${village.name}!`, 'success');
    } catch (e) {
        showNotification(e.message, 'error');
    }
}

// Live 1-second UI loop + 20-second server sync
function startLiveLoop() {
    setInterval(() => {
        if (!state.village) return;

        renderResources();

        const nowSec = Date.now() / 1000;
        let needsSync = false;

        document.querySelectorAll('[data-countdown-to]').forEach(el => {
            const finish = Number(el.dataset.countdownTo);
            const rem = finish - nowSec;
            el.textContent = rem <= 0 ? 'Done!' : formatTime(Math.ceil(rem));
        });

        document.querySelectorAll('[data-progress-end]').forEach(el => {
            const start = Number(el.dataset.progressStart);
            const end = Number(el.dataset.progressEnd);
            const pct = Math.min(100, Math.max(0, ((nowSec - start) / Math.max(1, end - start)) * 100));
            el.style.width = `${pct.toFixed(1)}%`;
        });

        // Auto-sync whenever any build, training unit, research, or march reaches its milestone
        for (const b of Object.values(state.village.buildings)) {
            if (b.is_building && nowSec >= b.build_finish_time) {
                needsSync = true;
                break;
            }
        }
        if (!needsSync && state.village.active_research && nowSec >= state.village.active_research.finish_time) {
            needsSync = true;
        }
        if (!needsSync) {
            for (const o of (state.village.training_queue || [])) {
                if (nowSec >= o.next_unit_finish_time) {
                    needsSync = true;
                    break;
                }
            }
        }
        if (!needsSync) {
            for (const m of (state.village.marches || [])) {
                const targetTime = m.status === 'outbound' ? m.arrives_at : m.returns_at;
                if (nowSec >= targetTime) {
                    needsSync = true;
                    break;
                }
            }
        }

        if (needsSync) syncStateQuietly();
    }, 1000);

    setInterval(() => {
        if (state.village && !state.syncing) syncStateQuietly();
    }, 20000);
}

// Modal Helpers
function openModal(modal) {
    modal.classList.remove('hidden');
    document.body.style.overflow = 'hidden';
}

function closeModal(modal) {
    modal.classList.add('hidden');
    document.body.style.overflow = '';
}

function closeAllModals() {
    [
        elements.modalMap,
        elements.modalBuilding,
        elements.modalResearch,
        elements.modalDispatch,
        elements.modalReports,
    ].forEach(closeModal);
}

// Validation Helpers
function getPrerequisiteIssue(btype) {
    const defn = state.buildings[btype];
    if (!defn || !state.village) return null;
    const prereqs = defn.prerequisites || {};
    for (const [reqType, minLevel] of Object.entries(prereqs)) {
        const reqBuilding = state.village.buildings[reqType];
        if (!reqBuilding || reqBuilding.level < minLevel) {
            return `Requires ${formatBuildingName(reqType)} Lv.${minLevel}`;
        }
    }
    return null;
}

function canBuild(btype) {
    if (!state.village) return false;
    const building = state.village.buildings[btype];
    const defn = state.buildings[btype];
    if (!building || !defn || building.level >= defn.max_level || building.is_building) return false;
    if (getPrerequisiteIssue(btype)) return false;

    const cost = building.next_level_cost;
    const est = getEstimatedResources();
    const eps = 1e-9;
    return (
        est.food + eps >= cost.food &&
        est.wood + eps >= cost.wood &&
        est.stone + eps >= cost.stone &&
        est.gold + eps >= cost.gold
    );
}

// Icons & Formatters
function getBuildingIcon(btype) {
    const icons = {
        [BuildingType.FARM]: '🌾',
        [BuildingType.LUMBER_MILL]: '🪵',
        [BuildingType.QUARRY]: '🪨',
        [BuildingType.GOLD_MINE]: '⛏️',
        [BuildingType.WAREHOUSE]: '📦',
        [BuildingType.BARRACKS]: '🏰',
        [BuildingType.ARCHERY_RANGE]: '🏹',
        [BuildingType.STABLE]: '🐎',
        [BuildingType.BLACKSMITH]: '⚒️',
        [BuildingType.ACADEMY]: '🏛️',
        [BuildingType.TOWER]: '🗼',
        [BuildingType.MOAT]: '🌊',
    };
    return icons[btype] || '🏗️';
}

function getUnitImagePath(utype) {
    return `assets/units/${utype}.svg`;
}

function createUnitAvatar(utype, size = 'md') {
    const img = document.createElement('img');
    img.src = getUnitImagePath(utype);
    img.alt = formatUnitName(utype);
    img.className = `unit-avatar unit-avatar-${size}`;
    img.loading = 'lazy';
    return img;
}

function getUnitIcon(utype) {
    const icons = {
        [UnitType.SCOUT]: '👁️',
        [UnitType.PEASANT]: '👨‍🌾',
        [UnitType.WARRIOR]: '⚔️',
        [UnitType.PIKEMAN]: '🛡️',
        [UnitType.ARCHER]: '🏹',
        [UnitType.KNIGHT]: '🤺',
    };
    return icons[utype] || '⚔️';
}

function getTechIcon(ttype) {
    const icons = {
        weapons: '⚔️',
        armor: '🛡️',
        logistics: '📦',
        marching: '🏃',
        espionage: '👁️',
    };
    return icons[ttype] || '🔬';
}

function formatTechName(ttype) {
    const names = {
        weapons: 'Weapon Forging',
        armor: 'Reinforced Armor',
        logistics: 'Supply Wagons',
        marching: 'Forced March',
        espionage: 'Spy Network',
    };
    return names[ttype] || ttype;
}

function formatUnitName(utype) {
    const names = {
        [UnitType.SCOUT]: 'Scout',
        [UnitType.PEASANT]: 'Peasant',
        [UnitType.WARRIOR]: 'Warrior',
        [UnitType.PIKEMAN]: 'Pikeman',
        [UnitType.ARCHER]: 'Archer',
        [UnitType.KNIGHT]: 'Knight',
    };
    return names[utype] || utype;
}

function formatBuildingName(btype) {
    const names = {
        [BuildingType.FARM]: 'Farm',
        [BuildingType.LUMBER_MILL]: 'Lumber Mill',
        [BuildingType.QUARRY]: 'Quarry',
        [BuildingType.GOLD_MINE]: 'Gold Mine',
        [BuildingType.WAREHOUSE]: 'Warehouse',
        [BuildingType.BARRACKS]: 'Barracks',
        [BuildingType.ARCHERY_RANGE]: 'Archery Range',
        [BuildingType.STABLE]: 'Stable',
        [BuildingType.BLACKSMITH]: 'Blacksmith',
        [BuildingType.ACADEMY]: 'Academy',
        [BuildingType.TOWER]: 'Watchtower',
        [BuildingType.MOAT]: 'Moat',
    };
    return names[btype] || btype;
}

function formatNumber(num) {
    const n = Number(num) || 0;
    const abs = Math.abs(n);
    if (abs >= 1000000) return (n / 1000000).toFixed(1) + 'M';
    if (abs >= 10000) return (n / 1000).toFixed(1) + 'K';
    return Math.round(n).toLocaleString();
}

function formatTime(seconds) {
    const s = Math.max(0, Math.floor(seconds));
    if (s < 60) return `${s}s`;
    if (s < 3600) return `${Math.floor(s / 60)}m ${s % 60}s`;
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    return `${h}h ${m}m`;
}

function formatTimeRemaining(finishTime) {
    const remaining = finishTime - Date.now() / 1000;
    if (remaining <= 0) return 'Done!';
    return formatTime(Math.ceil(remaining));
}

function escapeHtml(str) {
    return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function showNotification(message, type = 'info') {
    const notif = document.createElement('div');
    notif.className = `notification ${type}`;
    notif.textContent = message;
    elements.notifications.appendChild(notif);

    setTimeout(() => {
        notif.style.animation = 'slideIn 0.25s ease reverse';
        setTimeout(() => notif.remove(), 250);
    }, 4000);
}

// Start
document.addEventListener('DOMContentLoaded', init);
