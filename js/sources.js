// Every ORR table the dashboard uses, with the page on ORR's data portal
// where it can be read and downloaded as a spreadsheet.
const PORTAL = 'https://dataportal.orr.gov.uk';
const PERF = `${PORTAL}/statistics/performance/passenger-rail-performance`;
const USAGE = `${PORTAL}/statistics/usage/passenger-rail-usage`;
const FREIGHT = `${PORTAL}/statistics/usage/freight-rail-usage-and-performance`;
const STN = `${PORTAL}/statistics/usage/estimates-of-station-usage`;

export const TABLES = {
  '3114a': ['Public Performance Measure by operator', `${PERF}/table-3114a-public-performance-measure-by-operator-and-sector-periodic/`],
  '3121': ['Cancellations by Network Rail region', `${PERF}/table-3121-passenger-cancellations-by-network-rail-region-periodic-1/`],
  '3122': ['Cancellations by Network Rail route', `${PERF}/table-3122-passenger-cancellations-by-network-rail-route-periodic-1/`],
  '3124': ['Trains planned and cancellations by operator', `${PERF}/table-3124-trains-planned-and-cancellations-by-operator-periodic/`],
  '3130': ['Time to 3 and cancellations by station and operator', `${PORTAL}/statistics/performance/performance-at-stations/`],
  '3131': ['On Time by Network Rail region', `${PERF}/table-3131-on-time-at-recorded-station-stops-by-network-rail-region-periodic-1/`],
  '3132': ['On Time by Network Rail route', `${PERF}/table-3132-on-time-at-recorded-station-stops-by-network-rail-route-periodic-1/`],
  '3138': ['Train punctuality by operator', `${PERF}/table-3138-train-punctuality-at-recorded-station-stops-by-operator-periodic/`],
  '3144a': ['Average passenger lateness by operator', `${PERF}/table-3144a-average-passenger-lateness-by-operator-and-sector-periodic/`],
  '3167': ['Punctuality and reliability by sub-operator', `${PERF}/table-3167-disaggregated-train-punctuality-and-reliability-performance-by-sub-operator-periodic/`],
  '3181a': ['Delay minutes per 1,000 train miles by region: all', `${PERF}/table-3181a-delay-minutes-per-1-000-train-miles-total-by-network-rail-region-periodic-1/`],
  '3181b': ['Delay minutes per 1,000 train miles by region: Network Rail', `${PERF}/table-3181b-delay-minutes-per-1-000-train-miles-network-rail-attributable-by-network-rail-region-periodic/`],
  '3181c': ['Delay minutes per 1,000 train miles by region: operators', `${PERF}/table-3181c-delay-minutes-per-1-000-train-miles-operator-attributable-by-network-rail-region-periodic/`],
  '3182a': ['Delay minutes per 1,000 train miles by route: all', `${PERF}/table-3182a-delay-minutes-per-1-000-train-miles-total-by-network-rail-route-periodic-1/`],
  '3182b': ['Delay minutes per 1,000 train miles by route: Network Rail', `${PERF}/table-3182b-delay-minutes-per-1-000-train-miles-network-rail-attributable-by-network-rail-route-periodic/`],
  '3182c': ['Delay minutes per 1,000 train miles by route: operators', `${PERF}/table-3182c-delay-minutes-per-1-000-train-miles-operator-attributable-by-network-rail-route-periodic/`],
  '3184': ['Delay minutes by operator and cause', `${PERF}/table-3184-delay-minutes-by-operator-and-cause-periodic/`],
  '1214': ['Passenger revenue, public and private operators', `${USAGE}/table-1214-passenger-travel-revenue-by-operator-status-periodic/`],
  '1224': ['Passenger journeys, public and private operators', `${USAGE}/table-1224-passenger-journeys-by-operator-status-periodic/`],
  '1311': ['Freight moved by Network Rail region', `${FREIGHT}/table-1311-freight-moved-by-network-rail-region-periodic/`],
  '1314': ['Freight moved by commodity', `${FREIGHT}/table-1314-freight-moved-by-commodity-periodic-1/`],
  '1351': ['Freight cancellations by region', `${FREIGHT}/table-1351-freight-cancellations-by-network-rail-region-periodic-1/`],
  '1361': ['Freight cancellations and lateness by region', `${FREIGHT}/table-1361-freight-cancellations-and-lateness-by-network-rail-region-periodic-1/`],
  '1410': ['Entries, exits and interchanges by station (latest year)', `${STN}/table-1410-passenger-entries-and-exits-and-interchanges-by-station/`],
  '1415': ['Entries, exits and interchanges by station, since 1997', `${STN}/table-1415-time-series-of-passenger-entries-and-exits-and-interchanges-by-station/`],
};

