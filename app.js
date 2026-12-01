'use strict';
/* ================= Helpers ================= */
const { dkey, parse, addDays, daysUntil, addMonths, REPEAT, CATS, inr, inrShort, emiFor, loanMode, annualRate, loanStatus, loanDueTitle, dueItems, whenText } = Core;
const $ = (s, el = document) => el.querySelector(s);
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const buzz = () => { if (navigator.vibrate) navigator.vibrate(12); };
const fmtDate = (k, opts = { day: 'numeric', month: 'short' }) => parse(k).toLocaleDateString(undefined, opts);
const fmtFull = k => fmtDate(k, { day: 'numeric', month: 'short', year: 'numeric' });
const lastDays = n => [...Array(n)].map((_, i) => addDays(new Date(), i - (n - 1)));
const num = v => { const n = parseFloat(String(v ?? '').replace(/,/g, '')); return isFinite(n) ? n : 0; };
const find = (arr, id) => arr.find(x => x.id === id);
const seg = (items, cur, act) => `<div class="seg">${items.map(([k, l]) => `<button class="${cur === k ? 'on' : ''}" data-act="${act}" data-v="${k}">${l}</button>`).join('')}</div>`;

function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toast._t);
  toast._t = setTimeout(() => t.classList.remove('show'), 2400);
}

/* ================= State ================= */
const DEFAULTS = {
  todos: [],      // {id, text, due, priority, done, created, doneAt}
  habits: [],     // {id, name, icon, created, done: {'YYYY-MM-DD': true}}
  goals: [],      // {id, title, deadline, progress, milestones:[{id,text,done}], created}
  water: {},      // {'YYYY-MM-DD': ml}
  savings: [],    // {id, name, icon, target, entries:[{id,date,amount(+/-),note}]}
  loans: [],      // {id, name, dir:'borrowed'|'lent', lender, principal, rate, tenure, emi, emiManual, firstDue, paidBefore, before, closed, payments:[{id,date,amount,kind:'emi'|'part',note}]}
  reminders: [],  // {id, cat, title, due, repeat, before, amount, notes, done, history:[{date,due,amount}]}
  txns: [],       // {id, type:'income'|'expense', amount, cat, date, mode, note, link}
  settings: { waterTarget: 3000, cup: 250, name: '', alerts: false, lastNotified: '', budget: 0 }
};
const clone = o => JSON.parse(JSON.stringify(o));
const S = clone(DEFAULTS);
const PRI = {
  high: { label: 'High', cls: 'p-high', w: 0 },
  med: { label: 'Medium', cls: 'p-med', w: 1 },
  low: { label: 'Low', cls: 'p-low', w: 2 }
};
const TITLES = { home: 'Today', todo: 'Tasks', habits: 'Habits', water: 'Water', money: 'Money', plan: 'Plan' };
const ICONS = ['✅', '💧', '🏃', '📖', '🧘', '💪', '🥗', '😴', '🙏', '✍️', '🚭', '🎸', '🧹', '💰', '🌅', '📵'];
const FUND_ICONS = ['💰', '🏠', '🚗', '🛵', '🎓', '💍', '✈️', '🏥', '📱', '💻', '🎁', '🏦', '🪙', '👶', '🛡️', '🎯'];

let tab = 'home', todoFilter = 'today', moneySub = 'cash', planSub = 'reminders', txnFilter = 'all', cashMonth = dkey().slice(0, 7);

const EXP_CATS = {
  food: ['🛒', 'Food & groceries'], dining: ['🍽️', 'Eating out / Tea'], fuel: ['⛽', 'Fuel & transport'],
  vehicle: ['🔧', 'Vehicle (service, PUC, tax)'], bills: ['💡', 'Bills (EB, water, gas)'], mobile: ['📱', 'Mobile, internet & OTT'],
  rent: ['🏠', 'Rent & property'], loan: ['🏦', 'EMI / Loan repayment'], interest: ['💸', 'Interest paid'],
  insurance: ['🛡️', 'Insurance'], health: ['🏥', 'Health & medicine'], education: ['🎓', 'Education & fees'],
  shopping: ['🛍️', 'Shopping & clothes'], family: ['👨‍👩‍👧', 'Family & household'], gifts: ['🎁', 'Gifts & functions'],
  travel: ['🚌', 'Travel'], fun: ['🎬', 'Entertainment'], business: ['💼', 'Business expense'],
  savings: ['🐷', 'Savings / Chit / Investment'], lent: ['🤝', 'Money lent'], other: ['📦', 'Other']
};
const INC_CATS = {
  salary: ['💼', 'Salary'], business: ['🏪', 'Business income'], agency: ['💻', 'Agency / Freelance'],
  fees_in: ['🎓', 'Course / Training fees'], interest_in: ['🏦', 'Interest received'], loan_back: ['🤝', 'Loan repaid to me'],
  rent_in: ['🏠', 'Rent received'], gift_in: ['🎁', 'Gift received'], refund: ['↩️', 'Refund / Cashback'], other_in: ['💰', 'Other income']
};
const PAY_MODES = { upi: 'UPI', cash: 'Cash', card: 'Card', bank: 'Bank transfer' };
const catOf = t => (t.type === 'income' ? INC_CATS : EXP_CATS)[t.cat] || (t.type === 'income' ? INC_CATS.other_in : EXP_CATS.other);
const monthTotals = ym => {
  let inc = 0, exp = 0;
  S.txns.forEach(t => { if (t.date && t.date.startsWith(ym)) { if (t.type === 'income') inc += num(t.amount); else exp += num(t.amount); } });
  return { inc, exp, net: inc - exp };
};
const monthLabel = ym => parse(ym + '-01').toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
const shiftMonth = (ym, n) => addMonths(ym + '-01', n, 1).slice(0, 7);
function addTxn(t) { const id = uid(); S.txns.push({ id, mode: 'upi', note: '', ...t }); save('txns'); return id; }
function removeTxn(id) { if (!id) return; const n = S.txns.length; S.txns = S.txns.filter(t => t.id !== id); if (S.txns.length !== n) save('txns'); }
let currentDay = dkey(), deferredInstall = null;

async function load() {
  const all = await DB.all();
  for (const k of Object.keys(DEFAULTS)) if (all[k] !== undefined) S[k] = all[k];
  S.settings = { ...DEFAULTS.settings, ...S.settings };
}
function save(key) { return DB.set(key, S[key]).catch(e => toast('Save failed: ' + e.message)); }

/* ================= Derived data ================= */
const waterOn = k => S.water[k] || 0;
function habitStreak(h) {
  let n = 0, d = new Date();
  if (!h.done[dkey(d)]) d = addDays(d, -1);
  while (h.done[dkey(d)]) { n++; d = addDays(d, -1); }
  return n;
}
function waterStreak() {
  const t = S.settings.waterTarget;
  let n = 0, d = new Date();
  if (waterOn(dkey(d)) < t) d = addDays(d, -1);
  while (waterOn(dkey(d)) >= t) { n++; d = addDays(d, -1); }
  return n;
}
function goalPct(g) {
  const m = g.milestones || [];
  return m.length ? Math.round(m.filter(x => x.done).length / m.length * 100) : Math.round(g.progress || 0);
}
function todosFor(filter) {
  const t = dkey();
  const list = S.todos.filter(x => {
    if (filter === 'done') return x.done;
    if (x.done) return false;
    if (filter === 'today') return !x.due || x.due <= t;
    if (filter === 'upcoming') return x.due && x.due > t;
    return true;
  });
  return list.sort((a, b) => {
    if (filter === 'done') return (b.doneAt || 0) - (a.doneAt || 0);
    const p = PRI[a.priority].w - PRI[b.priority].w;
    if (p) return p;
    const ad = a.due || '9999', bd = b.due || '9999';
    return ad < bd ? -1 : ad > bd ? 1 : a.created - b.created;
  });
}
function dueInfo(due) {
  if (!due) return null;
  const t = dkey(), tm = dkey(addDays(new Date(), 1));
  if (due < t) return { txt: 'Overdue · ' + fmtDate(due), cls: 'overdue' };
  if (due === t) return { txt: 'Today', cls: 'today' };
  if (due === tm) return { txt: 'Tomorrow', cls: '' };
  return { txt: fmtDate(due), cls: '' };
}
const fundSaved = f => (f.entries || []).reduce((a, e) => a + num(e.amount), 0);
const totalSaved = () => S.savings.reduce((a, f) => a + fundSaved(f), 0);
const owedTotal = dir => S.loans.filter(l => (l.dir || 'borrowed') === dir).reduce((a, l) => a + loanStatus(l).balance, 0);
const remStatus = r => {
  if (r.done) return 'done';
  const d = daysUntil(r.due);
  return d < 0 ? 'overdue' : d <= (r.before ?? 7) ? 'soon' : 'ok';
};

/* ================= UI pieces ================= */
function ring(pct, size, stroke, color, inner) {
  const r = (size - stroke) / 2, c = 2 * Math.PI * r, p = Math.max(0, Math.min(1, pct || 0)), h = size / 2;
  return `<div class="ring" style="width:${size}px;height:${size}px"><svg viewBox="0 0 ${size} ${size}">
    <circle cx="${h}" cy="${h}" r="${r}" stroke="var(--track)" stroke-width="${stroke}" fill="none"/>
    <circle cx="${h}" cy="${h}" r="${r}" stroke="${color}" stroke-width="${stroke}" fill="none" stroke-linecap="round"
      stroke-dasharray="${c}" stroke-dashoffset="${c * (1 - p)}" transform="rotate(-90 ${h} ${h})"/></svg>
    <div class="ring-inner">${inner}</div></div>`;
}
const empty = (icon, text) => `<div class="empty"><div class="empty-icon">${icon}</div><p>${text}</p></div>`;

function todoItem(x) {
  const d = dueInfo(x.due);
  return `<li class="item ${x.done ? 'done' : ''}">
    <button class="check ${x.done ? 'on' : ''}" data-act="todo-toggle" data-id="${x.id}" aria-label="Mark done"></button>
    <div class="item-body" data-act="todo-edit" data-id="${x.id}">
      <div class="item-title">${esc(x.text)}</div>
      <div class="item-meta"><span class="dot ${PRI[x.priority].cls}"></span>${PRI[x.priority].label}${d ? ` · <span class="${d.cls}">${d.txt}</span>` : ''}</div>
    </div></li>`;
}

