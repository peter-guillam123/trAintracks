import { h } from '../ui.js';

export default async function about(root) {
  root.appendChild(h(`<div class="prose">
    <h1>About trAintracks</h1>
    <p class="lede">A dashboard of official rail figures, built to help the Guardian's transport correspondent find and check stories about how the railway is performing. It covers punctuality, cancellations, who caused delays, Network Rail routes, stations, passengers and freight.</p>

    <h2>What it is</h2>
    <p>It is a reporting tool, not a live departure board. It shows the patterns behind the headlines: which operators and routes are getting worse, who the industry blames for delays, and which stations people are using more or less.</p>
    <p>Every chart says what it shows, where the figures come from and what to watch for. Each one can be shown as a table, downloaded as a CSV, and cited with a copyable source line.</p>

    <h2>How it is made</h2>
    <p>A Python script fetches 25 tables from the Office of Rail and Road's open API, plus ORR's yearly station usage spreadsheets. It tidies them into small files that the page reads. A GitHub Action is set up to run the script once a week and save any new figures.</p>
    <p>The page is plain HTML, CSS and JavaScript with no outside libraries. The charts are drawn by hand so that they work with a keyboard and a screen reader, and on a phone. Station map positions come from the Department for Transport's NaPTAN register, matched to ORR's station names once and saved.</p>
    <p>The "Worth a look" flags are simple rules run on each update: records, the biggest changes on a year earlier, and outliers among busy stations. They are prompts, not findings.</p>
    <p>The code is on <a href="https://github.com/peter-guillam123/trAintracks">GitHub</a>.</p>

    <h2>Diary</h2>
    <ol class="diary" reversed>
      <li class="milestone">
        <div class="when">1 December 2026 <span class="ms">Milestone</span></div>
        <h3>Public ownership compared</h3>
        <p>A new page shows when each operator passed into public hands and whether its punctuality and cancellations changed afterwards. ORR's tables don't record ownership, so we built a register of the 14 changes of hands since 2014, each date checked against the UK, Scottish or Welsh government's own announcement and linked.</p>
        <p>A plain before-and-after would credit or blame nationalisation for Covid, strikes and the seasons, so each operator is measured against the rest of the network over the same year before and year after. Lining all the handovers up shows little overall change so far: of the nine with a full year either side, three fared better than the rest of the network on On Time, four worse and two moved in line. The page says plainly that this shows what changed, not why.</p>
      </li>
      <li>
        <div class="when">1 December 2026</div>
        <h3>Tidier chart footers</h3>
        <p>The line under each chart is now short ("Source: ORR table 3124 · P1 2019-20 to P7 2026-27") with the table numbers linked, next to two small buttons that no longer wrap awkwardly. "Copy source" became "Copy citation" and moved into the "About this data and its sources" panel, beside the citation itself, so you can see what you are copying.</p>
      </li>
      <li>
        <div class="when">1 December 2026</div>
        <h3>A map you can zoom, and a search you can find</h3>
        <p>The stations map now zooms: buttons, a pinch, a double-click or the keyboard, with station names appearing as you go in, busiest first. On a phone, a swipe still scrolls the page until you have zoomed in, so the map never traps your thumb.</p>
        <p>The search box moved to the top of the page and now looks through every station, including quiet ones that the "busy only" filter used to hide from it. Typing zooms the map to the matches and names them, and the top matches appear as links.</p>
      </li>
      <li class="milestone">
        <div class="when">1 December 2026 <span class="ms">Milestone</span></div>
        <h3>Every figure linked to its source</h3>
        <p>Every chart now links to ORR's own page for each table it uses, where the full table can be read and downloaded, plus ORR's notes on how the figures are made. Each flag on the overview names the table, and the rows and periods to look at. "Copy source" includes the table's web address.</p>
        <p>The flags now treat improvements the same way as declines, with the same tests and the same scores, and at least two improvements always show when there are any. Before, they ranked lower and stayed hidden below the first eight.</p>
      </li>
      <li>
        <div class="when">1 December 2026</div>
        <h3>Clear dates on every page</h3>
        <p>A panel under the tabs now says how far the figures run, when they were added here, when we last checked ORR, and when ORR's next figures are due. ORR doesn't fix dates for its four-weekly tables, only promising them within 15 working days of a period ending, so the "due" date is worked out from that.</p>
      </li>
      <li>
        <div class="when">1 December 2026</div>
        <h3>A name with its own A</h3>
        <p>The A in the name is now a stretch of track: two rails meeting at the top, with sleepers for crossbars. The same drawing is the browser-tab icon and sits on the card that appears when the link is shared.</p>
      </li>
      <li>
        <div class="when">1 December 2026</div>
        <h3>Online for feedback</h3>
        <p>Published on GitHub Pages so the transport desk can try it on a phone. The figures now update themselves every Wednesday.</p>
      </li>
      <li class="milestone">
        <div class="when">1 December 2026 <span class="ms">Milestone</span></div>
        <h3>First version</h3>
        <p>Built the first version from ORR's open API. We checked the starting brief against the source. ORR does run the API it describes, and the table numbers for delay causes (3184) and station punctuality (3130a and 3130b) are right. Most of the 31 tables in the API go back to 2019 or earlier. Station punctuality starts in April 2023, and the split of journeys between public and private operators in April 2024.</p>
        <p>ORR's tables give no station positions, so we matched all 2,599 stations by name to the DfT's NaPTAN register. A handful needed hand-made rules (Lincoln is "Lincoln Central" in NaPTAN, for instance).</p>
        <p>Chose to leave out sources that need accounts (train-by-train history, Network Rail feeds) until this version has been used for a while.</p>
      </li>
    </ol>
  </div>`));
}
