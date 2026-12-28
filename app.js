import { getClient, hasAccess, readLedger, SaveConflict, writeLedger } from './cloud.js';

const icons = {
  logo: '<rect x="4" y="3" width="16" height="18" rx="3"/><path d="M8 3v18m4-13h4m-4 4h4m-4 4h2"/>',
  grid: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/>',
  transactions: '<path d="M7 7h14m-4-4 4 4-4 4M17 17H3m4-4-4 4 4 4"/>',
  folder: '<path d="M3 7a2 2 0 0 1 2-2h5l2 2h7a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z"/>',
  home: '<path d="m3 10 9-7 9 7v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><path d="M9 21v-7h6v7"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  chevron: '<path d="m9 18 6-6-6-6"/>',
  down: '<path d="m6 9 6 6 6-6"/>',
  arrow: '<path d="M4 12h15m-6-6 6 6-6 6"/>',
  clipboard: '<rect x="5" y="5" width="14" height="16" rx="2"/><rect x="8" y="2.5" width="8" height="4" rx="1.5"/><path d="M9 12h6m-6 4h6"/>',
  wallet: '<path d="M20 8V6a2 2 0 0 0-2-2H6a3 3 0 0 0 0 6h13a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2H6a3 3 0 0 1-3-3V7"/><path d="M21 14h-5"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  device: '<rect x="3" y="4" width="18" height="13" rx="2"/><path d="M8 21h8m-4-4v4"/>',
  search: '<circle cx="10.5" cy="10.5" r="5.5"/><path d="m15 15 4 4"/>',
  edit: '<path d="m13.5 6.5 4 4M4 20l4.5-1 11-11a2.8 2.8 0 0 0-4-4l-11 11z"/>',
  close: '<path d="m6 6 12 12M18 6 6 18"/>',
  menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
  note: '<path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9Zm0 0v6h6M8 13h8m-8 4h5"/>',
  check: '<path d="m5 12 4 4L19 6"/>',
  bath: '<path d="M3 13h18m-17 0v3a3 3 0 0 0 3 3h10a3 3 0 0 0 3-3v-3M7 19l-1 2m11-2 1 2M6 13V6a3 3 0 0 1 6 0v1m-2 0h4"/>',
  layers: '<path d="m12 3 9 5-9 5-9-5zm-9 9 9 5 9-5M3 16l9 5 9-5"/>',
  bolt: '<path d="m13 2-9 12h7l-1 8 10-12h-7l1-8Z"/>',
  brush: '<path d="m14 6 4-3 3 3-9 9-3-3Zm-5 6c-3-1-5 1-5 4 0 2-1 3-2 4 4 1 8 0 9-4l1-1"/>',
};