// ORR's topic pages: releases, notes and its quality report on each measure.
export const TOPICS = {
  perf: { name: 'Passenger rail performance', url: `${PERF}/`, quality: `${PORTAL}/media/lvqlsyh3/passenger-performance-quality-report.pdf` },
  stations: { name: 'Performance at stations', url: `${PORTAL}/statistics/performance/performance-at-stations/`, quality: `${PORTAL}/media/lvqlsyh3/passenger-performance-quality-report.pdf` },
  usage: { name: 'Estimates of station usage', url: `${STN}/`, quality: `${PORTAL}/media/1917/station-usage-quality-and-methodology-report.pdf` },
  journeys: { name: 'Passenger rail usage', url: `${USAGE}/`, quality: `${PORTAL}/media/1234/passenger-usage-quality-report.pdf` },
  freight: { name: 'Freight rail usage and performance', url: `${FREIGHT}/`, quality: `${PORTAL}/media/1233/freight-quality-report.pdf` },
};

// What each ORR table is, in plain English. Used by the "About this data"
// panel on every chart and by the guide page.

const API = 'https://api.dataportal.orr.gov.uk/api/tables';

export const SOURCES = {
  punctuality: {
    table: '3138',
    theme: 'performance',
    tables: ['3138'],
    topic: 'perf',
    name: 'Train punctuality at recorded station stops by time band',
    what: 'The share of station stops where the train arrived on time or within a set number of minutes. ORR counts every stop where arrival was recorded, not just the last stop.',
    measures: [
      ['On Time', 'Arrived early or less than one minute late. This has been the headline measure since April 2019.'],
      ['Time to 3', 'Arrived less than three minutes late (including early and On Time).'],
      ['Time to 15', 'Arrived less than 15 minutes late. Useful for spotting serious delays.'],
    ],
    watch: [
      'Cancelled trains are not in these figures. An operator can look punctual while cancelling a lot, so read cancellations alongside.',
      'Performance is seasonal. Autumn (roughly periods 7 to 9) is worse every year because of leaf-fall. Compare with the same period last year, not the period before.',
      'Small operators run few trains, so their percentages jump about more.',
    ],
    freq: 'Every four weeks, about two to three weeks after the period ends.',
  },
  cancellations: {
    table: '3124',
    theme: 'performance',
    tables: ['3124'],
    topic: 'perf',
    name: 'Cancellations by train operator, with responsibility',
    what: 'The share of planned trains that were cancelled. A train cancelled outright counts as one; a train that skipped part of its journey counts as a half.',
    measures: [
      ['Cancellations (%)', 'Cancellation score divided by trains planned.'],
      ['Responsibility', 'ORR splits the score four ways: Network Rail (infrastructure and network management), outside events on Network Rail\'s side (weather, trespass and so on), the operator\'s own fault, and outside events on the operator\'s side.'],
    ],
    watch: [
      'Trains removed from the timetable the night before (so-called P-coded cancellations) do not count as cancelled here. ORR publishes those separately on its portal.',
      'Responsibility is agreed between Network Rail and the operator and can be disputed.',
    ],
    freq: 'Every four weeks.',
  },
  lateness: {
    table: '3144a',
    theme: 'performance',
    tables: ['3144a'],
    topic: 'perf',
    name: 'Average passenger lateness',
    what: 'ORR\'s estimate of how many minutes late, on average, passengers arrived, taking account of how busy each train is. It goes back to 2010.',
    measures: [['Average passenger lateness', 'Minutes. Lower is better.']],
    watch: [
      'ORR\'s quality report sets out exactly how passenger numbers are estimated. Check it before relying on small changes.',
    ],
    freq: 'Every four weeks.',
  },
  ppm: {
    table: '3114a',
    theme: 'performance',
    tables: ['3114a'],
    topic: 'perf',
    name: 'Public Performance Measure (PPM)',
    what: 'The old headline measure: the share of trains reaching their final destination within five minutes (ten for long-distance operators), counting cancelled trains as failures.',
    measures: [['PPM (%)', 'Higher is better.']],
    watch: [
      'The industry replaced PPM with On Time in April 2019. PPM allows five or ten minutes\' leeway, so it usually gives a higher figure than On Time. Check which measure a claim uses.',
    ],
    freq: 'Every four weeks.',
  },
  delays: {
    table: '3184',
    theme: 'performance',
    tables: ['3184'],
    topic: 'perf',
    name: 'Delay minutes by cause, by train operator',
    what: 'Every minute of delay to an operator\'s trains is put down to a cause. This table shows who caused the delays each operator suffered.',
    measures: [
      ['Network Rail caused', 'Track, signals and other assets, weather, outside events such as trespass, and network management.'],
      ['Caused by the operator itself', 'Its own trains breaking down, its own crew (including shortages), its stations and its operations. The industry calls this "TOC on self".'],
      ['Caused by other operators', 'Knock-on delay from another company\'s train, for example a failed freight or a late train ahead. The industry calls this "TOC on TOC".'],
    ],
    watch: [
      'These are raw minutes, so big operators have more. Compare shares, or an operator against itself over time.',
      'Delay attribution is a negotiation between Network Rail and operators. The split shows what was agreed, not an independent ruling.',
      'External causes (trespass, fatalities, cable theft) sit on Network Rail\'s side of the ledger even though Network Rail did not cause them.',
    ],
    freq: 'Every four weeks.',
  },
  suboperators: {
    table: '3167',
    theme: 'performance',
    tables: ['3167'],
    topic: 'perf',
    name: 'Trains planned, cancellations and Time to 3 by sub-operator',
    what: 'Some operators report separate figures for parts of their network, such as Northern\'s regions or GTR\'s brands.',
    measures: [['Sub-operator', 'The part of the business, as the operator reports it.']],
    watch: ['Sub-operator names change when operators reorganise.'],
    freq: 'Every four weeks.',
  },
  regions: {
    table: '3131, 3121, 3181a–c',
    theme: 'performance',
    tables: ['3131', '3121', '3181a', '3181b', '3181c'],
    topic: 'perf',
    name: 'Performance by Network Rail region',
    what: 'Network Rail splits Great Britain into five regions. These tables show On Time, cancellations, and delay minutes per 1,000 train miles for all trains running in each region, whichever operator ran them.',
    measures: [
      ['Delay minutes per 1,000 train miles', 'Delay scaled by how much the network was used, so places can be compared fairly.'],
      ['Caused by Network Rail / by operators', 'The same delay split by who was responsible.'],
    ],
    watch: ['Moving annual average figures (the last 13 periods) are steadier than single periods.'],
    freq: 'Every four weeks.',
  },
  routes: {
    table: '3132, 3122, 3182a–c, 3130c',
    theme: 'performance',
    tables: ['3132', '3122', '3182a', '3182b', '3182c', '3130'],
    topic: 'perf',
    name: 'Performance by Network Rail route',
    what: 'The same measures as the regions, for Network Rail\'s 14 routes (Anglia, Kent, Sussex, Wessex, Western and so on). Useful for stories about a stretch of infrastructure rather than a train company.',
    measures: [
      ['Delay minutes per 1,000 train miles', 'Delay scaled by how much the route was used.'],
      ['Station Time to 3', 'From table 3130c: the share of station stops on the route within three minutes.'],
    ],
    watch: ['Route boundaries do not match operator areas. A route\'s figures mix several operators.'],
    freq: 'Every four weeks.',
  },
  stations: {
    table: '3130a, 3130b',
    theme: 'performance',
    tables: ['3130'],
    topic: 'stations',
    name: 'Punctuality and cancellations by station',
    what: 'For every station: the share of recorded stops within three minutes of the timetable, and the share of scheduled stops that were cancelled. Table 3130b splits this by the operators calling there.',
    measures: [
      ['Time to 3 (%)', 'Recorded stops at this station less than three minutes late.'],
      ['Cancellations (%)', 'Scheduled stops at this station that did not happen.'],
      ['Year figures', 'Our averages of the last 13 periods, weighted by scheduled stops. ORR does not publish a yearly station figure.'],
    ],
    watch: [
      'Quiet stations have few stops, so one bad day moves the figure a lot. Use the busy-stations filter for rankings.',
      'Station figures are published later than operator figures, so the latest period may be a month or two behind.',
    ],
    freq: 'Every four weeks, from April 2023.',
  },
  usage: {
    table: '1410, 1415',
    theme: 'usage',
    tables: ['1415', '1410'],
    topic: 'usage',
    name: 'Estimates of station usage',
    what: 'Entries and exits at every station each financial year (April to March), from 1997-98. They are estimates built from ticket sales, not counts at the barriers.',
    measures: [
      ['Entries and exits', 'One journey from A to B adds one exit at B and one entry at A.'],
      ['Interchanges', 'People changing trains at the station.'],
    ],
    watch: [
      'Because they come from tickets, stations near ticket boundaries, and travel on passes or contactless, can be miscounted. ORR flags known problems in its notes.',
      'ORR changed its method in 2022-23, marked as a break in the series. Comparisons across that year need care.',
      'New lines (such as the Elizabeth line) and new stations move passengers between stations.',
    ],
    freq: 'Once a year, usually in December.',
  },
  journeys: {
    table: '1224, 1214',
    theme: 'usage',
    tables: ['1224', '1214'],
    topic: 'journeys',
    name: 'Passenger journeys and revenue, public and private operators',
    what: 'Journeys and fares income each period, split between operators owned by the Department for Transport\'s holding company (DfT Operator, DfTO) and the rest.',
    measures: [
      ['Journeys (millions)', 'Passenger journeys on the operators in each group.'],
      ['Revenue (£ millions)', 'Ticket income. Not adjusted for inflation.'],
    ],
    watch: [
      'Operators move into public ownership as contracts end, so the public share grows for that reason alone. It is not a sign that public operators are winning passengers.',
      'Revenue is in cash terms. Fares rise most years, so revenue growth is not the same as more travel.',
    ],
    freq: 'Every four weeks, from April 2024.',
  },
  freight: {
    table: '1311, 1314, 1351, 1361',
    theme: 'usage',
    tables: ['1314', '1311', '1351', '1361'],
    topic: 'freight',
    name: 'Freight moved and freight performance',
    what: 'Freight moved, in net tonne kilometres (one tonne carried one kilometre), by region and by type of goods. Plus the share of commercial freight trains cancelled, or cancelled or 15 minutes late, for reasons outside the freight company\'s control.',
    measures: [
      ['Net tonne kilometres', 'Tonnes carried multiplied by distance.'],
      ['Freight cancellations', 'Only those caused by Network Rail or another operator.'],
    ],
    watch: ['Coal haulage collapsed after 2015 as power stations closed, so long-run totals mostly show that.'],
    freq: 'Every four weeks.',
  },
};

