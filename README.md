# Empire Conquest

OGame-inspired browser-based medieval strategy game built with FastAPI and Vanilla HTML/CSS/JS.

## Features (v0.3 — Phases 1, 2 & 3)

- **4-Resource Economy + Storage**: Produce Food (Farm), Wood (Lumber Mill), Stone (Quarry), and Gold (Gold Mine) with smooth float accumulation and Warehouse storage caps.
- **Formula-Based Level Scaling**: All 12 buildings scale from Level 1 to max level with next-level previews, live progress bars, and 80% refund cancellation.
- **Real-Time Unit Training Queue**: Per-building queues (Barracks, Archery Range, Stable) with unit-by-unit completion, multi-resource costs, batch training (`×1`, `×5`, `Max`), and 80% refund cancellation.
- **Multi-Round Tactical Counter Combat**: Up to 6 combat rounds + Round 0 Opening Volley (Watchtowers & Archers), Moat melee mitigation, and rock-paper-scissors counters (`Pikeman +60% vs Knight`, `Knight +50% vs Archer`, `Archer +35% vs Infantry`, `Warrior +25% vs Archer`).
- **Timed Army Marches & Recall**: Dispatched armies march based on distance and slowest unit speed, fight upon arrival, and return home carrying plundered loot (outbound marches can be recalled at any time).
- **Espionage & Fog of War**: Train fast **Scouts** to uncover hidden garrisons, fortifications (Watchtower/Moat), and exact resource stockpiles on 12 persistent Tier 1–5 NPC villages.
- **Technology Research Tree**: Build Blacksmith & Academy to research **Weapon Forging**, **Reinforced Armor**, **Supply Wagons**, **Forced March**, and **Spy Network**.

## Units

| Unit | Role | Loot | Atk | Def | Speed | Cost (F / W / S / G) | Building |
|------|------|------|-----|-----|-------|----------------------|----------|
| Scout | Recon | 2 | 1 | 2 | 14.0/m | 35 / 15 / 0 / 10 | Barracks |
| Peasant | Infantry | 14 | 2 | 4 | 4.5/m | 40 / 10 / 0 / 0 | Barracks |
| Warrior | Infantry | 8 | 5 | 6 | 5.5/m | 75 / 30 / 0 / 10 | Barracks |
| Pikeman | Anti-Cavalry | 6 | 6 | 9 | 5.0/m | 80 / 40 / 20 / 5 | Barracks |
| Archer | Ranged | 5 | 9 | 3 | 6.0/m | 90 / 50 / 0 / 15 | Archery Range |
| Knight | Cavalry | 12 | 14 | 12 | 9.0/m | 160 / 40 / 30 / 50 | Stable |

## Quick Start

```bash
pip install -r backend/requirements.txt
cd backend
uvicorn main:app --reload
```

Then open [http://localhost:8000](http://localhost:8000) in your browser.

## Running Tests

```bash
pip install pytest httpx==0.27.2
pytest -v
```

## API Endpoints

- `GET /health` — Health check
- `GET /api/state` — Current village state (processes resources, builds, training, research, and marches)
- `POST /api/new-game` — Create a new village and persistent world map
- `GET /api/buildings`, `GET /api/building/{building_type}`, `POST /api/build`, `POST /api/build/cancel`
- `GET /api/research`, `POST /api/research`, `POST /api/research/cancel`
- `GET /api/units`, `GET /api/army`, `POST /api/train`, `POST /api/train/cancel`
- `GET /api/map`, `GET /api/marches`, `POST /api/attack`, `POST /api/scout`, `POST /api/march/recall`
- `GET /api/reports` — Battle reports (with round-by-round logs) & espionage scout reports
- `POST /api/tick` — Manually sync & save game state
