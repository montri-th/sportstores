# Changelog — CityMETER · Sport Stores

Newest first. Figures are listings in the research register on the day it was read, not a count of every shop in Thailand.

## 0.3.13 — 2027-01-01

- citymeter-shell 0.16.0. The menu lists Condo for Sale, Condo for Rent and House for Sale, a link to a condominium or an estate of theirs opens it, and the list of what opens, grows or closes near a place names the place itself “here”. No data file changes.

## 0.3.12 — 2027-01-01

- The round of January gives 251 more places a point: 735 → 986 of 1,099, so they open on the map and count for the neighbourhoods.
- The first finding opens on the three neighbourhoods that hold most brands.
- citymeter-shell 0.15.0. A map that cannot start says why in plain words, a part of the page whose files a site does not hold leaves itself out, the market section says where a register does not reach, and a new block in it lists what opens, grows or closes near the place, each row with its year and the page it was read from.

## 0.3.11 — 2027-01-01

- Where the page is published its register arrives in parts: the whole country at once, with every point to about a kilometre, and the exact point and the sources of a place when a reader looks at its province.
- A place opens on its exact point as before, and every count, name and link is the same.
- citymeter-shell 0.14.0. No data file changes.

## 0.3.10 — 2026-12-31

- The section of the neighbourhoods says what stands round the places of this kind more than round other businesses of the same district, and what customers told those who asked them.
- The registered people to December 2030 on a neighbourhood are the middle of the projection, no longer the low end of its range. An open neighbourhood stands clear of the legend, and its card on a phone keeps the count and the buttons.
- citymeter-shell 0.13.0.

## 0.3.9 — 2026-12-31

- How much the page is used is counted in totals, without knowing who. A line under the answer says what is counted and turns it off.
- citymeter-shell 0.12.0. No data file changes.

## 0.3.8 — 2026-12-31

- A name typed in the search box opens what it means: a brand, a company, a shop, a centre or an area (`js/find.js`).
- Every such view has a short link to send, and a place can be kept in the reader's own browser and set beside another.
- A view about one brand or one company shows all of its places and says first where they stand.
- The market section says its findings as cards, with about how many people live round a point.
- The market section shows where this kind of business gathers, what it stands with and where that place is heading; each neighbourhood has a link of its own.
- citymeter-shell 0.11.0. New data file: the companies behind 21 brands (`data/brand-groups.json`).

## 0.3.7 — 2026-12-26

- citymeter-shell 0.10.1: the dataset picker lists Non-bank, in Location. No data file changes.

## 0.3.6 — 2026-12-26

- 2 more listings are tied to the centre their own branch name names: 559 of 1,099 listings stand in a centre.
- The research register was read again on 26 December 2026.
- No listing was added or removed.
- The shared shell is citymeter-shell 0.10.0. The data were built again on 26 December 2026.

## 0.3.5 — 2026-12-26

- Open any province, district, subdistrict, shopping centre, neighbourhood or shop and read its market in one section: who is there, the price level, how many shops of the same kind there are, the hours likely to be busy, and how many people it gains or loses by 2030, with the opportunities, obstacles and risks.
- A flat first map uses the room beside the key, so the area is drawn larger.
- When a source is waiting for its next round the page says so under its sources, with the date its data reaches.
- When the main source of an answer is two rounds late, the page keeps the figures and stops giving the answer and the ranking.
- The last Thai words of the English page are in English.
- The shared shell is citymeter-shell 0.10.0. The data are those of release 0.3.4.

## 0.3.4 — 2026-12-25

- At the owner's request: no link to GitHub on the page or in the documents it opens. Sources kept on GitHub are named in words. No data file changes.

## 0.3.3 — 2026-12-25

- The 3D scene has the look of its family (`js/look.js` → `js/shell/scene.js`): the opened place opaque and round-cornered among solid neighbours, a modelled height never above what a footprint of that size can have.
- The basemap's flat building footprints lie beneath the data colours, no longer above them.
- `js/shell/market.js` with `market.css` (reading the market) and `js/shell/freshness.js` (sources in their rounds) are in the shell, not used by this page yet.
- The shared shell is citymeter-shell 0.9.0. The data are those of release 0.3.2.

## 0.3.2 — 2026-12-25

