// Renders the three Daily-operations direction specimens with the REAL M.Design components
// (server-rendered with react-dom/server), so markup and classes are exactly what the DS produces.
//   cd <project> && node .ux-forge/daily-ops/directions/_render.mjs
// Writes calm-ledger.html, triage-bands.html, roster.html next to this file.
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import * as DS from '@mdesign-solutions/ui';

const OUT = dirname(fileURLToPath(import.meta.url));
const h = React.createElement;
const F = React.Fragment;
const { AppHeader, SideNav, Tabs, Table, List, ListItem, Tag, TagGroup, StatusPill, Link, IconButton, Button, Avatar } = DS;

/* ------------------------------------------------------------------ data (before-screenshot, 16/12 09:43) */
const ADMIN = 'Admin';
const Q = [
  { n: '31905', partner: 'UNIT-T', topic: 'Duct / Cable Operations', owner: 'Abdellah EL Bahli', age: 3, r: ['urgent', 'notStarted'] },
  { n: '70072', partner: 'ALPHATELECOM', topic: 'Application / System Error', owner: 'Issam El-farissi', age: 2, r: ['urgent', 'notStarted'] },
  { n: '000005', partner: 'ALPHATELECOM', topic: 'Application / System Error', owner: ADMIN, age: 2, r: ['urgent', 'notStarted'] },
  { n: '31898', partner: 'YUNGO', topic: 'Export / Schemes', owner: 'Abdellah EL Bahli', age: 6, r: ['old'], status: 'In progress' },
  { n: '90024', partner: 'EQUANS', topic: 'Sheath / Cable Connectivity', owner: 'Mohamed amin HAJJOUM', age: 5, r: ['old'], status: 'In progress' },
  { n: '90030', partner: 'FIFTHNET', topic: 'Other', owner: 'Issam El-farissi', age: 4, r: ['old', 'notStarted'] },
  { n: '31903', partner: 'HETA', topic: 'YAML / Import Error', owner: 'Abdellah EL Bahli', age: 4, r: ['old', 'notStarted'] },
  { n: '90035', partner: 'UNIT-T', topic: 'Other', owner: 'Mohamed amin HAJJOUM', age: 3, r: ['notStarted'] },
  { n: '90036', partner: 'CIRCET', topic: 'Sheath / Cable Connectivity', owner: 'Issam El-farissi', age: 3, r: ['notStarted'] },
  { n: '90037', partner: 'EQUANS', topic: 'Sheath / Cable Connectivity', owner: 'Mohamed amin HAJJOUM', age: 3, r: ['notStarted'] },
  { n: '31906', partner: 'WKF', topic: null, owner: 'Abdellah EL Bahli', age: 3, r: ['notStarted'] },
  { n: '31907', partner: 'BESIX', topic: 'Duct / Cable Operations', owner: 'Abdellah EL Bahli', age: 3, r: ['notStarted'] },
  { n: '31908', partner: 'YUNGO', topic: 'Sheath / Cable Connectivity', owner: 'Abdellah EL Bahli', age: 3, r: ['notStarted'] },
  { n: '70068', partner: 'BESIX', topic: null, owner: 'Issam El-farissi', age: 3, r: ['notStarted'] },
  { n: '70069', partner: 'EQUANS', topic: 'Other', owner: 'Issam El-farissi', age: 2, r: ['notStarted'] },
  { n: '70070', partner: 'CYIENT', topic: 'Changing status issues', owner: 'Issam El-farissi', age: 2, r: ['notStarted'] },
  { n: '80107', partner: 'CAS-VOS', topic: null, owner: 'zafivavaly mahaligny durnaud', age: 2, r: ['notStarted'] },
];
const WORK = [ // fewest open first
  { name: 'Morad ELferdousy', open: 0 },
  { name: ADMIN, open: 1 },
  { name: 'zafivavaly mahaligny durnaud', open: 2 },
  { name: 'Mohamed amin HAJJOUM', open: 3 },
  { name: 'Abdellah EL Bahli', open: 7, high: true },
  { name: 'Issam El-farissi', open: 9, high: true },
];
const CLOSING = [
  { n: '80092', partner: 'ZTE', owner: 'Younesse Ait Ouarab' },
  { n: '90032', partner: 'BESIX', owner: 'Mohamed amin HAJJOUM' },
  { n: '31901', partner: 'HETA', owner: 'Abdellah EL Bahli' },
  { n: '90034', partner: 'CIRCET', owner: 'Mohamed amin HAJJOUM' },
  { n: '31902', partner: 'EQUANS', owner: 'Abdellah EL Bahli' },
];
// State sample from ia.md F2 (not in today's data: reminders due = 0).
const REMINDER_SAMPLE = { n: '41020', partner: 'CIRCET', topic: 'Splicing', owner: 'Issam El-farissi', age: 9, r: ['reminder'] };

const COUNTS = { all: 17, urgent: 3, old: 4, notStarted: 15 };

/* ------------------------------------------------------------------ small helpers */
const el = (tag, cls, ...kids) => h(tag, cls ? { className: cls } : null, ...kids);
const mono = (t) => h('span', { className: 'font-mono' }, t);
const sr = (t) => h('span', { className: 'md-visually-hidden' }, t);
const muted = (t, cls = 'body-sm') => h('span', { className: `${cls} tx-muted` }, t);
const tix = (n) => h(Link, { href: `/tickets/${n}`, className: 'font-mono tf-nowrap' }, `#${n}`);
const age = (d) => h('span', { className: 'sp-age' }, h('span', { className: 'font-mono' }, String(d)), h('span', { className: 'sp-unit' }, 'd'), sr(' business days'));

const PILL = {
  urgent: () => h(StatusPill, { tone: 'danger' }, 'Urgent · overdue'),
  old: () => h(StatusPill, { tone: 'warning' }, 'Over 3 days'),
  notStarted: () => h(StatusPill, { tone: 'neutral' }, 'Not started'),
  reminder: () => h(StatusPill, { tone: 'warning' }, 'Reminder due · 6 d'),
  inProgress: () => h(StatusPill, { tone: 'info' }, 'In progress'),
};
const pills = (t) => el('span', 'sp-tags', ...t.r.map((k) => h(F, { key: k }, PILL[k]())));

