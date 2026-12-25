# Handoff — CityMETER · Sport Stores

Read in this order: `../AGENTS.md` (rules) → `../PRODUCT_STATEMENT.md` (who and what) → `../DATA_METHOD.md` (how each figure is made) → `product-brief.json` (the same facts for a machine) → `VERIFICATION.md` (what was checked, and what was not).

- `npm test` before any change; one task at a time; keep the family rules of `../AGENTS.md`.
- What belongs to this dataset: `../js/dataset.js`, `../scripts/dataset.json`, `../data/`. The rest of `../js/` is the code of the demo kind and `../js/shell/` is the shared shell (never edited here).
- `../js/shell/venue-campus.js` draws a mall's whole campus. It is owned by the shared shell and reads the site file of CityMETER · Shopping Center: a wrong or missing building is corrected there. The same module finds the building of a listing that stands on a point of its own.
- `../js/shell/subareas.js` draws districts and subdistricts from the outlines CityMETER · Administrative Area publishes (`data/subdistricts/`); which listing is counted where is `../js/area-level.js`, what the panel says is `../js/area-panel.js`.
- Data changes are made in the research sheet, then rebuilt with `../scripts/build-data.py` and, after it, `../scripts/build-brand-logos.py` and `../scripts/build-venue-logos.py` (the commands are in `../DATA_METHOD.md`, section 13).