/* ================= Screens ================= */
function renderHome() {
  const t = dkey(), hr = new Date().getHours();
  const greet = hr < 12 ? 'Good morning' : hr < 17 ? 'Good afternoon' : 'Good evening';
  const pending = todosFor('today');
  const hd = S.habits.filter(h => h.done[t]).length, ht = S.habits.length;
  const w = waterOn(t), wt = S.settings.waterTarget;
  const gAvg = S.goals.length ? Math.round(S.goals.reduce((a, g) => a + goalPct(g), 0) / S.goals.length) : 0;
  const due = dueItems(S);

  return `<p class="greet">${greet}${S.settings.name ? ', ' + esc(S.settings.name) : ''} 👋</p>
  ${due.length ? `<section class="card due-card"><div class="card-head"><div class="card-title">⏰ Due soon</div><span class="muted">${due.length} item${due.length > 1 ? 's' : ''}</span></div>
    <ul class="due-list">${due.map(i => `<li data-act="go-due" data-kind="${i.kind}"><span class="di">${i.icon}</span>
      <div class="grow"><div>${esc(i.title)}</div><div class="muted">${fmtFull(i.date)}${i.amount ? ' · ' + inr(i.amount) : ''}</div></div>
      <span class="pill ${i.days < 0 ? 'overdue' : 'soon'}">${whenText(i.days)}</span></li>`).join('')}</ul></section>` : ''}
  <div class="stats">
    <button class="stat c-todo" data-act="go" data-tab="todo"><span class="stat-num">${pending.length}</span><span class="stat-lbl">tasks for today</span></button>
    <button class="stat c-habit" data-act="go" data-tab="habits"><span class="stat-num">${hd}/${ht}</span><span class="stat-lbl">habits done</span></button>
    <button class="stat c-water" data-act="go" data-tab="water"><span class="stat-num">${(w / 1000).toFixed(1)}L</span><span class="stat-lbl">of ${(wt / 1000).toFixed(1)}L water</span></button>
    <button class="stat c-goal" data-act="go-sub" data-tab="plan" data-sub="goals"><span class="stat-num">${gAvg}%</span><span class="stat-lbl">avg goal progress</span></button>
    <button class="stat c-money" data-act="go-sub" data-tab="money" data-sub="savings"><span class="stat-num">${inrShort(totalSaved())}</span><span class="stat-lbl">total savings</span></button>
    <button class="stat c-loan" data-act="go-sub" data-tab="money" data-sub="loans"><span class="stat-num">${inrShort(owedTotal('borrowed'))}</span><span class="stat-lbl">loan outstanding</span></button>
  </div>
  ${(() => { const m = monthTotals(t.slice(0, 7)); return `<section class="card" data-act="go-sub" data-tab="money" data-sub="cash" style="cursor:pointer">
    <div class="card-head"><div class="card-title">💸 ${monthLabel(t.slice(0, 7))}</div><a>In / Out →</a></div>
    <div class="summary"><div><b style="color:var(--habit)">${inrShort(m.inc)}</b><span>Income</span></div>
    <div><b style="color:var(--danger)">${inrShort(m.exp)}</b><span>Expenses</span></div>
    <div><b style="color:${m.net >= 0 ? 'var(--habit)' : 'var(--danger)'}">${m.net < 0 ? '−' : ''}${inrShort(Math.abs(m.net))}</b><span>Balance</span></div></div></section>`; })()}
  <section class="card water-quick">
    ${ring(w / wt, 84, 9, 'var(--water)', `<b>${Math.round(w / wt * 100)}%</b>`)}
    <div><div class="card-title">Water</div><div class="muted">${w} / ${wt} ml</div>
    <button class="btn btn-water" data-act="water-add" data-ml="${S.settings.cup}">+ ${S.settings.cup} ml</button></div>
  </section>
  <section class="card"><div class="card-head"><div class="card-title">Today's habits</div></div>
    ${ht ? `<div class="chips">${S.habits.map(h => `<button class="habit-chip ${h.done[t] ? 'on' : ''}" data-act="habit-toggle" data-id="${h.id}" data-day="${t}">${esc(h.icon)} ${esc(h.name)}</button>`).join('')}</div>`
        : `<p class="muted">No habits yet. <a data-act="go" data-tab="habits">Add one →</a></p>`}
  </section>
  <section class="card"><div class="card-head"><div class="card-title">Up next</div>${pending.length ? `<a data-act="go" data-tab="todo">All tasks →</a>` : ''}</div>
    ${pending.length ? `<ul class="list">${pending.slice(0, 5).map(todoItem).join('')}</ul>`
        : `<p class="muted">All clear for today 🎉 <a data-act="new-task">Add a task</a></p>`}
  </section>`;
}

function renderTodo() {
  const list = todosFor(todoFilter);
  return `${seg([['today', 'Today'], ['upcoming', 'Upcoming'], ['all', 'All'], ['done', 'Done']], todoFilter, 'todo-filter')}
  ${list.length ? `<ul class="list card">${list.map(todoItem).join('')}</ul>`
      : empty(todoFilter === 'done' ? '📭' : '📝', todoFilter === 'done' ? 'Nothing completed yet.' : 'No tasks here. Tap + to add one.')}
  ${todoFilter === 'done' && list.length ? `<button class="btn btn-ghost full" data-act="todo-clear-done">Clear completed</button>` : ''}`;
}

function renderHabits() {
  if (!S.habits.length) return empty('🌱', 'Build a habit. Tap + to add your first one.');
  const days = lastDays(7), t = dkey();
  return S.habits.map(h => `<section class="card">
    <div class="habit-top">
      <div class="habit-name" data-act="habit-edit" data-id="${h.id}">
        <span class="habit-icon">${esc(h.icon)}</span>
        <div><div class="card-title">${esc(h.name)}</div>
        <div class="muted">🔥 ${habitStreak(h)} day streak · ${Object.keys(h.done).length} total</div></div>
      </div>
      <button class="big-check ${h.done[t] ? 'on' : ''}" data-act="habit-toggle" data-id="${h.id}" data-day="${t}" aria-label="Done today">✓</button>
    </div>
    <div class="week">${days.map(d => { const k = dkey(d); return `<button class="day ${h.done[k] ? 'on' : ''} ${k === t ? 'is-today' : ''}" data-act="habit-toggle" data-id="${h.id}" data-day="${k}"><span>${d.toLocaleDateString(undefined, { weekday: 'narrow' })}</span><b>${d.getDate()}</b></button>`; }).join('')}</div>
  </section>`).join('');
}

function renderWater() {
  const w = waterOn(dkey()), wt = S.settings.waterTarget, cup = S.settings.cup;
  const days = lastDays(7);
  const max = Math.max(wt, ...days.map(d => waterOn(dkey(d))));
  return `<section class="card center">
    ${ring(w / wt, 200, 16, 'var(--water)', `<div class="ring-big">${w}<small>ml</small></div><div class="muted">of ${wt} ml</div>`)}
    <p class="muted">${w >= wt ? '🎉 Target reached! Great job.' : `${wt - w} ml to go · about ${Math.ceil((wt - w) / cup)} glasses`}</p>
    <div class="water-btns">
      <button class="btn btn-water" data-act="water-add" data-ml="${cup}">+${cup}</button>
      <button class="btn btn-water" data-act="water-add" data-ml="500">+500</button>
      <button class="btn" data-act="water-custom">Custom</button>
      <button class="btn btn-ghost" data-act="water-add" data-ml="-${cup}">Undo</button>
    </div>
  </section>
  <section class="card">
    <div class="card-head"><div class="card-title">Last 7 days</div><span class="muted">🔥 ${waterStreak()} day streak</span></div>
    <div class="chart">${days.map(d => { const v = waterOn(dkey(d)); return `<div class="col">
      <div class="col-bar-wrap"><div class="col-bar ${v >= wt ? 'hit' : ''}" style="height:${v / max * 100}%"></div><div class="target-line" style="bottom:${wt / max * 100}%"></div></div>
      <span>${d.toLocaleDateString(undefined, { weekday: 'short' })}</span><small>${(v / 1000).toFixed(1)}L</small></div>`; }).join('')}</div>
  </section>`;
}

/* ---------- Money: Savings ---------- */
function renderSavings() {
  const month = dkey().slice(0, 7);
  const thisMonth = S.savings.reduce((a, f) => a + (f.entries || []).filter(e => e.date && e.date.startsWith(month)).reduce((b, e) => b + num(e.amount), 0), 0);
  const head = `<section class="card center"><div class="muted">Total savings</div><div class="big-amt">${inr(totalSaved())}</div>
    <div class="muted">This month: <b style="color:${thisMonth >= 0 ? 'var(--habit)' : 'var(--danger)'}">${thisMonth >= 0 ? '+' : '−'}${inr(Math.abs(thisMonth))}</b> · ${S.savings.length} fund${S.savings.length === 1 ? '' : 's'}</div></section>`;
  if (!S.savings.length) return head + empty('🐷', 'Create a savings fund — Emergency fund, New bike, Kids education… Tap + to start.');
  return head + S.savings.map(f => {
    const saved = fundSaved(f), target = num(f.target), pct = target ? Math.min(100, Math.round(saved / target * 100)) : 0;
    return `<section class="card">
      <div class="card-head" data-act="fund-edit" data-id="${f.id}" style="cursor:pointer">
        <div class="habit-name"><span class="habit-icon">${esc(f.icon)}</span>
          <div><div class="card-title">${pct >= 100 ? '🏆 ' : ''}${esc(f.name)}</div>
          <div class="muted">${target ? `${inr(saved)} of ${inr(target)}` : `${(f.entries || []).length} entries`}</div></div></div>
        <div class="right"><div class="amt" style="color:var(--money)">${target ? pct + '%' : inr(saved)}</div></div>
      </div>
      ${target ? `<div class="bar money"><span style="width:${pct}%"></span></div>
        <div class="meta-line">${saved >= target ? '🎉 Target reached!' : `${inr(target - saved)} more to go`}</div>` : ''}
      <div class="row"><button class="btn" data-act="fund-entry" data-id="${f.id}" data-sign="-1">− Withdraw</button>
        <button class="btn btn-money" data-act="fund-entry" data-id="${f.id}" data-sign="1">+ Add money</button></div>
    </section>`;
  }).join('');
}