function icon(name, size = 20) {
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[name]}</svg>`;
}

const currencies = {
  INR: ['Indian rupee', 'en-IN'],
  USD: ['US dollar', 'en-US'],
  EUR: ['Euro', 'en-IE'],
  GBP: ['British pound', 'en-GB'],
  CAD: ['Canadian dollar', 'en-CA'],
  AUD: ['Australian dollar', 'en-AU'],
  AED: ['UAE dirham', 'en-AE'],
};
const sectionColors = ['purple', 'blue', 'amber', 'pink', 'green'];
const starterMethods = ['Bank transfer', 'Card', 'Cash', 'Cheque', 'Google Pay', 'UPI'];
const storageKey = 'project-ledger.v1';
const root = document.querySelector('#app');
const editor = document.querySelector('#editor');
const notice = document.querySelector('#notice');
let noticeTimer;
let menuOpen = false;
let filters = { query: '', section: '', method: '' };
let client;
let data;
let revision = null;
let saving = false;
let refreshAfterEditor = false;
let unimportedLedger;

function starterData() {
  return {
    activeProject: 'first-project',
    projects: [{ id: 'first-project', name: 'My project', currency: 'INR', sections: [] }],
  };
}

function validLedger(document) {
  const text = (value, max) => typeof value === 'string' && value.length <= max;
  const items = (value, valid) => Array.isArray(value) && value.every(valid);
  const id = (value) => typeof value === 'string' && /^[a-z0-9-]{1,80}$/.test(value);
  const amount = (value) => Number.isSafeInteger(value) && value >= 0 && value <= 999999999999;
  const entry = (item) => item && id(item.id) && typeof item.date === 'string'
    && /^\d{4}-\d{2}-\d{2}$/.test(item.date) && Number.isFinite(Date.parse(item.date))
    && text(item.memo, 500) && (item.type === 'note' || (item.type === 'payment'
      && amount(item.amount) && item.amount > 0 && text(item.payee, 90) && text(item.method, 60)));
  const task = (item) => item && id(item.id) && text(item.name, 160) && typeof item.done === 'boolean';
  const section = (item) => item && id(item.id) && text(item.name, 90)
    && (item.agreed === null || amount(item.agreed)) && Object.hasOwn(icons, item.icon)
    && sectionColors.includes(item.color) && items(item.entries, entry) && items(item.tasks, task);
  return document && id(document.activeProject) && items(document.projects, (item) => item
    && id(item.id) && text(item.name, 90) && Object.hasOwn(currencies, item.currency) && items(item.sections, section))
    && document.projects.some((item) => item.id === document.activeProject);
}

function legacyLedger() {
  try {
    const snapshot = JSON.parse(localStorage.getItem(storageKey));
    if (validLedger(snapshot) && snapshot.projects.some((item) =>
      item.id !== 'first-project' || item.name !== 'My project' || item.sections.length)) return snapshot;
  } catch {
    // The cloud ledger works when local data is unavailable.
  }
  return null;
}

function useCloudSnapshot(snapshot) {
  if (snapshot && !validLedger(snapshot.document)) throw new Error('The saved ledger could not be read.');
  data = snapshot?.document ?? starterData();
  revision = snapshot?.revision ?? null;
}

async function refreshLedger() {
  if (!data || editor.open || saving) return;
  const before = revision;
  const snapshot = await readLedger(client);
  if (editor.open || saving || revision !== before || (snapshot?.revision ?? null) === before) return;
  useCloudSnapshot(snapshot);
  render();
}

async function save(change) {
  if (saving) throw new Error('A save is already in progress.');
  if (refreshAfterEditor) throw new SaveConflict();
  saving = true;
  try {
    const updated = structuredClone(data);
    change(updated);
    revision = await writeLedger(client, revision, updated);
    data = updated;
  } catch (error) {
    if (error instanceof SaveConflict) refreshAfterEditor = true;
    throw error;
  } finally {
    saving = false;
  }
}

async function importLegacy() {
  if (revision !== null || !unimportedLedger) return;
  if (!window.confirm('Copy this browser’s ledger into your empty cloud ledger?')) return;
  try {
    await save((updated) => Object.assign(updated, unimportedLedger));
    navigate(currentView().project);
    showNotice('Ledger imported.');
  } catch (error) {
    if (error instanceof SaveConflict) await reloadAfterConflict();
    showNotice(error.message);
  }
}

async function reloadAfterConflict() {
  try {
    await refreshLedger();
    refreshAfterEditor = false;
  } catch {
    showNotice('Could not refresh the ledger. Reload the page to try again.');
  }
}

function showNotice(message) {
  clearTimeout(noticeTimer);
  notice.textContent = message;
  notice.hidden = false;
  noticeTimer = setTimeout(() => { notice.hidden = true; }, 4400);
}

function escapeHtml(value = '') {
  return String(value).replace(/[&<>"']/g, (character) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[character]);
}

function newId() {
  return Array.from(crypto.getRandomValues(new Uint32Array(3)), (number) => number.toString(36)).join('-');
}

function today() {
  const date = new Date();
  return [date.getFullYear(), date.getMonth() + 1, date.getDate()].map((part) => String(part).padStart(2, '0')).join('-');
}

function dateLabel(date) {
  return new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(new Date(date + 'T00:00:00Z'));
}

function money(amount, project) {
  return new Intl.NumberFormat(currencies[project.currency][1], {
    style: 'currency',
    currency: project.currency,
    minimumFractionDigits: amount % 100 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(amount / 100);
}

function sectionStats(section) {
  const paid = section.entries.reduce((sum, entry) => sum + (entry.type === 'payment' ? entry.amount : 0), 0);
  const balance = section.agreed === null ? null : section.agreed - paid;
  return { paid, balance };
}

function projectStats(project) {
  return project.sections.reduce((totals, section) => {
    const { paid, balance } = sectionStats(section);
    totals.paid += paid;
    if (balance === null) {
      totals.pending += 1;
      return totals;
    }
    totals.agreed += section.agreed;
    totals.applied += Math.min(paid, section.agreed);
    totals.due += Math.max(balance, 0);
    totals.overpaid += Math.max(-balance, 0);
    return totals;
  }, { paid: 0, agreed: 0, due: 0, applied: 0, pending: 0, overpaid: 0 });
}

function orderedEntries(entries) {
  return [...entries].sort((a, b) => a.date.localeCompare(b.date));
}

function allPayments(project) {
  return orderedEntries(project.sections.flatMap((section) =>
    section.entries.filter((entry) => entry.type === 'payment').map((entry) => ({ ...entry, section }))
  )).reverse();
}

function url(project, view = 'overview') {
  return `#/${project.id}/${view}`;
}

function currentView() {
  const [, projectId, page, sectionId] = location.hash.split('/');
  const project = data.projects.find(({ id }) => id === projectId)
    || data.projects.find(({ id }) => id === data.activeProject) || data.projects[0];
  const section = page === 'section' ? project.sections.find(({ id }) => id === sectionId) : undefined;
  return { project, section, page: section ? 'section' : page === 'transactions' ? page : 'overview' };
}

function navigate(project, view) {
  const destination = url(project, view);
  if (location.hash === destination) render();
  else location.hash = destination;
}

function action(label, name, symbol, style = 'secondary', details = '') {
  return `<button type="button" class="button ${style}" data-action="${name}" ${details}>${symbol ? icon(symbol, 17) : ''}${label}</button>`;
}