export function apiUrl(table, theme = 'performance') {
  return `${API}/${theme}/${table}`;
}

function linkTable(id) {
  const t = TABLES[id];
  return t ? `<a href="${t[1]}" target="_blank" rel="noopener">table ${id}</a>` : `table ${id}`;
}

// Plain text, for pasting into copy or notes: names every table, with its web address.
export function citation(key, periodText) {
  const s = SOURCES[key];
  const ids = s.tables;
  const list = ids.length > 1 ? `tables ${ids.slice(0, -1).join(', ')} and ${ids[ids.length - 1]}` : `table ${ids[0]}`;
  const urls = ids.filter((id) => TABLES[id]).map((id) => (ids.length > 1 ? `Table ${id}: ${TABLES[id][1]}` : TABLES[id][1]));
  return `Source: Office of Rail and Road, ${list} (${s.name})${periodText ? `, ${periodText}` : ''}. Open Government Licence. ${urls.join(' ')}`.trim();
}

// The same, with each table number linked, for showing under a chart.
export function sourceHtml(key, periodText, escFn) {
  const s = SOURCES[key];
  const ids = s.tables;
  const links = ids.map((id) => (TABLES[id] ? `<a href="${TABLES[id][1]}" target="_blank" rel="noopener">${id}</a>` : id));
  const list = links.length > 1 ? `${links.slice(0, -1).join(', ')} and ${links[links.length - 1]}` : links[0];
  return `Source: ORR ${ids.length > 1 ? 'tables' : 'table'} ${list}${periodText ? ` · ${escFn(periodText).replace(/(\d)-(\d)/g, '$1\u2011$2')}` : ''}`;
}

