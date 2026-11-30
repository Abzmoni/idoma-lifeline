# Graph Report - emergency  (2026-11-30)

## Corpus Check
- 60 files · ~51,833 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 11 file(s) not represented in the graph (top: .css 6, (none) 3, .pmtiles 1)

## Summary
- 545 nodes · 886 edges · 34 communities (29 shown, 5 thin omitted)
- Extraction: 99% EXTRACTED · 1% INFERRED · 0% AMBIGUOUS · INFERRED: 7 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `135a22c9`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- Emergency Resource Mapping System — Technical Specification
- MapPage.jsx
- frontend/package.json
- test-demo.cjs
- App.jsx
- backend/package.json
- server.js
- backend/db.js
- services
- Idoma Lifeline: hackathon rehearsal
- db
- scripts
- manifest.json
- .oxlintrc.json
- inspect-map-names.mjs
- React + Vite
- sw.js
- offlineMap.js
- routing.js
- build-simple-guide.py
- seed.js
- record-demo.cjs
- build-places.mjs
- test-numbered-demo.cjs
- test-readiness.cjs
- vite.config.js
- playwright
- phone-menu.js
- scripts
- bcryptjs
- ref_node_fs

## God Nodes (most connected - your core abstractions)
1. `MapPage()` - 45 edges
2. `query()` - 18 edges
3. `Emergency Resource Mapping System — Technical Specification` - 18 edges
4. `ReportPage()` - 14 edges
5. `react` - 13 edges
6. `useI18n()` - 11 edges
7. `distanceKm()` - 10 edges
8. `MapIcon()` - 9 edges
9. `4. Functional requirements` - 9 edges
10. `react-router-dom` - 9 edges

## Surprising Connections (you probably didn't know these)
- `AdminLoginPage()` --calls--> `MapIcon()`  [EXTRACTED]
  frontend/src/pages/AdminLoginPage.jsx → frontend/src/components/MapIcon.jsx
- `Availability()` --calls--> `useI18n()`  [EXTRACTED]
  frontend/src/components/Availability.jsx → frontend/src/i18n.js
- `MapPage()` --calls--> `addBaseMap()`  [EXTRACTED]
  frontend/src/pages/MapPage.jsx → frontend/src/offlineMap.js
- `ReportPage()` --calls--> `addBaseMap()`  [EXTRACTED]
  frontend/src/pages/ReportPage.jsx → frontend/src/offlineMap.js
- `MapPage()` --calls--> `onOfflineMapChange()`  [EXTRACTED]
  frontend/src/pages/MapPage.jsx → frontend/src/offlineMap.js

## Import Cycles
- None detected.

## Communities (34 total, 5 thin omitted)

### Community 0 - "Emergency Resource Mapping System — Technical Specification"
Cohesion: 0.06
Nodes (32): 10. Frontend specification, 11. SMS/USSD specification, 12. Admin dashboard specification, 13. Seed / demo data requirements, 14. Environment variables, 15. Build order (mapped to a 2-week timeline), 16. Acceptance criteria (definition of done), 17. Demo script (reference only, not for the agent to build) (+24 more)

### Community 1 - "MapPage.jsx"
Cohesion: 0.07
Nodes (57): connectionUsable(), dataStatus, getCachedResources(), getDataStatus(), isOnline(), isServerReachable(), request(), setReachable() (+49 more)

### Community 2 - "frontend/package.json"
Cohesion: 0.07
Nodes (39): dependencies, dexie@^4.4.4, @protomaps/basemaps@^5.7.2, protomaps-leaflet@^5.1.0, react@^19.2.7, react-dom@^19.2.7, react-router-dom@^7.18.1, devDependencies (+31 more)

### Community 3 - "test-demo.cjs"
Cohesion: 0.20
Nodes (9): assert, { chromium }, delay(), fs, path, { pathToFileURL }, root, { spawn } (+1 more)

### Community 4 - "App.jsx"
Cohesion: 0.12
Nodes (22): leaflet@^1.9.4, api, AdminDashboardPage, AdminLoginPage, App(), OfflineSuccessPage, ReportPage, ResourceEditPage (+14 more)

### Community 5 - "backend/package.json"
Cohesion: 0.13
Nodes (20): dependencies, cors@^2.8.5, dotenv@^16.4.5, express@^4.19.2, jsonwebtoken@^9.0.2, pg@^8.11.5, sqlite3@^5.1.7, description (+12 more)

### Community 6 - "server.js"
Cohesion: 0.10
Nodes (17): app, bcrypt, cors, express, frontendDistPath, fs, geocodeLandmark(), jwt (+9 more)

### Community 7 - "backend/db.js"
Cohesion: 0.15
Nodes (25): approveReport(), confirmAvailability(), createReport(), createUser(), deg2rad(), fs, getAdminStats(), getDistance() (+17 more)