function sectionIcon(section) {
  return `<span class="section-icon ${section.color}">${icon(section.icon, 18)}</span>`;
}

function navLink(project, view, selected, label, symbol, section) {
  return `<a class="nav-link ${selected ? 'selected' : ''}" href="${url(project, view)}"${selected ? ' aria-current="page"' : ''}>${section ? sectionIcon(section) : icon(symbol, 18)}<span>${escapeHtml(label)}</span></a>`;
}

function sidebar(project, page, section) {
  return `<aside class="sidebar${menuOpen ? ' open' : ''}" aria-label="Project navigation">
    <a class="brand" href="${url(project)}"><span class="brand-mark">${icon('logo', 20)}</span><span>Project Ledger</span></a>
    <div class="project-nav">
      <div class="nav-heading">Project <button type="button" class="nav-icon" data-action="project" aria-label="New project" title="New project">${icon('plus', 16)}</button></div>
      <div class="project-picker">
        <span class="project-icon">${icon('folder', 17)}</span>
        <select aria-label="Switch project" id="project-picker">
          ${data.projects.map((item) => `<option value="${item.id}"${item.id === project.id ? ' selected' : ''}>${escapeHtml(item.name)}</option>`).join('')}
        </select>
        ${icon('down', 15)}
      </div>
      <nav class="primary-nav" aria-label="Project views">
        ${navLink(project, 'overview', page === 'overview', 'Overview', 'grid')}
        ${navLink(project, 'transactions', page === 'transactions', 'Transactions', 'transactions')}
      </nav>
      <nav class="sections-nav" aria-label="Sections">
        <div class="nav-heading">Sections <button type="button" class="nav-icon" data-action="section" aria-label="New section" title="New section">${icon('plus', 16)}</button></div>
        ${project.sections.map((item) => navLink(project, 'section/' + item.id, section?.id === item.id, item.name, '', item)).join('')}
        ${project.sections.length ? '' : '<span class="nav-empty">No sections yet</span>'}
      </nav>
    </div>
    <div class="sidebar-footer">${icon('device', 17)}<span>Synced with Supabase</span><div class="sign-out"><button type="button" data-action="sign-out">Sign out</button></div></div>
  </aside>`;
}

function header(project, page, section) {
  const label = section ? section.name : page === 'transactions' ? 'Transactions' : 'Overview';
  const details = section ? `data-section="${section.id}"` : '';
  return `<header class="topbar">
    <div class="breadcrumbs">
      <button type="button" class="icon-button mobile-menu" data-action="menu" aria-label="${menuOpen ? 'Close' : 'Open'} navigation" aria-expanded="${menuOpen}">${icon(menuOpen ? 'close' : 'menu')}</button>
      ${icon('folder', 17)}
      <a href="${url(project)}">${escapeHtml(project.name)}</a>
      ${icon('chevron', 14)}
      <span aria-current="page">${escapeHtml(label)}</span>
    </div>
    ${action('Add payment', 'payment', 'plus', 'primary', details)}
  </header>`;
}

function heading(title, description, buttons = '') {
  return `<div class="page-heading"><div><h1>${escapeHtml(title)}</h1><p>${escapeHtml(description)}</p></div>${buttons ? `<div class="heading-actions">${buttons}</div>` : ''}</div>`;
}

function metric(label, value, description, symbol, color) {
  return `<article class="metric panel">
    <div class="metric-head"><span class="metric-icon ${color}">${icon(symbol, 20)}</span><span>${label}</span></div>
    <div class="metric-value">${value}</div>
    <div class="metric-description">${description}</div>
  </article>`;
}

function balanceLabel(balance, project) {
  if (balance === null) return 'Pending agreement';
  if (balance < 0) return money(-balance, project) + ' overpaid';
  if (balance === 0) return 'Settled';
  return money(balance, project);
}

function empty(message, button = '') {
  return `<div class="empty"><p>${escapeHtml(message)}</p>${button}</div>`;
}

function breakdown(project, stats) {
  const percent = stats.agreed ? Math.round(stats.applied / stats.agreed * 100) : null;
  return `<article class="panel breakdown">
    <div class="panel-heading"><div><h2>Payment progress</h2><p>Against agreed amounts</p></div></div>
    <div class="donut ${percent === null ? 'undetermined' : ''}" style="--percent: ${percent ?? 0}%" role="img" aria-label="${percent === null ? 'No agreed amount' : percent + '% of agreed amounts covered'}">
      <div class="donut-center"><strong>${percent === null ? '—' : percent + '%'}</strong><span>paid</span></div>
    </div>
    <div class="breakdown-legend"><div><span class="legend-dot covered"></span>Covered by payments <strong>${money(stats.applied, project)}</strong></div>
    <div><span class="legend-dot outstanding"></span>Still due <strong>${money(stats.due, project)}</strong></div>
    ${stats.overpaid ? `<div><span class="legend-dot extra"></span>Overpaid <strong>${money(stats.overpaid, project)}</strong></div>` : ''}</div>
  </article>`;
}

