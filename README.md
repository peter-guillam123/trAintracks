# trAintracks

A dashboard of open rail data from the Office of Rail and Road (ORR), built to
help a transport correspondent spot and check systemic stories: punctuality,
cancellations, who caused delays, Network Rail routes, stations, passengers
and freight. Not live train times.

## How it works

- `pipeline/build.py` fetches 25 tables from ORR's open API
  (`api.dataportal.orr.gov.uk`, no key needed) and ORR's station usage
  spreadsheets, then writes tidy JSON to `data/`. Standard library only.
- `.github/workflows/update-data.yml` runs it every Wednesday and commits any
  new figures.
- `index.html`, `css/` and `js/` are a static page with no build step and no
  outside libraries. Charts are hand-drawn SVG so they work by keyboard and
  screen reader.
- `data/reference/station_locations.json` gives each station a map position
  from the DfT's NaPTAN register. Rebuild it with
  `pipeline/geocode_stations.py` when new stations open (the weekly build
  lists any that are missing).

## Running it locally

```bash
python3 pipeline/build.py
```

```bash
python3 -m http.server 8000
```

Then open http://localhost:8000.

Figures are © ORR under the Open Government Licence. Sums, shares, averages
and changes are our own calculations and are labelled as such in the page.

## Logo, icons and social card

The A in the name is drawn as track. `assets/favicon.svg` is the browser-tab
icon and `assets/src/social-card.html` is the card shown when the link is
shared. After changing either, rebuild the PNGs with:

```bash
node assets/src/render.js
```