const chip = (label, count, selected = false) =>
  h(Tag, { selected, onSelectedChange: () => {} }, label, ' ', mono(String(count)), sr(' tickets'));

const ownerName = (o) => o;

/* ------------------------------------------------------------------ chrome */
function Chrome({ children }) {
  const item = (label, icon, active = false) => ({ label, icon, href: '#', active });
  return h(F, null,
    h(AppHeader, {
      logoSrc: '../../../public/brand/ticketflow-mark.svg',
      brand: 'TicketFlow', product: 'L1 Support', onMenu: () => {}, className: 'tf-shell__header',
      actions: h(Button, { variant: 'ghost', size: 'sm', iconStart: 'user', iconEnd: 'chevron-down' }, h('span', { className: 'sp-hide-sm' }, 'Admin')),
    }),
    el('div', 'tf-shell__body',
      el('div', 'tf-shell__nav', h(SideNav, {
        label: 'Main navigation',
        sections: [
          { items: [item('Dashboard', 'layout-grid'), item('Tickets', 'clipboard-check'), item('Library', 'layers')] },
          { title: 'Admin', items: [item('Internal dashboard', 'chart-column', true), item('Reporting', 'file-text'), item('User management', 'users'), item('Settings', 'settings')] },
        ],
      })),
      h('main', { className: 'tf-shell__main' },
        el('div', 'tf-page',
          h('header', { className: 'sp-pagehead' },
            el('div', 'sp-stack-1',
              h('h1', { className: 'heading-md', style: { margin: 0 } }, 'Internal dashboard'),
              h('p', { className: 'body-sm tx-muted', style: { margin: 0 } }, 'Operational metrics overview — admin access only'))),
          el('div', 'sp-viewbar',
            h(Tabs, {
              label: 'Dashboard views', value: 'daily', id: 'dash',
              items: [
                { id: 'daily', label: 'Daily operations' }, { id: 'general', label: 'General' }, { id: 'performance', label: 'Performance' },
                { id: 'escalations', label: 'Escalations' }, { id: 'partners', label: 'Partners' }, { id: 'engineers', label: 'Engineers' },
              ],
            }),
            el('div', 'sp-r0',
              h('p', { className: 'body-sm tx-muted', style: { margin: 0 } }, 'Updated ', h('time', { dateTime: '2026-12-16T09:43' }, '09:43'), ' · 2 min ago'),
              h(IconButton, { icon: 'refresh-cw', label: 'Refresh data', size: 'sm' }))),
          h('div', { role: 'tabpanel', id: 'dash-panel-daily', 'aria-labelledby': 'dash-tab-daily', className: 'sp-panel' }, children)))));
}

/* ------------------------------------------------------------------ shared blocks */
const infoBtn = () => h(IconButton, { icon: 'info', label: 'How this is counted', size: 'sm' });

const clearLine = (extra) =>
  el('p', 'sp-clear', h(StatusPill, { tone: 'success' }, 'Clear'), muted(`no reminder due · no L2 return to answer${extra || ''}`));

const ageLine = ({ withChip = true, label = 'Age' } = {}) =>
  el('div', 'sp-filterrow',
    el('span', 'label tx-muted sp-rowlabel', label),
    el('span', 'sp-ageline body-sm',
      el('span', 'sp-bucket', '0–1 day ', h('span', { className: 'font-mono tx-muted' }, '0')),
      el('span', 'sp-bucket', '2–3 days ', h(Link, { href: '/tickets?ids=…', className: 'font-mono' }, '14', sr(' tickets aged 2–3 business days, open in the ticket list'))),
      withChip ? h(TagGroup, { label: 'Age filter', labelHidden: true }, chip('Over 3 days', COUNTS.old)) : null));

const whyChips = (list = ['all', 'urgent', 'notStarted']) => {
  const map = { all: ['All', COUNTS.all], urgent: ['Urgent', COUNTS.urgent], old: ['Over 3 days', COUNTS.old], notStarted: ['Not started', COUNTS.notStarted] };
  return h(TagGroup, { label: 'Filter the queue', labelHidden: true }, ...list.map((k, i) => h(F, { key: k }, chip(map[k][0], map[k][1], i === 0))));
};

const whoHasRoomTable = () =>
  h(Table, {
    density: 'compact', className: 'a-room',
    columns: [
      { key: 'name', header: 'Engineer', render: (w) => el('span', 'sp-namecell', w.name, w.high ? h(StatusPill, { tone: 'warning' }, 'High load') : null) },
      { key: 'open', header: 'Open', align: 'end', mono: true, width: 40, render: (w) => (w.open ? h(Link, { href: '/tickets?ids=…' }, String(w.open), sr(` open tickets for ${w.name}`)) : h('span', { className: 'tx-muted' }, '0')) },
    ],
    rows: WORK, rowKey: 'name',
  });

const closingList = () =>
  h(List, { label: 'Closing for good tonight', density: 'compact' },
    ...CLOSING.map((c) => h(ListItem, { key: c.n, href: `/tickets/${c.n}`, title: h(F, null, mono(`#${c.n}`), ` · ${c.partner}`), description: c.owner })));