function sectionsPanel(project) {
  return `<article class="panel sections-panel">
    <div class="panel-heading"><div><h2>Sections</h2><p>Agreements and balances by section</p></div>${action('Add section', 'section', 'plus', 'secondary small')}</div>
    ${project.sections.length ? `<div class="table-wrap"><table class="sections-table">
      <thead><tr><th scope="col">Section</th><th scope="col">Agreed</th><th scope="col">Paid</th><th scope="col">Still due</th><th scope="col"><span class="sr-only">Open section</span></th></tr></thead>
      <tbody>${project.sections.map((section) => {
        const { paid, balance } = sectionStats(section);
        return `<tr>
          <th scope="row"><a class="section-name" href="${url(project, 'section/' + section.id)}">${sectionIcon(section)}<span>${escapeHtml(section.name)}</span></a></th>
          <td>${section.agreed === null ? '—' : money(section.agreed, project)}</td>
          <td>${money(paid, project)}</td>
          <td class="${balance === null ? 'muted' : balance === 0 ? 'settled' : 'balance'}">${balanceLabel(balance, project)}</td>
          <td><a class="row-link" href="${url(project, 'section/' + section.id)}" aria-label="Open ${escapeHtml(section.name)}">${icon('chevron', 16)}</a></td>
        </tr>`;
      }).join('')}</tbody>
    </table></div>` : empty('Add a section to record an agreement, payments, and work.')}
  </article>`;
}

function transactionTable(project, payments) {
  if (!payments.length) return empty('No payments match this view.');
  return `<div class="table-wrap"><table class="transaction-table"><thead><tr>
    <th scope="col">Date</th><th scope="col">Payee / note</th><th scope="col">Section</th><th scope="col">Method</th><th scope="col">Amount</th><th scope="col"><span class="sr-only">Edit payment</span></th>
  </tr></thead><tbody>${payments.map((entry) => `<tr>
    <td class="date-cell">${dateLabel(entry.date)}</td>
    <td><span class="cell-title">${escapeHtml(entry.payee || (entry.memo ? '' : 'Payment'))}</span>${entry.memo ? `<span class="${entry.payee ? 'cell-note' : 'cell-title'}">${escapeHtml(entry.memo)}</span>` : ''}
      <span class="mobile-detail"><a href="${url(project, 'section/' + entry.section.id)}">${escapeHtml(entry.section.name)}</a>${entry.method ? `<span>${escapeHtml(entry.method)}</span>` : ''}</span>
    </td>
    <td><a class="section-tag ${entry.section.color}" href="${url(project, 'section/' + entry.section.id)}">${escapeHtml(entry.section.name)}</a></td>
    <td>${entry.method ? escapeHtml(entry.method) : '—'}</td>
    <td class="amount">${money(entry.amount, project)}</td>
    <td><button type="button" class="icon-button row-edit" data-action="payment" data-section="${entry.section.id}" data-entry="${entry.id}" aria-label="Edit payment for ${escapeHtml(entry.payee || entry.section.name)}">${icon('edit', 16)}</button></td>
  </tr>`).join('')}</tbody></table></div>`;
}

function overview(project) {
  const stats = projectStats(project);
  const payments = allPayments(project);
  const knownCount = project.sections.length - stats.pending;
  const countLabel = `${payments.length} ${payments.length === 1 ? 'payment' : 'payments'} recorded`;
  const agreementLabel = knownCount ? `Across ${knownCount} ${knownCount === 1 ? 'section' : 'sections'} with an agreed amount` : 'No agreed amounts yet';
  const dueLabel = stats.pending ? `${stats.pending} ${stats.pending === 1 ? 'section awaiting' : 'sections awaiting'} an agreement` : 'Across all agreed amounts';
  return `${heading(project.name, 'Track project spending and outstanding balances.', action('Edit project', 'edit-project', 'edit', 'secondary'))}
    <div class="metrics">
      ${metric('Total agreed', money(stats.agreed, project), agreementLabel, 'clipboard', 'purple')}
      ${metric('Total paid', money(stats.paid, project), countLabel, 'wallet', 'green')}
      ${metric('Still due', money(stats.due, project), dueLabel, 'clock', 'amber')}
    </div>
    <div class="overview-grid">${sectionsPanel(project)}${breakdown(project, stats)}</div>
    <article class="panel recent-panel">
      <div class="panel-heading"><div><h2>Recent transactions</h2><p>Latest payments across this project</p></div><a class="text-link" href="${url(project, 'transactions')}">View all transactions ${icon('arrow', 16)}</a></div>
      ${payments.length ? transactionTable(project, payments.slice(0, 4)) : empty('Your payments will appear here.')}
    </article>`;
}

function filteredPayments(project, payments) {
  const query = filters.query.trim().toLowerCase();
  const matches = payments.filter((entry) =>
    (!filters.section || entry.section.id === filters.section)
    && (!filters.method || (filters.method === 'none' ? !entry.method : entry.method === filters.method.slice(7)))
    && [entry.payee, entry.memo, entry.method, entry.section.name, entry.date, dateLabel(entry.date)].some((value) => value.toLowerCase().includes(query))
  );
  const total = matches.reduce((sum, entry) => sum + entry.amount, 0);
  return `<div class="result-summary">${matches.length} ${matches.length === 1 ? 'payment' : 'payments'} <span>·</span> <strong>${money(total, project)}</strong></div>${payments.length ? transactionTable(project, matches) : empty('No payments recorded yet.')}`;
}

