# Verification record — release 0.3.13 (2027-01-01)

**Release 0.3.13 (2027-01-01, cache tag `20270101-r5`):** citymeter-shell 0.16.0. The menu lists Condo for Sale, Condo for Rent and House for Sale, a link to a condominium or an estate of theirs opens it, and the list of what opens, grows or closes near a place names the place itself “here”. Otherwise this page looks and works as before. This demo's own tests pass.

**Release 0.3.12 (2027-01-01, cache tag `20270101-r4`):** The round of January gives 251 more places a point: 735 → 986 of 1,099, so they open on the map and count for the neighbourhoods. The first finding opens on the three neighbourhoods that hold most brands. citymeter-shell 0.15.0. A map that cannot start says why in plain words, a part of the page whose files a site does not hold leaves itself out, the market section says where a register does not reach, and a new block in it lists what opens, grows or closes near the place, each row with its year and the page it was read from. This demo's own tests pass.

**Release 0.3.11 (2027-01-01, cache tag `20270101-r1`):** citymeter-shell 0.14.0. Where the page is published its register arrives in parts: the whole country at once, with every point to about a kilometre, and the exact point and the sources of a place when a reader looks at its province. A place opens on its exact point as before, and every count, name and link is the same. The line under the answer that says use is counted also names the page of terms of use of the data. This demo's own tests pass.

**Release 0.3.10 (2026-12-31, cache tag `20261231-r7`):** citymeter-shell 0.13.0. The section of the neighbourhoods says what stands round the places of this kind more than round other businesses of the same district, and what customers told those who asked them. The registered people to December 2030 on a neighbourhood are the middle of the projection, no longer the low end of its range. An open neighbourhood stands clear of the legend, and its card on a phone keeps the count and the buttons. This demo's own tests pass.

**Release 0.3.9 (2026-12-31, cache tag `20261231-r5`):** citymeter-shell 0.12.0: how much the page is used is counted in totals, without knowing who; a line under the answer says what is counted and turns it off. No data file changes. This demo's own tests pass.

**Release 0.3.8 (2026-12-31, cache tag `20261231-r1`):** citymeter-shell 0.11.0: a name typed opens what it means, every view has a short link to send, an open record without a point shows the province it is in, a view about one brand or one company shows all of its places, a place can be kept and set beside another, and the market section says its findings as cards with the people who live round a point and shows the neighbourhoods where this kind of business gathers. New data file: the companies behind 21 brands (`data/brand-groups.json`). This demo's own tests pass.

**Release 0.3.7 (2026-12-26, cache tag `20261226-r1`):** citymeter-shell 0.10.1: the dataset picker lists Non-bank, in Location. No data file changes. This demo's own tests pass.

**Release 0.3.6 (2026-12-26, cache tag `20261225-r9`):** citymeter-shell 0.10.0: 2 more listings are tied to the centre their own branch name names: 559 of 1,099 listings stand in a centre; the research register was read again on 26 December 2026; no listing was added or removed. The whole test suite passes on this release. The data files were built again from the register read on 26 December 2026; everything below was recorded for the releases before unless it says otherwise.

**Release 0.3.5 (2026-12-26, cache tag `20261225-r8`):** citymeter-shell 0.10.0: Open any province, district, subdistrict, shopping centre, neighbourhood or shop and read its market in one section: who is there, the price level, how many shops of the same kind there are, the hours likely to be busy, and how many people it gains or loses by 2030, with the opportunities, obstacles and risks; a flat first map uses the room beside the key, so the area is drawn larger; when a source is waiting for its next round the page says so under its sources, with the date its data reaches; when the main source of an answer is two rounds late, the page keeps the figures and stops giving the answer and the ranking; the last Thai words of the English page are in English. The whole test suite passes on this release. The data files are those of release 0.3.4; everything below was recorded for that release unless it says otherwise.

**Release 0.3.4 (2026-12-25, cache tag `20261225-r7`):** no link to GitHub on the page or in the documents it opens. No data file changes; this demo's own tests pass. The record of release 0.3.3 follows.

**Release 0.3.3 (2026-12-25, cache tag `20261225-r6`):** citymeter-shell 0.9.0: the 3D scene has the look of its family (`js/look.js` → `js/shell/scene.js`): the opened place opaque and round-cornered among solid neighbours, a modelled height never above what a footprint of that size can have; the basemap's flat building footprints lie beneath the data colours, no longer above them; `js/shell/market.js` with `market.css` (reading the market) and `js/shell/freshness.js` (sources in their rounds) are in the shell, not used by this page yet. The whole test suite passes on this release. The data files are those of release 0.3.2; everything below was recorded for that release unless it says otherwise.

**Release 0.3.2 (2026-12-25, cache tag `20261225-r5`):** citymeter-shell 0.8.2: the dataset picker also lists Road Accessibility, in Living. No page module, data file or asset changes; this demo's own tests pass. The record of release 0.3.1 follows.

**Release 0.3.1 (2026-12-25, cache tag `20261225-r4`):** citymeter-shell 0.8.1: the dataset picker also lists Resident, in Living. No page module, data file or asset changes; this demo's own tests pass. The record of release 0.3.0 follows.

## Automated

- `npm test`: 214 pass, 0 fail (run 2026-12-25 on the generated repository).
- `check-new-demo.mjs` of the demo hub: every check passes (files, shell, discovery, languages, versions, identity, trend, trend-files, hygiene, campus, budget). It was run from a copy of the hub whose starter names citymeter-shell 0.8.0, beside a demo that carries that shell: the hub's own starter names 0.7.8 until the shell is released to the family, and its `shell` check stops on this release until then.
- Data: the page's default view holds every listing of the export (1,099); 719 of them pass the sheet's count rule. The sheet was read on 2026-12-26; the export's SHA-256 is `5b2870a7c8f7115ce7f77ed2e62f947ac0d2ba238b2cca92bfe2dbcf16486857`.
- Brand marks: 148 of 190 brands; every file used has the SHA-256 the research register records for that brand id, and the bytes in the sprite have the SHA-256 the manifest records.
- Contact data: no published file carries a telephone number, an e-mail address or a LINE account, read percent-decoded too; 5 source links are withheld for that reason.

## Rendered locally

Not yet recorded for this release.

## Live

- Release 0.1.0 was published on 24 December 2026; the files GitHub Pages served were compared byte for byte with the repository: 107 of 107 the same.
- Releases 0.2.0 and 0.2.1 were published on 25 December 2026; the files GitHub Pages served were compared byte for byte with the repository: all the same.
- The live check of release 0.3.0 is written here after it is published.

## Not checked

- Whether each listing is an open shop today (no field visit).
- Whether each brand's mark is its current one (the research register's file is taken as it is).
- Browsers other than Chromium.
- The buildings with the basemap's own tiles (OpenStreetMap): the tile host is not reachable where this release was built, so malls and lone pins were drawn from CityMETER's building footprints; the real ones are to be looked at on the published page.
- Whether a listing really is in the building nearest to its point (the page says it is not confirmed).
- The English names of brands and shops (they stay as their sources write them).
