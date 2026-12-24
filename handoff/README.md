# Handoff — CityMETER · Sport Stores

Read in this order: `../AGENTS.md` (rules) → `../PRODUCT_STATEMENT.md` (who and what) → `../DATA_METHOD.md` (how each figure is made) → `product-brief.json` (the same facts for a machine) → `VERIFICATION.md` (what was checked, and what was not).

- `npm test` before any change; one task at a time; keep the family rules of `../AGENTS.md`.
- What belongs to this dataset: `../js/dataset.js`, `../scripts/dataset.json`, `../data/`. The rest of `../js/` is the code of the demo kind and `../js/shell/` is the shared shell (never edited here).
- Data changes are made in the research sheet, then rebuilt with `../scripts/build-data.py`.