function transactions(project) {
  const payments = allPayments(project);
  const methods = [...new Set(payments.map(({ method }) => method).filter(Boolean))].sort();
  const selected = (value, filter) => value === filters[filter] ? ' selected' : '';
  return `${heading('Transactions', 'Find payments by section, payment method, payee, or date.')}
    <article class="panel">
      <div class="filters">
        <label class="search-field">${icon('search', 18)}<input type="search" placeholder="Search payments…" aria-label="Search payments" data-filter="query" value="${escapeHtml(filters.query)}"></label>
        <select aria-label="Filter by section" data-filter="section"><option value="">All sections</option>${project.sections.map((section) => `<option value="${section.id}"${selected(section.id, 'section')}>${escapeHtml(section.name)}</option>`).join('')}</select>
        <select aria-label="Filter by payment method" data-filter="method"><option value="">All methods</option>${methods.map((method) => `<option value="method:${escapeHtml(method)}"${selected('method:' + method, 'method')}>${escapeHtml(method)}</option>`).join('')}<option value="none"${selected('none', 'method')}>Unspecified</option></select>
      </div>
      <div id="transaction-results">${filteredPayments(project, payments)}</div>
    </article>`;
}

function sectionHistory(project, section) {
  let paid = 0;
  const rows = orderedEntries(section.entries).map((entry) => {
    const isPayment = entry.type === 'payment';
    if (isPayment) paid += entry.amount;
    const balance = section.agreed === null ? null : section.agreed - paid;
    const title = isPayment ? entry.payee || 'Payment' : entry.memo;
    const details = isPayment ? [entry.method, entry.memo].filter(Boolean).join(' · ') : 'Work note';
    return `<tr>
      <td class="date-cell">${dateLabel(entry.date)}</td>
      <td><span class="cell-title">${escapeHtml(title)}</span>${details ? `<span class="cell-note">${escapeHtml(details)}</span>` : ''}</td>
      <td class="amount">${isPayment ? money(entry.amount, project) : '—'}
        <span class="mobile-detail"><span>${money(paid, project)} paid to date</span><span>${balance > 0 ? balanceLabel(balance, project) + ' due' : balanceLabel(balance, project)}</span></span>
      </td>
      <td>${money(paid, project)}</td>
      <td class="balance">${balanceLabel(balance, project)}</td>
      <td><button type="button" class="icon-button row-edit" data-action="${entry.type}" data-section="${section.id}" data-entry="${entry.id}" aria-label="Edit ${isPayment ? 'payment' : 'work note'}">${icon('edit', 16)}</button></td>
    </tr>`;
  }).join('');
  return `<article class="panel">
    <div class="panel-heading"><div><h2>Section history</h2><p>Payments and work notes in date order</p></div>${action('Add note', 'note', 'note', 'secondary small', `data-section="${section.id}"`)}</div>
    ${rows ? `<div class="table-wrap"><table class="history-table"><thead><tr><th scope="col">Date</th><th scope="col">Entry</th><th scope="col">Payment</th><th scope="col">Paid to date</th><th scope="col">Still due</th><th scope="col"><span class="sr-only">Edit entry</span></th></tr></thead><tbody>${rows}</tbody></table></div>` : empty('Payments and work notes will appear here.')}
  </article>`;
}

function taskPanel(section) {
  const open = section.tasks.filter((task) => !task.done).length;
  const details = `data-section="${section.id}"`;
  return `<article class="panel task-panel">
    <div class="panel-heading"><div><h2>Work checklist</h2>${section.tasks.length ? `<p>${open} of ${section.tasks.length} remaining</p>` : ''}</div>${action('Add task', 'task', 'plus', 'secondary small', details)}</div>
    ${section.tasks.length ? `<ul class="task-list">${section.tasks.map((task) => `<li>
      <label class="${task.done ? 'completed' : ''}"><input type="checkbox" data-task="${task.id}"${task.done ? ' checked' : ''}><span>${escapeHtml(task.name)}</span></label>
      <button type="button" class="icon-button row-edit" data-action="task" ${details} data-entry="${task.id}" aria-label="Edit task ${escapeHtml(task.name)}">${icon('edit', 16)}</button>
    </li>`).join('')}</ul>` : empty('Add tasks to track what needs doing.')}
  </article>`;
}

