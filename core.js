/* Shared pure logic — used by the app page AND the service worker (background alerts). */
const Core = (() => {
  const pad = n => String(n).padStart(2, '0');
  const dkey = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const parse = k => new Date(k + 'T00:00:00');
  const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
  const daysUntil = k => Math.round((parse(k) - parse(dkey())) / 864e5);

  // Add n months to a YYYY-MM-DD key, keeping the day (clamped to month end, e.g. 31 → 30/28)
  function addMonths(k, n, day) {
    const d = parse(k), want = day || d.getDate();
    const x = new Date(d.getFullYear(), d.getMonth() + n, 1);
    const last = new Date(x.getFullYear(), x.getMonth() + 1, 0).getDate();
    x.setDate(Math.min(want, last));
    return dkey(x);
  }

  const REPEAT = {
    none: { label: 'One time', m: 0 },
    monthly: { label: 'Every month', m: 1 },
    quarterly: { label: 'Every 3 months', m: 3 },
    half: { label: 'Every 6 months', m: 6 },
    yearly: { label: 'Every year', m: 12 }
  };

  const CATS = {
    car: { icon: '🚗', label: 'Car insurance', repeat: 'yearly', exp: 'insurance' },
    bike: { icon: '🛵', label: 'Two-wheeler insurance', repeat: 'yearly', exp: 'insurance' },
    health: { icon: '🏥', label: 'Health insurance', repeat: 'yearly', exp: 'insurance' },
    life: { icon: '🛡️', label: 'Life insurance / LIC premium', repeat: 'yearly', exp: 'insurance' },
    puc: { icon: '🌫️', label: 'Pollution certificate (PUC)', repeat: 'half', exp: 'vehicle' },
    fc: { icon: '📋', label: 'FC / Road tax / Permit', repeat: 'yearly', exp: 'vehicle' },
    licence: { icon: '🪪', label: 'Licence / Document renewal', repeat: 'none', exp: 'other' },
    service: { icon: '🔧', label: 'Vehicle service', repeat: 'half', exp: 'vehicle' },
    emi: { icon: '🏦', label: 'Monthly EMI (other)', repeat: 'monthly', exp: 'loan' },
    interest: { icon: '💸', label: 'Monthly interest payment', repeat: 'monthly', exp: 'interest' },
    chit: { icon: '🪙', label: 'Chit fund / RD instalment', repeat: 'monthly', exp: 'savings' },
    property: { icon: '🏠', label: 'Property tax / Rent', repeat: 'half', exp: 'rent' },
    bill: { icon: '🧾', label: 'Bill payment (EB, water, gas)', repeat: 'monthly', exp: 'bills' },
    sub: { icon: '📺', label: 'Subscription / Recharge', repeat: 'monthly', exp: 'mobile' },
    fees: { icon: '🎓', label: 'School / College fees', repeat: 'none', exp: 'education' },
    deposit: { icon: '🏦', label: 'FD / RD / Chit maturity', repeat: 'none', exp: '' },
    occasion: { icon: '🎂', label: 'Birthday / Anniversary', repeat: 'yearly', exp: 'gifts' },
    other: { icon: '🔔', label: 'Other', repeat: 'none', exp: 'other' }
  };

  const inr = n => '₹' + Math.round(n || 0).toLocaleString('en-IN');
  function inrShort(n) {
    n = Math.round(n || 0);
    const a = Math.abs(n), trim = s => s.replace(/\.?0+$/, '');
    if (a >= 1e7) return '₹' + trim((n / 1e7).toFixed(2)) + 'Cr';
    if (a >= 1e5) return '₹' + trim((n / 1e5).toFixed(2)) + 'L';
    if (a >= 1e3) return '₹' + trim((n / 1e3).toFixed(1)) + 'K';
    return '₹' + n;
  }

  // Standard reducing-balance EMI
  function emiFor(P, annualRate, months) {
    P = +P || 0; months = +months || 0;
    if (!months) return 0;
    const r = (+annualRate || 0) / 1200;
    if (!r) return P / months;
    const f = Math.pow(1 + r, months);
    return P * r * f / (f - 1);
  }

  // Repayment mode: 'emi' (fixed monthly EMI), 'interest' (monthly interest only), 'flexible' (pay any time)
  const loanMode = l => l.mode || (+l.tenure ? 'emi' : 'flexible');
  const annualRate = l => (+l.rate || 0) * (l.rateUnit === 'month' ? 12 : 1);

  // Loan status from principal, rate, months paid before the app + logged payments
  function loanStatus(l) {
    const mode = loanMode(l), r = annualRate(l) / 1200, emi = +l.emi || 0, P = +l.principal || 0;
    let bal = P, interest = 0, paid = 0, count = 0;
    const pays = [...(l.payments || [])].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
    if (mode === 'emi') {
      const payEmi = amt => { const i = bal * r; interest += i; bal = bal + i - amt; paid += amt; count++; };
      for (let k = 0; k < (+l.paidBefore || 0); k++) payEmi(emi);
      pays.forEach(p => {
        const amt = +p.amount || 0;
        if (p.kind === 'emi') payEmi(amt);
        else { bal -= amt; paid += amt; } // part payment reduces principal
      });
    } else {
      count = mode === 'interest' ? (+l.paidBefore || 0) : 0;
      pays.forEach(p => {
        const amt = +p.amount || 0;
        paid += amt;
        if (p.kind === 'interest') { interest += amt; count++; }
        else bal -= amt; // principal repayment
      });
    }
    bal = Math.max(0, bal);
    const closed = !!l.closed || bal < 1;
    const tenure = mode === 'emi' ? (+l.tenure || 0) : 0;
    const monthly = closed ? 0 : mode === 'emi' ? emi : mode === 'interest' ? bal * r : 0;
    const next = !closed && l.firstDue && monthly > 0 ? addMonths(l.firstDue, count, parse(l.firstDue).getDate()) : null;
    return {
      mode, balance: bal, paid, interest, count, tenure, monthly,
      left: tenure ? Math.max(0, tenure - count) : null,
      next, closed,
      pct: P ? Math.min(100, Math.max(0, Math.round((P - bal) / P * 100))) : 0
    };
  }

  function loanDueTitle(l, mode) {
    const lent = l.dir === 'lent';
    return (mode === 'interest' ? (lent ? 'Collect interest: ' : 'Interest: ') : (lent ? 'Collect EMI: ' : 'EMI: ')) + l.name;
  }

  // Everything due soon or overdue (reminders inside their "remind before" window + loan EMIs)
  function dueItems(S) {
    const out = [];
    (S.reminders || []).forEach(r => {
      if (r.done || !r.due) return;
      const d = daysUntil(r.due);
      if (d <= (r.before ?? 7)) out.push({ kind: 'reminder', id: r.id, icon: (CATS[r.cat] || CATS.other).icon, title: r.title, date: r.due, days: d, amount: +r.amount || 0 });
    });
    (S.loans || []).forEach(l => {
      const s = loanStatus(l);
      if (!s.next) return;
      const d = daysUntil(s.next);
      if (d <= (l.before ?? 3)) out.push({ kind: 'emi', id: l.id, icon: l.dir === 'lent' ? '🤝' : s.mode === 'interest' ? '💸' : '🏦', title: loanDueTitle(l, s.mode), date: s.next, days: d, amount: s.monthly });
    });
    return out.sort((a, b) => a.days - b.days);
  }

  const whenText = d => d < 0 ? `${-d} day${d === -1 ? '' : 's'} overdue` : d === 0 ? 'Due today' : d === 1 ? 'Tomorrow' : `In ${d} days`;

  return { pad, dkey, parse, addDays, daysUntil, addMonths, REPEAT, CATS, inr, inrShort, emiFor, loanMode, annualRate, loanStatus, loanDueTitle, dueItems, whenText };
})();