/* ------------------------------------------------------------------ specimen sheet (shared frame) */
function Sheet({ name, concept, typeUse, tokens, signature, sample, notes }) {
  const sw = (t) => el('li', 'sp-swatch',
    h('span', { className: 'sp-chipcolor', style: { background: `var(${t.v})` } }),
    el('span', 'sp-swatch__txt', el('span', 'label', t.v), muted(t.role), muted(`${t.light} · dark ${t.dark}`, 'caption')));
  const stateCell = (label, node) => el('div', 'sp-state', node, muted(label, 'caption'));
  const chipS = (cls, label) => h('button', { type: 'button', 'aria-pressed': cls.includes('is-selected') ? 'true' : 'false', className: `md-tag md-tag--filter md-tag--md ${cls}` }, h('span', { className: 'md-tag__label' }, label, ' ', mono('3')));
  const remS = (cls, label, loading) => h(Button, { variant: 'secondary', size: 'sm', iconStart: 'check', className: cls, loading }, 'Reminder sent');
  return h('section', { className: 'sp-sheet', 'aria-label': 'Specimen sheet' },
    el('header', 'sp-sheet__head',
      el('p', 'eyebrow tx-brand sp-up', 'Specimen sheet · not part of the product'),
      h('h2', { className: 'heading-md', style: { margin: 0 } }, name),
      h('p', { className: 'body tx-muted', style: { margin: 0, maxWidth: '72ch' } }, concept)),
    el('div', 'sp-sheet__grid',
      el('div', 'sp-box',
        h('h3', { className: 'label sp-boxtitle' }, 'Type roles in this direction (M.Design classes)'),
        el('ul', 'sp-typelist', ...typeUse.map(([cls, spec, sampleTxt, use]) =>
          el('li', 'sp-typerow', el('span', `${cls} sp-typesample`, sampleTxt), el('span', 'sp-typemeta', h('code', { className: 'caption' }, `.${cls}`), muted(`${spec} — ${use}`, 'caption')))))),
      el('div', 'sp-box',
        h('h3', { className: 'label sp-boxtitle' }, 'Tokens and their share of the page'),
        el('ul', 'sp-swatches', ...tokens.map((t) => h(F, { key: t.v }, sw(t)))))),
    el('div', 'sp-box',
      h('h3', { className: 'label sp-boxtitle' }, 'Controls on this page, by state (static copies of the DS rules)'),
      el('div', 'sp-states',
        el('div', 'sp-stategroup', muted('Filter chip', 'label'),
          el('div', 'sp-staterow',
            stateCell('default', chipS('', 'Urgent')), stateCell('hover', chipS('sp-hover', 'Urgent')),
            stateCell('selected', chipS('is-selected', 'Urgent')), stateCell('focus', chipS('is-selected sp-focus', 'Urgent')))),
        el('div', 'sp-stategroup', muted('Reminder sent (secondary, sm)', 'label'),
          el('div', 'sp-staterow',
            stateCell('default', remS('')), stateCell('hover', remS('sp-hover')), stateCell('focus', remS('sp-focus')), stateCell('loading', remS('', '', true)))),
        el('div', 'sp-stategroup', muted('Refresh (ghost icon) · ticket link', 'label'),
          el('div', 'sp-staterow',
            stateCell('default', h(IconButton, { icon: 'refresh-cw', label: 'Refresh data', size: 'sm' })),
            stateCell('hover', h(IconButton, { icon: 'refresh-cw', label: 'Refresh data', size: 'sm', className: 'sp-hover' })),
            stateCell('focus', h(IconButton, { icon: 'refresh-cw', label: 'Refresh data', size: 'sm', className: 'sp-focus' })),
            stateCell('link', tix('31905')), stateCell('link hover', h(Link, { href: '#', className: 'font-mono sp-hover' }, '#31905')),
            stateCell('link focus', h(Link, { href: '#', className: 'font-mono sp-focus' }, '#31905'))))),
      h('p', { className: 'body-sm tx-muted', style: { margin: 'var(--space-3) 0 0' } },
        'No primary button and no text input: the page has no main action besides opening a ticket and no form (ia.md). Showing them here would sell controls the page does not use.')),
    el('div', 'sp-box',
      h('h3', { className: 'label sp-boxtitle' }, 'Signature element, light and dark'),
      el('div', 'sp-duo',
        h('div', { 'data-theme': 'light', className: 'sp-themed' }, muted('Light', 'caption'), signature()),
        h('div', { 'data-theme': 'dark', className: 'sp-themed' }, muted('Dark', 'caption'), signature()))),
    el('div', 'sp-box',
      h('h3', { className: 'label sp-boxtitle' }, 'State sample: a reminder-due row (ia.md F2; today there are 0 reminders, so it is not on the page above)'),
      el('div', 'sp-duo',
        h('div', { 'data-theme': 'light', className: 'sp-themed' }, sample()),
        h('div', { 'data-theme': 'dark', className: 'sp-themed' }, sample()))),
    notes ? el('div', 'sp-box', h('h3', { className: 'label sp-boxtitle' }, 'Notes'), notes) : null);
}

const TYPE_BASE = [
  ['heading-md', '26/32 · 700', 'Internal dashboard', 'page H1 (unchanged)'],
  ['heading-sm', '20/28 · 700', 'Needs action today', 'the region H2s'],
  ['label', '14/20 · 600', 'Owner · Urgent 3', 'column heads, chips, row labels'],
  ['body-ui', '15/22 · 400', 'ALPHATELECOM · Issam El-farissi', 'cells'],
  ['body-sm', '14/20 · 400', 'Fewest open first · team average 3.7', 'topic line, captions, Clear line (ink-muted)'],
  ['caption', '12/16 · 600', 'Urgent · overdue', 'StatusPill words'],
  ['data', '14/20 · 500 mono', '#31905  3 d', 'ticket numbers, ages, counts'],
];

const TOK = {
  s000: { v: '--surface-000', role: 'main area, tables, lists', light: '#ffffff', dark: '#152c34' },
  s100: { v: '--surface-100', role: 'side nav, row hover', light: '#fbf8ef', dark: '#10232a' },
  s200: { v: '--surface-200', role: 'table heads, List headers, neutral pills', light: '#f3ebcf', dark: '#183139' },
  line: { v: '--line', role: 'rules between rows', light: '#dcd3b8', dark: '#2a4650' },
  ink: { v: '--ink', role: 'text', light: '#1f3f4a', dark: '#f3ebcf' },
  muted: { v: '--ink-muted', role: 'topic, captions (5.6:1 / 7.4:1 on s000)', light: '#556b71', dark: '#a9bcbf' },
  brand: { v: '--brand-strong', role: 'links, ticket numbers (7.0:1 / 6.3:1)', light: '#2f5f70', dark: '#7fb3c4' },
  no: { v: '--status-no-subtle', role: 'Urgent · overdue ground (text status-no 5.1:1 / 5.6:1)', light: '#f6e0da', dark: '#3d221c' },
  partly: { v: '--status-partly-subtle', role: 'Over 3 days / High load ground (5.2:1 / 6.7:1)', light: '#f8ecc4', dark: '#3a3110' },
  teal: { v: '--tile-teal-subtle', role: 'selected chip ground (5.9:1 / 5.5:1)', light: '#e3eef0', dark: '#163842' },
};

