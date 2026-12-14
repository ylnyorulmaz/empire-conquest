/**
 * Empire Conquest - Frontend Application (v0.3.1 — Enhanced UI & UX)
 * Tactical multi-round combat, interactive 2D radar world map, Royal Advisor,
 * 1-click quick upgrades, live storage meters, custom unit & building SVGs.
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
    unreadReports: 0,
    advisorDismissed: false,
    unitQty: {},
    mapFilter: 'all',
    selectedMapVillageId: null,
    lastMapData: null,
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
        foodFill: document.getElementById('food-fill'),
        woodFill: document.getElementById('wood-fill'),
        stoneFill: document.getElementById('stone-fill'),
        goldFill: document.getElementById('gold-fill'),
        popFill: document.getElementById('pop-fill'),
        boxFood: document.getElementById('res-box-food'),
        boxWood: document.getElementById('res-box-wood'),
        boxStone: document.getElementById('res-box-stone'),
        boxGold: document.getElementById('res-box-gold'),
        storageCap: document.getElementById('storage-cap'),
        population: document.getElementById('population'),
        maxPopulation: document.getElementById('max-population'),
    },
    advisorBanner: document.getElementById('advisor-banner'),
    advisorTitle: document.getElementById('advisor-title'),
    advisorDesc: document.getElementById('advisor-desc'),
    advisorCta: document.getElementById('advisor-cta'),
    advisorDismiss: document.getElementById('advisor-dismiss'),
    buildingsReadyHint: document.getElementById('buildings-ready-hint'),
    buildingsList: document.getElementById('buildings-list'),
    buildingSlots: document.getElementById('building-slots'),
    marchesPanel: document.getElementById('marches-panel'),
    marchesCount: document.getElementById('marches-count'),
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
    btnMapTop: document.getElementById('btn-map-top'),
    btnMapInline: document.getElementById('btn-map-inline'),
    btnResearch: document.getElementById('btn-research'),
    researchDot: document.getElementById('research-dot'),
    btnReports: document.getElementById('btn-reports'),
    reportsBadge: document.getElementById('reports-badge'),
    btnTick: document.getElementById('btn-tick'),
    btnHelp: document.getElementById('btn-help'),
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
    modalHelp: document.getElementById('modal-help'),
    closeMap: document.getElementById('close-map'),
    closeBuilding: document.getElementById('close-building'),
    closeResearch: document.getElementById('close-research'),
    closeDispatch: document.getElementById('close-dispatch'),
    closeReports: document.getElementById('close-reports'),
    closeHelp: document.getElementById('close-help'),
    mapContent: document.getElementById('map-content'),
    modalBuildingTitle: document.getElementById('modal-building-title'),
    modalBuildingContent: document.getElementById('modal-building-content'),
    researchContent: document.getElementById('research-content'),
    modalDispatchTitle: document.getElementById('modal-dispatch-title'),
    dispatchContent: document.getElementById('dispatch-content'),
    reportsContent: document.getElementById('reports-content'),
    notifications: document.getElementById('notifications'),
};

let currentAdvisorAction = null;

// Initialize
async function init() {
    setupEventListeners();
    await Promise.all([loadUnits(), loadBuildings()]);
    await loadState(true);
    startLiveLoop();
    showNotification('Welcome to Empire Conquest! Press ? for shortcuts.', 'info');
}

function isTypingInInput(target) {
    if (!target) return false;
    const tag = target.tagName;
    return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable;
}

function setupEventListeners() {
    elements.categoryBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            selectBuildingCategory(btn.dataset.category);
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

    elements.btnMapTop.addEventListener('click', openMap);
    elements.btnMapInline.addEventListener('click', openMap);
    elements.btnMap.addEventListener('click', openMap);
    elements.btnResearch.addEventListener('click', openResearchModal);
    elements.btnReports.addEventListener('click', () => openReportsModal(true));
    elements.btnTick.addEventListener('click', () => doTick(true));
    elements.btnHelp.addEventListener('click', () => openModal(elements.modalHelp));
    elements.btnNewGame.addEventListener('click', promptNewGame);
    elements.btnScout.addEventListener('click', quickScout);
    elements.btnAttack.addEventListener('click', openQuickDispatch);

    elements.advisorCta.addEventListener('click', () => {
        if (typeof currentAdvisorAction === 'function') currentAdvisorAction();
    });
    elements.advisorDismiss.addEventListener('click', () => {
        state.advisorDismissed = true;
        elements.advisorBanner.classList.add('hidden');
    });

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
    elements.closeHelp.addEventListener('click', () => closeModal(elements.modalHelp));

    [
        elements.modalMap,
        elements.modalBuilding,
        elements.modalResearch,
        elements.modalDispatch,
        elements.modalReports,
        elements.modalHelp,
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
        const key = e.key.toLowerCase();
        if (key === 't') doTick(true);
        else if (key === 'm') openMap();
        else if (key === 'r') openResearchModal();
        else if (key === 'l') openReportsModal(true);
        else if (e.key === '?') {
            if (elements.modalHelp.classList.contains('hidden')) openModal(elements.modalHelp);
            else closeModal(elements.modalHelp);
        } else if (key === 's' && (e.ctrlKey || e.metaKey)) {
            e.preventDefault();
            doTick(true);
        }
    });
}

function selectBuildingCategory(cat) {
    currentCategory = cat;
    elements.categoryBtns.forEach(b => {
        b.classList.toggle('active', b.dataset.category === cat);
    });
    renderBuildings();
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

function updateReportsBadge() {
    if (state.unreadReports > 0) {
        elements.reportsBadge.textContent = String(state.unreadReports);
        elements.reportsBadge.classList.remove('hidden');
    } else {
        elements.reportsBadge.classList.add('hidden');
    }
}

function applyVillageState(village, isInitial = false) {
    const battles = village.battle_reports || [];
    const scouts = village.scout_reports || [];

    if (isInitial) {
        state.knownBattleIds = new Set(battles.map(r => r.report_id));
        state.knownScoutIds = new Set(scouts.map(r => r.report_id));
        state.unreadReports = 0;
    } else {
        let newCount = 0;
        battles.forEach(r => {
            if (!state.knownBattleIds.has(r.report_id)) {
                state.knownBattleIds.add(r.report_id);
                newCount += 1;
                const win = r.result === 'victory';
                showNotification(
                    win
                        ? `🏆 Victory at ${r.target_name}! Army returning with loot.`
                        : `💀 Defeat at ${r.target_name} (${r.casualties} casualties).`,
                    win ? 'success' : 'error'
                );
            }
        });
        scouts.forEach(s => {
            if (!state.knownScoutIds.has(s.report_id)) {
                state.knownScoutIds.add(s.report_id);
                newCount += 1;
                showNotification(
                    s.intel_level > 0
                        ? `👁️ Scout report ready for ${s.target_name} (Intel Lv.${s.intel_level})!`
                        : `⚠️ Scouts were caught at ${s.target_name}!`,
                    s.intel_level > 0 ? 'info' : 'error'
                );
            }
        });
        if (newCount > 0 && elements.modalReports.classList.contains('hidden')) {
            state.unreadReports += newCount;
        }
    }

    updateReportsBadge();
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
    renderAdvisor();
    renderMarches();
    renderActiveResearch();
    renderActiveBuilds();
    renderCategoryBadges();
    renderBuildings();
    renderBuildingSlots();
    renderArmy();
    renderTrainingQueue();
    renderUnits();
    renderQuickTargetSelect();
    updateDocumentTitle();
}

function renderResources() {
    if (!state.village) return;
    const est = getEstimatedResources();
    const rates = state.village.production_per_hour || {};
    const cap = state.village.storage_capacity || 2000;

    const updateRes = (key, label, el, rateEl, fillEl, boxEl) => {
        const raw = est[key];
        const val = Math.floor(raw + 1e-9);
        const pct = Math.min(100, (raw / Math.max(1, cap)) * 100);
        el.textContent = formatNumber(val);
        el.classList.toggle('capped', val >= cap);

        const rate = Math.round(rates[key] || 0);
        rateEl.textContent = `${rate >= 0 ? '+' : ''}${formatNumber(rate)}/h`;
        rateEl.classList.toggle('negative', rate < 0);
        rateEl.classList.toggle('muted', rate === 0);

        fillEl.style.width = `${pct.toFixed(1)}%`;
        fillEl.classList.toggle('full', pct >= 98);
        fillEl.classList.toggle('warn', pct >= 85 && pct < 98);

        let fullInfo = val >= cap ? 'Storage full — upgrade Warehouse!' : '';
        if (!fullInfo && rate > 0) {
            const hrsLeft = (cap - raw) / rate;
            fullInfo = `Full in ${formatTime(Math.round(hrsLeft * 3600))}`;
        }
        boxEl.title = `${label}: ${Math.floor(raw).toLocaleString()} / ${cap.toLocaleString()} (${rate >= 0 ? '+' : ''}${rate}/h)${fullInfo ? ' · ' + fullInfo : ''}`;
    };

    updateRes('food', 'Food', elements.resources.food, elements.resources.foodRate, elements.resources.foodFill, elements.resources.boxFood);
    updateRes('wood', 'Wood', elements.resources.wood, elements.resources.woodRate, elements.resources.woodFill, elements.resources.boxWood);
    updateRes('stone', 'Stone', elements.resources.stone, elements.resources.stoneRate, elements.resources.stoneFill, elements.resources.boxStone);
    updateRes('gold', 'Gold', elements.resources.gold, elements.resources.goldRate, elements.resources.goldFill, elements.resources.boxGold);

    elements.resources.storageCap.textContent = formatNumber(cap);
    elements.resources.population.textContent = state.village.population;
    elements.resources.maxPopulation.textContent = state.village.max_population;
    const popPct = Math.min(100, (state.village.population / Math.max(1, state.village.max_population)) * 100);
    elements.resources.popFill.style.width = `${popPct.toFixed(1)}%`;
    elements.resources.popFill.classList.toggle('warn', popPct >= 85 && popPct < 100);
    elements.resources.popFill.classList.toggle('full', popPct >= 100);
}

function renderVillageInfo() {
    elements.villageName.textContent = state.village.name;
    elements.villageCoords.textContent = `(${state.village.coordinates[0]}, ${state.village.coordinates[1]})`;
    const upkeep = Math.round(state.village.production_per_hour?.food_upkeep || 0);
    const gross = Math.round(state.village.production_per_hour?.food_gross || 0);
    elements.villageUpkeep.textContent = `Food: +${gross}/h gross · -${upkeep}/h army upkeep · Warehouse Cap: ${formatNumber(state.village.storage_capacity)}`;
}

/** Dynamic Kingdom Advisor — guides player through optimal medieval progression */
function renderAdvisor() {
    if (state.advisorDismissed || !state.village) {
        elements.advisorBanner.classList.add('hidden');
        return;
    }

    const b = state.village.buildings;
    const standing = Object.values(state.village.army).reduce((s, u) => s + u.count, 0);
    const scouts = state.village.army.scout?.count || 0;
    const totalMarches = (state.village.marches || []).length;
    const totalBattles = (state.village.battle_reports || []).length;
    const totalScouts = (state.village.scout_reports || []).length;
    const est = getEstimatedResources();
    const cap = state.village.storage_capacity || 2000;

    let advice = null;

    if (est.food >= cap * 0.95 || est.wood >= cap * 0.95) {
        advice = {
            title: 'Warehouse Nearly Full!',
            desc: 'Your stockpiles are hitting storage capacity. Spend resources or upgrade your Warehouse to avoid losing production.',
            cta: 'Upgrade Warehouse',
            action: () => openBuildingModal(BuildingType.WAREHOUSE),
        };
    } else if (b.barracks.level === 0 && !b.barracks.is_building) {
        advice = {
            title: 'Step 1: Construct a Barracks',
            desc: 'Build a Barracks to unlock Scouts, Peasants, Warriors, and Pikemen for raiding nearby villages.',
            cta: 'Open Barracks',
            action: () => openBuildingModal(BuildingType.BARRACKS),
        };
    } else if (b.gold_mine.level === 0 && !b.gold_mine.is_building) {
        advice = {
            title: 'Step 2: Establish a Gold Mine',
            desc: 'Gold funds elite units, Scouts, and Royal Academy technologies. Build a Gold Mine for steady income.',
            cta: 'Open Gold Mine',
            action: () => openBuildingModal(BuildingType.GOLD_MINE),
        };
    } else if (b.barracks.level > 0 && standing === 0 && (state.village.training_queue || []).length === 0 && totalMarches === 0) {
        advice = {
            title: 'Step 3: Recruit Your First Troops',
            desc: 'Train a few Warriors or Peasants (and 1–2 Scouts) in the Recruit Troops panel on the right to start raiding.',
            cta: 'Focus Recruit',
            action: () => elements.unitsList.scrollIntoView({ behavior: 'smooth', block: 'start' }),
        };
    } else if (scouts > 0 && totalScouts === 0 && totalMarches === 0) {
        advice = {
            title: 'Reconnaissance Ready!',
            desc: 'You have Scouts standing by. Open the Tactical World Map and spy on Tier 2+ villages to uncover their garrisons before attacking.',
            cta: 'Open World Map',
            action: openMap,
        };
    } else if (standing >= 5 && totalBattles === 0 && totalMarches === 0) {
        advice = {
            title: 'Ready for Your First Raid!',
            desc: 'Bandit Outpost at (3, 2) is lightly defended and rich in starter resources. Dispatch an attack march to plunder it!',
            cta: 'Open World Map',
            action: openMap,
        };
    } else if (b.academy.level === 0 && !b.academy.is_building && b.farm.level >= 2 && b.lumber_mill.level >= 2) {
        advice = {
            title: 'Unlock the Royal Academy',
            desc: 'Build an Academy to research Supply Wagons (+loot), Forced March (+speed), and Spy Network (+intel depth).',
            cta: 'Open Academy',
            action: () => openBuildingModal(BuildingType.ACADEMY),
        };
    } else if ((b.blacksmith.level > 0 || b.academy.level > 0) && !state.village.active_research) {
        advice = {
            title: 'Research Slot Idle',
            desc: 'Your scholars are idle! Start a technology upgrade to boost army Attack, Defense, Loot, Speed, or Espionage.',
            cta: 'Open Research',
            action: openResearchModal,
        };
    }

    if (!advice) {
        elements.advisorBanner.classList.add('hidden');
        return;
    }

    elements.advisorTitle.textContent = advice.title;
    elements.advisorDesc.textContent = advice.desc;
    elements.advisorCta.textContent = advice.cta;
    currentAdvisorAction = advice.action;
    elements.advisorBanner.classList.remove('hidden');
}