function sectionView(project, section) {
  const { paid, balance } = sectionStats(section);
  const details = `data-section="${section.id}"`;
  const paidCount = section.entries.filter((entry) => entry.type === 'payment').length;
  const balanceAmount = balance === null ? '—' : money(Math.abs(balance), project);
  const balanceDetail = balance === null ? 'Set an agreed amount to calculate this balance' : balance < 0 ? 'Payments exceed the agreed amount' : balance ? 'Remaining against the agreed amount' : 'Agreed amount covered';
  return `${heading(section.name, 'Review agreements, payments, and work for this section.', action('Edit section', 'edit-section', 'edit', 'secondary', details))}
    <div class="metrics">
      ${metric('Agreed amount', section.agreed === null ? '—' : money(section.agreed, project), section.agreed === null ? 'Agreement pending' : 'Section commitment', 'clipboard', 'purple')}
      ${metric('Paid so far', money(paid, project), `${paidCount} ${paidCount === 1 ? 'payment' : 'payments'} recorded`, 'wallet', 'green')}
      ${metric(balance < 0 ? 'Overpaid' : 'Still due', balanceAmount, balanceDetail, 'clock', 'amber')}
    </div>
    <div class="section-grid">${sectionHistory(project, section)}${taskPanel(section)}</div>`;
}

function render() {
  const { project, section, page } = currentView();
  document.title = `${section?.name || (page === 'overview' ? project.name : 'Transactions')} | Project Ledger`;
  const importOption = revision === null && unimportedLedger ? `<div class="import-ledger panel">
    <p>This browser has a ledger you can copy to your cloud account.</p>
    ${action('Import from this browser', 'import', '', 'secondary')}
  </div>` : '';
  const content = page === 'section' ? sectionView(project, section) : page === 'transactions' ? transactions(project) : overview(project);
  root.innerHTML = `${sidebar(project, page, section)}${menuOpen ? '<button class="sidebar-scrim" type="button" data-action="menu" aria-label="Close navigation"></button>' : ''}
    <div class="workspace">${header(project, page, section)}<main id="main" tabindex="-1">${importOption}${content}</main></div>`;
}

function field(label, control, full = false) {
  return `<label class="form-field${full ? ' full' : ''}"><span>${label}</span>${control}</label>`;
}

function input(name, value, extra = '') {
  return `<input name="${name}" value="${escapeHtml(value ?? '')}" ${extra}>`;
}

function amountInput(value, required = false) {
  return input('amount', value === null || value === undefined ? '' : value / 100, `type="number" min="${required ? '0.01' : '0'}" max="9999999999.99" step="0.01" inputmode="decimal" placeholder="0.00" ${required ? 'required' : ''}`);
}

function cleaned(form, name) {
  return (form.get(name) || '').trim();
}

function requiredText(form, name, label) {
  const value = cleaned(form, name);
  if (!value) throw new Error(`Enter ${label}.`);
  return value;
}

function entryDate(form) {
  const date = cleaned(form, 'date');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error('Enter a date with a four-digit year.');
  return date;
}

function showEditor(title, fields, submitLabel, commit, remove) {
  editor.innerHTML = `<form>
    <div class="dialog-heading"><h2 id="editor-title">${title}</h2><button class="icon-button" type="button" data-close aria-label="Close dialog">${icon('close')}</button></div>
    <div class="form-fields">${fields}</div>
    <p class="form-error" role="alert" hidden></p>
    <div class="dialog-actions">${remove ? '<button class="button danger" type="button" data-remove>Delete</button>' : ''}<div>
      <button class="button secondary" type="button" data-close>Cancel</button>
      <button class="button primary" type="submit">${submitLabel}</button>
    </div></div>
  </form>`;
  const form = editor.querySelector('form');
  const error = editor.querySelector('.form-error');
  const run = async (operation) => {
    const controls = [...form.querySelectorAll('button')];
    if (saving) return;
    controls.forEach((button) => { button.disabled = true; });
    error.hidden = true;
    try {
      const message = await operation();
      editor.close();
      render();
      showNotice(message);
    } catch (failure) {
      error.textContent = failure instanceof SaveConflict
        ? 'Another device changed the ledger. Close this editor and reopen it to work from the latest version.'
        : failure.message;
      error.hidden = false;
    } finally {
      controls.forEach((button) => { button.disabled = false; });
    }
  };
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    run(() => commit(new FormData(form)));
  });
  editor.querySelectorAll('[data-close]').forEach((button) => button.addEventListener('click', () => editor.close()));
  editor.querySelector('[data-remove]')?.addEventListener('click', () => {
    if (window.confirm('Delete this entry?')) run(remove);
  });
  editor.showModal();
  (editor.querySelector('input, select, textarea') || editor.querySelector('[data-close]')).focus();
}

function updateProject(project, change) {
  return save((updated) => change(updated.projects.find(({ id }) => id === project.id)));
}

function updateSection(project, section, change) {
  return updateProject(project, (updated) => change(updated.sections.find(({ id }) => id === section.id)));
}

