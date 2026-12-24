# CityMETER Sport Stores — rules for whoever changes this repository

Started 2026-12-24 (release 0.1.0), at the owner's request for a demo web of every dataset that has a research master.

This repository is the “branded shops” kind of the CityMETER demo family: the code of CityMETER · Optical Shops 0.1.9 (montri-th/opticalshops @ e5bc53c, itself CityMETER · Luxury Brands 0.8.4) carried to sport stores with the demo hub's recipe (montri-th/CityMETER `docs/new-demo/STARTER.md`): the same layout, camera, panels, map code and family rules. Read the AGENTS.md of Optical Shops and Luxury Brands for the history behind each rule. What belongs to this dataset is in `js/dataset.js`, `scripts/dataset.json`, `data/` and the documents; everything else in `js/` is the kind's code and should stay the same in every demo of the kind.

## Family rules

- LDS 0.9.7 (v0.9.7-owner.1, standalone-0.9.7-r1, color-srgb-10, SHA-256 d3085cbc…5432d96) and the map-first CityMETER layout. Colours come only from `assets/theme.css` and `js/scales.js`; never approximate a value by eye.
- Colour scales always use all 41 LDS samples. `js/scales.js` takes the LDS `count` LUT unchanged and gives a value the sample of its rank among the values being read. The same HEX on both themes; no opacity on a data colour; zero is a measured fact, never a level; missing is never zero.
- Aha first, in 3D: the first paint frames the three neighbourhoods with the most brands, focused automatically, with the share of brands they hold, its numerator and denominator. Snapshot numbers in the handoff are fixtures, never UI constants.
- Focus + quiet: detail only for the focused part; the rest stays visible but quiet.
- One marker is one record; never aggregate outlets.
- Secondary items (credits, labels, counters, badges, the legend) never cover or pull attention from the content.
- Every page is bilingual TH/EN (`<meta name="citymeter:languages" content="th en">`, `js/lang.js`, `js/lang-en.js`). Names come from the data's own English (provinces, venues); neighbourhood, brand and shop names stay as their sources write them. Before a release, walk the English page and read `window.__citymeterI18n.missing`.
- Discovery: every page carries `<meta name="robots" content="noindex, nofollow">`; no robots.txt block, no sitemap, no canonical to landometer.com (`tests/discovery-and-group.test.js`).
- Area for Thai readers is ไร่ or ตร.กม., never hectares.
- Copy: short, natural Thai, no caveats on screen — แบรนด์ / สาขา / สถานที่ / ย่าน; limits live behind “วิธีจัดทำข้อมูล” (`DATA_METHOD.md`).
- Every figure carries dataset · source · date · boundary: the overview ends with exactly one provenance line (`js/panel.js`), which also names the source of the area context when it shows.
- Charts: matrix cells are equal in size; only the number and its colour carry meaning. No CSV download control. No decorative brackets or coloured left rails. Visible focus everywhere.
- Review actual Thai and English at desktop and 393 px in light and dark before claiming a change is done; local renders are not proof of a live release — run `npm run verify:live` and look at the live page.
- Anything that needs editing in the research sheet or the dataset registry is done there by the research team, then re-exported and rebuilt with `scripts/build-data.py`; never patch `data/` by hand.
- Public files, commits and pull requests never quote the owner (write “at the owner's request”), never carry a sheet or Drive id, a production API address, a credential or a person's data.

## This dataset

- Data: `data/shops.json` from the research master (CityMETER Sport Stores Thailand — Research Master, registry `research.TH.sport`, tab `02_STORES`), built by `scripts/build-data.py` from what `scripts/dataset.json` declares. The export itself stays outside the repository; its SHA-256 is in `data/build-report.json` and `handoff/product-brief.json`.
- Count rule (the default cohort `listed`): One count per store or point of sale of the sport brands and retailers in the research list, as the brand, a retailer or a shopping centre publishes it, with a province; listings waiting to be confirmed as a store or a counter are not counted. Rows the master keeps out of that count stay in the file as the cohort `review` with the reason, and are never added to the default count.
- Groups of the page (`js/dataset.js` SEGMENTS, at most six: the categorical series): built from the master's own values by `scripts/dataset.json` `segments`. A new group needs the config, the Thai and English labels and a rebuild — never a relabel in the page.
- Province of a row, in this order (the basis is kept on the row as `provinceFrom` when it is not the label): the master's province label · the province of the venue the master links by id · the province the row's own point lies in · the province its address names outright. Never a near spelling, never a postcode alone. A row with none stays out of the count (`no_province`) until the research sheet names it.
- Points: `own` (a point the master selected for the listing from its source), `host` (the point of the place the listing stands in, as the master records it) and `venue` (the family rule of 2026-11-29: the CityMETER retail venue the listing names, same province) — a host or venue point is a reference, never the shop's position. Only the point statuses `scripts/dataset.json` names are drawn: a point the master holds, or a candidate it has not selected, never is. A point must lie in the row's province (2 km of tolerance at a border), else it is not used. A row without a point stays in its province's counts and in the table.
- Neighbourhoods: the CityMETER central neighbourhood registry as Commercial District publishes it (`docs/NEIGHBORHOOD_METHOD.md`), never redrawn here. Membership is point-in-polygon at build time, stored as `areaId`.
- Venues: by id only (the retail venue id, else the CityMETER Shopping Center id through the family crosswalk); never by name.
- No brand or venue logo is published in this release: `data/brand-logos.json` and `data/venue-logos.json` are empty registries and names stand in for logos. Adding logos needs each file's rights and SHA-256 checked first (the method of Optical Shops), and the portal's file budget (250 files for this demo, `assets/` counting twice).
- Area context (`js/trend-view.js`, STARTER §7): the overview shows “คนอายุ 15–59 ปีในทะเบียน” of the country or the chosen province, read by relative URL from CityMETER · Administrative Area. It is context for the area — never a number of customers, never a figure about a shop. This dataset has no series of its own yet: do not invent a history for records without dates.
- Privacy: no telephone numbers, no street addresses; a listing under a person's own name is shown without the name (`personLabel` in `scripts/dataset.json`).
- `sportStores` (the `d` of the address) is this repository's proposal; production has no dataset of this kind yet, so crumbs carry no `d`.

## Shared shell

- `js/shell/` is citymeter-shell (`js/shell/manifest.json` names the version), the same bytes as in every other demo. Never edit it in one repository: change it in every repository that carries it and rebuild `js/shell/manifest.json` from the bytes (`tests/shell.test.js`, the same file everywhere, checks each hash). `navigation.css`, `trend.css` and the control font are shared bytes too.
- Every optional file has an entry in `PARTIAL` (`js/app.js`) and its failure calls `partial(key)`.
- On the CityMETER Pages site the modules are also served from a versioned path with a one-year cache: never give a module an address relative to the page; keep data fetches relative (`data/…`, `../administrativearea/data/trend/…`). That site sends a Content-Security-Policy: a new outside host must be added there first.
- Since release 0.1.0 (citymeter-shell 0.7.7) this page carries the shell of the family as it stood on 2026-12-24.

## Release

- One cache tag `?v=YYYYMMDD-rN` on every entry of `index.html` (and through its import map on every module), together with `package.json` version, `design-intent.json` and `handoff/product-brief.json` (`productVersion`, `releaseTag`, `delivery.cacheTag`). A new module must be added to the import map.
- `npm test`, then `node <hub>/scripts/check-new-demo.mjs . --family <another demo>` (files, shell, discovery, languages, versions, identity, trend, hygiene, budget).
- A merge into `main` publishes: it needs the owner's approval each time.