### Community 8 - "services"
Cohesion: 0.11
Nodes (18): databases, databaseName, name, plan, user, fromDatabase, generateValue, key (+10 more)

### Community 9 - "Idoma Lifeline: hackathon rehearsal"
Cohesion: 0.12
Nodes (15): Before going on stage, Claims to keep precise, Idoma Lifeline: hackathon rehearsal, Location on a laptop versus phone, Run the production app locally, Three-minute script, Features, Getting Started (+7 more)

### Community 10 - "db"
Cohesion: 0.13
Nodes (14): container_name, environment, image, ports, restart, volumes, POSTGRES_DB, POSTGRES_PASSWORD (+6 more)

### Community 11 - "scripts"
Cohesion: 0.20
Nodes (9): description, name, scripts, backend, build:frontend, frontend, install:all, start (+1 more)

### Community 12 - "manifest.json"
Cohesion: 0.22
Nodes (8): background_color, display, icons, name, orientation, short_name, start_url, theme_color

### Community 13 - ".oxlintrc.json"
Cohesion: 0.33
Nodes (5): plugins, rules, react/only-export-components, react/rules-of-hooks, $schema

### Community 14 - "inspect-map-names.mjs"
Cohesion: 0.15
Nodes (9): counts, fd, file, pm, require, seen, source, [west, south, east, north] (+1 more)

### Community 15 - "React + Vite"
Cohesion: 0.50
Nodes (3): Expanding the Oxlint configuration, React Compiler, React + Vite

### Community 16 - "sw.js"
Cohesion: 0.43
Nodes (6): ASSETS, fetchWithin(), mapResponse(), savedFirst(), savedMap(), withoutVersionTags()

### Community 19 - "offlineMap.js"
Cohesion: 0.13
Nodes (19): addBaseMap(), createLayer(), fetchPart(), FLAVOR, isSaved(), listeners, MAP_BOUNDS, MAP_BYTES (+11 more)

### Community 20 - "routing.js"
Cohesion: 0.11
Nodes (30): addPlaceLabels(), escapeHtml(), fold(), KEY_LANDMARK, landmarkZoom(), MIN_ZOOM, nearestPlace(), PLACES (+22 more)

### Community 21 - "build-simple-guide.py"
Cohesion: 0.13
Nodes (4): h(), p(), page(), slide()

### Community 22 - "seed.js"
Cohesion: 0.21
Nodes (10): ADMIN, bcrypt, clearDemoData(), crypto, ensureAdmin(), insertResource(), REPORTS, RESOURCES (+2 more)

### Community 23 - "record-demo.cjs"
Cohesion: 0.21
Nodes (10): caption(), card(), { chromium }, delay(), fs, outDir, path, press() (+2 more)

### Community 24 - "build-places.mjs"
Cohesion: 0.11
Nodes (21): add(), AREA, cleanAddress(), cleanName(), GEO_KIND, inArea(), kinds, km() (+13 more)

### Community 25 - "test-numbered-demo.cjs"
Cohesion: 0.20
Nodes (7): assert, { chromium }, assert, path, {pathToFileURL}, req(), {spawn}

### Community 26 - "test-readiness.cjs"
Cohesion: 0.20
Nodes (7): assert, { chromium }, fs, path, { pathToFileURL }, root, { spawn }

### Community 28 - "playwright"
Cohesion: 0.29
Nodes (7): playwright, devDependencies, playwright@1.64.1, name, private, scripts, test

### Community 29 - "phone-menu.js"
Cohesion: 0.50
Nodes (4): AREAS, menu(), selection(), TYPES

### Community 30 - "scripts"
Cohesion: 0.67
Nodes (3): scripts, dev, start

### Community 33 - "ref_node_fs"
Cohesion: 0.20
Nodes (5): chart, notes, snap, t, values

## Knowledge Gaps
- **5 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `vite` connect `frontend/package.json` to `vite.config.js`?**
  _High betweenness centrality (0.072) - this node is a cross-community bridge._
- **Should `Emergency Resource Mapping System — Technical Specification` be split into smaller, more focused modules?**
  _Cohesion score 0.06060606060606061 - nodes in this community are weakly interconnected._
- **Why does `@vitejs/plugin-react` connect `frontend/package.json` to `vite.config.js`?**
  _High betweenness centrality (0.072) - this node is a cross-community bridge._
- **Should `MapPage.jsx` be split into smaller, more focused modules?**
  _Cohesion score 0.07289002557544758 - nodes in this community are weakly interconnected._
- **Why does `react` connect `App.jsx` to `MapPage.jsx`, `frontend/package.json`?**
  _High betweenness centrality (0.059) - this node is a cross-community bridge._
- **Should `frontend/package.json` be split into smaller, more focused modules?**
  _Cohesion score 0.06666666666666667 - nodes in this community are weakly interconnected._
- **Should `App.jsx` be split into smaller, more focused modules?**
  _Cohesion score 0.11942959001782531 - nodes in this community are weakly interconnected._