/* ---------- Money: Loans ---------- */
function renderLoans() {
  const borrowed = owedTotal('borrowed'), lent = owedTotal('lent');
  const monthlyEmi = S.loans.filter(l => (l.dir || 'borrowed') === 'borrowed').reduce((a, l) => a + loanStatus(l).monthly, 0);
  const head = `<section class="card"><div class="summary">
      <div><b style="color:var(--rem)">${inrShort(borrowed)}</b><span>I owe</span></div>
      <div><b style="color:var(--money)">${inrShort(monthlyEmi)}</b><span>Monthly dues</span></div>
      <div><b style="color:var(--habit)">${inrShort(lent)}</b><span>To receive</span></div>
    </div></section>`;
  if (!S.loans.length) return head + empty('🏦', 'Track home, vehicle, personal or gold loans — and money you lent to others. Tap + to add.');
  const list = [...S.loans].map(l => ({ l, s: loanStatus(l) })).sort((a, b) => (a.s.closed - b.s.closed) || ((a.s.next || '9999') < (b.s.next || '9999') ? -1 : 1));
  return head + list.map(({ l, s }) => {
    const lent = l.dir === 'lent';
    const d = s.next ? daysUntil(s.next) : null;
    const st = d === null ? '' : d < 0 ? 'overdue' : d <= (l.before ?? 3) ? 'soon' : '';
    return `<section class="card ${s.closed ? 'done-rem' : st ? 'is-' + st : ''}">
      <div class="card-head" data-act="loan-edit" data-id="${l.id}" style="cursor:pointer">
        <div class="grow"><div class="card-title">${lent ? '🤝' : '🏦'} ${esc(l.name)} ${s.closed ? '<span class="tag closed">CLOSED</span>' : lent ? '<span class="tag lent">LENT</span>' : ''}</div>
          <div class="muted">${[l.lender && esc(l.lender), num(l.rate) ? num(l.rate) + (l.rateUnit === 'month' ? '% / month' : '% p.a.') : 'No interest', inr(l.principal) + (lent ? ' given' : ' taken'), { emi: 'EMI', interest: 'Interest only', flexible: 'Flexible' }[s.mode]].filter(Boolean).join(' · ')}</div></div>
        <div class="right"><div class="amt">${inr(s.balance)}</div><div class="muted">${lent ? 'to receive' : 'outstanding'}</div></div>
      </div>
      <div class="bar loan"><span style="width:${s.pct}%"></span></div>
      <div class="meta-line">${lent ? 'Received' : 'Paid'} ${inr(s.paid)}${s.tenure ? ` · ${s.count}/${s.tenure} EMIs` : ''}${s.interest > 1 ? ` · Interest ${s.mode === 'emi' ? 'so far' : (lent ? 'received' : 'paid')} ${inr(s.interest)}` : ''}
        ${s.next ? `<br>Next ${s.mode === 'interest' ? 'interest' : 'EMI'} <b>${inr(s.monthly)}</b> on ${fmtFull(s.next)} · <span class="${st === 'overdue' ? 'overdue' : st === 'soon' ? 'soon-txt' : ''}">${whenText(d)}</span>` : ''}</div>
      ${s.closed ? '' : `<div class="row">
        <button class="btn" data-act="loan-pay" data-id="${l.id}" data-kind="part">${s.mode === 'emi' ? 'Part payment' : s.mode === 'interest' ? (lent ? 'Principal back' : 'Repay principal') : (lent ? '+ Received' : '+ Payment')}</button>
        ${s.mode === 'emi' ? `<button class="btn btn-money" data-act="loan-pay" data-id="${l.id}" data-kind="emi">${lent ? 'Received' : 'Paid'} EMI ✓</button>` : ''}
        ${s.mode === 'interest' ? `<button class="btn btn-money" data-act="loan-pay" data-id="${l.id}" data-kind="interest">${lent ? 'Got' : 'Paid'} interest ✓</button>` : ''}
      </div>`}
    </section>`;
  }).join('');
}

/* ---------- Money: Income & Expenses ---------- */
function renderCash() {
  const m = monthTotals(cashMonth), budget = num(S.settings.budget);
  const isNow = cashMonth === dkey().slice(0, 7);
  const list = S.txns.filter(t => t.date && t.date.startsWith(cashMonth) && (txnFilter === 'all' || t.type === txnFilter))
    .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : (b.created || 0) - (a.created || 0)));
  // expense breakdown
  const byCat = {};
  S.txns.forEach(t => { if (t.type === 'expense' && t.date && t.date.startsWith(cashMonth)) byCat[t.cat] = (byCat[t.cat] || 0) + num(t.amount); });
  const cats = Object.entries(byCat).sort((a, b) => b[1] - a[1]);
  // group by date
  const groups = {};
  list.forEach(t => { (groups[t.date] = groups[t.date] || []).push(t); });

  return `<section class="card">
      <div class="month-nav"><button class="icon-btn" data-act="month-shift" data-n="-1" aria-label="Previous month">‹</button>
        <div class="card-title">${monthLabel(cashMonth)}</div>
        <button class="icon-btn" data-act="month-shift" data-n="1" aria-label="Next month" ${isNow ? 'disabled style="opacity:.3"' : ''}>›</button></div>
      <div class="summary"><div><b style="color:var(--habit)">${inr(m.inc)}</b><span>Income</span></div>
        <div><b style="color:var(--danger)">${inr(m.exp)}</b><span>Expenses</span></div>
        <div><b style="color:${m.net >= 0 ? 'var(--habit)' : 'var(--danger)'}">${m.net < 0 ? '−' : ''}${inr(Math.abs(m.net))}</b><span>Balance</span></div></div>
      ${budget ? `<div class="meta-line">Budget ${inr(budget)} · ${m.exp <= budget ? `<span class="today">${inr(budget - m.exp)} left</span>` : `<span class="overdue">${inr(m.exp - budget)} over budget</span>`}</div>
        <div class="bar ${m.exp > budget ? 'over' : 'money'}" style="margin-top:6px"><span style="width:${Math.min(100, m.exp / budget * 100)}%"></span></div>` : ''}
      <div class="row"><button class="btn btn-exp" data-act="txn-new" data-type="expense">− Expense</button>
        <button class="btn btn-inc" data-act="txn-new" data-type="income">+ Income</button></div>
    </section>
    ${cats.length ? `<section class="card"><div class="card-head"><div class="card-title">Where the money went</div></div>
      ${cats.slice(0, 8).map(([k, v]) => { const c = EXP_CATS[k] || EXP_CATS.other; const pct = m.exp ? Math.round(v / m.exp * 100) : 0; return `<div class="cat-row">
        <span class="cat-ic">${c[0]}</span><div class="grow"><div class="cat-top"><span>${c[1]}</span><b>${inr(v)}</b></div>
        <div class="bar thin"><span style="width:${pct}%"></span></div></div><span class="muted cat-pct">${pct}%</span></div>`; }).join('')}
    </section>` : ''}
    ${seg([['all', 'All'], ['expense', 'Expenses'], ['income', 'Income']], txnFilter, 'txn-filter')}
    ${list.length ? Object.entries(groups).map(([d, ts]) => {
      const dayNet = ts.reduce((a, t) => a + (t.type === 'income' ? 1 : -1) * num(t.amount), 0);
      return `<div class="day-head"><span>${fmtDate(d, { weekday: 'short', day: 'numeric', month: 'short' })}</span><span>${dayNet >= 0 ? '+' : '−'}${inr(Math.abs(dayNet))}</span></div>
      <ul class="list card">${ts.map(t => { const c = catOf(t); return `<li class="item txn" data-act="txn-edit" data-id="${t.id}">
        <span class="cat-ic">${c[0]}</span><div class="item-body"><div class="item-title">${esc(t.note || c[1])}</div>
        <div class="item-meta">${t.note ? esc(c[1]) + ' · ' : ''}${PAY_MODES[t.mode] || 'UPI'}${t.link ? ' · 🔗 auto' : ''}</div></div>
        <b class="${t.type === 'income' ? 'plus' : 'minus'}">${t.type === 'income' ? '+' : '−'}${inr(t.amount)}</b></li>`; }).join('')}</ul>`;
    }).join('') : empty('💸', `No ${txnFilter === 'all' ? 'entries' : txnFilter + ' entries'} in ${monthLabel(cashMonth)}. Tap − Expense or + Income.`)}
    ${list.length ? `<button class="btn btn-ghost full" data-act="csv">⬇️ Export ${monthLabel(cashMonth)} as CSV (Excel)</button>` : ''}`;
}

function renderMoney() {
  const sub = { cash: renderCash, savings: renderSavings, loans: renderLoans }[moneySub] || renderCash;
  return seg([['cash', '💸 In / Out'], ['savings', '🐷 Savings'], ['loans', '🏦 Loans']], moneySub, 'money-sub') + sub();
}

/* ---------- Plan: Goals ---------- */
function renderGoals() {
  if (!S.goals.length) return empty('🎯', 'Set a goal. Tap + to add one.');
  const t = parse(dkey());
  return S.goals.map(g => {
    const p = goalPct(g), m = g.milestones || [];
    let dl = '';
    if (g.deadline) {
      const days = Math.round((parse(g.deadline) - t) / 864e5);
      dl = days < 0 ? `<span class="overdue">${-days}d overdue</span>`
        : days === 0 ? '<span class="today">Due today</span>'
        : `${days}d left · ${fmtFull(g.deadline)}`;
    }
    return `<section class="card goal ${p >= 100 ? 'complete' : ''}">
      <div class="card-head" data-act="goal-edit" data-id="${g.id}">
        <div><div class="card-title">${p >= 100 ? '🏆 ' : ''}${esc(g.title)}</div>${dl ? `<div class="muted">${dl}</div>` : ''}</div>
        <b class="pct">${p}%</b>
      </div>
      <div class="bar"><span style="width:${p}%"></span></div>
      ${m.length
        ? `<ul class="milestones">${m.map(x => `<li data-act="ms-toggle" data-id="${g.id}" data-mid="${x.id}"><span class="check sm ${x.done ? 'on' : ''}"></span><span class="${x.done ? 'struck' : ''}">${esc(x.text)}</span></li>`).join('')}</ul>`
        : `<div class="row"><button class="btn" data-act="goal-step" data-id="${g.id}" data-d="-10">− 10%</button><button class="btn btn-goal" data-act="goal-step" data-id="${g.id}" data-d="10">+ 10%</button></div>`}
    </section>`;
  }).join('');
}