function projectEditor(project) {
  const editing = Boolean(project);
  const choices = Object.entries(currencies).map(([code, [name]]) =>
    `<option value="${code}">${code} · ${name}</option>`
  ).join('');
  showEditor(editing ? 'Edit project' : 'New project',
    field('Project name', input('name', project?.name, 'required maxlength="90" placeholder="Home Renovation"'), true)
    + (editing ? '' : field('Currency', `<select name="currency">${choices}</select>`, true)),
    editing ? 'Save changes' : 'Create project', async (form) => {
      const name = requiredText(form, 'name', 'a project name');
      if (editing) {
        await updateProject(project, (updated) => { updated.name = name; });
        return 'Project updated.';
      }
      const created = { id: newId(), name, currency: form.get('currency'), sections: [] };
      await save((updated) => {
        updated.projects.push(created);
        updated.activeProject = created.id;
      });
      navigate(created);
      return 'Project created.';
    });
}

function sectionEditor(project, section) {
  const editing = Boolean(section);
  showEditor(editing ? 'Edit section' : 'New section',
    field('Section name', input('name', section?.name, 'required maxlength="90" placeholder="Bathroom"'), true)
    + field(`Agreed amount (${project.currency}) <small>Optional</small>`, amountInput(section?.agreed), true),
    editing ? 'Save changes' : 'Create section', async (form) => {
      const name = requiredText(form, 'name', 'a section name');
      const amount = cleaned(form, 'amount');
      const agreed = amount ? Math.round(Number(amount) * 100) : null;
      if (editing) {
        await updateSection(project, section, (updated) => Object.assign(updated, { name, agreed }));
        return 'Section updated.';
      }
      const created = {
        id: newId(), name, agreed, icon: 'folder', color: sectionColors[project.sections.length % sectionColors.length],
        entries: [], tasks: [],
      };
      await updateProject(project, (updated) => { updated.sections.push(created); });
      navigate(project, 'section/' + created.id);
      return 'Section created.';
    });
}

function paymentEditor(project, section, entry) {
  if (!project.sections.length) {
    sectionEditor(project);
    showNotice('Create a section before adding a payment.');
    return;
  }
  const options = project.sections.map((item) => `<option value="${item.id}"${item.id === section?.id ? ' selected' : ''}>${escapeHtml(item.name)}</option>`).join('');
  const methods = [...new Set([...starterMethods, ...allPayments(project).map((item) => item.method).filter(Boolean)])].sort();
  showEditor(entry ? 'Edit payment' : 'Add payment',
    field('Section', `<select name="section" required><option value=""${section ? '' : ' selected'} disabled>Choose a section</option>${options}</select>`, true)
    + field(`Amount (${project.currency})`, amountInput(entry?.amount, true))
    + field('Date', input('date', entry?.date || today(), 'type="date" required'))
    + field('Payee <small>Optional</small>', input('payee', entry?.payee, 'maxlength="90" placeholder="Name"'))
    + field('Payment method <small>Optional</small>', input('method', entry?.method, 'list="payment-methods" maxlength="60" placeholder="Cash, UPI, bank transfer…"'))
    + `<datalist id="payment-methods">${methods.map((method) => `<option value="${escapeHtml(method)}"></option>`).join('')}</datalist>`
    + field('Note <small>Optional</small>', `<textarea name="memo" maxlength="500" rows="3" placeholder="What was this payment for?">${escapeHtml(entry?.memo)}</textarea>`, true),
    entry ? 'Save changes' : 'Save payment', async (form) => {
      const targetId = form.get('section');
      const payment = {
        id: entry?.id || newId(), type: 'payment', date: entryDate(form), amount: Math.round(Number(form.get('amount')) * 100),
        payee: cleaned(form, 'payee'), method: cleaned(form, 'method'), memo: cleaned(form, 'memo'),
      };
      await updateProject(project, (updated) => {
        const target = updated.sections.find(({ id }) => id === targetId);
        if (!target) throw new Error('Choose a section.');
        if (entry && target.id === section.id) {
          const index = target.entries.findIndex(({ id }) => id === entry.id);
          if (index < 0) throw new Error('This payment is no longer in the section.');
          target.entries[index] = payment;
        } else {
          if (entry) {
            const original = updated.sections.find(({ id }) => id === section.id);
            original.entries = original.entries.filter(({ id }) => id !== entry.id);
          }
          target.entries.push(payment);
        }
      });
      return entry ? 'Payment updated.' : 'Payment recorded.';
    }, entry && (async () => {
      await updateSection(project, section, (updated) => { updated.entries = updated.entries.filter(({ id }) => id !== entry.id); });
      return 'Payment deleted.';
    }));
}

function noteEditor(project, section, entry) {
  showEditor(entry ? 'Edit work note' : 'Add work note',
    field('Date', input('date', entry?.date || today(), 'type="date" required'), true)
    + field('Note', `<textarea name="memo" required maxlength="500" rows="4" placeholder="What happened?">${escapeHtml(entry?.memo)}</textarea>`, true),
    entry ? 'Save changes' : 'Save note', async (form) => {
      const note = { id: entry?.id || newId(), type: 'note', date: entryDate(form), memo: requiredText(form, 'memo', 'a note') };
      await updateSection(project, section, (updated) => {
        if (entry) updated.entries = updated.entries.map((item) => item.id === entry.id ? note : item);
        else updated.entries.push(note);
      });
      return entry ? 'Note updated.' : 'Note added.';
    }, entry && (async () => {
      await updateSection(project, section, (updated) => { updated.entries = updated.entries.filter(({ id }) => id !== entry.id); });
      return 'Note deleted.';
    }));
}

