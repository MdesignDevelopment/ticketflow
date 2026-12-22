// Renders the Today-tab direction specimens with the REAL M.Design components (react-dom/server), so markup and
// classes are what the DS produces. Layout CSS for the queue is copied from src/app/globals.css (Daily operations),
// so My day and Daily operations share one set of rules.
//   node .ux-forge/today/directions/_render.mjs      (from the project root)
// Writes <slug>-engineer.html and <slug>-admin.html for briefing, instrument-panel, promise-line.
//
// Data: read-only from the DEV database branch on 2026-12-16 (getDailyOpsData, getL2JiraGaps, getReportFigures),
// matching the before screenshots (same tickets, same people). Engineer = Abdellah EL Bahli (most open tickets).
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { writeFileSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import * as DS from '@mdesign-solutions/ui';

const OUT = dirname(fileURLToPath(import.meta.url));
const h = React.createElement;
const F = React.Fragment;
const { AppHeader, SideNav, Tabs, List, ListItem, StatusPill, Link, IconButton, Button, Stat, BarChart, Sparkline, Card, Icon } = DS;

/* ================================================================== data */
const ME = {
  name: 'Abdellah EL Bahli',
  bands: [
    { key: 'urgent', pill: { tone: 'danger', icon: 'x', label: 'Overdue' }, title: 'Urgent, not picked up', rule: 'Start on the day it arrives', density: 'default', overdue: true,
      t: [{ n: '31905', p: 'UNIT-T', topic: 'Duct / Cable Operations', age: 3 }] },
    { key: 'late', pill: { tone: 'warning', icon: 'clock', label: 'Late' }, title: 'Over 3 business days', rule: 'Oldest first', density: 'default',
      t: [{ n: '31898', p: 'YUNGO', topic: 'Export / Schemes', age: 6, status: 'IN_PROGRESS' }, { n: '31903', p: 'HETA', topic: 'YAML / Import Error', age: 4, status: 'NOT_YET_STARTED' }] },
    { key: 'waiting', pill: { tone: 'neutral', icon: 'clock', label: 'Waiting' }, title: 'Not started, up to 3 business days', rule: 'Get them started', density: 'compact',
      t: [{ n: '31906', p: 'WKF', topic: null, age: 3 }, { n: '31907', p: 'BESIX', topic: 'Duct / Cable Operations', age: 3 }, { n: '31908', p: 'YUNGO', topic: 'Sheath / Cable Connectivity', age: 3 }] },
  ],
  fix: [
    { n: '30046', p: 'CIRCET', topic: 'Export / Schemes' }, { n: '30083', p: 'ESC', topic: 'Splicing Issues' },
    { n: '10502', p: 'JACOPS', topic: 'Sheath / Cable Connectivity' }, { n: '10529', p: 'BYON', topic: 'Export / Schemes' },
    { n: '30896', p: 'UNIT-T', topic: 'Export / Schemes' }, { n: '31232', p: 'CIRCET', topic: 'Comsof Issue' },
  ],
  clear: ['No reminder due', 'no L2 return to answer'],
  other: [{ label: 'In progress, inside the promise', n: 1 }, { label: 'At L2, Jira linked', n: 87 }],
  closing: [{ n: '31901', p: 'HETA', solved: '11 Dec' }, { n: '31902', p: 'EQUANS', solved: '11 Dec' }],
};
ME.total = ME.bands.reduce((s, b) => s + b.t.length, 0); // 6

const TEAM = {
  over: 4, working: 17, lateTomorrow: 9, urgent: 2, urgentOverdue: 2, needAction: 16, mine: 0,
  received: 6, receivedPrev: 35, solved: 5, solvedPrev: 36, backlog: 239, backlogFri: 236,
  weeks: [
    ['28 Sep', 48, 45, 185], ['5 Oct', 55, 61, 180], ['12 Oct', 43, 34, 191], ['19 Oct', 38, 41, 193], ['26 Oct', 51, 44, 206], ['2 Nov', 34, 34, 213],
    ['9 Nov', 30, 47, 196], ['16 Nov', 50, 45, 207], ['23 Nov', 59, 61, 215], ['30 Nov', 55, 54, 226], ['7 Dec', 61, 54, 236], ['This week (so far)', 6, 5, 239],
  ],
  hold: [{ reason: 'Reason not set', icon: 'circle-help', n: 3, longest: 2 }, { reason: 'Waiting for a colleague', icon: 'users', n: 1, longest: 4 }],
  noJira: 53,
  load: [ // by name, not by count (capacity, not ranking)
    { name: 'Abdellah EL Bahli', ns: 5, ip: 2, oh: 0, ro: 0 },
    { name: 'Issam El-farissi', ns: 6, ip: 0, oh: 3, ro: 0 },
    { name: 'Mohamed amin HAJJOUM', ns: 2, ip: 1, oh: 0, ro: 0 },
    { name: 'Morad ELferdousy', ns: 0, ip: 0, oh: 0, ro: 0 },
    { name: 'zafivavaly mahaligny durnaud', ns: 1, ip: 0, oh: 1, ro: 0 },
  ],
  average: '4.2', highAbove: '6.3', high: ['Abdellah EL Bahli', 'Issam El-farissi'],
  // Being worked on (not started, in progress, reopened) by age in business days: [ns, ip]
  ages: [[0, 0], [0, 0], [4, 0], [8, 1], [2, 0], [0, 1], [0, 1]],
};
TEAM.holdTotal = TEAM.hold.reduce((s, r) => s + r.n, 0);
const openOf = (r) => r.ns + r.ip + r.oh + r.ro;

/* ================================================================== helpers */
const el = (tag, cls, ...kids) => h(tag, cls ? { className: cls } : null, ...kids);
const mono = (t) => h('span', { className: 'font-mono' }, t);
const sr = (t) => h('span', { className: 'sr-only' }, t);
const muted = (t, cls = 'body-sm') => h('span', { className: `${cls} text-ink-muted` }, t);
const STATUS = { IN_PROGRESS: { tone: 'info', label: 'In progress' }, NOT_YET_STARTED: { tone: 'neutral', label: 'Not started' } };
const plural = (n, one, other) => (n === 1 ? one : other);
const countLink = (n, label, cls = '') => h(Link, { href: '/tickets?ids=…', className: `tf-countlink ${cls}`, 'aria-label': label }, String(n));
const infoBtn = () => h(IconButton, { icon: 'info', label: 'How this is counted', variant: 'ghost', size: 'sm' });
const ageMeta = (d) => h('span', { className: 'tf-age', title: `${d} business days` },
  h('span', { 'aria-hidden': 'true' }, mono(String(d)), h('span', { className: 'tf-age__unit' }, 'd')), sr(`Age: ${d} business days`));
const only = (desk, mob) => h(F, null, el('div', 'only-desk', desk), el('div', 'only-mob', mob));

/* ================================================================== chrome */
function Chrome({ role, children }) {
  const item = (label, icon, active = false) => ({ label, icon, href: '#', active });
  const sections = role === 'admin'
    ? [{ items: [item('Dashboard', 'layout-grid', true), item('Tickets', 'clipboard-check'), item('Library', 'layers')] },
      { title: 'Admin', items: [item('Internal dashboard', 'chart-column'), item('Reporting', 'file-text'), item('User management', 'users'), item('Settings', 'settings')] }]
    : [{ items: [item('Dashboard', 'layout-grid', true), item('Tickets', 'clipboard-check'), item('Library', 'layers')] }];
  const who = role === 'admin' ? 'Admin' : ME.name;
  return h(F, null,
    h(AppHeader, {
      logoSrc: '../../../public/brand/ticketflow-mark.svg', brand: 'TicketFlow', product: 'L1 Support', onMenu: () => {}, className: 'tf-shell__header',
      actions: h(Button, { variant: 'ghost', size: 'sm', iconStart: 'user', iconEnd: 'chevron-down' }, h('span', { className: 'sp-hide-sm' }, who)),
    }),
    el('div', 'tf-shell__body',
      el('div', 'tf-shell__nav', h(SideNav, { label: 'Main navigation', sections })),
      h('main', { className: 'tf-shell__main' },
        el('div', 'tf-page',
          h('header', { className: 'sp-pagehead' },
            el('div', 'sp-stack-1',
              h('p', { className: 'eyebrow sp-up', style: { color: 'var(--brand-strong)' } }, 'LLD support'),
              h('h1', { className: 'heading-md', style: { margin: 0 } }, 'Today'),
              h('p', { className: 'body-sm text-ink-muted sp-desc', style: { margin: 0 } },
                h('span', null, role === 'admin' ? 'The team' : 'Your tickets', ' · ',
                  h('span', { className: 'only-desk-i' }, 'Wednesday 16 Dec 2026'), h('span', { className: 'only-mob-i' }, 'Wed 16 Dec'),
                  ' · Updated ', h('time', { dateTime: '2026-12-16T09:42' }, '09:42'), h('span', { 'aria-hidden': 'true' }, ' · 35 min ago')),
                h(IconButton, { icon: 'refresh-cw', label: 'Refresh data', variant: 'ghost', size: 'sm' })))),
          el('div', 'sp-viewbar',
            h(Tabs, { label: 'Dashboard view', value: 'today', id: 'dashboard-view', items: [{ id: 'today', label: 'Today' }, { id: 'trends', label: 'Trends' }] }),
            el('div', 'sp-actions',
              h(Button, { className: 'tf-reveal', variant: 'secondary', size: 'sm', iconStart: 'download', 'aria-label': 'Export Today as a workbook' }, 'Export'),
              h(Button, { className: 'tf-reveal', variant: 'primary', size: 'sm', iconStart: 'plus' }, 'New ticket'))),
          h('div', { role: 'tabpanel', id: 'dashboard-view-panel-today', 'aria-labelledby': 'dashboard-view-tab-today', className: 'sp-panel' }, children)))));
}

/* ================================================================== engineer pieces (Daily operations markup) */
function qrow(t, band, { ageFirst = false, ruler = false, noteFix = false } = {}) {
  const status = band.key === 'late' && t.status ? STATUS[t.status] : null;
  const note = noteFix ? 'No Jira link' : null;
  return h(ListItem, {
    key: t.n, href: `/tickets/${t.n}`, className: `tf-qrow${ageFirst ? ' b-agefirst' : ''}`,
    title: h('span', { className: 'tf-qrow__main' },
      ageFirst && t.age != null ? h('span', { className: 'b-age', 'aria-hidden': 'true' }, mono(String(t.age)), h('span', { className: 'tf-age__unit' }, 'd')) : null,
      h('span', { className: 'tf-qrow__num font-mono' }, `#${t.n}`),
      h('span', { className: 'tf-qrow__what' },
        sr(', '), h('span', { className: 'tf-qrow__partner' }, t.p),
        t.topic ? h('span', { className: 'tf-qrow__topic', title: t.topic }, sr(', '), t.topic) : null,
        status ? h('span', { className: 'tf-qrow__status' }, sr(', '), h(StatusPill, { tone: status.tone }, status.label)) : null,
        note ? h('span', { className: 'tf-qrow__note' }, sr(', '), note) : null)),
    meta: noteFix ? undefined : ageFirst ? sr(`Age: ${t.age} business days`) : ruler ? h('span', { className: 'c-agecell' }, ageRuler(t.age), ageMeta(t.age)) : ageMeta(t.age),
  });
}
function band(b, opts = {}) {
  return h(List, {
    key: b.key, label: b.title, density: opts.density || b.density,
    className: `tf-band tf-band--${b.key}${b.overdue ? ' tf-band--overdue' : ''}`,
    header: el('div', 'tf-band__head',
      h('span', { className: 'tf-band__pill' }, h(StatusPill, { tone: b.pill.tone, icon: b.pill.icon }, b.pill.label)),
      h('h3', { className: 'tf-band__title', tabIndex: -1 }, b.title,
        h('span', { className: 'tf-band__count font-mono' }, h('span', { 'aria-hidden': 'true' }, String(b.count ?? b.t.length)), sr(`, ${b.count ?? b.t.length} tickets`))),
      h('p', { className: 'tf-band__rule body-sm' }, b.rule)),
  }, ...b.t.map((t) => qrow(t, b, opts)));
}
const FIXBAND = { key: 'fix', pill: { tone: 'neutral', icon: 'info', label: 'Fix' }, title: 'Complete the record', rule: 'So L2 and the team can follow', density: 'compact', t: ME.fix };
const fixBand = (opts = {}) => band(FIXBAND, { ...opts, noteFix: true });

const clearLine = () => h('dl', { className: 'tf-daily__summary body-sm' },
  el('div', null, h('dt', null, h(StatusPill, { tone: 'success', icon: 'check' }, 'Clear')),
    h('dd', null, h('ul', { className: 'tf-daily__clear', role: 'list', 'aria-label': 'What is clear' }, ...ME.clear.map((p) => h('li', { key: p }, p))))));

const needsHead = (id = 'my-needs') => el('div', 'tf-daily__head',
  h('h2', { id, className: 'tf-daily__h2', tabIndex: -1 }, 'Needs you today ',
    h('span', { className: 'font-mono sp-h2count' }, h('span', { 'aria-hidden': 'true' }, String(ME.total)), sr(`, ${ME.total} tickets need you today`))),
  infoBtn());

const otherOpen = (density = 'compact') => h('section', { className: 'tf-daily__railsec', 'aria-labelledby': 'my-other' },
  h('h2', { id: 'my-other', className: 'tf-daily__h2' }, 'Your other open tickets'),
  h(List, { density, label: 'Your other open tickets' },
    ...ME.other.map((o) => h(ListItem, { key: o.label, title: h('span', { style: { fontWeight: 400 } }, o.label), meta: countLink(o.n, `${o.n} ${plural(o.n, 'ticket', 'tickets')} ${o.label.toLowerCase()}, open in the ticket list`) }))),
  h(Link, { href: '/tickets', className: 'sp-alllink' }, 'All your tickets'));

const closing = (density = 'default') => h('section', { className: 'tf-daily__railsec', 'aria-labelledby': 'my-closing' },
  h('h2', { id: 'my-closing', className: 'tf-daily__h2' }, 'Closing for good tonight ', h('span', { className: 'font-mono text-ink-muted' }, String(ME.closing.length))),
  h('p', { className: 'body-sm text-ink-muted tf-daily__caption' }, 'Their reopen window ends today'),
  h(List, { density, label: 'Tickets closing for good tonight' },
    ...ME.closing.map((c) => h(ListItem, { key: c.n, href: `/tickets/${c.n}`, metaMono: false,
      title: h('span', { className: 'tf-closing__title' }, h('span', { className: 'font-mono' }, `#${c.n}`), sr(', '), h('span', null, c.p)),
      meta: muted(`Solved ${c.solved}`) }))));

/* ================================================================== admin pieces */
const statLink = (p) => h('a', { href: p.href || '/tickets?ids=…', className: `tf-stat-link ${p.cls || ''}`, 'aria-label': p.aria },
  h(Stat, { label: p.label, value: p.value, source: p.source, highlight: p.highlight, delta: p.delta, trend: p.trend, trendLabel: p.trendLabel }));

const P1 = (extra = {}) => statLink({ label: 'Over 3 business days', value: String(TEAM.over), source: `of ${TEAM.working} tickets being worked on`, highlight: true, aria: `Over 3 business days: ${TEAM.over} tickets. Open them in the ticket list`, ...extra });
const P2 = (extra = {}) => statLink({ label: 'Late tomorrow', value: String(TEAM.lateTomorrow), source: 'Reach 4 business days tomorrow', aria: `Late tomorrow: ${TEAM.lateTomorrow} tickets. Open them in the ticket list`, ...extra });
const P3 = (extra = {}) => statLink({ label: 'Urgent not picked up', value: String(TEAM.urgent), source: `${TEAM.urgentOverdue} overdue`, aria: `Urgent not picked up: ${TEAM.urgent} tickets. Open them in the ticket list`, ...extra });
const K1 = () => statLink({ label: 'Received this week', value: String(TEAM.received), delta: { value: '', direction: 'down', tone: 'neutral', label: `${TEAM.receivedPrev - TEAM.received} fewer than Mon–Wed last week` }, aria: `Received this week: ${TEAM.received} tickets. Open them in the ticket list` });
const K2 = () => statLink({ label: 'Solved this week', value: String(TEAM.solved), delta: { value: '', direction: 'down', tone: 'neutral', label: `${TEAM.solvedPrev - TEAM.solved} fewer than Mon–Wed last week` }, aria: `Solved this week: ${TEAM.solved} tickets. Open them in the ticket list` });
const FRIDAYS = TEAM.weeks.map((w) => w[3]);
const K3 = () => statLink({ label: 'Open backlog', value: String(TEAM.backlog), delta: { value: '', direction: 'up', tone: 'warning', label: `${TEAM.backlog - TEAM.backlogFri} more since Friday` }, trend: FRIDAYS, trendLabel: `Open tickets at each Friday, from {first} to {last}`, aria: `Open backlog: ${TEAM.backlog} tickets. Open them in the ticket list`, href: '/tickets?status=…' });

const dailyLine = (cls = '') => el('div', `sp-dailyline ${cls}`,
  h('p', { className: 'body-ui', style: { margin: 0 } }, h('span', { className: 'font-mono sp-strongnum' }, String(TEAM.needAction)), ' tickets need action today'),
  h(Button, { variant: 'secondary', href: '/tickets?view=daily', iconEnd: 'arrow-right' }, 'Open Daily operations'));

const weeklyChart = (width, height = 240, opts = {}) => h(BarChart, {
  title: 'Received and solved, per week', hideTitle: opts.hideTitle, width, height: opts.horizontal ? undefined : height, orientation: opts.horizontal ? 'horizontal' : 'vertical',
  description: opts.description,
  categories: TEAM.weeks.map((w) => w[0]),
  series: [{ name: 'Received', values: TEAM.weeks.map((w) => w[1]), colorIndex: 0 }, { name: 'Solved', values: TEAM.weeks.map((w) => w[2]), colorIndex: 1 }],
});
const loadChart = (width, opts = {}) => h(BarChart, {
  title: 'Open tickets per engineer, by status', hideTitle: opts.hideTitle ?? true, width, orientation: 'horizontal', stacked: true, showValues: true,
  categories: TEAM.load.map((r) => r.name),
  series: [
    { name: 'Not started', values: TEAM.load.map((r) => r.ns), colorIndex: 0 },
    { name: 'In progress', values: TEAM.load.map((r) => r.ip), colorIndex: 1 },
    { name: 'On hold', values: TEAM.load.map((r) => r.oh), colorIndex: 2 },
    { name: 'Reopened', values: TEAM.load.map((r) => r.ro), colorIndex: 3 },
  ],
});
const loadCaption = () => h('p', { className: 'body-sm text-ink-muted sp-cap' },
  h('span', null, `Average ${TEAM.average} open · High load above ${TEAM.highAbove}`),
  h('span', null, h(StatusPill, { tone: 'warning', icon: 'triangle-alert' }, 'High load'), ' ', TEAM.high.join(' and ')));
const nameLinks = () => h('p', { className: 'body-sm sp-names' },
  h('span', { className: 'text-ink-muted' }, 'Open tickets of'),
  ...TEAM.load.map((r) => (openOf(r)
    ? h(Link, { key: r.name, href: '/tickets?ids=…', 'aria-label': `${openOf(r)} open tickets for ${r.name}, open in the ticket list` }, r.name)
    : h('span', { key: r.name, className: 'text-ink-muted', 'aria-label': `${r.name} has no open tickets` }, r.name))));

const holdList = (density = 'compact') => h(List, { density, label: 'On hold, by reason' },
  ...TEAM.hold.map((r) => h(ListItem, { key: r.reason, icon: r.icon,
    title: h('span', { style: { fontWeight: 400 } }, r.reason),
    description: `longest ${r.longest} business ${plural(r.longest, 'day', 'days')}`,
    meta: countLink(r.n, `${r.n} ${plural(r.n, 'ticket', 'tickets')} on hold: ${r.reason}. Open them in the ticket list`) })));
const holdHead = (lvl = 'h3') => h(lvl, { className: 'sp-h3' }, 'On hold ', h('span', { className: 'font-mono text-ink-muted' }, String(TEAM.holdTotal)));
const noJiraStat = () => statLink({ label: 'At L2 without a Jira link', value: String(TEAM.noJira), aria: `At L2 without a Jira link: ${TEAM.noJira} tickets. Open them in the ticket list` });

const sectionHead = (id, text, withInfo) => el('div', 'tf-daily__head',
  h('h2', { id, className: 'tf-daily__h2' }, text), withInfo ? infoBtn() : null);

/* ================================================================== page CSS (layout only; tokens only) */
const G = readFileSync(join(OUT, '../../../src/app/globals.css'), 'utf8');
const slice = (from, to) => { const a = G.indexOf(from); const b = G.indexOf(to, a); return G.slice(a, b); };
const tailEnd = G.indexOf('\n', G.indexOf('.tf-closing__title > span:last-child'));
const APP_CSS = [slice('/* Clickable KPI tiles', '/* Anchor targets'), G.slice(G.indexOf('/* ─── Daily operations'), tailEnd)].join('\n');
// The tf-reveal block contains no nested "/* " until its end; take it whole up to the reduced-motion rule's close.
const RM = '.tf-reveal, .tf-reveal .md-btn__label { transition: none; }';
const REVEAL = G.slice(G.indexOf('/* Icon buttons whose label'), G.indexOf('}', G.indexOf(RM) + RM.length) + 1);

const BASE_CSS = `
/* Tailwind preflight (the app has it): border-box everywhere */
*,*::before,*::after{box-sizing:border-box}
html{scrollbar-gutter:stable;color-scheme:light}
html[data-theme=dark]{color-scheme:dark}
body{margin:0;background:var(--surface-100);color:var(--ink);font:var(--text-body-ui);-webkit-font-smoothing:antialiased}
::selection{background:color-mix(in oklch,var(--saffron) 35%,transparent)}
.tf-shell__body{display:grid;grid-template-columns:var(--size-sidenav) minmax(0,1fr)}
.tf-shell__nav{display:flex}
.tf-shell__nav>.md-sidenav{min-height:100%}
.tf-shell__main{background:var(--surface-000);min-width:0}
@media (max-width:1023px){.tf-shell__body{grid-template-columns:minmax(0,1fr)}.tf-shell__nav{display:none}}
@media (min-width:1024px){.md-header__menu{display:none}}
@media (max-width:639px){.sp-hide-sm{display:none}}
.tf-page{padding:var(--space-4) var(--space-3);display:flex;flex-direction:column;gap:var(--space-4)}
@media (min-width:720px){.tf-page{padding:var(--space-5)}}
.text-ink-muted{color:var(--ink-muted)} .text-ink{color:var(--ink)}
.font-mono{font-family:var(--font-mono);font-variant-numeric:tabular-nums}
.sr-only{position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap;border:0}
.sp-up{text-transform:uppercase;margin:0}
.sp-stack-1{display:flex;flex-direction:column;gap:var(--space-1);min-width:0}
.sp-desc .md-iconbtn{vertical-align:middle;margin-inline-start:var(--space-1)}
.sp-viewbar{display:grid}
.sp-viewbar>*{grid-area:1/1}
.sp-actions{justify-self:end;align-self:start;display:flex;align-items:center;gap:var(--space-2);height:44px;padding-left:var(--space-3)}
.sp-panel{display:flex;flex-direction:column;gap:var(--space-5);min-width:0}
h2,h3{text-wrap:balance} p,li{text-wrap:pretty}
.sp-h2count{color:var(--ink-muted);margin-inline-start:var(--space-1)}
.sp-h3{margin:0;font:var(--text-label);color:var(--ink)}
.sp-alllink{align-self:flex-start}
.sp-strongnum{font-weight:600}
.sp-dailyline{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:var(--space-2) var(--space-4)}
.sp-cap{margin:0;display:flex;flex-direction:column;gap:var(--space-2)}
.sp-cap>span:last-child{display:flex;align-items:center;gap:var(--space-2);flex-wrap:wrap;color:var(--ink)}
.sp-names{margin:0;display:flex;flex-wrap:wrap;gap:var(--space-1) var(--space-3);align-items:baseline}
.only-mob,.only-mob-i{display:none}
@media (max-width:767px){.only-desk,.only-desk-i{display:none}.only-mob{display:block}.only-mob-i{display:inline}}
.tf-myday{--tf-lead:7.5rem}
.tf-myday .tf-qrow__main{grid-template-columns:var(--tf-lead) minmax(0,1fr)}
/* specimen capture only: the DS chart fade-in would be caught mid-way by the screenshot */
.md-chart__marks{animation:none}
.sp-tiles{display:grid;gap:var(--space-3);align-content:start}
.tf-band--fix .tf-qrow__note{flex-basis:auto;margin-inline-start:auto}
@media (max-width:767px){.tf-myday .tf-qrow__main::after{display:none}.tf-band--fix .tf-qrow__note{order:7;flex-basis:100%;margin:0}}
/* specimen-only forced states: copies of the DS :hover / :focus-visible rules */
.md-btn--secondary.sp-hover{background:var(--surface-200);border-color:var(--ink-muted)}
.md-btn--primary.sp-hover{background:var(--tile-teal-hover)}
.md-link.sp-hover{text-decoration-thickness:2px}
.tf-stat-link.sp-hover>.md-stat{border-color:var(--line-strong)}
.sp-focus{outline:2px solid var(--focus-ring);outline-offset:2px}
.md-list__item.sp-hover{background:var(--surface-100)}
/* specimen sheet */
.sp-sheet{background:var(--surface-100);border-top:2px solid var(--grout);padding:var(--space-5) var(--space-3);display:flex;flex-direction:column;gap:var(--space-4)}
@media (min-width:720px){.sp-sheet{padding:var(--space-5)}}
.sp-sheet__head{display:flex;flex-direction:column;gap:var(--space-2)}
.sp-sheet__grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,480px),1fr));gap:var(--space-4)}
.sp-box{background:var(--surface-000);border:1px solid var(--line);border-radius:var(--radius-md);padding:var(--space-4);min-width:0;display:flex;flex-direction:column;gap:var(--space-3)}
.sp-boxtitle{margin:0;font:var(--text-label);color:var(--ink)}
.sp-typelist,.sp-swatches{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:var(--space-2)}
.sp-typerow{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:var(--space-3);align-items:baseline;border-bottom:1px solid var(--line);padding-bottom:var(--space-2)}
.sp-typerow:last-child{border-bottom:0;padding-bottom:0}
.sp-typemeta{display:flex;flex-direction:column;gap:2px}
.sp-typemeta code{font-family:var(--font-mono);color:var(--brand-strong);font-size:12px}
.sp-swatch{display:flex;gap:var(--space-3);align-items:center}
.sp-chipcolor{width:40px;height:40px;border-radius:var(--radius-sm);border:1px solid var(--line);flex:none}
.sp-swatch__txt{display:flex;flex-direction:column}
.sp-states{display:flex;flex-direction:column;gap:var(--space-4)}
.sp-staterow{display:flex;flex-wrap:wrap;gap:var(--space-4);align-items:flex-end}
.sp-state{display:flex;flex-direction:column;align-items:flex-start;gap:var(--space-2);min-width:0}
.sp-duo{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,420px),1fr));gap:var(--space-3)}
.sp-themed{background:var(--surface-000);color:var(--ink);border:1px solid var(--line);border-radius:var(--radius-md);padding:var(--space-3);display:flex;flex-direction:column;gap:var(--space-3);min-width:0}
`;

/* ================================================================== age rulers (direction C) */
// Word-sized, aria-hidden: the age is still printed beside it. One cell per business day, the gold grout line after day 3.
function ageRuler(age) {
  const cells = [];
  for (let d = 1; d <= 6; d += 1) {
    const on = age >= d;
    cells.push(h('span', { key: d, className: `c-cell${on ? (d > 3 ? ' is-over' : ' is-on') : ''}` }));
    if (d === 3) cells.push(h('span', { key: 'g', className: 'c-grout' }));
  }
  return h('span', { className: 'c-ruler-mini', 'aria-hidden': 'true' }, ...cells);
}
function promiseRuler({ id, compact = false } = {}) {
  const cols = TEAM.ages.map(([ns, ip], i) => ({ day: i, label: i === 6 ? '6+ d' : `${i} d`, ns, ip }));
  const max = Math.max(...cols.map((c) => c.ns + c.ip));
  return h('figure', { className: `c-ruler${compact ? ' c-ruler--compact' : ''}`, 'aria-labelledby': `${id}-t` },
    h('figcaption', { className: 'md-chart__head' },
      h('span', { className: 'md-chart__title', id: `${id}-t` }, 'Tickets being worked on, by age in business days'),
      h('span', { className: 'md-chart__desc' }, 'One tile per ticket. The gold line is 3 business days.')),
    h('ul', { className: 'md-chart__legend', 'aria-hidden': 'true' },
      h('li', null, h('span', { className: 'md-chart__key', style: { background: 'var(--chart-1)' } }), h('span', { className: 'md-chart__legend-label' }, 'Not started')),
      h('li', null, h('span', { className: 'md-chart__key', style: { background: 'var(--chart-2)' } }), h('span', { className: 'md-chart__legend-label' }, 'In progress'))),
    h('div', { className: 'c-plot', 'aria-hidden': 'true', style: { '--c-rows': max } },
      el('div', 'c-zone c-zone--in', h('span', { className: 'caption text-ink-muted' }, 'Up to 3 business days')),
      el('div', 'c-zone c-zone--over', h('span', { className: 'caption' }, 'Over')),
      ...cols.map((c) => h('div', { key: c.day, className: `c-col${c.day === 3 ? ' is-edge' : ''}${c.day >= 4 ? ' is-over' : ''}` },
        el('div', 'c-stack',
          ...Array.from({ length: c.ip }, (_, k) => h('span', { key: `ip${k}`, className: 'c-tile c-tile--ip' })),
          ...Array.from({ length: c.ns }, (_, k) => h('span', { key: `ns${k}`, className: 'c-tile c-tile--ns' }))),
        h('span', { className: 'c-day caption' }, c.label)))),
    h('table', { className: 'sr-only' },
      h('caption', null, 'Tickets being worked on, by age'),
      h('thead', null, h('tr', null, h('th', null, 'Age'), h('th', null, 'Not started'), h('th', null, 'In progress'))),
      h('tbody', null, ...cols.map((c) => h('tr', { key: c.day }, h('th', null, `${c.label.replace(' d', '')} business days`), h('td', null, c.ns), h('td', null, c.ip))))));
}
const C_CSS_SHARED = `
.c-ruler-mini{display:inline-flex;align-items:center;gap:2px;margin-inline-end:var(--space-2)}
.c-cell{width:6px;height:12px;border-radius:1px;background:var(--line)}
.c-cell.is-on{background:var(--ink-muted)}
.c-cell.is-over{background:var(--status-partly)}
.c-grout{width:2px;height:18px;background:var(--status-partly);margin-inline:1px;border-radius:1px}
.c-agecell{display:inline-flex;align-items:center}
.c-ruler{margin:0;display:flex;flex-direction:column;gap:var(--space-3);min-width:0}
.c-plot{position:relative;display:grid;grid-template-columns:repeat(7,minmax(0,1fr));grid-template-rows:auto 1fr;column-gap:var(--space-1);padding-top:0}
.c-zone{grid-row:1;padding-bottom:var(--space-2)}
.c-zone--in{grid-column:1/5}
.c-zone--over{grid-column:5/8;padding-inline-start:var(--space-3);color:var(--status-partly)}
.c-col{grid-row:2;display:flex;flex-direction:column;align-items:center;justify-content:flex-end;gap:var(--space-2);border-bottom:1px solid var(--line-strong);padding-top:var(--space-1)}
.c-col .c-day{order:2;color:var(--ink-muted);padding-block:var(--space-1) 0;transform:translateY(100%);margin-bottom:-4px}
.c-stack{display:flex;flex-direction:column-reverse;align-items:center;gap:4px;min-height:calc(var(--c-rows) * 32px)}
.c-stack{justify-content:flex-start}
.c-tile{width:28px;height:28px;border-radius:var(--radius-sm);flex:none}
.c-tile--ns{background:var(--chart-1)}
.c-tile--ip{background:var(--chart-2)}
.c-col.is-over{background:color-mix(in oklch,var(--status-partly-subtle) 70%,transparent)}
.c-col:nth-child(7){border-inline-start:0}
.c-col.is-edge{position:relative}
.c-col.is-edge::after{content:"";position:absolute;inset-block:calc(var(--space-5) * -1) 0;right:calc(var(--space-1) * -0.5 - 1px);width:2px;background:var(--status-partly)}
.c-ruler--compact .c-tile{width:18px;height:18px}
.c-ruler--compact .c-stack{min-height:calc(var(--c-rows) * 22px)}
.c-col{padding-bottom:var(--space-2)}
.c-days{display:none}
`;

/* ================================================================== specimen sheet */
const TOK = {
  s000: { v: '--surface-000', role: 'page surface, lists, Stat tiles', light: '#ffffff', dark: '#152c34' },
  s100: { v: '--surface-100', role: 'side nav, row hover, sheet', light: '#fbf8ef', dark: '#10232a' },
  s200: { v: '--surface-200', role: 'band headers, List headers', light: '#f3ebcf', dark: '#183139' },
  line: { v: '--line', role: 'hairlines between rows and sections', light: '#dcd3b8', dark: '#2a4650' },
  ink: { v: '--ink', role: 'text (13.0:1 / 12.0:1 on s000)', light: '#1f3f4a', dark: '#f3ebcf' },
  muted: { v: '--ink-muted', role: 'topics, captions, sources (5.9:1 / 7.0:1)', light: '#556b71', dark: '#a9bcbf' },
  brand: { v: '--brand-strong', role: 'links, count links (7.2:1 / 6.3:1)', light: '#2f5f70', dark: '#7fb3c4' },
  saffron: { v: '--saffron', role: 'the ONE highlight Stat (on-saffron 5.9:1)', light: '#efb104', dark: '#efb104' },
  no: { v: '--status-no-subtle', role: 'Overdue band ground (ink on it)', light: '#f6e0da', dark: '#3d221c' },
  partly: { v: '--status-partly-subtle', role: 'Late / High load pill ground', light: '#f8ecc4', dark: '#3a3110' },
  c1: { v: '--chart-1', role: 'Received · Not started (marks only)', light: '#00809d', dark: '#26a0bd' },
  c2: { v: '--chart-2', role: 'Solved · In progress (marks only)', light: '#b47f00', dark: '#c99108' },
  c3: { v: '--chart-3', role: 'On hold (marks only)', light: '#4d5fc2', dark: '#7a8ae4' },
  grout: { v: '--status-partly', role: 'the gold 3-business-day line (C): 6.1:1 / 7.6:1 (--grout was 2.6:1 in light)', light: '#7f5c00', dark: '#efb104' },
};
const TYPE = [
  ['heading-md', '26/32 · 700', 'Today', 'page H1 (unchanged)'],
  ['heading-sm', '20/28 · 700', 'Is the promise holding?', 'section H2s'],
  ['label', '14/20 · 600', 'Urgent, not picked up 1', 'band H3s, Stat labels, chart H3s'],
  ['body-ui', '15/22 · 400', 'UNIT-T  Duct / Cable Operations', 'rows, lines'],
  ['body-sm', '14/20 · 400', 'of 17 tickets being worked on', 'sources, rules, captions (ink-muted)'],
  ['caption', '12/16 · 600', 'Overdue', 'pills, chart ticks'],
  ['data', '14/20 · 500 mono', '#31905  3 d  239', 'ticket numbers, ages, count links'],
];
function Sheet({ name, concept, type = TYPE, tokens, signature, extra }) {
  const sw = (t) => el('li', 'sp-swatch',
    h('span', { className: 'sp-chipcolor', style: { background: `var(${t.v})` } }),
    el('span', 'sp-swatch__txt', h('code', { className: 'label' }, t.v), muted(t.role), muted(`${t.light} · dark ${t.dark}`, 'caption')));
  const st = (label, node) => el('div', 'sp-state', node, muted(label, 'caption'));
  const daily = (cls) => h(Button, { variant: 'secondary', iconEnd: 'arrow-right', className: cls }, 'Open Daily operations');
  const nt = (cls) => h(Button, { variant: 'primary', size: 'sm', iconStart: 'plus', className: cls }, 'New ticket');
  const rem = (cls, loading) => h(Button, { variant: 'secondary', size: 'sm', iconStart: 'check', className: cls, loading }, 'Reminder sent');
  const cl = (cls) => h(Link, { href: '#', className: `tf-countlink ${cls}` }, '87');
  return h('section', { className: 'sp-sheet', 'aria-label': 'Specimen sheet' },
    el('header', 'sp-sheet__head',
      h('p', { className: 'eyebrow sp-up', style: { color: 'var(--brand-strong)' } }, 'Specimen sheet · not part of the product'),
      h('h2', { className: 'heading-md', style: { margin: 0 } }, name),
      h('p', { className: 'body text-ink-muted', style: { margin: 0, maxWidth: '72ch' } }, concept)),
    el('div', 'sp-sheet__grid',
      el('div', 'sp-box', h('h3', { className: 'sp-boxtitle' }, 'Type roles (M.Design classes, Figtree + JetBrains Mono)'),
        el('ul', 'sp-typelist', ...type.map(([cls, spec, sample, use]) => el('li', 'sp-typerow', h('span', { className: cls }, sample),
          el('span', 'sp-typemeta', h('code', null, `.${cls}`), muted(`${spec} · ${use}`, 'caption')))))),
      el('div', 'sp-box', h('h3', { className: 'sp-boxtitle' }, 'Tokens used on this page'),
        el('ul', 'sp-swatches', ...tokens.map((t) => h(F, { key: t.v }, sw(t)))))),
    el('div', 'sp-box', h('h3', { className: 'sp-boxtitle' }, 'Controls by state (static copies of the DS rules)'),
      el('div', 'sp-states',
        el('div', 'sp-staterow', st('primary · default', nt('')), st('hover', nt('sp-hover')), st('focus', nt('sp-focus')),
          st('secondary · default', daily('')), st('hover', daily('sp-hover')), st('focus', daily('sp-focus'))),
        el('div', 'sp-staterow', st('Reminder sent', rem('')), st('hover', rem('sp-hover')), st('focus', rem('sp-focus')), st('loading', rem('', true)),
          st('count link', cl('')), st('hover', cl('sp-hover')), st('focus', cl('sp-focus')))),
      h('p', { className: 'body-sm text-ink-muted', style: { margin: 0 } },
        'No text input: neither page has a form (copy.md, "No form fields on these pages"). Showing one would sell a control the page does not use.')),
    el('div', 'sp-box', h('h3', { className: 'sp-boxtitle' }, 'Signature element, light and dark'),
      el('div', 'sp-duo',
        h('div', { 'data-theme': 'light', className: 'sp-themed' }, muted('Light', 'caption'), signature()),
        h('div', { 'data-theme': 'dark', className: 'sp-themed' }, muted('Dark', 'caption'), signature()))),
    extra ? extra() : null);
}

function page({ title, role, css, body, sheet }) {
  const markup = renderToStaticMarkup(h(F, null, h(Chrome, { role }, body), sheet));
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title}</title>
<link rel="stylesheet" href="../../../node_modules/@mdesign-solutions/ui/dist/styles.css">
<script>document.documentElement.dataset.theme = matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'</script>
<style>${APP_CSS}
${REVEAL}
${BASE_CSS}${C_CSS_SHARED}${css}</style>
</head>
<body>
${markup}
</body>
</html>
`;
}

/* ================================================================== A · BRIEFING */
const A = {
  slug: 'briefing',
  name: 'A · Briefing',
  concept: 'The shift lead\'s morning briefing, read top to bottom. Each question gets one plain sentence that answers it, with its numbers as links, and the evidence (a chart or a short list) beside it. No tiles: a number is said once, in a sentence. My day is the same calm column: the queue, then everything else as a footnote.',
  engCss: `
.a-col{display:flex;flex-direction:column;gap:var(--space-3);min-width:0}
.a-foot{display:grid;grid-template-columns:minmax(0,1fr);gap:var(--space-5);border-top:1px solid var(--line);padding-top:var(--space-5)}
@media (min-width:900px){.a-foot{grid-template-columns:minmax(0,1fr) minmax(0,1fr)}}
.a-foot .tf-daily__railsec{max-width:520px}
`,
  eng: () => h(F, null,
    h('section', { className: 'a-col tf-myday', 'aria-labelledby': 'my-needs' },
      needsHead(), clearLine(),
      el('div', 'tf-daily__bands', ...ME.bands.map((b) => band(b)), fixBand())),
    el('div', 'a-foot', otherOpen(), closing('compact'))),
  admCss: `
.a-report{display:flex;flex-direction:column;gap:var(--space-5);max-width:880px}
.a-q{display:flex;flex-direction:column;gap:var(--space-4);padding-top:var(--space-5);border-top:1px solid var(--line)}
.a-q:first-child{border-top:0;padding-top:0}
.a-say{display:flex;flex-direction:column;gap:var(--space-3);min-width:0}
.a-say h2{margin:0}
.a-answer{margin:0;font:var(--text-lead);color:var(--ink);max-width:62ch}
.a-answer .md-link{font-family:var(--font-mono);font-weight:600;font-size:0.95em}
.a-answer .a-cmp{color:var(--ink-muted)}
.a-ev{display:flex;flex-direction:column;gap:var(--space-3);min-width:0}
.a-spark{display:inline-flex;vertical-align:baseline;margin-inline-start:var(--space-1)}
.a-ev .md-list{max-width:560px}
.a-headrow{display:flex;align-items:center;gap:var(--space-1)}
.a-headrow h2{margin-right:auto}
@media (max-width:767px){.a-answer{font:var(--text-body)}}
`,
  adm: () => {
    const link = (n, aria) => h(Link, { href: '/tickets?ids=…', 'aria-label': aria }, String(n));
    return el('div', 'a-report',
      h('section', { className: 'a-q', 'aria-labelledby': 'a-promise' },
        el('div', 'a-say',
          el('div', 'a-headrow', h('h2', { id: 'a-promise', className: 'tf-daily__h2' }, 'Is the promise holding?'), infoBtn()),
          h('p', { className: 'a-answer' },
            link(TEAM.over, 'Over 3 business days: 4 tickets. Open them in the ticket list'), ` of the ${TEAM.working} tickets being worked on are over 3 business days. `,
            link(TEAM.lateTomorrow, 'Late tomorrow: 9 tickets. Open them in the ticket list'), ' reach 4 business days tomorrow. ',
            link(TEAM.urgent, 'Urgent not picked up: 2 tickets. Open them in the ticket list'), ' urgent tickets are not picked up, both overdue.')),
        el('div', 'a-ev',
          h(Card, { className: 'a-dailycard' }, dailyLine()))),
      h('section', { className: 'a-q', 'aria-labelledby': 'a-pace' },
        el('div', 'a-say',
          h('h2', { id: 'a-pace', className: 'tf-daily__h2' }, 'Are we keeping up?'),
          h('p', { className: 'a-answer' },
            link(TEAM.received, 'Received this week: 6 tickets. Open them in the ticket list'), ' received and ',
            link(TEAM.solved, 'Solved this week: 5 tickets. Open them in the ticket list'), ' solved so far this week ',
            h('span', { className: 'a-cmp' }, `(${TEAM.receivedPrev} and ${TEAM.solvedPrev} by Wednesday last week).`), ' The open backlog is ',
            h(Link, { href: '/tickets?status=…', 'aria-label': 'Open backlog: 239 tickets. Open them in the ticket list' }, String(TEAM.backlog)),
            `, ${TEAM.backlog - TEAM.backlogFri} more than on Friday`,
            h('span', { className: 'a-spark' }, h(Sparkline, { data: FRIDAYS, width: 72, height: 20, label: 'Open tickets at each Friday, from {first} to {last}' })), '.')),
        el('div', 'a-ev', only(weeklyChart(880, 240), weeklyChart(354, 0, { horizontal: true })))),
      h('section', { className: 'a-q', 'aria-labelledby': 'a-wait' },
        el('div', 'a-say',
          h('h2', { id: 'a-wait', className: 'tf-daily__h2' }, 'Where is work waiting?'),
          h('p', { className: 'a-answer' },
            `${TEAM.holdTotal} tickets are on hold, 3 of them with no reason set. `,
            link(TEAM.noJira, 'At L2 without a Jira link: 53 tickets. Open them in the ticket list'), ' tickets at L2 have no Jira link. Every L2 return has been answered.')),
        el('div', 'a-ev', holdHead(), holdList())),
      h('section', { className: 'a-q', 'aria-labelledby': 'a-load' },
        el('div', 'a-say',
          h('h2', { id: 'a-load', className: 'tf-daily__h2' }, 'Is the load balanced?'),
          h('p', { className: 'a-answer' }, `${TEAM.high.join(' and ')} are above the high-load line of ${TEAM.highAbove} open tickets. The team average is ${TEAM.average}.`)),
        el('div', 'a-ev', only(loadChart(880, { hideTitle: false }), loadChart(354, { hideTitle: false })), nameLinks())));
  },
  sigEng: () => band(ME.bands[1]),
  sigAdm: () => el('div', 'a-say',
    h('h3', { className: 'tf-daily__h2', style: { margin: 0 } }, 'Is the promise holding?'),
    h('p', { className: 'a-answer' }, h(Link, { href: '#' }, '4'), ' of the 17 tickets being worked on are over 3 business days. ', h(Link, { href: '#' }, '9'), ' reach 4 business days tomorrow.')),
};

/* ================================================================== B · INSTRUMENT PANEL */
const B = {
  slug: 'instrument-panel',
  name: 'B · Instrument panel',
  concept: 'A control-room panel on a strict four-column grid: every figure is a tile, every tile is a link, and all four questions fit on one 1440×900 screen. The top strip reads left to right and ends at the exit (Daily operations). My day goes compact: age leads each row, the work queue owns the main column and the record-keeping sits in the rail.',
  engCss: `
.b-grid{display:grid;grid-template-columns:minmax(0,1fr);gap:var(--space-4);align-items:start}
@media (min-width:1180px){.b-grid{grid-template-columns:minmax(0,1fr) 340px;gap:var(--space-5)}}
.b-main{display:flex;flex-direction:column;gap:var(--space-3);min-width:0}
.b-rail{display:flex;flex-direction:column;gap:var(--space-4);min-width:0}
@media (min-width:768px) and (max-width:1179px){.b-rail{display:grid;grid-template-columns:1fr 1fr}}
.tf-myday .b-agefirst .tf-qrow__main{grid-template-columns:44px 72px minmax(0,1fr)}
.b-age{font-weight:600;white-space:nowrap}
.tf-band--late .b-age,.tf-band--urgent .b-age{color:var(--ink)}
@media (min-width:768px){.b-main .tf-band__head{grid-template-columns:132px minmax(0,1fr) auto}}
.b-rail .tf-band--fix .tf-qrow__main{grid-template-columns:64px minmax(0,1fr)}
.b-rail .tf-band__head{grid-template-columns:auto minmax(0,1fr)}
.b-rail .tf-band__rule{grid-column:1/-1;text-align:left}
.b-rail .tf-qrow__topic{display:none}
@media (max-width:767px){.tf-myday .b-agefirst .tf-qrow__main{display:grid;grid-template-columns:40px 64px minmax(0,1fr);row-gap:0}.tf-myday .b-agefirst .tf-qrow__what{display:flex;flex-direction:column;align-items:flex-start;gap:2px}.tf-myday .b-agefirst .tf-qrow__main>*{order:0}.tf-myday .b-agefirst .tf-qrow__what>*{order:0}.tf-myday .b-agefirst .tf-qrow__topic{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:100%}}
`,
  eng: () => el('div', 'b-grid tf-myday tf-daily',
    h('section', { className: 'b-main', 'aria-labelledby': 'my-needs' },
      needsHead(), clearLine(),
      el('div', 'tf-daily__bands', ...ME.bands.map((b) => band(b, { density: 'compact', ageFirst: true })))),
    h('aside', { className: 'b-rail', 'aria-label': 'Also yours' },
      h('section', { className: 'tf-daily__railsec', 'aria-label': 'Complete the record' }, fixBand()),
      otherOpen(), closing('compact'))),
  admCss: `
.b-board{display:flex;flex-direction:column;gap:var(--space-4)}
.b-cell{min-width:0;display:flex;flex-direction:column;gap:var(--space-3)}
.b-cell>.tf-stat-link{flex:1}
.b-span2{grid-column:span 2}.b-span3{grid-column:span 3}.b-span4{grid-column:1/-1}
.b-sec{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:var(--space-3) var(--space-4);padding-top:var(--space-4);border-top:1px solid var(--line)}
.b-sec:first-child{border-top:0;padding-top:0}
.b-sec>.tf-daily__head{grid-column:1/-1}
.b-exit{display:flex;flex-direction:column;justify-content:space-between;gap:var(--space-3);padding:var(--space-4);border:1px solid var(--line);border-radius:var(--radius-md);background:var(--surface-100)}
.b-exit p{margin:0}
.b-exit .md-btn{align-self:flex-start}
.b-stack{display:grid;gap:var(--space-3);grid-auto-rows:1fr}
.b-pair{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));column-gap:var(--space-4)}
.b-half{display:flex;flex-direction:column;gap:var(--space-3);min-width:0;padding-top:var(--space-4);border-top:1px solid var(--line)}
.tf-myday .b-agefirst .tf-qrow__topic{flex:none}
@media (max-width:599px){.b-stack{grid-auto-rows:auto}}
.b-l2row{display:flex;align-items:center;justify-content:space-between;gap:var(--space-3)}
.b-sec .md-stat{gap:0}
@media (max-width:1179px){.b-sec,.b-pair{grid-template-columns:repeat(2,minmax(0,1fr))}.b-span3,.b-span2,.b-half,.b-sec>.b-stack{grid-column:1/-1}.b-pair{row-gap:var(--space-4)}}
@media (max-width:767px){.b-p1,.b-exit{grid-column:1/-1}}
`,
  adm: () => el('div', 'b-board',
    h('section', { className: 'b-sec', 'aria-labelledby': 'b-promise' },
      sectionHead('b-promise', 'Is the promise holding?', true),
      el('div', 'b-cell b-p1', P1()), el('div', 'b-cell', P2()), el('div', 'b-cell', P3()),
      el('div', 'b-exit b-cell',
        h('p', { className: 'body-ui' }, h('span', { className: 'font-mono sp-strongnum' }, String(TEAM.needAction)), ' tickets need action today'),
        h(Button, { variant: 'secondary', href: '/tickets?view=daily', iconEnd: 'arrow-right' }, 'Open Daily operations'))),
    h('section', { className: 'b-sec', 'aria-labelledby': 'b-pace' },
      sectionHead('b-pace', 'Are we keeping up?'),
      el('div', 'b-cell b-stack', K1(), K2(), K3()),
      el('div', 'b-cell b-span3', h('h3', { className: 'sp-h3' }, 'Received and solved, per week'), only(weeklyChart(800, 380, { hideTitle: true }), weeklyChart(354, 0, { hideTitle: true, horizontal: true })))),
    el('div', 'b-pair',
      h('section', { className: 'b-half b-span2', 'aria-labelledby': 'b-wait' },
        sectionHead('b-wait', 'Where is work waiting?'),
        holdHead(), holdList(),
        h('h3', { className: 'sp-h3' }, 'From L2'),
        h(List, { density: 'compact', label: 'From L2' },
          h(ListItem, { icon: 'link', title: h('span', { style: { fontWeight: 400 } }, 'At L2 without a Jira link'), meta: countLink(TEAM.noJira, 'At L2 without a Jira link: 53 tickets. Open them in the ticket list') }))),
      h('section', { className: 'b-half b-span2', 'aria-labelledby': 'b-load' },
        sectionHead('b-load', 'Is the load balanced?'),
        only(loadChart(520, { hideTitle: true }), loadChart(354, { hideTitle: true })),
        loadCaption(), nameLinks()))),
  sigEng: () => el('div', 'tf-myday', band(ME.bands[1], { density: 'compact', ageFirst: true })),
  sigAdm: () => el('div', 'b-board', el('div', 'b-cell', P1()), el('div', 'b-exit b-cell',
    h('p', { className: 'body-ui' }, h('span', { className: 'font-mono sp-strongnum' }, '16'), ' tickets need action today'),
    h(Button, { variant: 'secondary', iconEnd: 'arrow-right' }, 'Open Daily operations'))),
};

/* ================================================================== C · PROMISE LINE */
const startCard = () => {
  const t = ME.bands[0].t[0];
  return h('section', { className: 'c-start', 'aria-labelledby': 'c-start-t' },
    h('h3', { id: 'c-start-t', className: 'sp-h3 c-startlabel' }, 'Start here'),
    h(Card, { href: `/tickets/${t.n}`, className: 'c-startcard' },
      el('div', 'c-starttop',
        h(StatusPill, { tone: 'danger', icon: 'x' }, 'Overdue'),
        h('span', { className: 'label' }, 'Urgent, not picked up'),
        h('span', { className: 'c-startage' }, ageRuler(t.age), ageMeta(t.age))),
      el('p', 'c-startname', h('span', { className: 'font-mono' }, `#${t.n}`), ' ', h('span', null, t.p)),
      h('p', { className: 'body-sm text-ink-muted', style: { margin: 0 } }, `${t.topic} · Start on the day it arrives`)));
};
const C = {
  slug: 'promise-line',
  name: 'C · Promise line',
  concept: 'The team\'s 3-business-day promise drawn as a gold line, the grout line of the TicketFlow mark (in the accessible status-partly shade). On Team day it splits a tile ruler, one tile per ticket being worked on, so tomorrow\'s wave is visible before any number is read. On My day the first ticket becomes a "Start here" card and every row carries a word-sized ruler showing how close it is to the line.',
  engCss: `
.c-grid{display:grid;grid-template-columns:minmax(0,1fr);gap:var(--space-5);align-items:start}
@media (min-width:1180px){.c-grid{grid-template-columns:minmax(0,1fr) 288px}}
.c-main{display:flex;flex-direction:column;gap:var(--space-3);min-width:0}
.c-start{display:flex;flex-direction:column;gap:var(--space-2)}
.c-startcard{border-color:var(--line-strong);gap:var(--space-2)}
.c-starttop{display:flex;align-items:center;gap:var(--space-2) var(--space-3);flex-wrap:wrap}
.c-startage{margin-inline-start:auto;display:inline-flex;align-items:center}
.c-startname{margin:0;font:var(--text-heading-sm);color:var(--ink);display:flex;gap:var(--space-3);flex-wrap:wrap}
.c-startname .font-mono{font-weight:700}
.c-then{margin:var(--space-2) 0 0}
.tf-myday .md-list__meta{display:inline-flex;align-items:center}
@media (max-width:767px){.c-ruler-mini{display:none}.c-startage .c-ruler-mini{display:inline-flex}}
`,
  eng: () => el('div', 'c-grid tf-myday tf-daily',
    h('section', { className: 'c-main', 'aria-labelledby': 'my-needs' },
      needsHead(), clearLine(), startCard(),
      h('h3', { className: 'sp-h3 c-then' }, 'Then'),
      el('div', 'tf-daily__bands', ...ME.bands.slice(1).map((b) => band(b, { ruler: true })), fixBand())),
    el('div', 'tf-daily__rail', otherOpen(), closing())),
  admCss: `
.c-sec{display:flex;flex-direction:column;gap:var(--space-3);min-width:0}
.c-hero{display:grid;grid-template-columns:minmax(0,1fr);gap:var(--space-4) var(--space-5);align-items:stretch}
@media (min-width:1180px){.c-hero{grid-template-columns:minmax(0,1fr) 300px}}
.c-stats{display:grid;gap:var(--space-3);grid-auto-rows:1fr}
@media (min-width:600px) and (max-width:1179px){.c-stats{display:grid;grid-template-columns:repeat(3,minmax(0,1fr))}}
.c-pace{display:flex;flex-direction:column;gap:var(--space-4)}
.c-kstack{display:grid;gap:var(--space-3);grid-template-columns:repeat(3,minmax(0,1fr))}
@media (max-width:599px){.c-kstack{grid-template-columns:minmax(0,1fr)}}
.c-two{display:grid;grid-template-columns:minmax(0,1fr);gap:var(--space-5)}
@media (min-width:1180px){.c-two{grid-template-columns:minmax(0,5fr) minmax(0,7fr)}}
.c-l2{max-width:320px}
@media (max-width:599px){.c-kstack,.c-stats{grid-auto-rows:auto}}
`,
  adm: () => el('div', 'sp-panel',
    h('section', { className: 'c-sec', 'aria-labelledby': 'c-promise' },
      sectionHead('c-promise', 'Is the promise holding?', true),
      el('div', 'c-hero',
        only(promiseRuler({ id: 'c-r' }), promiseRuler({ id: 'c-rm', compact: true })),
        el('div', 'c-stats', P1(), P2(), P3())),
      dailyLine()),
    h('section', { className: 'c-sec', 'aria-labelledby': 'c-pace' },
      sectionHead('c-pace', 'Are we keeping up?'),
      el('div', 'c-pace', el('div', 'c-kstack', K1(), K2(), K3()),
        el('div', 'c-sec', h('h3', { className: 'sp-h3' }, 'Received and solved, per week'), only(weeklyChart(1080, 260, { hideTitle: true }), weeklyChart(354, 0, { hideTitle: true, horizontal: true }))))),
    el('div', 'c-two',
      h('section', { className: 'c-sec', 'aria-labelledby': 'c-wait' },
        sectionHead('c-wait', 'Where is work waiting?'), holdHead(), holdList(),
        h('h3', { className: 'sp-h3' }, 'From L2'), el('div', 'c-l2', noJiraStat())),
      h('section', { className: 'c-sec', 'aria-labelledby': 'c-load' },
        sectionHead('c-load', 'Is the load balanced?'),
        only(loadChart(600, { hideTitle: true }), loadChart(354, { hideTitle: true })), loadCaption(), nameLinks()))),
  sigEng: () => el('div', 'tf-myday', startCard()),
  sigAdm: () => promiseRuler({ id: 'sig' + Math.random().toString(36).slice(2, 6), compact: true }),
};