/* ------------------------------------------------------------------ page CSS (layout only + specimen states) */
const CSS = `
html{scrollbar-gutter:stable}
body{margin:0}
/* app shell, document-flow version of globals.css .tf-shell (so full-page shots work) */
.tf-shell__body{display:grid;grid-template-columns:var(--size-sidenav) minmax(0,1fr)}
.tf-shell__nav{display:flex}
.tf-shell__nav>.md-sidenav{min-height:100%}
.tf-shell__main{background:var(--surface-000);min-width:0}
@media (max-width:1023px){.tf-shell__body{grid-template-columns:minmax(0,1fr)}.tf-shell__nav{display:none}}
@media (min-width:1024px){.md-header__menu{display:none}}
@media (max-width:639px){.sp-hide-sm{display:none}}
.tf-page{padding:var(--space-4) var(--space-3);display:flex;flex-direction:column;gap:var(--space-4)}
@media (min-width:720px){.tf-page{padding:var(--space-5)}}
/* text helpers = the Tailwind aliases in globals.css (text-ink-muted, text-brand-strong, font-mono) */
.tx-muted{color:var(--ink-muted)} .tx-brand{color:var(--brand-strong)}
.font-mono{font-family:var(--font-mono);font-variant-numeric:tabular-nums}
.tf-nowrap{white-space:nowrap}
.sp-age{white-space:nowrap;font-variant-numeric:tabular-nums}
.sp-unit{font-family:var(--font-text);font-size:13px;color:var(--ink-muted);margin-left:2px}
.sp-up{text-transform:uppercase;margin:0}
.sp-stack-1{display:flex;flex-direction:column;gap:var(--space-1);min-width:0}
/* view bar: Tabs full width, freshness on top at the right end (MASTER §4 dashboard pattern) */
.sp-viewbar{display:grid}
.sp-viewbar>*{grid-area:1/1}
.sp-r0{justify-self:end;align-self:center;display:flex;align-items:center;gap:var(--space-2);padding-bottom:2px}
@media (max-width:1100px){.sp-viewbar{grid-template-rows:auto auto;row-gap:var(--space-2)}.sp-r0{grid-area:2/1}}
.sp-panel{display:flex;flex-direction:column;gap:var(--space-4);min-width:0}
h2,h3{text-wrap:balance}
.sp-sechead{display:flex;align-items:center;justify-content:space-between;gap:var(--space-2)}
.sp-sechead h2,.sp-sechead h3{margin:0}
.sp-tags{display:flex;flex-wrap:wrap;gap:var(--space-1)}
.sp-namecell{display:inline-flex;flex-wrap:wrap;align-items:center;gap:var(--space-2)}
.sp-filters{display:flex;flex-direction:column;gap:var(--space-2)}
.sp-filterrow{display:flex;align-items:center;gap:var(--space-1) var(--space-3);flex-wrap:wrap;min-height:var(--size-control-sm)}
.sp-rowlabel{width:40px;flex:none}
.sp-ageline{display:inline-flex;align-items:center;flex-wrap:wrap;column-gap:var(--space-4);row-gap:var(--space-2)}
.sp-bucket{white-space:nowrap}
.sp-clear{display:flex;align-items:center;flex-wrap:wrap;gap:var(--space-2);margin:0}
.only-mob{display:none}
@media (max-width:767px){.only-desk{display:none}.only-mob{display:block}}
/* forced states for the specimen sheet: copies of the DS :hover / :focus-visible rules */
.md-tag--filter.sp-hover{background:var(--surface-200);border-color:var(--ink-muted)}
.md-btn--secondary.sp-hover{background:var(--surface-200);border-color:var(--ink-muted);--md-btn-base:var(--line-strong)}
.md-iconbtn.md-btn--ghost.sp-hover{color:var(--ink);background:var(--surface-200)}
.md-link.sp-hover{text-decoration-thickness:2px}
.sp-focus{outline:2px solid var(--focus-ring);outline-offset:2px}
/* specimen sheet frame */
.sp-sheet{background:var(--surface-100);border-top:2px solid var(--grout);padding:var(--space-5);display:flex;flex-direction:column;gap:var(--space-4)}
.sp-sheet__head{display:flex;flex-direction:column;gap:var(--space-2)}
.sp-sheet__grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,520px),1fr));gap:var(--space-4)}
.sp-box{background:var(--surface-000);border:1px solid var(--line);border-radius:var(--radius-md);padding:var(--space-4);min-width:0}
.sp-boxtitle{margin:0 0 var(--space-3);color:var(--ink)}
.sp-typelist,.sp-swatches{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:var(--space-2)}
.sp-typerow{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:var(--space-3);align-items:baseline;border-bottom:1px solid var(--line);padding-bottom:var(--space-2)}
.sp-typerow:last-child{border-bottom:0;padding-bottom:0}
.sp-typesample{color:var(--ink)}
.sp-typemeta{display:flex;flex-direction:column;gap:2px}
.sp-typemeta code{font-family:var(--font-mono);color:var(--brand-strong)}
.sp-swatch{display:flex;gap:var(--space-3);align-items:center}
.sp-chipcolor{width:40px;height:40px;border-radius:var(--radius-sm);border:1px solid var(--line);flex:none}
.sp-swatch__txt{display:flex;flex-direction:column}
.sp-states{display:flex;flex-wrap:wrap;gap:var(--space-5)}
.sp-stategroup{display:flex;flex-direction:column;gap:var(--space-2)}
.sp-staterow{display:flex;flex-wrap:wrap;gap:var(--space-4);align-items:flex-end}
.sp-state{display:flex;flex-direction:column;align-items:flex-start;gap:var(--space-2)}
.sp-duo{display:grid;grid-template-columns:minmax(0,1fr);gap:var(--space-3)}
.sp-themed{background:var(--surface-000);color:var(--ink);border:1px solid var(--line);border-radius:var(--radius-md);padding:var(--space-3);display:flex;flex-direction:column;gap:var(--space-2);min-width:0}
`;