function renderCategoryBadges() {
    let totalReady = 0;
    Object.entries(BUILDING_CATEGORIES).forEach(([cat, btypes]) => {
        const count = btypes.filter(bt => canBuild(bt)).length;
        totalReady += count;
        const badge = document.querySelector(`[data-cat-badge="${cat}"]`);
        if (badge) {
            badge.textContent = String(count);
            badge.classList.toggle('hidden', count === 0);
        }
    });
    elements.buildingsReadyHint.textContent = totalReady > 0 ? `${totalReady} ready` : '';
}

function renderMarches() {
    const marches = state.village.marches || [];
    if (marches.length === 0) {
        elements.marchesPanel.classList.add('hidden');
        elements.marchesList.innerHTML = '';
        return;
    }

    elements.marchesPanel.classList.remove('hidden');
    elements.marchesCount.textContent = `${marches.length} active`;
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
        const dirText = isOut ? `Marching → ${m.target_name}` : `Returning ← ${m.target_name}`;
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
        let subText = `Force: ${unitSummary}`;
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
        elements.researchDot.classList.add('hidden');
        return;
    }

    elements.activeResearchPanel.classList.remove('hidden');
    elements.activeResearchList.innerHTML = '';
    elements.researchDot.classList.remove('hidden');

    const nowSec = Date.now() / 1000;
    const totalDur = Math.max(1, active.finish_time - active.started_at);
    const pct = Math.min(100, Math.max(0, ((nowSec - active.started_at) / totalDur) * 100));

    const item = document.createElement('div');
    item.className = 'queue-item';

    const header = document.createElement('div');
    header.className = 'queue-item-header';

    const title = document.createElement('strong');
    title.textContent = `${getTechIcon(active.tech_type)} ${formatTechName(active.tech_type)} → Lv.${active.target_level}`;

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

        const titleWrap = document.createElement('div');
        titleWrap.style.cssText = 'display:flex; align-items:center; gap:0.45rem;';
        titleWrap.appendChild(createBuildingAvatar(btype, 'sm'));
        const title = document.createElement('strong');
        title.textContent = `${defn?.name || btype} → Lv.${building.level + 1}`;
        titleWrap.appendChild(title);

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
        header.append(titleWrap, meta);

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

