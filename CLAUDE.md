# trAintracks

A dashboard of open rail data to help the Guardian's transport correspondent
spot systemic stories: punctuality, cancellations, who caused delays, station
usage and the like. Not live arrivals.

Kind: Work
Audience: The Guardian's transport correspondent (knows rail well, not a data specialist)
Voice: Plain instructional
Design: Its own look (no Guardian fonts, colours or branding)

## Scope

- Version one uses ORR (Office of Rail and Road) data portal tables only. No
  sign-up feeds yet (Rail Data Marketplace, Network Rail open data).
- Data is fetched on a schedule by a script, tidied into JSON in the repo, and
  read by a static page. The page never calls ORR directly.
- Every chart explains what the data is, where it comes from and what to
  watch out for, and offers a CSV download and a citable source line.

## Cautions

- Never invent figures. If a table's meaning is unclear, say so in the UI.
- The industry switched its headline measure from PPM to "On Time" in April
  2019. Don't let comparisons cross that line without a warning.
- Public: Chris agreed on 1 December 2026 to publish on GitHub Pages
  (peter-guillam123.github.io/trAintracks). No need to ask again before
  deploying. It has a card on the peter-guillam123.github.io index
  (added 1 December 2026); keep its description current.

## Public ownership register

- `data/reference/ownership.json` lists every change of hands, each with a
  government source and quote. ORR doesn't publish this, so it is kept by
  hand. When a scheduled transfer date passes, move it from `scheduled` to
  `changes` after checking the gov.uk (or Transport Scotland / Welsh
  Government) announcement; until then the page shows it as "announced
  date, not yet re-checked". Add any new announced dates to `scheduled`.
- Comparisons on that page are relative to the rest of the network over
  the same 13 periods either side. Keep it that way; don't add raw
  before-and-after claims.