function page({ title, css, body, sheet }) {
  const markup = renderToStaticMarkup(h(F, null, h(Chrome, null, body), sheet));
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title}</title>
<link rel="stylesheet" href="../../../node_modules/@mdesign-solutions/ui/dist/styles.css">
<script>document.documentElement.dataset.theme = matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'</script>
<style>${CSS}${css}</style>
</head>
<body>
${markup}
</body>
</html>
`;
}

/* ================================================================== A · CALM LEDGER */
function ledgerRowCells(t) {
  return el('span', 'sp-pt', el('span', null, t.partner), t.topic ? muted(t.topic) : null);
}
const ledgerTable = (rows) =>
  h(Table, {
    density: 'compact', className: 'sp-ledger',
    columns: [
      { key: 'n', header: 'Ticket', mono: true, width: 72, render: (t) => tix(t.n) },
      { key: 'partner', header: 'Partner / topic', render: ledgerRowCells },
      { key: 'owner', header: 'Owner', width: 140, render: (t) => ownerName(t.owner) },
      { key: 'why', header: 'Why', width: 136, render: pills },
      ...(rows.some((t) => t.r.includes('reminder')) ? [{ key: 'act', header: h('span', { className: 'md-visually-hidden' }, 'Action'), render: (t) => (t.r.includes('reminder') ? h(Button, { variant: 'secondary', size: 'sm', iconStart: 'check' }, 'Reminder sent') : null) }] : []),
      { key: 'age', header: 'Age', align: 'end', mono: true, width: 36, render: (t) => age(t.age) },
    ],
    rows, rowKey: 'n',
  });
const ledgerList = (rows) =>
  h(List, { label: 'Needs action today' },
    ...rows.map((t) => h(ListItem, {
      key: t.n, href: `/tickets/${t.n}`, meta: age(t.age),
      title: h(F, null, mono(`#${t.n}`), ` · ${t.partner}`),
      description: el('span', 'sp-mobdesc', el('span', null, t.owner, t.topic ? ` · ${t.topic}` : ''), pills(t)),
      actions: t.r.includes('reminder') ? h(Button, { variant: 'secondary', size: 'sm', iconStart: 'check' }, 'Reminder sent') : undefined,
    })));

const A = {
  slug: 'calm-ledger',
  title: 'Daily operations · A · Calm ledger',
  css: `
.a-grid{display:grid;grid-template-columns:minmax(0,1fr);gap:var(--space-5);align-items:start}
@media (min-width:1280px){.a-grid{grid-template-columns:minmax(0,1fr) 320px;gap:var(--space-5)}}
@media (min-width:768px) and (max-width:1279px){.a-side{display:grid;grid-template-columns:1fr 1fr;gap:var(--space-4)}}
.a-sec{display:flex;flex-direction:column;gap:var(--space-3);min-width:0}
.a-side{display:flex;flex-direction:column;gap:var(--space-5)}
.sp-pt{display:flex;flex-direction:column;padding-block:var(--space-1)}
.sp-ledger td{padding-block:var(--space-1)}
.sp-ledger table,.a-room table{table-layout:fixed}
.a-room td{padding-block:var(--space-1)}
.sp-ledger .sp-tags{flex-direction:column;align-items:flex-start}
.sp-balance{text-wrap:balance}
.sp-mobdesc{display:flex;flex-direction:column;gap:var(--space-1)}
`,
  body: () => el('div', 'a-grid',
    h('section', { className: 'a-sec', 'aria-labelledby': 'a-q' },
      el('div', 'sp-sechead', h('h2', { id: 'a-q', className: 'heading-sm' }, 'Needs action today'), infoBtn()),
      el('div', 'sp-filters',
        el('div', 'sp-filterrow', el('span', 'label tx-muted sp-rowlabel', 'Why'), whyChips()),
        ageLine(),
        clearLine()),
      el('div', 'only-desk', ledgerTable(Q)),
      el('div', 'only-mob', ledgerList(Q))),
    el('div', 'a-side',
      h('section', { className: 'a-sec', 'aria-labelledby': 'a-w' },
        h('h2', { id: 'a-w', className: 'heading-sm', style: { margin: 0 } }, 'Who has room'),
        h('p', { className: 'body-sm tx-muted', style: { margin: 0 } }, 'Fewest open first', h('br'), 'Team average 3.7 · High load above 5.5'),
        whoHasRoomTable()),
      h('section', { className: 'a-sec', 'aria-labelledby': 'a-c' },
        h('h2', { id: 'a-c', className: 'heading-sm', style: { margin: 0 } }, 'Closing for good tonight ', h('span', { className: 'font-mono tx-muted' }, '5')),
        closingList()))),
  sheet: () => h(Sheet, {
    name: 'A · Calm ledger',
    concept: 'A shift-handover ledger: one ruled sheet, every ticket once, read top to bottom. Nothing on the page is coloured except the reason a ticket is there, so the three red pills are the first thing the eye finds.',
    typeUse: TYPE_BASE,
    tokens: [TOK.s000, TOK.s200, TOK.line, TOK.ink, TOK.muted, TOK.brand, TOK.no, TOK.partly, TOK.teal],
    signature: () => el('div', 'only-desk-x', ledgerTable(Q.slice(0, 2).concat(Q[5]))),
    sample: () => ledgerTable([REMINDER_SAMPLE]),
  }),
};

