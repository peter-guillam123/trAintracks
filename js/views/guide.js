import { esc } from '../data.js';
import { h } from '../ui.js';
import { GLOSSARY, TABLES, TOPICS } from '../sources.js';

export default async function guide(root) {
  root.appendChild(h(`<div class="prose">
    <h1>Guide to the data</h1>
    <p class="lede">Where the figures come from, what they mean, and the traps to avoid before quoting them.</p>

    <h2>Where it comes from</h2>
    <p>Almost everything here comes from the Office of Rail and Road (ORR), the rail regulator. ORR publishes performance and usage figures every four weeks, about two to three weeks after each period ends, through an open API that needs no key. Station footfall comes from ORR's yearly station usage tables. Station map positions come from the Department for Transport's NaPTAN register of stops.</p>
    <p>A script fetches the tables once a week, tidies them and saves them with the dashboard. It does not change ORR's numbers. Where the dashboard adds things up, takes shares, averages periods or works out changes, the chart says so.</p>

    <h2>Using it for a story</h2>
    <h3>Checking a claim about blame</h3>
    <p>When an operator says delays were down to Network Rail, the weather or another company, open <a href="#/delays">Who caused the delays</a>, pick the operator and look at the split for the periods in question. The bar chart of causes shows which parts grew. Remember that the split is agreed between the industry parties, not set by an outside referee.</p>
    <h3>Is this worse than usual?</h3>
    <p>On an operator's page, the "this year against earlier years" chart puts each year side by side, period by period. If this autumn's line sits well below earlier autumns, the bad run is more than leaf-fall.</p>
    <h3>Did it get better in public hands?</h3>
    <p><a href="#/ownership">Public ownership</a> compares each operator's year before its handover with the year after, against the change across the rest of the network over the same months. That strips out things that hit everyone, such as Covid, strikes and the seasons. It can't strip out things that arrived with the new owner, such as new trains or timetables, so treat it as a description, not proof of cause. Operators less than a year into public ownership are marked too soon to tell. The handover dates come from a register we keep by hand, with a link to the government announcement for each.</p>
    <h3>Worst stations and routes</h3>
    <p>Use <a href="#/stations">Stations</a> with "Busy only" switched on, and sort by Time to 3, cancellations or the change on last year. For a stretch of track, use <a href="#/network">Network Rail routes</a>, which shows whether Network Rail or the operators are causing the delay.</p>
    <h3>Checking a figure at source</h3>
    <p>Under every chart, the table number links to ORR's page for that table, where you can see the full table and download it. "About this data and its sources", under each chart, lists every table the chart uses, ORR's notes on the method and a citation you can copy. Each flag on the overview names the ORR table, and the rows and periods to look at.</p>
    <p>Figures the dashboard works out itself, such as 13-period station averages, sums of delay minutes or changes on a year earlier, are labelled as our calculations. The CSV under each chart gives the exact numbers, so you can redo the sum.</p>
    <h3>Quoting a figure</h3>
    <p>"Copy citation", in the same panel, gives a line naming the ORR table, the period, its web address and the licence. Give the period and its dates ("the four weeks to 17 October"), and say whether a figure is for one period or a 13-period average.</p>

    <h2>Traps</h2>
    <ul>
      <li><strong>Seasons.</strong> Performance is always worse in autumn (roughly periods 7 to 9). Compare a period with the same period last year, or use 13-period averages.</li>
      <li><strong>Punctuality leaves out cancelled trains.</strong> On Time and Time to 3 only count trains that ran. Look at cancellations too.</li>
      <li><strong>Late-notice cancellations are not counted.</strong> Trains removed from the plan by the night before (P-coded) are not in the cancellation figures. ORR publishes them separately.</li>
      <li><strong>PPM and On Time are different measures.</strong> PPM, the old headline, allows five or ten minutes' leeway and so gives higher figures.</li>
      <li><strong>Small numbers.</strong> Small operators and quiet stations swing a lot from period to period.</li>
      <li><strong>Raw delay minutes make big operators look worse.</strong> They run more trains and so rack up more minutes. Compare shares, or an operator with itself over time.</li>
      <li><strong>Public versus private.</strong> The publicly owned share of journeys and revenue grows as contracts end and operators move across. It is not evidence that one model works better.</li>
      <li><strong>Footfall estimates.</strong> Station usage comes from ticket sales. ORR changed its method in 2022-23, and new lines move passengers between stations.</li>
    </ul>

    <h2>Words and measures</h2>
    <dl>${GLOSSARY.map(([a, b]) => `<dt>${esc(a)}</dt><dd>${esc(b)}</dd>`).join('')}</dl>

    <h2 id="tables">Every ORR table used here</h2>
    <p>Each link opens ORR's own page for the table, which shows it in full and has buttons to download it as Excel or CSV. Station footfall tables download as spreadsheets.</p>
    <ul class="checklist">${Object.entries(TABLES).map(([id, [name, url]]) =>
      `<li><a href="${url}" target="_blank" rel="noopener">Table ${esc(id)}: ${esc(name)}</a></li>`).join('')}</ul>
    <h3>ORR's notes on how the figures are made</h3>
    <ul class="checklist">${Object.values(TOPICS).map((t) =>
      `<li><a href="${t.url}" target="_blank" rel="noopener">${esc(t.name)}</a> · <a href="${t.quality}" target="_blank" rel="noopener">quality report (PDF)</a></li>`).join('')}</ul>
    <p>Everything is also on <a href="https://api.dataportal.orr.gov.uk/" target="_blank" rel="noopener">ORR's data API</a>, which is where this dashboard fetches it. Station positions come from the DfT's <a href="https://beta-naptan.dft.gov.uk/" target="_blank" rel="noopener">NaPTAN</a> register.</p>

    <h2>Not here yet</h2>
    <p>These open sources would add detail but need an account or a longer build:</p>
    <ul>
      <li><strong>Historic Service Performance</strong> (Rail Data Marketplace): train-by-train records for about a year, for checking a particular commuter service.</li>
      <li><strong>Network Rail open data</strong>: live punctuality, short-notice timetable changes and temporary speed restrictions.</li>
      <li><strong>Transport for London</strong>: line status and disruption. TfL only gives the current state, so a history would have to be collected from now on.</li>
      <li><strong>ORR tables not yet in the API</strong>: complaints, Delay Repay claims, fares index and P-coded cancellations. ORR says it plans to add more tables to the API.</li>
    </ul>
  </div>`));
}