function getShortBuildingEffect(building) {
    const eff = building.level > 0 ? building.current_effects : building.next_level_effects;
    if (!eff) return '';
    const prefix = building.level > 0 ? '' : 'Lv.1: ';
    if (eff.food_production) return `${prefix}+${eff.food_production} food/h · ${eff.population_capacity} pop`;
    if (eff.wood_production) return `${prefix}+${eff.wood_production} wood/h`;
    if (eff.stone_production) return `${prefix}+${eff.stone_production} stone/h`;
    if (eff.gold_production) return `${prefix}+${eff.gold_production} gold/h`;
    if (eff.storage_capacity) return `${prefix}+${formatNumber(eff.storage_capacity)} storage`;
    if (eff.training_speed_bonus > 1) return `${prefix}${eff.training_speed_bonus.toFixed(2)}× train speed`;
    if (eff.recruitment_slots) return `${prefix}${eff.recruitment_slots} queue slots`;
    if (eff.research_speed_bonus >= 1 && building.building_type === BuildingType.ACADEMY) return `${prefix}${eff.research_speed_bonus.toFixed(2)}× research speed`;
    if (eff.unit_attack_bonus) return `${prefix}+${eff.unit_attack_bonus} Atk / +${eff.unit_defense_bonus} Def`;
    if (eff.ranged_defense) return `${prefix}+${eff.ranged_defense} ranged defense`;
    if (eff.melee_damage_reduction) return `${prefix}-${Math.round(eff.melee_damage_reduction * 100)}% enemy melee`;
    return '';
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
        const buildable = canBuild(btype);

        const card = document.createElement('div');
        card.className = `building-card${building.is_building ? ' building' : ''}${prereqIssue ? ' locked' : ''}${buildable ? ' upgrade-ready' : ''}`;

        const top = document.createElement('div');
        top.className = 'building-card-top';
        top.appendChild(createBuildingAvatar(btype, 'md'));

        const titleWrap = document.createElement('div');
        titleWrap.className = 'building-card-title-wrap';

        const h3 = document.createElement('h3');
        const nameSpan = document.createElement('span');
        nameSpan.textContent = defn.name;
        const lvlSpan = document.createElement('span');
        lvlSpan.className = `building-level${building.level === 0 ? ' empty' : ''}`;
        lvlSpan.textContent = building.level > 0 ? `Lv.${building.level}` : 'Unbuilt';
        h3.append(nameSpan, lvlSpan);

        const effSpan = document.createElement('div');
        effSpan.className = 'building-card-effect';
        effSpan.textContent = getShortBuildingEffect(building);

        titleWrap.append(h3, effSpan);
        top.appendChild(titleWrap);
        card.appendChild(top);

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
                    badge.textContent = `${icon}${formatNumber(amt)}`;
                    info.appendChild(badge);
                }
            });

            if (buildable) {
                const quickBtn = document.createElement('button');
                quickBtn.className = 'btn-quick-upgrade';
                quickBtn.textContent = building.level === 0 ? 'Build' : `▲ Lv.${building.level + 1}`;
                quickBtn.title = `Start upgrading ${defn.name} immediately`;
                quickBtn.addEventListener('click', (e) => {
                    e.stopPropagation();
                    startBuilding(btype);
                });
                info.appendChild(quickBtn);
            }
        } else {
            const maxSpan = document.createElement('span');
            maxSpan.style.color = 'var(--accent-green)';
            maxSpan.textContent = '★ Max Level';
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
            status.style.cssText = 'margin-top: 0.42rem; font-size: 0.73rem; color: var(--accent-blue);';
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

        const ready = canBuild(btype);
        const slot = document.createElement('div');
        slot.className = [
            'building-slot',
            building.level > 0 ? 'occupied' : 'unbuilt',
            building.is_building ? 'constructing' : '',
            ready ? 'upgrade-ready' : '',
        ].filter(Boolean).join(' ');

        if (ready) {
            const dot = document.createElement('span');
            dot.className = 'slot-ready-dot';
            dot.title = 'Resources & prerequisites ready to upgrade!';
            slot.appendChild(dot);
        }

        slot.appendChild(createBuildingAvatar(btype, 'lg'));

        const name = document.createElement('div');
        name.className = 'slot-name';
        name.textContent = defn.name;

        const level = document.createElement('div');
        level.className = 'slot-level';
        level.textContent = building.level > 0 ? `Level ${building.level}` : 'Not Built';

        slot.append(name, level);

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
        empty.textContent = 'No standing troops in village. Recruit Scouts or soldiers to spy and raid!';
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
        qtyInput.value = String(state.unitQty[utype] || 1);
        qtyInput.className = 'unit-qty-input';
        qtyInput.setAttribute('aria-label', `${formatUnitName(utype)} quantity`);

        const preset5 = document.createElement('button');
        preset5.className = 'qty-preset-btn';
        preset5.textContent = '×5';
        preset5.addEventListener('click', () => {
            state.unitQty[utype] = 5;
            qtyInput.value = '5';
            updateCardState();
        });

        const presetMax = document.createElement('button');
        presetMax.className = 'qty-preset-btn';
        presetMax.textContent = 'Max';
        presetMax.addEventListener('click', () => {
            const m = Math.max(1, getMaxTrainable(utype));
            state.unitQty[utype] = m;
            qtyInput.value = String(m);
            updateCardState();
        });

        const trainBtn = document.createElement('button');
        trainBtn.className = 'train-btn';

        const reasonDiv = document.createElement('div');
        reasonDiv.className = 'unit-reason';

        const updateCardState = () => {
            const count = Math.max(1, parseInt(qtyInput.value, 10) || 1);
            state.unitQty[utype] = count;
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

/** Update browser tab title with shortest active countdown */
function updateDocumentTitle() {
    if (!state.village) return;
    const nowSec = Date.now() / 1000;
    const deadlines = [];

    Object.values(state.village.buildings).forEach(b => {
        if (b.is_building && b.build_finish_time > nowSec) deadlines.push(b.build_finish_time);
    });
    if (state.village.active_research && state.village.active_research.finish_time > nowSec) {
        deadlines.push(state.village.active_research.finish_time);
    }
    (state.village.marches || []).forEach(m => {
        const t = m.status === 'outbound' ? m.arrives_at : m.returns_at;
        if (t > nowSec) deadlines.push(t);
    });

    if (deadlines.length > 0) {
        const soonest = Math.min(...deadlines);
        document.title = `[${formatTime(Math.ceil(soonest - nowSec))}] Empire Conquest`;
    } else {
        document.title = 'Empire Conquest — Medieval Strategy';
    }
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
    if (effects.training_speed_bonus > 1.0) lines.push(`⚡ Training Speed: ${effects.training_speed_bonus.toFixed(2)}×`);
    if (effects.research_speed_bonus > 1.0) lines.push(`🔬 Research Speed: ${effects.research_speed_bonus.toFixed(2)}×`);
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
    elements.modalBuildingTitle.textContent = defn.name;
    elements.modalBuildingContent.innerHTML = '';

    const est = getEstimatedResources();

    const hero = document.createElement('div');
    hero.style.cssText = 'display:flex; align-items:center; gap:0.9rem; margin-bottom:1rem;';
    hero.appendChild(createBuildingAvatar(btype, 'lg'));
    const heroText = document.createElement('div');
    heroText.innerHTML = `
        <div style="font-size:0.9rem; color:var(--text-secondary); margin-bottom:0.25rem;">${escapeHtml(defn.description)}</div>
        <div style="font-size:0.84rem;"><strong>Current Level:</strong> ${building.level} / ${defn.max_level}</div>
    `;
    hero.appendChild(heroText);
    elements.modalBuildingContent.appendChild(hero);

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
            cancelBtn.className = 'btn btn-danger btn-sm';
            cancelBtn.style.marginTop = '0.55rem';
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

// Dispatch Army Modal (Custom Unit Selection + Presets + Win Confidence + Counter Tips)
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
        : 'Unscouted garrison — send Scouts first to uncover unit composition & fortifications!';
    let fortSummary = (targetVillage.tower_level !== null && targetVillage.moat_level !== null)
        ? ` · 🗼 Watchtower Lv.${targetVillage.tower_level} · 🌊 Moat Lv.${targetVillage.moat_level}`
        : '';
    infoBox.innerHTML = `
        <div><strong>Target:</strong> ${escapeHtml(targetVillage.name)} (${targetVillage.coordinates[0]}, ${targetVillage.coordinates[1]}) · ${targetVillage.distance} tiles · 🛡️ Est. Def ${formatNumber(targetVillage.defense_power)}</div>
        <div style="font-size:0.81rem; color:var(--text-secondary); margin-top:0.28rem;"><strong>Intel:</strong> ${escapeHtml(intelSummary + fortSummary)}</div>
    `;
    elements.dispatchContent.appendChild(infoBox);

    const presets = document.createElement('div');
    presets.className = 'dispatch-presets';
    const inputs = {};

    const addPreset = (label, fn) => {
        const b = document.createElement('button');
        b.className = 'btn btn-secondary btn-sm';
        b.textContent = label;
        b.addEventListener('click', () => {
            fn();
            updatePreview();
        });
        presets.appendChild(b);
    };

    addPreset('⚔️ All Combat', () => {
        Object.entries(inputs).forEach(([u, inp]) => {
            inp.value = u === UnitType.SCOUT ? '0' : String(state.village.army[u].count);
        });
    });
    addPreset('🐎 Fast Cavalry Only', () => {
        Object.entries(inputs).forEach(([u, inp]) => {
            inp.value = u === UnitType.KNIGHT ? String(state.village.army[u].count) : '0';
        });
    });
    addPreset('✕ Clear', () => {
        Object.values(inputs).forEach(inp => { inp.value = '0'; });
    });
    elements.dispatchContent.appendChild(presets);

    const rowsContainer = document.createElement('div');
    standing.forEach(([utype, unit]) => {
        const row = document.createElement('div');
        row.className = 'dispatch-unit-row';

        const left = document.createElement('div');
        left.style.cssText = 'display:flex; align-items:center; gap:0.6rem;';
        left.appendChild(createUnitAvatar(utype, 'md'));
        const leftText = document.createElement('div');
        leftText.innerHTML = `<strong>${escapeHtml(formatUnitName(utype))}</strong><br><span style="color:var(--text-muted); font-size:0.74rem;">avail: ${unit.count} · atk ${unit.total_attack} · speed ${unit.speed}/m</span>`;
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
    previewBox.style.marginTop = '0.7rem';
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

        const ratio = atkPower / Math.max(1, targetVillage.defense_power);
        const confPct = Math.min(100, Math.round(ratio * 55));
        let confText = 'Risky — Likely Defeat';
        let confColor = 'var(--accent-red)';
        if (ratio >= 1.45) { confText = 'Decisive Victory Expected'; confColor = 'var(--accent-green)'; }
        else if (ratio >= 1.05) { confText = 'Favorable Odds (Moderate Losses)'; confColor = 'var(--accent-orange)'; }
        else if (totalUnits === 0) { confText = 'Select troops to march'; confColor = 'var(--text-muted)'; }

        // Tactical counter hints when enemy garrison is known
        const tips = [];
        const gar = targetVillage.garrison || {};
        if (gar.knight > 0) {
            if (sel.pikeman > 0) tips.push({ cls: 'counter-tip-good', text: '✓ Your Pikemen counter Enemy Knights (+60% attack).' });
            else tips.push({ cls: 'counter-tip-warn', text: '⚠️ Enemy fields Knights — bringing Pikemen gives +60% bonus!' });
        }
        if (gar.archer > 0) {
            if (sel.knight > 0) tips.push({ cls: 'counter-tip-good', text: '✓ Your Knights counter Enemy Archers (+50% attack).' });
            else tips.push({ cls: 'counter-tip-warn', text: '⚠️ Enemy fields Archers — Knights (+50%) or Warriors (+25%) excel here.' });
        }
        if ((targetVillage.moat_level || 0) > 0) {
            if (sel.archer > 0) tips.push({ cls: 'counter-tip-good', text: `✓ Your Archers bypass the Enemy Moat (Lv.${targetVillage.moat_level})!` });
            else tips.push({ cls: 'counter-tip-warn', text: `⚠️ Enemy Moat Lv.${targetVillage.moat_level} reduces melee damage — Archers ignore Moats.` });
        }

        previewBox.innerHTML = `
            <div style="display:grid; grid-template-columns:1fr 1fr; gap:0.5rem; font-size:0.84rem;">
                <div>⚔️ <strong>Attack Power:</strong> ${formatNumber(Math.round(atkPower))}</div>
                <div>💰 <strong>Loot Capacity:</strong> ${formatNumber(Math.round(lootCap))}</div>
                <div>⏱️ <strong>One-Way March:</strong> ${totalUnits > 0 ? formatTime(travelSec) : '-'}</div>
                <div>🔄 <strong>Round Trip:</strong> ${totalUnits > 0 ? formatTime(travelSec * 2) : '-'}</div>
            </div>
            <div class="confidence-bar-wrap">
                <div class="confidence-label">
                    <span>Battle Outlook</span>
                    <strong style="color:${confColor};">${confText}</strong>
                </div>
                <div class="progress-track">
                    <div class="progress-fill" style="width:${confPct}%; background:${confColor};"></div>
                </div>
            </div>
            ${tips.length > 0 ? `<div class="counter-tips">${tips.map(t => `<div class="${t.cls}">${escapeHtml(t.text)}</div>`).join('')}</div>` : ''}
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

// Interactive 2D Tactical Radar + World Map Modal
function buildRadarSvg(data) {
    const svgNS = 'http://www.w3.org/2000/svg';
    const size = 340;
    const cx = size / 2;
    const cy = size / 2;
    const maxCoord = 30;
    const scale = (size / 2 - 26) / maxCoord;

    const toX = x => cx + x * scale;
    const toY = y => cy - y * scale;

    const svg = document.createElementNS(svgNS, 'svg');
    svg.setAttribute('viewBox', `0 0 ${size} ${size}`);
    svg.setAttribute('class', 'radar-svg');

    // Distance Rings & Crosshairs
    [10, 20, 28].forEach(r => {
        const ring = document.createElementNS(svgNS, 'circle');
        ring.setAttribute('cx', String(cx));
        ring.setAttribute('cy', String(cy));
        ring.setAttribute('r', String(r * scale));
        ring.setAttribute('fill', 'none');
        ring.setAttribute('stroke', 'rgba(226,184,87,0.16)');
        ring.setAttribute('stroke-dasharray', '3 4');
        svg.appendChild(ring);
    });

    [[cx, 12, cx, size - 12], [12, cy, size - 12, cy]].forEach(([x1, y1, x2, y2]) => {
        const line = document.createElementNS(svgNS, 'line');
        line.setAttribute('x1', String(x1));
        line.setAttribute('y1', String(y1));
        line.setAttribute('x2', String(x2));
        line.setAttribute('y2', String(y2));
        line.setAttribute('stroke', 'rgba(226,184,87,0.12)');
        svg.appendChild(line);
    });

    // Active March Routes
    (state.village?.marches || []).forEach(m => {
        const tx = toX(m.target_coordinates[0]);
        const ty = toY(m.target_coordinates[1]);
        const route = document.createElementNS(svgNS, 'line');
        route.setAttribute('x1', String(cx));
        route.setAttribute('y1', String(cy));
        route.setAttribute('x2', String(tx));
        route.setAttribute('y2', String(ty));
        route.setAttribute('stroke', m.status === 'returning' ? '#2ecc71' : (m.mission === 'scout' ? '#4aa3df' : '#f39c12'));
        route.setAttribute('stroke-width', '2');
        route.setAttribute('stroke-dasharray', '5 4');
        svg.appendChild(route);
    });

    // Player Home Castle at (0, 0)
    const homeHalo = document.createElementNS(svgNS, 'circle');
    homeHalo.setAttribute('cx', String(cx));
    homeHalo.setAttribute('cy', String(cy));
    homeHalo.setAttribute('r', '10');
    homeHalo.setAttribute('fill', 'rgba(226,184,87,0.22)');
    svg.appendChild(homeHalo);

    const homeDot = document.createElementNS(svgNS, 'circle');
    homeDot.setAttribute('cx', String(cx));
    homeDot.setAttribute('cy', String(cy));
    homeDot.setAttribute('r', '5.5');
    homeDot.setAttribute('fill', '#f7da86');
    homeDot.setAttribute('stroke', '#13101c');
    homeDot.setAttribute('stroke-width', '1.8');
    svg.appendChild(homeDot);

    const tierColors = {
        1: '#2ecc71',
        2: '#4aa3df',
        3: '#f39c12',
        4: '#e74c3c',
        5: '#a569bd',
    };

    data.nearby_villages.forEach(v => {
        const vx = toX(v.coordinates[0]);
        const vy = toY(v.coordinates[1]);
        const g = document.createElementNS(svgNS, 'g');
        g.setAttribute('class', 'radar-node');

        const title = document.createElementNS(svgNS, 'title');
        title.textContent = `T${v.tier} ${v.name} (${v.coordinates[0]}, ${v.coordinates[1]}) · Def ${v.defense_power}`;
        g.appendChild(title);

        if (state.selectedMapVillageId === v.id) {
            const selRing = document.createElementNS(svgNS, 'circle');
            selRing.setAttribute('cx', String(vx));
            selRing.setAttribute('cy', String(vy));
            selRing.setAttribute('r', '11');
            selRing.setAttribute('fill', 'none');
            selRing.setAttribute('stroke', '#f7da86');
            selRing.setAttribute('stroke-width', '2');
            g.appendChild(selRing);
        }

        const dot = document.createElementNS(svgNS, 'circle');
        dot.setAttribute('class', 'node-dot');
        dot.setAttribute('cx', String(vx));
        dot.setAttribute('cy', String(vy));
        dot.setAttribute('r', v.tier >= 4 ? '6.5' : '5.2');
        dot.setAttribute('fill', tierColors[v.tier] || '#e2b857');
        dot.setAttribute('opacity', v.on_cooldown ? '0.4' : '1');
        dot.setAttribute('stroke', v.intel_level > 0 ? '#ffffff' : '#13101c');
        dot.setAttribute('stroke-width', v.intel_level > 0 ? '1.6' : '1.2');
        g.appendChild(dot);

        const lbl = document.createElementNS(svgNS, 'text');
        lbl.setAttribute('x', String(vx));
        lbl.setAttribute('y', String(vy + 15));
        lbl.setAttribute('text-anchor', 'middle');
        lbl.setAttribute('fill', '#c4b6a1');
        lbl.setAttribute('font-size', '8.5');
        lbl.textContent = `T${v.tier}`;
        g.appendChild(lbl);

        g.addEventListener('click', () => {
            state.selectedMapVillageId = v.id;
            state.mapFilter = 'all';
            renderWorldMapContent(data);
            const targetCard = elements.mapContent.querySelector(`[data-village-id="${v.id}"]`);
            if (targetCard) targetCard.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        });

        svg.appendChild(g);
    });

    return svg;
}

function renderWorldMapContent(data) {
    const myAttack = state.village?.total_attack || 0;
    const scoutCount = state.village?.army?.scout?.count || 0;

    elements.mapContent.innerHTML = '';

    const intro = document.createElement('div');
    intro.style.cssText = 'margin-bottom: 0.8rem; display: flex; justify-content: space-between; flex-wrap: wrap; gap: 0.5rem; font-size: 0.85rem;';
    intro.innerHTML = `
        <span><strong>Your Village:</strong> ${escapeHtml(data.current_village.name)} (${data.current_village.coordinates[0]}, ${data.current_village.coordinates[1]})</span>
        <span><strong>Standing Attack:</strong> <span style="color: var(--accent-gold);">${formatNumber(myAttack)}</span> · <strong>Scouts Ready:</strong> ${scoutCount}</span>
    `;
    elements.mapContent.appendChild(intro);

    const layout = document.createElement('div');
    layout.className = 'world-map-layout';

    // Left: 2D Tactical Radar
    const radarPanel = document.createElement('div');
    radarPanel.className = 'radar-panel';
    radarPanel.appendChild(buildRadarSvg(data));

    const legend = document.createElement('div');
    legend.className = 'radar-legend';
    legend.innerHTML = `
        <span><strong style="color:#f7da86">●</strong> Home</span>
        <span><strong style="color:#2ecc71">●</strong> T1</span>
        <span><strong style="color:#4aa3df">●</strong> T2</span>
        <span><strong style="color:#f39c12">●</strong> T3</span>
        <span><strong style="color:#e74c3c">●</strong> T4</span>
        <span><strong style="color:#a569bd">●</strong> T5</span>
    `;
    radarPanel.appendChild(legend);
    layout.appendChild(radarPanel);

    // Right: Filter Bar + Village List
    const rightCol = document.createElement('div');
    const filterBar = document.createElement('div');
    filterBar.className = 'map-filter-bar';

    [
        ['all', 'All (12)'],
        ['t1', 'Tier 1'],
        ['t2', 'Tier 2'],
        ['t3', 'Tier 3'],
        ['t45', 'Tier 4–5'],
        ['scouted', '👁️ Scouted'],
    ].forEach(([fid, label]) => {
        const pill = document.createElement('button');
        pill.className = `filter-pill${state.mapFilter === fid ? ' active' : ''}`;
        pill.textContent = label;
        pill.addEventListener('click', () => {
            state.mapFilter = fid;
            renderWorldMapContent(data);
        });
        filterBar.appendChild(pill);
    });
    rightCol.appendChild(filterBar);

    const filtered = data.nearby_villages.filter(v => {
        if (state.mapFilter === 't1') return v.tier === 1;
        if (state.mapFilter === 't2') return v.tier === 2;
        if (state.mapFilter === 't3') return v.tier === 3;
        if (state.mapFilter === 't45') return v.tier >= 4;
        if (state.mapFilter === 'scouted') return v.intel_level > 0;
        return true;
    });

    const list = document.createElement('div');
    list.className = 'map-list';

    if (filtered.length === 0) {
        list.innerHTML = '<p style="color:var(--text-muted); padding:1rem; text-align:center;">No villages match this filter yet.</p>';
    } else {
        filtered.forEach(v => {
            const card = document.createElement('div');
            card.className = `map-card${state.selectedMapVillageId === v.id ? ' highlighted' : ''}`;
            card.dataset.villageId = v.id;

            const info = document.createElement('div');
            info.className = 'map-card-info';

            const diffClass = myAttack > v.defense_power * 1.25
                ? 'easy'
                : (myAttack > v.defense_power ? 'medium' : 'hard');

            const intelBadgeHtml = v.intel_level > 0
                ? `<span class="intel-badge">👁️ Intel Lv.${v.intel_level}</span>`
                : '<span class="intel-badge unscouted">🌫️ Unscouted</span>';

            const titleRow = document.createElement('div');
            titleRow.className = 'map-card-title';
            titleRow.innerHTML = `
                <span class="tier-badge">Tier ${v.tier}</span>
                <strong>${escapeHtml(v.name)}</strong>
                <span style="color: var(--text-muted); font-size: 0.75rem;">(${v.coordinates[0]}, ${v.coordinates[1]}) · ${v.distance}t</span>
                <span class="power-badge ${diffClass}">🛡️ Def ${v.intel_level >= 2 || v.tier === 1 ? formatNumber(v.defense_power) : '~' + formatNumber(Math.round(v.defense_power / 10) * 10)}</span>
                ${intelBadgeHtml}
            `;

            const ownerRow = document.createElement('div');
            ownerRow.style.cssText = 'font-size: 0.74rem; color: var(--text-muted);';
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
            scoutBtn.className = 'btn btn-secondary btn-sm';
            scoutBtn.disabled = scoutCount <= 0;
            scoutBtn.textContent = '👁️ Scout';
            scoutBtn.title = scoutCount > 0 ? 'Send Scout(s) to gather intel' : 'Train Scouts in Barracks first';
            scoutBtn.addEventListener('click', (e) => {
                e.stopPropagation();
                dispatchScout(v.id, Math.min(scoutCount, Math.max(1, v.tier)));
            });

            const raidBtn = document.createElement('button');
            raidBtn.className = 'btn btn-danger btn-sm';
            if (v.on_cooldown) {
                raidBtn.disabled = true;
                raidBtn.textContent = `⏳ ${formatTime(v.cooldown_remaining)}`;
            } else if (myAttack <= 0) {
                raidBtn.disabled = true;
                raidBtn.textContent = 'No Troops';
            } else {
                raidBtn.textContent = '⚔️ Attack';
                raidBtn.addEventListener('click', (e) => {
                    e.stopPropagation();
                    openDispatchModal(v);
                });
            }

            actions.append(scoutBtn, raidBtn);
            card.append(info, actions);
            card.addEventListener('click', () => {
                state.selectedMapVillageId = v.id;
                renderWorldMapContent(data);
            });
            list.appendChild(card);
        });
    }

    rightCol.appendChild(list);
    layout.appendChild(rightCol);
    elements.mapContent.appendChild(layout);
}

async function openMap() {
    try {
        const data = await api('/map');
        state.lastMapData = data;
        renderWorldMapContent(data);
        openModal(elements.modalMap);
    } catch (e) {
        showNotification(e.message, 'error');
    }
}

// Reports Modal
async function openReportsModal(openNow = true) {
    try {
        state.unreadReports = 0;
        updateReportsBadge();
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
    if (typeof target === 'object') openDispatchModal(target);
    else dispatchAttack(target, null);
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
        state.advisorDismissed = false;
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
        updateDocumentTitle();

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
    if (document.querySelectorAll('.modal:not(.hidden)').length === 0) {
        document.body.style.overflow = '';
    }
}

function closeAllModals() {
    [
        elements.modalMap,
        elements.modalBuilding,
        elements.modalResearch,
        elements.modalDispatch,
        elements.modalReports,
        elements.modalHelp,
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

// Custom SVG Avatar Helpers & Formatters
function getBuildingImagePath(btype) {
    return `assets/buildings/${btype}.svg`;
}

function createBuildingAvatar(btype, size = 'md') {
    const img = document.createElement('img');
    img.src = getBuildingImagePath(btype);
    img.alt = formatBuildingName(btype);
    img.className = `building-avatar building-avatar-${size}`;
    img.loading = 'lazy';
    return img;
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
        notif.style.animation = 'slideIn 0.24s ease reverse';
        setTimeout(() => notif.remove(), 240);
    }, 4000);
}

// Start
document.addEventListener('DOMContentLoaded', init);