/* ================================================================== B · TRIAGE BANDS */
const bandRow = (t, { showStatus = false } = {}) => h(ListItem, {
  key: t.n, href: `/tickets/${t.n}`, meta: age(t.age),
  title: el('span', 'b-row',
    el('span', 'b-num font-mono', `#${t.n}`),
    el('span', 'b-pt body-ui', el('span', 'b-partner', t.partner), t.topic ? muted(t.topic, 'body-sm b-topic') : null,
      showStatus ? (t.status ? PILL.inProgress() : PILL.notStarted()) : null),
    el('span', 'b-owner body-ui', h(DS.Icon ?? 'span', DS.Icon ? { name: 'user', size: 16 } : null), t.owner)),
  actions: t.r.includes('reminder') ? h(Button, { variant: 'secondary', size: 'sm', iconStart: 'check' }, 'Reminder sent') : undefined,
});
const band = ({ id, tone, pill, title, count, rule, rows, density, showStatus }) =>
  h(List, {
    density, className: `b-band b-band--${id}`,
    header: el('span', 'b-head',
      h(StatusPill, { tone }, pill),
      h('h3', { className: 'label b-title', style: { margin: 0 } }, title, h(DS.Badge, { variant: 'outline' }, h('span', { className: 'font-mono' }, String(count)), sr(' tickets'))),
      muted(rule, 'body-sm b-rule')),
  }, ...rows.map((t) => bandRow(t, { showStatus })));

const B = {
  slug: 'triage-bands',
  title: 'Daily operations · B · Triage bands',
  css: `
.b-grid{display:grid;grid-template-columns:minmax(0,1fr);gap:var(--space-5);align-items:start}
@media (min-width:1280px){.b-grid{grid-template-columns:minmax(0,1fr) 264px}}
.b-sec{display:flex;flex-direction:column;gap:var(--space-3);min-width:0}
.b-bands{display:flex;flex-direction:column;gap:var(--space-3)}
.b-head{display:flex;align-items:center;flex-wrap:wrap;gap:var(--space-2) var(--space-3);width:100%}
.b-rule{margin-left:auto}
.b-title{display:inline-flex;align-items:center;gap:var(--space-2)}
@media (max-width:767px){.b-rule{margin-left:0;flex-basis:100%}}
.b-row{display:grid;grid-template-columns:80px minmax(0,1fr) 220px;align-items:center;gap:var(--space-3)}
.b-num{font-weight:600}
.b-pt{display:flex;align-items:baseline;flex-wrap:wrap;column-gap:var(--space-2);row-gap:var(--space-1);font-weight:400}
.b-partner{font-weight:600}
.b-pt .md-pill{align-self:center}
.b-owner{display:inline-flex;align-items:center;gap:var(--space-1);font-weight:400}
.b-owner .md-icon{color:var(--ink-muted)}
.b-band--late .md-list__item{min-height:56px}
.b-band--late .b-owner{font-weight:600}
@media (max-width:767px){.b-row{display:flex;flex-wrap:wrap;align-items:baseline;column-gap:var(--space-2);row-gap:2px}.b-pt{display:contents}.b-topic{flex-basis:100%}.b-row .md-pill{align-self:center}.b-owner{flex-basis:100%}}
.b-summary{display:flex;flex-wrap:wrap;align-items:center;gap:var(--space-2) var(--space-5);margin:0}
.b-summary dt{display:inline}
.b-summary>div{display:flex;align-items:center;gap:var(--space-2);flex-wrap:wrap}
.b-rail{display:flex;flex-direction:column;gap:var(--space-5)}
@media (min-width:768px) and (max-width:1279px){.b-rail{display:grid;grid-template-columns:1fr 1fr;gap:var(--space-4)}}
.sp-balance{text-wrap:balance}
.b-railsec{display:flex;flex-direction:column;gap:var(--space-2);min-width:0}
`,
  body: () => {
    const late = Q.filter((t) => t.r[0] === 'urgent');
    const old = Q.filter((t) => t.r[0] === 'old');
    const rest = Q.filter((t) => t.r[0] === 'notStarted');
    return el('div', 'b-grid',
      h('section', { className: 'b-sec', 'aria-labelledby': 'b-q' },
        el('div', 'sp-sechead', h('h2', { id: 'b-q', className: 'heading-sm' }, 'Needs action today'), infoBtn()),
        h('dl', { className: 'b-summary body-sm' },
          el('div', null, h('dt', { className: 'tx-muted' }, 'Inbox'), h('dd', { style: { margin: 0 } }, h(Link, { href: '/tickets?ids=…', className: 'font-mono' }, '15'), ' not started in total')),
          el('div', null, h('dt', { className: 'tx-muted' }, 'Younger'), h('dd', { style: { margin: 0 } }, '0–1 day ', h('span', { className: 'font-mono tx-muted' }, '0'), ' · 2–3 days ', h(Link, { href: '/tickets?ids=…', className: 'font-mono' }, '14'))),
          el('div', null, h('dt', null, h(StatusPill, { tone: 'success' }, 'Clear')), h('dd', { style: { margin: 0 }, className: 'tx-muted' }, 'no reminder due · no L2 return to answer'))),
        el('div', 'b-bands',
          band({ id: 'late', tone: 'danger', pill: 'Overdue', title: 'Urgent, not picked up', count: late.length, rule: 'Same-day rule: start on the day it arrives', rows: late, density: 'default' }),
          band({ id: 'old', tone: 'warning', pill: 'Late', title: 'Over 3 business days', count: old.length, rule: 'Past the 3-day promise, oldest first', rows: old, density: 'default', showStatus: true }),
          band({ id: 'ns', tone: 'neutral', pill: 'Waiting', title: 'Not started, 3 days or less', count: rest.length, rule: 'Inside the promise; get them started', rows: rest, density: 'compact' }))),
      h('aside', { className: 'b-rail', 'aria-label': 'Team' },
        h('section', { className: 'b-railsec', 'aria-labelledby': 'b-w' },
          h('h2', { id: 'b-w', className: 'heading-sm', style: { margin: 0 } }, 'Who has room'),
          h('p', { className: 'body-sm tx-muted', style: { margin: 0 } }, 'Open tickets, fewest first', h('br'), 'Team average 3.7'),
          h(List, { label: 'Open tickets per engineer', density: 'compact' },
            ...WORK.map((w) => h(ListItem, {
              key: w.name, href: w.open ? '/tickets?ids=…' : undefined, metaMono: true, meta: String(w.open),
              title: w.name, description: w.high ? h(StatusPill, { tone: 'warning' }, 'High load') : undefined,
            })))),
        h('section', { className: 'b-railsec', 'aria-labelledby': 'b-c' },
          h('h2', { id: 'b-c', className: 'heading-sm', style: { margin: 0 } }, 'Closing for good tonight ', h('span', { className: 'font-mono tx-muted' }, '5')),
          h(List, { label: 'Closing for good tonight', density: 'compact' },
            ...CLOSING.map((c) => h(ListItem, { key: c.n, href: `/tickets/${c.n}`, title: h(F, null, mono(`#${c.n}`), ` · ${c.partner}`), description: c.owner }))))));
  },
  sheet: () => h(Sheet, {
    name: 'B · Triage bands',
    concept: 'Hospital triage applied to the queue: each ticket goes into its most severe band, and the band, not the row, says why. Bands are ordered by rule (same-day, then the 3-day promise, then routine). Row height and weight drop band by band, so severity reads before any word is read.',
    typeUse: TYPE_BASE.map((r) => (r[0] === 'label' ? ['label', '14/20 · 600', 'Urgent, not picked up 3', 'band titles (h3), chips'] : r)),
    tokens: [TOK.s000, TOK.s200, TOK.line, TOK.ink, TOK.muted, TOK.brand, TOK.no, TOK.partly],
    signature: () => el('div', 'b-bands',
      band({ id: 'late', tone: 'danger', pill: 'Overdue', title: 'Urgent, not picked up', count: 3, rule: 'Same-day rule', rows: Q.slice(0, 1), density: 'default' }),
      band({ id: 'old', tone: 'warning', pill: 'Late', title: 'Over 3 business days', count: 4, rule: 'Past the promise', rows: Q.slice(5, 6), density: 'default', showStatus: true }),
      band({ id: 'ns', tone: 'neutral', pill: 'Waiting', title: 'Not started, 3 days or less', count: 10, rule: 'Inside the promise', rows: Q.slice(7, 8), density: 'compact' })),
    sample: () => band({ id: 'rem', tone: 'warning', pill: 'Partner', title: 'Reminder due', count: 1, rule: 'On hold 3+ business days since last contact', rows: [REMINDER_SAMPLE], density: 'default' }),
  }),
};