/* ---------- Plan: Reminders ---------- */
function reminderCard(r) {
  const c = CATS[r.cat] || CATS.other, st = remStatus(r), d = daysUntil(r.due);
  return `<section class="card ${st === 'done' ? 'done-rem' : 'is-' + st}">
    <div class="rem-top" data-act="rem-edit" data-id="${r.id}">
      <span class="habit-icon">${c.icon}</span>
      <div class="grow"><div class="card-title">${esc(r.title)}</div>
        <div class="muted">${fmtFull(r.due)} · ${REPEAT[r.repeat || 'none'].label}${num(r.amount) ? ' · ' + inr(r.amount) : ''}</div>
        ${r.notes ? `<div class="muted">📝 ${esc(r.notes)}</div>` : ''}</div>
      <span class="pill ${st}">${st === 'done' ? 'Done' : whenText(d)}</span>
    </div>
    ${st === 'done' ? '' : `<div class="row">
      <button class="btn" data-act="rem-ics" data-id="${r.id}">📅 Calendar</button>
      <button class="btn btn-rem" data-act="rem-done" data-id="${r.id}">✓ ${REPEAT[r.repeat || 'none'].m ? 'Renewed' : 'Done'}</button>
    </div>`}
  </section>`;
}
function loanDueCard(l, s) {
  const d = daysUntil(s.next), st = d < 0 ? 'overdue' : d <= (l.before ?? 3) ? 'soon' : 'ok';
  return `<section class="card is-${st}">
    <div class="rem-top" data-act="go-sub" data-tab="money" data-sub="loans">
      <span class="habit-icon">${l.dir === 'lent' ? '🤝' : s.mode === 'interest' ? '💸' : '🏦'}</span>
      <div class="grow"><div class="card-title">${esc(loanDueTitle(l, s.mode))}</div>
        <div class="muted">${fmtFull(s.next)} · Every month · ${inr(s.monthly)}${l.lender ? ' · ' + esc(l.lender) : ''}</div></div>
      <span class="pill ${st}">${whenText(d)}</span>
    </div>
    <div class="row">
      <button class="btn" data-act="loan-ics" data-id="${l.id}">📅 Calendar</button>
      <button class="btn btn-rem" data-act="loan-pay" data-id="${l.id}" data-kind="${s.mode === 'interest' ? 'interest' : 'emi'}">✓ ${l.dir === 'lent' ? 'Received' : 'Paid'}</button>
    </div></section>`;
}
function renderReminders() {
  const loanDues = S.loans.map(l => ({ l, s: loanStatus(l) })).filter(x => x.s.next).sort((a, b) => (a.s.next < b.s.next ? -1 : 1));
  const loanHtml = loanDues.length ? `<p class="section-label">Monthly EMI & interest</p>${loanDues.map(x => loanDueCard(x.l, x.s)).join('')}` : '';
  if (!S.reminders.length) return loanHtml + empty('🔔', 'Never miss a renewal. Tap + to add car insurance, two-wheeler insurance, LIC premium, PUC, road tax, chit fund…');
  const byDue = (a, b) => (a.due < b.due ? -1 : a.due > b.due ? 1 : 0);
  const active = S.reminders.filter(r => !r.done).sort(byDue);
  const done = S.reminders.filter(r => r.done).sort(byDue);
  const soon = active.filter(r => remStatus(r) !== 'ok'), later = active.filter(r => remStatus(r) === 'ok');
  return (soon.length ? `<p class="section-label">Due soon</p>${soon.map(reminderCard).join('')}` : '')
    + loanHtml
    + (later.length ? `<p class="section-label">Upcoming</p>${later.map(reminderCard).join('')}` : '')
    + (done.length ? `<p class="section-label">Completed</p>${done.map(reminderCard).join('')}` : '');
}

function renderPlan() {
  return seg([['reminders', '🔔 Reminders'], ['goals', '🎯 Goals']], planSub, 'plan-sub') + (planSub === 'goals' ? renderGoals() : renderReminders());
}

const SCREENS = { home: renderHome, todo: renderTodo, habits: renderHabits, water: renderWater, money: renderMoney, plan: renderPlan };

function render() {
  document.body.dataset.tab = tab;
  $('#title').textContent = TITLES[tab];
  $('#subtitle').textContent = new Date().toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' });
  document.querySelectorAll('.tabbar button').forEach(b => b.classList.toggle('on', b.dataset.tab === tab));
  $('#fab').setAttribute('aria-label', tab === 'water' ? 'Add water' : 'Add');
  $('#view').innerHTML = SCREENS[tab]();
  updateBadge();
}

function updateBadge() {
  if (!navigator.setAppBadge) return;
  const n = dueItems(S).length;
  (n ? navigator.setAppBadge(n) : navigator.clearAppBadge()).catch(() => {});
}

/* ================= Bottom sheet & forms ================= */
function openSheet(html) {
  $('#sheetBody').innerHTML = html;
  const s = $('#sheet');
  s.classList.remove('hidden');
  requestAnimationFrame(() => requestAnimationFrame(() => s.classList.add('open')));
}
function closeSheet() {
  const s = $('#sheet');
  s.classList.remove('open');
  setTimeout(() => s.classList.add('hidden'), 230);
}
const actions = (delAct, id) => `<div class="form-actions">${id ? `<button type="button" class="btn btn-danger" data-act="${delAct}" data-id="${id}">Delete</button>` : ''}<button class="btn btn-primary">Save</button></div>`;

function taskForm(x) {
  x = x || { text: '', due: dkey(), priority: 'med' };
  return `<form data-form="todo" data-id="${x.id || ''}"><h2>${x.id ? 'Edit task' : 'New task'}</h2>
    <label>Task<input name="text" required maxlength="200" value="${esc(x.text)}" placeholder="What needs doing?" autocomplete="off"></label>
    <div class="grid2">
      <label>Due date<input type="date" name="due" value="${esc(x.due || '')}"></label>
      <label>Priority<select name="priority">${Object.entries(PRI).map(([k, v]) => `<option value="${k}" ${x.priority === k ? 'selected' : ''}>${v.label}</option>`).join('')}</select></label>
    </div>${actions('todo-del', x.id)}</form>`;
}

function habitForm(h) {
  h = h || { name: '', icon: '✅' };
  return `<form data-form="habit" data-id="${h.id || ''}"><h2>${h.id ? 'Edit habit' : 'New habit'}</h2>
    <label>Habit<input name="name" required maxlength="60" value="${esc(h.name)}" placeholder="e.g. Read 10 pages" autocomplete="off"></label>
    <div class="icon-pick">${ICONS.map(i => `<label><input type="radio" name="icon" value="${i}" ${h.icon === i ? 'checked' : ''}><span>${i}</span></label>`).join('')}</div>
    ${actions('habit-del', h.id)}</form>`;
}

function goalForm(g) {
  g = g || { title: '', deadline: '', milestones: [] };
  const ms = (g.milestones || []).map(m => m.text).join('\n');
  return `<form data-form="goal" data-id="${g.id || ''}"><h2>${g.id ? 'Edit goal' : 'New goal'}</h2>
    <label>Goal<input name="title" required maxlength="100" value="${esc(g.title)}" placeholder="e.g. Launch my new website" autocomplete="off"></label>
    <label>Deadline (optional)<input type="date" name="deadline" value="${esc(g.deadline || '')}"></label>
    <label>Milestones (optional, one per line)<textarea name="milestones" placeholder="Design homepage&#10;Write content&#10;Go live">${esc(ms)}</textarea></label>
    <p class="hint">With milestones, progress is calculated automatically. Without them, use the +10% buttons.</p>
    ${actions('goal-del', g.id)}</form>`;
}

function waterForm() {
  return `<form data-form="water"><h2>Add water</h2>
    <label>Amount (ml)<input type="number" name="ml" inputmode="numeric" min="1" max="5000" required placeholder="e.g. 330"></label>
    <div class="form-actions"><button class="btn btn-primary">Add</button></div></form>`;
}

function fundForm(f) {
  f = f || { name: '', icon: '💰', target: '' };
  const entries = [...(f.entries || [])].sort((a, b) => (a.date < b.date ? 1 : -1));
  return `<form data-form="fund" data-id="${f.id || ''}"><h2>${f.id ? 'Edit fund' : 'New savings fund'}</h2>
    <label>Fund name<input name="name" required maxlength="60" value="${esc(f.name)}" placeholder="e.g. Emergency fund" autocomplete="off"></label>
    <div class="icon-pick">${FUND_ICONS.map(i => `<label><input type="radio" name="icon" value="${i}" ${f.icon === i ? 'checked' : ''}><span>${i}</span></label>`).join('')}</div>
    <label>Target amount ₹ (optional)<input type="number" name="target" inputmode="decimal" min="0" step="any" value="${esc(f.target)}" placeholder="e.g. 100000"></label>
    ${f.id ? '' : `<label>Already saved ₹ (optional)<input type="number" name="opening" inputmode="decimal" min="0" step="any" placeholder="0"></label>`}
    ${entries.length ? `<p class="section-label" style="margin:0 0 8px">History</p><ul class="history">${entries.map(e => `<li>
      <span class="${num(e.amount) >= 0 ? 'plus' : 'minus'}">${num(e.amount) >= 0 ? '+' : '−'}${inr(Math.abs(num(e.amount)))}</span>
      <span class="grow muted">${fmtFull(e.date)}${e.note ? ' · ' + esc(e.note) : ''}</span>
      <button type="button" class="x-btn" data-act="fund-entry-del" data-id="${f.id}" data-eid="${e.id}" aria-label="Delete entry">✕</button></li>`).join('')}</ul>` : ''}
    ${actions('fund-del', f.id)}</form>`;
}