- citymeter-shell 0.8.2, at the owner's request: the dataset picker also lists Road Accessibility, in Living. Nothing else changes.

## 0.3.1 — 2026-12-25

- citymeter-shell 0.8.1, at the owner's request: the dataset picker also lists Resident, in Living. Nothing else changes.

## 0.3.0 — 2026-12-25

- A pin and its 3D building, at the owner's request: a listing that is in no linked mall shows the building its own point stands in; where there is none, the nearest building within 25 m, with the distance, a dashed line on the ground and the words “not confirmed as this one”. The camera frames that building, the pin stands on its roof, and the card says which of the two it is. A listing in a mall shows the whole mall as before.
- Measured on 2026-12-25 with CityMETER's building footprints: of 182 listings on a point of their own, 172 of them where footprints exist, 94 stand in a building (55 %), 44 have one within 25 m (26 %) and 34 have none that near. The page asks OpenStreetMap first, so a pin may read differently there.
- Province › district › subdistrict, at the owner's request: a province shows its districts and a district its subdistricts, by colour, labels and a ranked list with shares and densities; the open one shows its brands, venues, neighbourhoods and listings. 731 of 1,088 listings with a province have a district and 731 a subdistrict. The rest are counted apart as “not known”, never moved and never hidden.
- The first finding of every view says where its listings gather: neighbourhoods, provinces, districts or subdistricts, beside the share of registered people who live there when the area context holds it.
- The country opens on its provinces: here the three neighbourhoods with most brands hold under a quarter of them, so the finding names the three provinces with most listings, and the colours and labels of the provinces count listings too.
- One look for an open place, at the owner's request: a listing that stands alone opens with the same eye-angle camera and the same quiet, see-through surroundings as a listing in a mall, zoomed in until its building is seen among its neighbours; the eye-angle control works there too.
- Addresses of districts and subdistricts can be shared (`at=BKK/D/1039`, `at=BKK/S/103902`); an unknown code opens the level above it.
- The data is unchanged: every file under `data/` has the bytes of release 0.2.1. Shared shell 0.8.0.

## 0.2.1 — 2026-12-25

- Listings linked to their mall or other venue by id: 485 → 557 (364 → 432 of those that pass the count rule), in 120 venues (111 before). Each of them shows the venue's name, its mark when there is one, and every building of the mall when CityMETER · Shopping Center has checked its site.
- 67 of these links were candidates until the family's review confirmed them against an official page of the brand or of the mall that names the mall. They were written into the research register first and are read from there.
- Listings without any point on the map: 413 → 364 (250 → 205 of those that pass the count rule). A linked listing without a point of its own stands on its venue's reference point, and the page says so.
- 13 listings whose own points lie more than 1 km from the confirmed venue stand on the venue's reference point.
- 5 outlets that are also in the Apparel register under the same outlet id stand in the mall that register confirms: one shop, one mall in both demos.
- The selected listing stands out on any ground: a larger pin on a plain disc inside its ring, with its brand mark beside it even where dozens of shops share one reference point.
- A listing whose link to a venue is not confirmed reads “not linked to a venue yet”; it read “unclassified” before. It never says that the shop stands outside a mall.
- 29 brand marks that sat small inside a wide blank margin are shown without it. No mark is cut, recoloured, redrawn or enlarged.
- 1 logo file whose picture shows a telephone number is no longer used; the brand shows its name.
- Brands with a mark: 149 of 190 → 148 of 190.
- The research register was read again on 2026-12-25: 1,099 listings, 719 pass the count rule, as before.

## 0.2.0 — 2026-12-25

- Every listing of the research register is on the page with its status, at the owner's request: 1,099 listings, 719 of them pass the sheet's count rule.
- Brand marks (149 of 190 brands) and venue marks (64 venues): a file is matched by its SHA-256 and the brand id, a venue's by the venue id.
- A listing in a mall shows the mall's whole campus in 3D (shared shell 0.7.8).
- An area at zero has no label on the map. When the filters leave one brand, areas are read by its outlets.
- A point the register has not verified is a hollow ring with the words “position not verified”. A source link whose address carries contact details is withheld; the site is named instead.

## 0.1.0 — 2026-12-24

- First release: the “branded shops” kind of the CityMETER demo family, on the code of CityMETER · Optical Shops 0.1.9, made at the owner's request.