/* ================================================================== C · ROSTER */
const byOwner = () => {
  const order = ['Abdellah EL Bahli', 'Issam El-farissi', ADMIN, 'Mohamed amin HAJJOUM', 'zafivavaly mahaligny durnaud', 'Morad ELferdousy'];
  return order.map((name) => ({ ...WORK.find((w) => w.name === name), tickets: Q.filter((t) => t.owner === name) }));
};
const cPills = (t) => el('span', 'sp-tags',
  ...t.r.filter((k) => k !== 'notStarted').map((k) => h(F, { key: k }, PILL[k]())),
  t.status ? h(F, { key: 'ip' }, PILL.inProgress()) : null);
const routineLine = (ts) => el('li', 'c-line c-routine',
  el('span', 'c-routinelabel body-sm tx-muted', ts.length === 1 ? 'Not started, 3 days or less' : `${ts.length} not started, 3 days or less`),
  el('span', 'c-routinelinks', ...ts.map((t) => h(F, { key: t.n }, h(Link, { href: `/tickets/${t.n}`, className: 'font-mono', title: `${t.partner}${t.topic ? ' · ' + t.topic : ''}, ${t.age} business days` }, `#${t.n}`)))));
const rosterLine = (t) => el('li', 'c-line',
  el('span', 'c-num', tix(t.n)),
  el('span', 'c-pt', el('span', null, t.partner), t.topic ? muted(` · ${t.topic}`, 'body-sm') : null),
  cPills(t),
  el('span', 'c-age font-mono', age(t.age)),
  t.r.includes('reminder') ? el('span', 'c-act', h(Button, { variant: 'secondary', size: 'sm', iconStart: 'check' }, 'Reminder sent')) : null);
const personCell = (p) => el('span', 'c-person',
  h(Avatar, { name: p.name, size: 'sm' }),
  el('span', 'c-personname',
    el('span', 'label', p.name),
    p.high ? h(StatusPill, { tone: 'warning' }, 'High load') : null));
const isRoutine = (t) => t.r.length === 1 && t.r[0] === 'notStarted';
const ticketsCell = (p) => p.tickets.length
  ? el('ul', 'c-lines', ...p.tickets.filter((t) => !isRoutine(t)).map((t) => h(F, { key: t.n }, rosterLine(t))),
      p.tickets.some(isRoutine) ? h(F, { key: 'routine' }, routineLine(p.tickets.filter(isRoutine))) : null)
  : el('p', 'body-sm tx-muted c-none', 'Nothing needs action');
