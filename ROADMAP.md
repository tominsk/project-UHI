# Roadmap — Urban Heat Island (UHI) Simulator

A reduced-complexity model for comparing urban planning scenarios at the microscale, calibrated against satellite and meteorological data. The project is the basis of an engineering thesis and a planned scientific publication.

_Last updated: 2026-12-04. Dates are targets, not commitments._

## Scientific goal

The model does **not** predict the exact temperature at a given location. It aims to **reproduce the spatial pattern of the heat island** for a real city area (after calibration against Landsat data) and to **compare the relative effects of climate adaptation scenarios**.

**Working research question:** how much do UHI intensity and overheating hours in districts decrease under different greening and surface-change scenarios (greenery, green/cool roofs, water)?

## Current state (v0)

- 20×20 grid, 11 terrain types, mixed land cover, districts with statistics
- Calendar (1 turn = 1 day), random and manual weather, shading, thermal inertia
- Charts, expert panel, JSON save/load, CSV report, Polish and English UI
- Model in Python (`uhi/`), separate from the browser map; also runs without the interface

## Issues to fix before thesis use

| Issue | Effect | Version |
|---|---|---|
| Fixed 25°C base temperature + seasonal offsets | mid-winter ≈ 17°C | v0.1 |
| Output variable undefined (2 m air vs surface LST) | cannot be validated | v0.1 |
| No cell size in metres, no georeference | no spatial scale | v0.1 / v0.2 |
| Neighbour influence summed, not diffused | edge cells artificially cooler | v0.1 |
| Weather shifts the whole city by a constant | wind and clouds do not change UHI contrast | v0.3 |
| Daily time step | no night-time UHI maximum | v0.3 |
| Unitless inertia applied on every edit | results depend on number of clicks | v0.1 |
| Binary shade, east only | no dependence on the sun | v0.3 |
| `albedo`, wind permeability unused | — | v0.3 |
| Unseeded randomness | results not reproducible | v0.1 |
| No rural reference | ΔT(urban–rural) cannot be computed | v0.1 |

## Timeline

```mermaid
gantt
    dateFormat YYYY-MM-DD
    axisFormat %b %Y
    section Model
    v0.1 Scientific foundations   :v01, 2026-12-05, 2027-02-28
    v0.2 Real data (GIS)          :v02, 2027-03-01, 2027-05-31
    v0.3 Model physics            :v03, 2027-04-15, 2027-07-31
    section Research
    v0.4 Calibration & validation :v04, 2027-06-01, 2027-10-15
    v0.5 Scenarios                :v05, 2027-09-15, 2027-12-15
    section Release
    v1.0 Release & thesis         :v10, 2027-12-01, 2028-02-28
    Journal article               :art, 2028-01-15, 2028-06-30
```

## v0.1 — Scientific foundations (Dec 2026 – Feb 2027)

- [x] Separate "refresh view" from "time step" (inertia only when time passes) + spin-up
- [x] Seeded random generator
- [x] Headless Node runner + batch runs from a config file
- [x] Model tests (reproducibility, energy conservation in diffusion, grid edges) — 52 tests in tests/
- [x] Output variable: daily mean air temperature; land surface temperature (LST) as a separate parameter set from v0.4 calibration — documented in docs/model.md (decision of 2026-12-04)
- [x] Cell size in metres (default 100 m → 2×2 km area)
- [x] Climate background from data (monthly normals for the chosen city) instead of fixed 25°C — Warsaw-Okęcie 1991–2020
- [x] Neighbour influence as diffusion (temperature difference), rural boundary conditions
- [x] Rural reference cell/area and ΔT(urban–rural) indicator — grid boundary as rural surroundings
- [x] Map terrain types to **Local Climate Zones** (Stewart & Oke, 2012); parameter table with a source for every value — docs/model.md, sections 5–6

**Done when:** the same input and seed give the same result, tests pass, and every parameter has a source or is marked as an assumption.

## v0.2 — Real data and GIS (Mar – May 2027)