/* ================================================================== write */
for (const d of [A, B, C]) {
  const tokensEng = [TOK.s000, TOK.s200, TOK.line, TOK.ink, TOK.muted, TOK.brand, TOK.no, TOK.partly].concat(d === C ? [TOK.grout] : []);
  const tokensAdm = [TOK.s000, TOK.line, TOK.ink, TOK.muted, TOK.brand, TOK.saffron, TOK.c1, TOK.c2, TOK.c3].concat(d === C ? [TOK.grout] : []);
  writeFileSync(join(OUT, `${d.slug}-engineer.html`), page({
    title: `Today · My day · ${d.name}`, role: 'engineer', css: d.engCss + d.admCss, body: d.eng(),
    sheet: h(Sheet, { name: `${d.name} · My day (engineer)`, concept: d.concept, tokens: tokensEng, signature: d.sigEng }),
  }));
  writeFileSync(join(OUT, `${d.slug}-admin.html`), page({
    title: `Today · Team day · ${d.name}`, role: 'admin', css: d.engCss + d.admCss, body: d.adm(),
    sheet: h(Sheet, { name: `${d.name} · Team day (admin)`, concept: d.concept, tokens: tokensAdm, signature: d.sigAdm }),
  }));
  console.log('wrote', d.slug);
}