const rosterTable = (people) => h(Table, {
  className: 'c-roster',
  columns: [
    { key: 'name', header: 'Owner', width: 248, render: personCell },
    { key: 't', header: 'Needs action today', render: ticketsCell },
    { key: 'open', header: 'Open', align: 'end', mono: true, width: 72, render: (p) => (p.open ? h(Link, { href: '/tickets?ids=…' }, String(p.open), sr(` open tickets for ${p.name}`)) : h('span', { className: 'tx-muted' }, '0')) },
  ],
  rows: people, rowKey: 'name',
});
const rosterMobile = (people) => el('div', 'c-mob',
  ...people.map((p) => h(List, {
    key: p.name, density: 'compact',
    header: el('span', 'c-mobhead', personCell(p), el('span', 'body-sm tx-muted c-mobopen', p.open ? h(Link, { href: '/tickets?ids=…', className: 'font-mono' }, String(p.open)) : h('span', { className: 'font-mono' }, '0'), ' open')),
  }, ...(p.tickets.length ? [...p.tickets.filter((t) => !isRoutine(t)).map((t) => h(ListItem, {
    key: t.n, href: `/tickets/${t.n}`, meta: age(t.age),
    title: h(F, null, mono(`#${t.n}`), ` · ${t.partner}`),
    description: el('span', 'c-mobdesc', t.topic ? el('span', null, t.topic) : null, cPills(t)),
  })), ...(p.tickets.some(isRoutine) ? [h(ListItem, { key: 'routine',
    title: h('span', { className: 'body-sm tx-muted', style: { fontWeight: 400 } }, `${p.tickets.filter(isRoutine).length} not started, 3 days or less`),
    description: el('span', 'c-routinelinks', ...p.tickets.filter(isRoutine).map((t) => h(F, { key: t.n }, tix(t.n)))) })] : [])] : [h(ListItem, { key: 'none', title: h('span', { className: 'tx-muted', style: { fontWeight: 400 } }, 'Nothing needs action') })]))));

const C = {
  slug: 'roster',
  title: 'Daily operations · C · Roster',
  css: `
.c-sec{display:flex;flex-direction:column;gap:var(--space-3);min-width:0}
.c-top{display:flex;flex-wrap:wrap;align-items:center;gap:var(--space-2) var(--space-5)}
.c-roster td{vertical-align:top;padding-block:var(--space-2)}
.c-roster td:first-child,.c-roster td:last-child{padding-top:var(--space-3)}
.c-person{display:flex;align-items:flex-start;gap:var(--space-2)}
.c-personname{display:flex;flex-direction:column;align-items:flex-start;gap:var(--space-1);padding-top:6px}
.c-lines{list-style:none;margin:0;padding:0}
.c-line{display:grid;grid-template-columns:80px minmax(0,1fr) auto 44px;align-items:center;gap:var(--space-3);min-height:var(--size-control-md)}
.c-line+.c-line{border-top:1px solid var(--line)}
.c-routine{grid-template-columns:auto minmax(0,1fr)}
.c-routinelinks{display:flex;flex-wrap:wrap;gap:var(--space-1) var(--space-3)}
.c-pt{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.c-age{text-align:right}
.c-act{grid-column:2/-1;justify-self:end;padding-bottom:var(--space-2)}
.c-none{margin:0;min-height:var(--size-control-md);display:flex;align-items:center}
.c-closing{display:flex;flex-direction:column;gap:var(--space-2)}
.c-closelist{list-style:none;margin:0;padding:0;display:flex;flex-wrap:wrap;gap:var(--space-2) var(--space-5)}
.c-closelist li{display:inline-flex;gap:var(--space-2);align-items:baseline}
.c-mob{display:flex;flex-direction:column;gap:var(--space-3)}
.c-mobhead{display:flex;align-items:flex-start;justify-content:space-between;gap:var(--space-2);width:100%}
.c-mobopen{white-space:nowrap;padding-top:6px}
.c-mobdesc{display:flex;flex-direction:column;gap:var(--space-1)}
.c-mob .md-list__header{min-height:56px}
`,
  body: () => {
    const people = byOwner();
    return el('div', 'sp-panel',
      h('section', { className: 'c-sec', 'aria-labelledby': 'c-q' },
        el('div', 'sp-sechead', h('h2', { id: 'c-q', className: 'heading-sm' }, 'Needs action today, by owner'), infoBtn()),
        el('div', 'c-top',
          el('div', 'sp-filterrow', el('span', 'label tx-muted', 'Why'), whyChips(['all', 'urgent', 'old', 'notStarted'])),
          el('div', 'sp-filterrow', el('span', 'label tx-muted', 'Younger'), el('span', 'sp-ageline body-sm',
            el('span', 'sp-bucket', '0–1 day ', h('span', { className: 'font-mono tx-muted' }, '0')),
            el('span', 'sp-bucket', '2–3 days ', h(Link, { href: '/tickets?ids=…', className: 'font-mono' }, '14')))),
          clearLine()),
        h('p', { className: 'body-sm tx-muted', style: { margin: 0 } }, 'Most pressing owner first. Tickets are not started unless marked In progress. Team average 3.7 open, High load above 5.5.'),
        el('div', 'only-desk', rosterTable(people)),
        el('div', 'only-mob', rosterMobile(people))),
      h('section', { className: 'c-closing', 'aria-labelledby': 'c-c' },
        h('h2', { id: 'c-c', className: 'heading-sm', style: { margin: 0 } }, 'Closing for good tonight ', h('span', { className: 'font-mono tx-muted' }, '5')),
        el('ul', 'c-closelist body-ui', ...CLOSING.map((c) => el('li', null, tix(c.n), el('span', null, c.partner), muted(c.owner))))));
  },
  sheet: () => h(Sheet, {
    name: 'C · Roster',
    concept: 'The morning stand-up sheet: the lead acts by talking to people, so every ticket sits under the person who has to move it, and the open count sits next to the name. Workload and queue become one object: who is stuck, who is overloaded, and who has room are read on the same row.',
    typeUse: TYPE_BASE.map((r) => (r[0] === 'label' ? ['label', '14/20 · 600', 'Abdellah EL Bahli', 'owner names, chips, column heads'] : r)),
    tokens: [TOK.s000, TOK.s200, TOK.line, TOK.ink, TOK.muted, TOK.brand, TOK.teal, TOK.no, TOK.partly],
    signature: () => rosterTable(byOwner().slice(4, 6).concat([{ ...WORK[5], tickets: Q.filter((t) => t.owner === 'Issam El-farissi').slice(0, 2) }])),
    sample: () => rosterTable([{ name: 'Issam El-farissi', open: 9, high: true, tickets: [REMINDER_SAMPLE] }]),
  }),
};

for (const d of [A, B, C]) {
  writeFileSync(join(OUT, `${d.slug}.html`), page({ title: d.title, css: d.css, body: d.body(), sheet: d.sheet() }));
  console.log('wrote', d.slug);
}