- [ ] Study area (≈2×2 km: centre, housing estate, park, water) — **agree with supervisor**
- [ ] Fishnet grid in QGIS (100 m cells, EPSG:2180)
- [ ] Zonal statistics per cell:
  - [ ] land-cover shares (Urban Atlas, BDOT10k, OpenStreetMap)
  - [ ] imperviousness and tree cover density (Copernicus HRL)
  - [ ] building and tree height (nDSM from Polish Geoportal LiDAR, or BDOT10k)
  - [ ] NDVI (Sentinel-2)
- [x] GeoJSON/CSV import (fills land cover, height, coordinates) — docs/import-qgis.md, "QGIS import" button and `miasto.qgis` in scenarios
- [x] GeoJSON export of results and maps in QGIS — QGIS plugin "Symulator UHI" (qgis/README.md): grid from layers or Urban Atlas, results styled by ΔT
- [ ] Comparison with the WUDAPT LCZ map
- [ ] Weather input from files: IMGW synoptic station or ERA5 reanalysis, hourly
- [ ] Generator: choose a city / weather station — enter or import 12 monthly normals and fit the background curve automatically (currently fixed to Warsaw-Okęcie), so the simulator works for any city with temperature data
- [ ] Persistent weather (high-pressure systems, heat waves) instead of independent day-to-day draws

**Done when:** a real city area can be imported from QGIS, simulated with real weather, and the result opened in QGIS.

## v0.3 — Model physics (Apr – Jul 2027)

- [ ] Hourly step ("hot day" mode), night-time heat release — partly done: day and night temperatures from the daily mean and diurnal range (docs/model.md, 4.8)
- [ ] Simplified surface energy balance: absorbed radiation (1 − albedo), longwave emission, evapotranspiration (greenery/NDVI), heat storage in J/(m²·K)
- [ ] Sun position (azimuth, elevation) → shadow direction and length
- [ ] Directional wind: advection, wind permeability, weaker UHI contrast in strong wind and cloud
- [ ] Educational random-weather mode kept, separated from research mode

**Done when:** results respond to time of day, sun position and wind direction, and UHI peaks at night.

## v0.4 — Calibration and validation (Jun – Oct 2027)

- [ ] Landsat 8/9 Collection 2 Level-2 surface temperature, clear hot days: archive 2022–2026 + summer 2027
- [ ] Split scenes into calibration and validation sets
- [ ] Coefficient calibration (least squares)
- [ ] Metrics: RMSE, MAE, bias, R², spatial correlation
- [ ] Baseline: regression LST ~ imperviousness + NDVI + height + water
- [ ] Sensitivity analysis (±10–20% per parameter)
- [ ] Optional: own air temperature measurements (loggers, summer 2027)
- [ ] Optional: comparison with UMEP/SOLWEIG (QGIS)

**Done when:** model error, sensitivity and range of applicability are documented, and the model beats the regression baseline or adds what it cannot (dynamics, scenarios).

## v0.5 — Scenarios (Sep – Dec 2027)

- [ ] A/B comparison under identical weather forcing
- [ ] Variants: X% sealed → green, green roofs, cool roofs (albedo), street trees, water body, densification — partly: roof, pavement and facade materials done (docs/model.md, 4.7)
- [ ] Indicators: ΔT, UHI intensity, % overheated cells, hours above threshold
- [ ] Cooling degree hours (CDH) per district as a proxy for cooling demand
- [ ] Monte Carlo runs and uncertainty ranges
- [ ] Results export (CSV + GeoJSON) and thesis-ready charts

**Done when:** the study area has a set of scenarios with results, uncertainty and maps.

## v1.0 — Release and thesis (Dec 2027 – Feb 2028)

- [ ] Model description following the **ODD protocol** + equations in README
- [ ] "Model limitations" section
- [ ] Freeze the thesis version (tag `v1.0`), Zenodo DOI
- [ ] Licence, run instructions, example data
- [ ] Engineering thesis based on `v1.0`

## Publication path

1. After v0.4 — talk or poster at a student/national conference
2. After v1.0 — case-study article (journal chosen with supervisor)
3. Optional — software paper (e.g. Journal of Open Source Software)

## Later ideas

- Larger grids (e.g. 50×50 or a whole district)
- Air temperature and thermal comfort (UTCI)
- Desktop version

## Out of scope

- Game-like mechanics
- CFD-level airflow simulation
- Building energy simulation