// Links to every table a source draws on, for the "check it" lists.
export function tableList(ids) {
  return ids.filter((id) => TABLES[id]).map((id) =>
    `<li><a href="${TABLES[id][1]}" target="_blank" rel="noopener">ORR table ${id}: ${TABLES[id][0]}</a></li>`).join('');
}

export const GLOSSARY = [
  ['Railway period', 'The rail industry\'s month: four weeks. There are 13 a year, starting on 1 April. "P7 2026-27" is the seventh period of the year that runs from April 2026 to March 2027, which falls in September and October.'],
  ['Moving annual average', 'The average over the latest 13 periods, so a whole year. Steadier than one period and free of seasonal ups and downs.'],
  ['Same period last year', 'The fair comparison for one period, because of seasonal effects such as autumn leaf-fall.'],
  ['On Time', 'Arrived at a station stop early or less than a minute late. The headline punctuality measure since April 2019.'],
  ['Time to 3, Time to 15', 'Arrived less than 3 or 15 minutes late.'],
  ['PPM', 'Public Performance Measure, the headline measure until 2019. Within 5 minutes of the timetable at the final destination (10 for long-distance), with cancellations counted as failures.'],
  ['Cancellation score', 'A full cancellation counts as 1, a part cancellation as a half.'],
  ['P-coded cancellation', 'A train removed from the timetable at short notice, usually by 10pm the night before. These do not count as cancellations in the main figures.'],
  ['TOC', 'Train operating company.'],
  ['TOC on self', 'Delay an operator caused to its own trains.'],
  ['TOC on TOC', 'Delay one operator caused to another.'],
  ['Contracted operator', 'Runs services under contract to a government body (the DfT, Transport Scotland, the Welsh Government or Transport for London). ORR\'s tables call these "franchised".'],
  ['Open access operator', 'A commercial company running its own services and taking its own revenue risk, such as Grand Central, Hull Trains and Lumo.'],
  ['DfTO', 'DfT Operator, the government company that owns operators taken into public ownership.'],
  ['Network Rail region and route', 'Network Rail runs the track in five regions, divided into 14 routes. These follow the infrastructure, not train companies.'],
  ['Delay minutes per 1,000 train miles', 'Delay scaled by how much the network is used, so busy and quiet areas can be compared.'],
  ['[z] and [x]', 'ORR\'s markers for "not applicable" and "not available". This dashboard shows them as gaps.'],
];