function taskEditor(project, section, task) {
  showEditor(task ? 'Edit task' : 'Add task',
    field('Task', input('name', task?.name, 'required maxlength="160" placeholder="What needs doing?"'), true),
    task ? 'Save changes' : 'Add task', async (form) => {
      const name = requiredText(form, 'name', 'a task');
      await updateSection(project, section, (updated) => {
        if (task) updated.tasks.find(({ id }) => id === task.id).name = name;
        else updated.tasks.push({ id: newId(), name, done: false });
      });
      return task ? 'Task updated.' : 'Task added.';
    }, task && (async () => {
      await updateSection(project, section, (updated) => { updated.tasks = updated.tasks.filter(({ id }) => id !== task.id); });
      return 'Task deleted.';
    }));
}

async function signOut(button) {
  button.disabled = true;
  const { error } = await client.auth.signOut({ scope: 'local' });
  if (!error) location.replace('/login');
  else {
    button.disabled = false;
    showNotice('Could not sign out. Try again.');
  }
}

root.addEventListener('click', (event) => {
  const button = event.target.closest('[data-action]');
  if (!button) {
    if (menuOpen && event.target.closest('a')?.hash === location.hash) {
      menuOpen = false;
      render();
      root.querySelector('#main').focus();
    }
    return;
  }
  if (!data || saving) return;
  const { project } = currentView();
  const section = project.sections.find(({ id }) => id === button.dataset.section);
  const entry = section?.entries.find(({ id }) => id === button.dataset.entry);
  switch (button.dataset.action) {
    case 'menu':
      menuOpen = !menuOpen;
      render();
      root.querySelector(menuOpen ? '.sidebar [aria-current="page"]' : '.mobile-menu').focus();
      break;
    case 'sign-out': signOut(button); break;
    case 'import': importLegacy(); break;
    case 'project': projectEditor(); break;
    case 'edit-project': projectEditor(project); break;
    case 'section': sectionEditor(project); break;
    case 'edit-section': sectionEditor(project, section); break;
    case 'payment': paymentEditor(project, section, entry); break;
    case 'note': noteEditor(project, section, entry); break;
    case 'task': taskEditor(project, section, section.tasks.find(({ id }) => id === button.dataset.entry)); break;
  }
});

window.addEventListener('keydown', (event) => {
  if (event.key !== 'Escape' || editor.open || !menuOpen) return;
  menuOpen = false;
  render();
  root.querySelector('.mobile-menu').focus();
});

function updateFilters(element) {
  const { project } = currentView();
  filters[element.dataset.filter] = element.value;
  root.querySelector('#transaction-results').innerHTML = filteredPayments(project, allPayments(project));
}

root.addEventListener('input', (event) => {
  if (event.target.dataset.filter === 'query') updateFilters(event.target);
});

root.addEventListener('change', async (event) => {
  const element = event.target;
  if (element.id === 'project-picker') {
    try {
      const project = data.projects.find(({ id }) => id === element.value);
      data.activeProject = project.id;
      navigate(project);
    } catch (failure) {
      showNotice(failure.message);
      render();
    }
  }
  if (element.dataset.filter && element.dataset.filter !== 'query') updateFilters(element);
  if (element.dataset.task) {
    const { project, section } = currentView();
    try {
      await updateSection(project, section, (updated) => {
        updated.tasks.find(({ id }) => id === element.dataset.task).done = element.checked;
      });
      render();
      root.querySelector(`[data-task="${element.dataset.task}"]`).focus();
    } catch (failure) {
      element.checked = !element.checked;
      if (failure instanceof SaveConflict) await reloadAfterConflict();
      showNotice(failure.message);
    }
  }
});

window.addEventListener('hashchange', () => {
  if (!data) return;
  filters = { query: '', section: '', method: '' };
  menuOpen = false;
  render();
  const main = root.querySelector('#main');
  main.focus({ preventScroll: true });
  window.scrollTo(0, 0);
});

window.addEventListener('focus', () => {
  refreshLedger().catch((error) => showNotice(error.message));
});
editor.addEventListener('cancel', (event) => {
  if (saving) event.preventDefault();
});
editor.addEventListener('close', () => {
  if (refreshAfterEditor) reloadAfterConflict();
});

async function start() {
  client = await getClient();
  const { data: { session } } = await client.auth.getSession();
  if (!session || !await hasAccess(client)) {
    location.replace('/login');
    return;
  }
  client.auth.onAuthStateChange((event) => {
    if (event === 'SIGNED_OUT') location.replace('/login');
  });
  useCloudSnapshot(await readLedger(client));
  unimportedLedger = revision === null ? legacyLedger() : null;
  if (!location.hash) history.replaceState(null, '', url(currentView().project));
  render();
}

start().catch((error) => {
  root.innerHTML = '<div class="connection-status"><p role="alert"></p><a class="text-link" href="/login">Return to sign-in</a></div>';
  root.querySelector('p').textContent = error.message;
});