function fundEntryForm(f, sign) {
  return `<form data-form="fund-entry" data-id="${f.id}" data-sign="${sign}"><h2>${sign > 0 ? 'Add to' : 'Withdraw from'} ${esc(f.name)}</h2>
    <label>Amount ₹<input type="number" name="amount" inputmode="decimal" min="1" step="any" required placeholder="e.g. 5000"></label>
    <div class="grid2"><label>Date<input type="date" name="date" value="${dkey()}" required></label>
    <label>Note (optional)<input name="note" maxlength="60" placeholder="${sign > 0 ? 'e.g. Salary' : 'e.g. Repair'}" autocomplete="off"></label></div>
    <div class="form-actions"><button class="btn btn-primary">${sign > 0 ? 'Add money' : 'Withdraw'}</button></div></form>`;
}

function loanForm(l) {
  l = l || { name: '', dir: 'borrowed', lender: '', principal: '', rate: '', rateUnit: 'year', mode: 'emi', tenure: '', emi: '', firstDue: '', paidBefore: '', before: 3 };
  const mode = loanMode(l);
  const pays = [...(l.payments || [])].sort((a, b) => (a.date < b.date ? 1 : -1));
  const KIND = { emi: 'EMI', interest: 'Interest', part: 'Principal' };
  return `<form data-form="loan" data-id="${l.id || ''}" class="mode-${mode}"><h2>${l.id ? 'Edit loan' : 'New loan'}</h2>
    <div class="grid2">
      <label>Loan name<input name="name" required maxlength="60" value="${esc(l.name)}" placeholder="e.g. Car loan" autocomplete="off"></label>
      <label>Type<select name="dir"><option value="borrowed" ${l.dir !== 'lent' ? 'selected' : ''}>I borrowed</option><option value="lent" ${l.dir === 'lent' ? 'selected' : ''}>I lent to someone</option></select></label>
    </div>
    <label>Bank / Person<input name="lender" maxlength="60" value="${esc(l.lender)}" placeholder="e.g. SBI, Muthoot, Murugan" autocomplete="off"></label>
    <label>Repayment<select name="mode">
      <option value="emi" ${mode === 'emi' ? 'selected' : ''}>Monthly EMI (bank / vehicle / home loan)</option>
      <option value="interest" ${mode === 'interest' ? 'selected' : ''}>Monthly interest only (hand / gold loan)</option>
      <option value="flexible" ${mode === 'flexible' ? 'selected' : ''}>Flexible — pay any time, no fixed due</option>
    </select></label>
    <div class="grid2">
      <label>Loan amount ₹<input type="number" name="principal" inputmode="decimal" min="1" step="any" required value="${esc(l.principal)}" placeholder="500000"></label>
      <label>Interest rate<input type="number" name="rate" inputmode="decimal" min="0" max="100" step="any" value="${esc(l.rate)}" placeholder="0 if none"></label>
    </div>
    <label class="f-rate">Rate is<select name="rateUnit">
      <option value="year" ${l.rateUnit !== 'month' ? 'selected' : ''}>% per year (bank style, e.g. 9.5%)</option>
      <option value="month" ${l.rateUnit === 'month' ? 'selected' : ''}>% per month (₹ per 100, e.g. 1.5 / 2)</option>
    </select></label>
    <div class="grid2">
      <label class="f-emi">Tenure (months)<input type="number" name="tenure" inputmode="numeric" min="1" max="600" value="${esc(l.tenure)}" placeholder="60"></label>
      <label class="f-emi">EMI ₹ (auto if blank)<input type="number" name="emi" inputmode="decimal" min="0" step="any" value="${l.emiManual ? esc(l.emi) : ''}" placeholder="auto"></label>
      <label class="f-due">First due date<input type="date" name="firstDue" value="${esc(l.firstDue)}"></label>
      <label class="f-due">Months already paid<input type="number" name="paidBefore" inputmode="numeric" min="0" max="600" value="${esc(l.paidBefore)}" placeholder="0"></label>
    </div>
    <div class="calc" id="emiCalc"></div>
    <label class="f-due">Remind me<select name="before">${[1, 2, 3, 5, 7].map(n => `<option value="${n}" ${(l.before ?? 3) == n ? 'selected' : ''}>${n} day${n > 1 ? 's' : ''} before due</option>`).join('')}</select></label>
    ${l.id ? `<label style="flex-direction:row;align-items:center;gap:10px;color:var(--text)"><input type="checkbox" name="closed" ${l.closed ? 'checked' : ''} style="width:auto"> Mark as closed / settled</label>` : ''}
    ${l.id && loanStatus(l).next ? `<button type="button" class="btn full" data-act="loan-ics" data-id="${l.id}" style="margin-bottom:14px">📅 Add monthly reminder to phone calendar</button>` : ''}
    ${pays.length ? `<p class="section-label" style="margin:0 0 8px">Payments</p><ul class="history">${pays.map(p => `<li>
      <span class="plus">${inr(p.amount)}</span><span class="grow muted">${fmtFull(p.date)} · ${KIND[p.kind] || 'Payment'}${p.note ? ' · ' + esc(p.note) : ''}</span>
      <button type="button" class="x-btn" data-act="loan-pay-del" data-id="${l.id}" data-pid="${p.id}" aria-label="Delete payment">✕</button></li>`).join('')}</ul>` : ''}
    ${actions('loan-del', l.id)}</form>`;
}

function updateEmiCalc(form) {
  if (!form) return;
  const mode = form.mode.value;
  form.className = 'mode-' + mode;
  const box = form.querySelector('#emiCalc'); if (!box) return;
  const P = num(form.principal.value), annual = num(form.rate.value) * (form.rateUnit.value === 'month' ? 12 : 1);
  if (!P) { box.textContent = 'Enter the loan amount and interest rate.'; return; }
  if (mode === 'interest') {
    box.innerHTML = annual ? `Monthly interest <b>${inr(P * annual / 1200)}</b> · Yearly <b>${inr(P * annual / 100)}</b> (${(annual / 12).toFixed(2)}% per month)` : 'Enter the interest rate to calculate monthly interest.';
    return;
  }
  if (mode === 'flexible') { box.textContent = 'Balance = amount − payments. No monthly reminder.'; return; }
  const n = Math.round(num(form.tenure.value));
  if (!n) { box.textContent = 'Enter tenure (months) to calculate EMI.'; return; }
  const emi = num(form.emi.value) || emiFor(P, annual, n);
  box.innerHTML = `EMI <b>${inr(emi)}</b>/month · Total interest <b>${inr(Math.max(0, emi * n - P))}</b> · Total payable <b>${inr(emi * n)}</b>`;
}

function loanPayForm(l, kind) {
  const lent = l.dir === 'lent', s = loanStatus(l);
  const titles = { emi: lent ? 'EMI received' : 'EMI paid', interest: lent ? 'Interest received' : 'Interest paid', part: lent ? 'Amount received' : (s.mode === 'emi' ? 'Part payment' : 'Principal repaid') };
  const def = kind === 'part' ? '' : Math.round(kind === 'emi' ? num(l.emi) : s.monthly);
  return `<form data-form="loan-pay" data-id="${l.id}" data-kind="${kind}"><h2>${titles[kind]} · ${esc(l.name)}</h2>
    <label>Amount ₹<input type="number" name="amount" inputmode="decimal" min="1" step="any" required value="${def}" placeholder="e.g. 20000"></label>
    <div class="grid2"><label>Date<input type="date" name="date" value="${dkey()}" required></label>
    <label>Paid via<select name="mode">${Object.entries(PAY_MODES).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select></label></div>
    <label>Note (optional)<input name="note" maxlength="60" autocomplete="off" placeholder="e.g. UPI ref"></label>
    ${kind === 'part' ? '<p class="hint">This reduces the principal (loan balance).</p>' : ''}
    <label class="check-row"><input type="checkbox" name="record" checked> Also add to ${lent ? 'Income' : 'Expenses'}</label>
    <div class="form-actions"><button class="btn btn-primary">Save</button></div></form>`;
}

function remDoneForm(r) {
  const c = CATS[r.cat] || CATS.other, m = REPEAT[r.repeat || 'none'].m;
  return `<form data-form="rem-done" data-id="${r.id}"><h2>✓ ${m ? 'Renewed / Paid' : 'Done'} · ${esc(r.title)}</h2>
    <div class="grid2"><label>Amount paid ₹<input type="number" name="amount" inputmode="decimal" min="0" step="any" value="${num(r.amount) || ''}" placeholder="optional"></label>
    <label>Date<input type="date" name="date" value="${dkey()}" required></label></div>
    ${m ? `<label>Next due date<input type="date" name="next" value="${addMonths(r.due, m)}" required></label>` : ''}
    ${c.exp ? `<label class="check-row"><input type="checkbox" name="record" checked> Add amount to Expenses (${EXP_CATS[c.exp][1]})</label>` : ''}
    <div class="form-actions"><button class="btn btn-primary">Save</button></div></form>`;
}

function catOptions(type, cur) {
  return Object.entries(type === 'income' ? INC_CATS : EXP_CATS).map(([k, c]) => `<option value="${k}" ${cur === k ? 'selected' : ''}>${c[0]} ${c[1]}</option>`).join('');
}
function txnForm(t, newType = 'expense') {
  t = t || { type: newType, amount: '', cat: newType === 'income' ? 'salary' : 'food', date: cashMonth === dkey().slice(0, 7) ? dkey() : cashMonth + '-01', mode: 'upi', note: '' };
  return `<form data-form="txn" data-id="${t.id || ''}"><h2>${t.id ? 'Edit entry' : t.type === 'income' ? 'Add income' : 'Add expense'}</h2>
    <div class="seg type-seg">
      <label><input type="radio" name="type" value="expense" ${t.type !== 'income' ? 'checked' : ''}><span>− Expense</span></label>
      <label><input type="radio" name="type" value="income" ${t.type === 'income' ? 'checked' : ''}><span>+ Income</span></label>
    </div>
    <label>Amount ₹<input type="number" name="amount" class="big-input" inputmode="decimal" min="0.01" step="any" required value="${esc(t.amount)}" placeholder="0"></label>
    <label>Category<select name="cat">${catOptions(t.type, t.cat)}</select></label>
    <div class="grid2"><label>Date<input type="date" name="date" value="${esc(t.date)}" required></label>
    <label>Paid via<select name="mode">${Object.entries(PAY_MODES).map(([k, v]) => `<option value="${k}" ${t.mode === k ? 'selected' : ''}>${v}</option>`).join('')}</select></label></div>
    <label>Note (optional)<input name="note" maxlength="80" value="${esc(t.note)}" placeholder="e.g. Vegetables, Client payment – ABC Traders" autocomplete="off"></label>
    ${t.link ? '<p class="hint">🔗 Auto-added from a loan / reminder payment.</p>' : ''}
    ${actions('txn-del', t.id)}</form>`;
}

function exportCSV() {
  const rows = S.txns.filter(t => t.date && t.date.startsWith(cashMonth)).sort((a, b) => (a.date < b.date ? -1 : 1));
  const q = v => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const lines = [['Date', 'Type', 'Category', 'Amount', 'Paid via', 'Note'].join(',')]
    .concat(rows.map(t => [t.date, t.type === 'income' ? 'Income' : 'Expense', catOf(t)[1], (t.type === 'income' ? 1 : -1) * num(t.amount), PAY_MODES[t.mode] || '', t.note].map(q).join(',')));
  const m = monthTotals(cashMonth);
  lines.push('', [q('Total income'), m.inc].join(','), [q('Total expenses'), m.exp].join(','), [q('Balance'), m.net].join(','));
  const blob = new Blob(['﻿' + lines.join('\r\n')], { type: 'text/csv' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = `myday-${cashMonth}.csv`;
  document.body.appendChild(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  toast('CSV downloaded — opens in Excel / Google Sheets');
}

function reminderForm(r) {
  r = r || { cat: 'car', title: '', due: '', repeat: 'yearly', before: 15, amount: '', notes: '' };
  return `<form data-form="rem" data-id="${r.id || ''}"><h2>${r.id ? 'Edit reminder' : 'New reminder'}</h2>
    <label>Category<select name="cat" data-act-change="rem-cat">${Object.entries(CATS).map(([k, c]) => `<option value="${k}" ${r.cat === k ? 'selected' : ''}>${c.icon} ${c.label}</option>`).join('')}</select></label>
    <label>Title<input name="title" maxlength="80" value="${esc(r.title)}" placeholder="e.g. Swift car insurance – ICICI Lombard" autocomplete="off"></label>
    <div class="grid2">
      <label>Due / expiry date<input type="date" name="due" value="${esc(r.due)}" required></label>
      <label>Repeats<select name="repeat">${Object.entries(REPEAT).map(([k, v]) => `<option value="${k}" ${r.repeat === k ? 'selected' : ''}>${v.label}</option>`).join('')}</select></label>
      <label>Remind me<select name="before">${[1, 3, 7, 15, 30, 45].map(n => `<option value="${n}" ${(r.before ?? 15) == n ? 'selected' : ''}>${n} day${n > 1 ? 's' : ''} before</option>`).join('')}</select></label>
      <label>Amount ₹ (optional)<input type="number" name="amount" inputmode="decimal" min="0" step="any" value="${esc(r.amount)}" placeholder="e.g. 12500"></label>
    </div>
    <label>Notes (policy no., agent, vehicle no.)<input name="notes" maxlength="120" value="${esc(r.notes)}" placeholder="e.g. TN 31 AB 1234 · Agent: 98xxxxxx" autocomplete="off"></label>
    ${(r.history || []).length ? `<p class="section-label" style="margin:0 0 8px">Renewal history</p><ul class="history">${[...r.history].reverse().map(h => `<li><span class="plus">✓</span><span class="grow muted">${fmtFull(h.date)} (was due ${fmtFull(h.due)})${num(h.amount) ? ' · ' + inr(h.amount) : ''}</span></li>`).join('')}</ul>` : ''}
    ${actions('rem-del', r.id)}</form>`;
}

async function settingsForm() {
  let persisted = false;
  try { persisted = navigator.storage && navigator.storage.persisted ? await navigator.storage.persisted() : false; } catch (_) {}
  const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent);
  const notifOK = 'Notification' in window && 'serviceWorker' in navigator;
  const alertsOn = notifOK && Notification.permission === 'granted' && S.settings.alerts;
  const st = S.settings;
  return `<form data-form="settings"><h2>Settings</h2>
    <label>Your name<input name="name" maxlength="30" value="${esc(st.name)}" placeholder="For the greeting" autocomplete="off"></label>
    <div class="grid2">
      <label>Daily water target (ml)<input type="number" name="waterTarget" inputmode="numeric" min="500" max="10000" step="50" value="${st.waterTarget}" required></label>
      <label>Glass size (ml)<input type="number" name="cup" inputmode="numeric" min="50" max="2000" step="10" value="${st.cup}" required></label>
    </div>
    <label>Monthly expense budget ₹ (optional)<input type="number" name="budget" inputmode="decimal" min="0" step="any" value="${num(st.budget) || ''}" placeholder="e.g. 30000"></label>
    <div class="form-actions"><button class="btn btn-primary">Save settings</button></div>
    <div class="settings-group">
      <h3>Reminder alerts</h3>
      ${!notifOK ? '<p class="muted">Notifications are not supported in this browser. Use 📅 Add to calendar on each reminder.</p>'
        : alertsOn ? `<p class="muted">✅ Alerts are on.</p><div class="row" style="margin:0"><button type="button" class="btn" data-act="alerts-test">Send test</button><button type="button" class="btn btn-ghost" data-act="alerts-off">Turn off</button></div>`
        : Notification.permission === 'denied' ? '<p class="muted">🚫 Notifications are blocked. Allow them in your phone/browser site settings for this app.</p>'
        : '<button type="button" class="btn btn-primary" data-act="alerts-on">🔔 Enable alerts</button>'}
      <p class="muted">Due items always show on Home. Background alerts work best on Android with the app installed (Chrome checks about once a day). On iPhone they are not reliable — for insurance and EMI dates, tap <b>📅 Add to calendar</b>; your phone calendar will alarm even if this app is closed.</p>
    </div>
    <div class="settings-group">
      <h3>App</h3>
      ${standalone ? '<p class="muted">✅ Installed as an app.</p>'
        : deferredInstall ? '<button type="button" class="btn btn-primary" data-act="install">📲 Install app</button>'
        : `<p class="muted">To install: ${isIOS ? 'tap Share → <b>Add to Home Screen</b> in Safari.' : 'open the browser ⋮ menu → <b>Install app</b> / <b>Add to Home screen</b>.'}</p>`}
      <p class="muted">${persisted ? '🔒 Storage is persistent. The browser will not auto-clear your data.' : '⚠️ Storage not marked persistent yet. Install the app and back up regularly.'}</p>
    </div>
    <div class="settings-group">
      <h3>Backup</h3>
      <button type="button" class="btn" data-act="export">⬇️ Export backup (.json)</button>
      <button type="button" class="btn" data-act="import">⬆️ Import backup</button>
      <input type="file" id="importFile" accept="application/json,.json" hidden>
      <p class="muted">Data lives only on this phone. Uninstalling or clearing site data deletes it — export a backup every week (keep it in Google Drive / WhatsApp to self).</p>
    </div>
    <div class="settings-group">
      <h3>Danger zone</h3>
      <button type="button" class="btn btn-danger" data-act="wipe">Delete all data</button>
    </div>
    <p class="credit-line">My Day · Created by <b>R. Pragash Raja</b></p>
  </form>`;
}

/* ================= Calendar (.ics) export ================= */
const icsEsc = s => String(s || '').replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/([,;])/g, '\\$1');
function downloadICS({ id, title, date, desc, rrule, before }) {
  const d = date.replace(/-/g, ''), end = dkey(addDays(parse(date), 1)).replace(/-/g, '');
  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
  const alarm = trig => ['BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${icsEsc(title)}`, `TRIGGER:${trig}`, 'END:VALARM'];
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//My Day//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', 'BEGIN:VEVENT',
    `UID:${id}-${d}@myday`, `DTSTAMP:${stamp}`, `DTSTART;VALUE=DATE:${d}`, `DTEND;VALUE=DATE:${end}`,
    `SUMMARY:${icsEsc(title)}`, `DESCRIPTION:${icsEsc(desc)}`];
  if (rrule) lines.push('RRULE:' + rrule);
  if (before > 0) lines.push(...alarm(before === 1 ? '-PT15H' : `-P${before - 1}DT15H`)); // 9 AM, N days before
  lines.push(...alarm('PT9H'), 'END:VEVENT', 'END:VCALENDAR'); // 9 AM on the day
  const blob = new Blob([lines.join('\r\n')], { type: 'text/calendar' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = title.replace(/[^\w\- ]+/g, '').trim().replace(/\s+/g, '-').slice(0, 40) + '.ics';
  document.body.appendChild(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
  toast('Open the downloaded file to add it to your calendar 📅');
}
const RRULE = { monthly: 'FREQ=MONTHLY', quarterly: 'FREQ=MONTHLY;INTERVAL=3', half: 'FREQ=MONTHLY;INTERVAL=6', yearly: 'FREQ=YEARLY' };

/* ================= Alerts ================= */
async function setupPeriodicSync() {
  try {
    const reg = await navigator.serviceWorker.ready;
    if (!('periodicSync' in reg)) return false;
    const p = await navigator.permissions.query({ name: 'periodic-background-sync' });
    if (p.state !== 'granted') return false;
    await reg.periodicSync.register('myday-daily', { minInterval: 12 * 60 * 60 * 1000 });
    return true;
  } catch (_) { return false; }
}
async function showNote(title, body) {
  const reg = await navigator.serviceWorker.ready;
  return reg.showNotification(title, { body, icon: 'icons/icon-192.png', badge: 'icons/icon-192.png', tag: 'myday-due' });
}

/* ================= Backup ================= */
function exportData() {
  const payload = { app: 'myday', version: 2, exported: new Date().toISOString(), data: S };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `myday-backup-${dkey()}.json`;
  document.body.appendChild(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  toast('Backup downloaded');
}
async function importData(file) {
  try {
    const json = JSON.parse(await file.text());
    const data = json && json.app === 'myday' ? json.data : null;
    if (!data || !Array.isArray(data.todos) || !Array.isArray(data.habits)) throw new Error('Not a My Day backup file');
    if (!confirm('Replace ALL current data with this backup?')) return;
    for (const k of Object.keys(DEFAULTS)) { S[k] = data[k] ?? clone(DEFAULTS[k]); await save(k); }
    S.settings = { ...DEFAULTS.settings, ...S.settings };
    closeSheet(); render(); toast('Backup restored ✅');
  } catch (e) { toast('Import failed: ' + e.message); }
}

/* ================= Actions ================= */
const ACTIONS = {
  go: el => { tab = el.dataset.tab; render(); window.scrollTo(0, 0); },
  'go-sub': el => { tab = el.dataset.tab; if (tab === 'money') moneySub = el.dataset.sub; else planSub = el.dataset.sub; render(); window.scrollTo(0, 0); },
  'go-due': el => {
    if (el.dataset.kind === 'emi') { tab = 'money'; moneySub = 'loans'; } else { tab = 'plan'; planSub = 'reminders'; }
    render(); window.scrollTo(0, 0);
  },
  fab: () => {
    if (tab === 'habits') openSheet(habitForm());
    else if (tab === 'water') ACTIONS['water-add']({ dataset: { ml: S.settings.cup } });
    else if (tab === 'money') {
      if (moneySub === 'loans') { openSheet(loanForm()); updateEmiCalc($('#sheetBody form')); }
      else if (moneySub === 'savings') openSheet(fundForm());
      else openSheet(txnForm());
    }
    else if (tab === 'plan') openSheet(planSub === 'goals' ? goalForm() : reminderForm());
    else openSheet(taskForm());
  },
  'new-task': () => openSheet(taskForm()),
  settings: async () => openSheet(await settingsForm()),
  'sheet-close': closeSheet,
  'money-sub': el => { moneySub = el.dataset.v; render(); },
  'plan-sub': el => { planSub = el.dataset.v; render(); },

  /* tasks */
  'todo-filter': el => { todoFilter = el.dataset.v; render(); },
  'todo-toggle': el => {
    const x = find(S.todos, el.dataset.id); if (!x) return;
    x.done = !x.done; x.doneAt = x.done ? Date.now() : null;
    buzz(); save('todos'); render();
    if (x.done) toast('Task done ✔');
  },
  'todo-edit': el => openSheet(taskForm(find(S.todos, el.dataset.id))),
  'todo-del': el => {
    if (!confirm('Delete this task?')) return;
    S.todos = S.todos.filter(x => x.id !== el.dataset.id); save('todos'); closeSheet(); render();
  },
  'todo-clear-done': () => {
    if (!confirm('Remove all completed tasks?')) return;
    S.todos = S.todos.filter(x => !x.done); save('todos'); render();
  },

  /* habits */
  'habit-toggle': el => {
    const h = find(S.habits, el.dataset.id); if (!h) return;
    const k = el.dataset.day;
    if (h.done[k]) delete h.done[k]; else h.done[k] = true;
    buzz(); save('habits'); render();
  },
  'habit-edit': el => openSheet(habitForm(find(S.habits, el.dataset.id))),
  'habit-del': el => {
    if (!confirm('Delete this habit and its history?')) return;
    S.habits = S.habits.filter(x => x.id !== el.dataset.id); save('habits'); closeSheet(); render();
  },

  /* goals */
  'goal-edit': el => openSheet(goalForm(find(S.goals, el.dataset.id))),
  'goal-del': el => {
    if (!confirm('Delete this goal?')) return;
    S.goals = S.goals.filter(x => x.id !== el.dataset.id); save('goals'); closeSheet(); render();
  },
  'goal-step': el => {
    const g = find(S.goals, el.dataset.id); if (!g) return;
    const before = g.progress || 0;
    g.progress = Math.max(0, Math.min(100, before + Number(el.dataset.d)));
    buzz(); save('goals'); render();
    if (g.progress === 100 && before < 100) toast('🏆 Goal achieved!');
  },
  'ms-toggle': el => {
    const g = find(S.goals, el.dataset.id); if (!g) return;
    const m = find(g.milestones, el.dataset.mid); if (!m) return;
    const before = goalPct(g);
    m.done = !m.done;
    buzz(); save('goals'); render();
    if (goalPct(g) === 100 && before < 100) toast('🏆 Goal achieved!');
  },

  /* water */
  'water-add': el => {
    const k = dkey(), wt = S.settings.waterTarget, before = waterOn(k);
    S.water[k] = Math.max(0, before + Number(el.dataset.ml));
    buzz(); save('water'); render();
    if (before < wt && S.water[k] >= wt) toast('🎉 Daily water target reached!');
  },
  'water-custom': () => openSheet(waterForm()),

  /* income & expenses */
  'txn-new': el => openSheet(txnForm(null, el.dataset.type)),
  'txn-edit': el => { const t = find(S.txns, el.dataset.id); if (t) openSheet(txnForm(t)); },
  'txn-del': el => {
    if (!confirm('Delete this entry?')) return;
    removeTxn(el.dataset.id); closeSheet(); render();
  },
  'txn-filter': el => { txnFilter = el.dataset.v; render(); },
  'month-shift': el => { const n = Number(el.dataset.n), next = shiftMonth(cashMonth, n); if (next <= dkey().slice(0, 7)) { cashMonth = next; render(); } },
  csv: exportCSV,

  /* savings */
  'fund-edit': el => openSheet(fundForm(find(S.savings, el.dataset.id))),
  'fund-entry': el => { const f = find(S.savings, el.dataset.id); if (f) openSheet(fundEntryForm(f, Number(el.dataset.sign))); },
  'fund-entry-del': el => {
    const f = find(S.savings, el.dataset.id); if (!f || !confirm('Delete this entry?')) return;
    f.entries = f.entries.filter(e => e.id !== el.dataset.eid); save('savings'); render(); openSheet(fundForm(f));
  },
  'fund-del': el => {
    if (!confirm('Delete this fund and all its history?')) return;
    S.savings = S.savings.filter(x => x.id !== el.dataset.id); save('savings'); closeSheet(); render();
  },

  /* loans */
  'loan-edit': el => { openSheet(loanForm(find(S.loans, el.dataset.id))); updateEmiCalc($('#sheetBody form')); },
  'loan-pay': el => { const l = find(S.loans, el.dataset.id); if (l) openSheet(loanPayForm(l, el.dataset.kind)); },
  'loan-pay-del': el => {
    const l = find(S.loans, el.dataset.id); if (!l || !confirm('Delete this payment?')) return;
    const p = l.payments.find(x => x.id === el.dataset.pid); if (p) removeTxn(p.txnId);
    l.payments = l.payments.filter(x => x.id !== el.dataset.pid); save('loans'); render();
    openSheet(loanForm(l)); updateEmiCalc($('#sheetBody form'));
  },
  'loan-del': el => {
    if (!confirm('Delete this loan and all its payments?')) return;
    S.loans = S.loans.filter(x => x.id !== el.dataset.id); save('loans'); closeSheet(); render();
  },
  'loan-ics': el => {
    const l = find(S.loans, el.dataset.id); if (!l) return;
    const s = loanStatus(l); if (!s.next) return toast('No upcoming due date');
    downloadICS({ id: l.id, title: `${loanDueTitle(l, s.mode)} ${inr(s.monthly)}`, date: s.next,
      desc: `${l.lender || ''} · My Day loan tracker`, rrule: 'FREQ=MONTHLY' + (s.left ? ';COUNT=' + s.left : ''), before: num(l.before ?? 3) });
  },

  /* reminders */
  'rem-edit': el => openSheet(reminderForm(find(S.reminders, el.dataset.id))),
  'rem-del': el => {
    if (!confirm('Delete this reminder?')) return;
    S.reminders = S.reminders.filter(x => x.id !== el.dataset.id); save('reminders'); closeSheet(); render();
  },
  'rem-done': el => { const r = find(S.reminders, el.dataset.id); if (r) openSheet(remDoneForm(r)); },
  'rem-ics': el => {
    const r = find(S.reminders, el.dataset.id); if (!r) return;
    downloadICS({ id: r.id, title: r.title, date: r.due, desc: [r.notes, num(r.amount) ? 'Amount: ' + inr(r.amount) : ''].filter(Boolean).join(' · '),
      rrule: RRULE[r.repeat] || '', before: num(r.before ?? 15) });
  },

  /* alerts */
  'alerts-on': async () => {
    const perm = await Notification.requestPermission();
    if (perm !== 'granted') return toast('Notifications not allowed');
    S.settings.alerts = true; save('settings');
    const bg = await setupPeriodicSync();
    toast(bg ? '🔔 Alerts on — daily background check enabled' : '🔔 Alerts on (background check not supported here; use calendar too)');
    openSheet(await settingsForm());
  },
  'alerts-off': async () => { S.settings.alerts = false; save('settings'); openSheet(await settingsForm()); toast('Alerts off'); },
  'alerts-test': async () => {
    const items = dueItems(S);
    await showNote(items.length ? `My Day: ${items.length} due soon` : 'My Day alerts work ✅',
      items.length ? items.slice(0, 4).map(i => `${i.icon} ${i.title} — ${whenText(i.days)}`).join('\n') : 'You will be notified when renewals or EMIs are due.');
  },

  /* app */
  install: async () => {
    if (!deferredInstall) return;
    deferredInstall.prompt();
    await deferredInstall.userChoice.catch(() => {});
    deferredInstall = null; closeSheet();
  },
  export: exportData,
  import: () => $('#importFile').click(),
  wipe: async () => {
    if (!confirm('Delete ALL data (tasks, habits, goals, water, money, loans, reminders)? This cannot be undone.')) return;
    await DB.clear();
    for (const k of Object.keys(DEFAULTS)) S[k] = clone(DEFAULTS[k]);
    closeSheet(); render(); toast('All data deleted');
  }
};

document.addEventListener('click', e => {
  const el = e.target.closest('[data-act]');
  if (!el) return;
  const fn = ACTIONS[el.dataset.act];
  if (fn) { e.preventDefault(); fn(el); }
});

document.addEventListener('change', e => {
  if (e.target.id === 'importFile' && e.target.files[0]) importData(e.target.files[0]);
  // Income/expense type → swap categories
  if (e.target.name === 'type' && e.target.form && e.target.form.dataset.form === 'txn') {
    e.target.form.cat.innerHTML = catOptions(e.target.value, e.target.value === 'income' ? 'salary' : 'food');
  }
  if (e.target.form && e.target.form.dataset.form === 'loan') updateEmiCalc(e.target.form);
  // Reminder category → suggest repeat
  if (e.target.name === 'cat' && e.target.form && e.target.form.dataset.form === 'rem') {
    const c = CATS[e.target.value]; if (c) e.target.form.repeat.value = c.repeat;
  }
});

document.addEventListener('input', e => {
  const f = e.target.form;
  if (f && f.dataset.form === 'loan') updateEmiCalc(f);
});

document.addEventListener('submit', e => {
  const f = e.target.closest('form[data-form]');
  if (!f) return;
  e.preventDefault();
  const fd = Object.fromEntries(new FormData(f));
  const id = f.dataset.id;

  switch (f.dataset.form) {
    case 'todo': {
      const text = fd.text.trim(); if (!text) return;
      if (id) Object.assign(find(S.todos, id), { text, due: fd.due, priority: fd.priority });
      else S.todos.push({ id: uid(), text, due: fd.due, priority: fd.priority, done: false, created: Date.now() });
      save('todos'); toast(id ? 'Task updated' : 'Task added');
      break;
    }
    case 'habit': {
      const name = fd.name.trim(); if (!name) return;
      const icon = fd.icon || '✅';
      if (id) Object.assign(find(S.habits, id), { name, icon });
      else S.habits.push({ id: uid(), name, icon, created: Date.now(), done: {} });
      save('habits'); toast(id ? 'Habit updated' : 'Habit added');
      break;
    }
    case 'goal': {
      const title = fd.title.trim(); if (!title) return;
      const lines = (fd.milestones || '').split('\n').map(s => s.trim()).filter(Boolean);
      const old = id ? find(S.goals, id) : null;
      const prev = old ? old.milestones || [] : [];
      const milestones = lines.map(text => {
        const match = prev.find(m => m.text === text);
        return { id: match ? match.id : uid(), text, done: match ? match.done : false };
      });
      if (old) Object.assign(old, { title, deadline: fd.deadline, milestones });
      else S.goals.push({ id: uid(), title, deadline: fd.deadline, progress: 0, milestones, created: Date.now() });
      save('goals'); toast(id ? 'Goal updated' : 'Goal added');
      break;
    }
    case 'water': {
      const ml = Math.round(num(fd.ml));
      if (ml > 0) ACTIONS['water-add']({ dataset: { ml } });
      break;
    }
    case 'fund': {
      const name = fd.name.trim(); if (!name) return;
      const data = { name, icon: fd.icon || '💰', target: num(fd.target) || '' };
      if (id) Object.assign(find(S.savings, id), data);
      else {
        const entries = num(fd.opening) > 0 ? [{ id: uid(), date: dkey(), amount: num(fd.opening), note: 'Opening balance' }] : [];
        S.savings.push({ id: uid(), ...data, entries, created: Date.now() });
      }
      save('savings'); toast(id ? 'Fund updated' : 'Fund created');
      break;
    }
    case 'fund-entry': {
      const fund = find(S.savings, id), amt = num(fd.amount); if (!fund || amt <= 0) return;
      const sign = Number(f.dataset.sign);
      fund.entries = fund.entries || [];
      fund.entries.push({ id: uid(), date: fd.date || dkey(), amount: sign * amt, note: fd.note.trim() });
      save('savings'); buzz(); toast(sign > 0 ? `+${inr(amt)} saved 💰` : `−${inr(amt)} withdrawn`);
      break;
    }
    case 'loan': {
      const name = fd.name.trim(), principal = num(fd.principal);
      if (!name || principal <= 0) return toast('Enter loan name and amount');
      const mode = fd.mode, rate = num(fd.rate), rateUnit = fd.rateUnit;
      const tenure = mode === 'emi' ? Math.round(num(fd.tenure)) : 0, manual = mode === 'emi' ? num(fd.emi) : 0;
      if (mode === 'emi' && !tenure && !manual) return toast('Enter tenure (months) or EMI amount');
      if (mode !== 'flexible' && !fd.firstDue) return toast('Enter the first due date for monthly reminders');
      const data = {
        name, dir: fd.dir, lender: fd.lender.trim(), principal, rate, rateUnit, mode, tenure,
        emi: mode === 'emi' ? (manual || Math.round(emiFor(principal, rate * (rateUnit === 'month' ? 12 : 1), tenure))) : 0, emiManual: !!manual,
        firstDue: fd.firstDue, paidBefore: Math.max(0, Math.round(num(fd.paidBefore))), before: Number(fd.before) || 3
      };
      if (id) Object.assign(find(S.loans, id), data, { closed: !!fd.closed });
      else S.loans.push({ id: uid(), ...data, closed: false, payments: [], created: Date.now() });
      save('loans'); toast(id ? 'Loan updated' : 'Loan added');
      break;
    }
    case 'loan-pay': {
      const l = find(S.loans, id), amt = num(fd.amount); if (!l || amt <= 0) return;
      l.payments = l.payments || [];
      const kind = f.dataset.kind, lent = l.dir === 'lent', pay = { id: uid(), date: fd.date || dkey(), amount: amt, kind, note: fd.note.trim() };
      if (fd.record) {
        pay.txnId = addTxn({
          type: lent ? 'income' : 'expense', amount: amt, date: pay.date, mode: fd.mode, link: 'loan',
          cat: lent ? (kind === 'interest' ? 'interest_in' : 'loan_back') : (kind === 'interest' ? 'interest' : 'loan'),
          note: `${{ emi: 'EMI', interest: 'Interest', part: 'Principal' }[kind]} · ${l.name}`, created: Date.now()
        });
      }
      l.payments.push(pay);
      save('loans'); buzz();
      const s = loanStatus(l);
      toast(s.closed ? '🎉 Loan fully closed!' : `Saved · Balance ${inr(s.balance)}`);
      break;
    }
    case 'rem': {
      if (!fd.due) return toast('Pick a due date');
      const cat = CATS[fd.cat] ? fd.cat : 'other';
      const data = { cat, title: fd.title.trim() || CATS[cat].label, due: fd.due, repeat: fd.repeat, before: Number(fd.before), amount: num(fd.amount) || '', notes: fd.notes.trim(), done: false };
      if (id) Object.assign(find(S.reminders, id), data);
      else S.reminders.push({ id: uid(), ...data, history: [], created: Date.now() });
      save('reminders'); toast(id ? 'Reminder updated' : 'Reminder added 🔔');
      break;
    }
    case 'rem-done': {
      const r = find(S.reminders, id); if (!r) return;
      const amt = num(fd.amount), c = CATS[r.cat] || CATS.other, m = REPEAT[r.repeat || 'none'].m;
      const h = { date: fd.date || dkey(), due: r.due, amount: amt };
      if (fd.record && amt > 0 && c.exp) h.txnId = addTxn({ type: 'expense', amount: amt, cat: c.exp, date: h.date, mode: 'upi', note: r.title, link: 'reminder', created: Date.now() });
      r.history = r.history || []; r.history.push(h);
      if (m) { r.due = fd.next || addMonths(r.due, m); if (amt) r.amount = amt; toast(`✓ Saved. Next due ${fmtFull(r.due)}`); }
      else { r.done = true; toast('✓ Marked done'); }
      buzz(); save('reminders');
      break;
    }
    case 'txn': {
      const amt = num(fd.amount); if (amt <= 0) return toast('Enter an amount');
      const type = fd.type === 'income' ? 'income' : 'expense';
      const data = { type, amount: amt, cat: fd.cat, date: fd.date || dkey(), mode: fd.mode, note: fd.note.trim() };
      if (id) Object.assign(find(S.txns, id), data);
      else S.txns.push({ id: uid(), ...data, created: Date.now() });
      if (data.date.slice(0, 7) !== cashMonth && data.date <= dkey()) cashMonth = data.date.slice(0, 7);
      save('txns'); buzz(); toast(id ? 'Entry updated' : `${type === 'income' ? '+' : '−'}${inr(amt)} ${type === 'income' ? 'income' : 'expense'} added`);
      break;
    }
    case 'settings': {
      S.settings = {
        ...S.settings,
        name: fd.name.trim(),
        waterTarget: Math.max(500, Math.round(num(fd.waterTarget)) || 3000),
        cup: Math.max(50, Math.round(num(fd.cup)) || 250),
        budget: num(fd.budget)
      };
      save('settings'); toast('Settings saved');
      break;
    }
  }
  closeSheet(); render();
});

/* ================= Day rollover ================= */
function checkNewDay() {
  if (dkey() !== currentDay) { currentDay = dkey(); render(); }
}
document.addEventListener('visibilitychange', () => { if (!document.hidden) checkNewDay(); });
setInterval(checkNewDay, 60 * 1000);

/* ================= PWA: install + service worker ================= */
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferredInstall = e; });
window.addEventListener('appinstalled', () => { deferredInstall = null; toast('App installed 🎉'); });

function registerSW() {
  if (!('serviceWorker' in navigator)) return;
  const hadController = !!navigator.serviceWorker.controller;
  let reloaded = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (hadController && !reloaded) { reloaded = true; location.reload(); }
  });
  navigator.serviceWorker.register('sw.js').catch(err => console.warn('SW registration failed', err));
}

/* ================= Boot ================= */
(async function init() {
  try { await load(); } catch (e) { toast('Storage error: ' + e.message); }
  render();
  try { if (navigator.storage && navigator.storage.persist) await navigator.storage.persist(); } catch (_) {}
  registerSW();
  if (S.settings.alerts) setupPeriodicSync();
})();
