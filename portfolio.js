'use strict';

let accountRange = 0;
let accountUnit = 'usd';
let positionTab = 'active';
let activityTab = 'trades';

function accountAmount(value, sign = false) {
  const amount = accountUnit === 'usd' ? value * SOL_USD : value;
  const formatted = fixed(Math.abs(amount), accountUnit === 'usd' ? 2 : 5);
  const prefix = amount < 0 ? '−' : sign && amount > 0 ? '+' : '';
  return accountUnit === 'usd' ? prefix + '$' + formatted : prefix + formatted + ' SOL';
}

function accountAge(t) {
  const seconds = Math.max(0, state.now - t);
  const units = [[86400, 'd'], [3600, 'h'], [60, 'm']];
  const unit = units.find(([size]) => seconds >= size);
  return unit ? Math.floor(seconds / unit[0]) + unit[1] : Math.floor(seconds) + 's';
}

function accountValue() {
  return state.tokens.reduce((value, token) => value + (state.positions[token.id]?.qty ?? 0) * price(token), state.balance);
}

function recordAccountEquity(force = false) {
  const frames = state.accountEquity;
  const lastFrame = frames.at(-1);
  if (!force && lastFrame && state.now - lastFrame.t < 60) return;
  const point = { t: state.now, value: accountValue() };
  if (lastFrame?.t === point.t) frames[frames.length - 1] = point;
  else frames.push(point);
  if (frames.length > 600) frames.shift();
}

function performanceCard(fills, unrealized, realized) {
  const buckets = [
    ['> 500%', returns => returns > 5],
    ['200% – 500%', returns => returns >= 2 && returns <= 5],
    ['0% – 200%', returns => returns >= 0 && returns < 2],
    ['−50% – 0%', returns => returns >= -.5 && returns < 0],
    ['< −50%', returns => returns < -.5],
  ];
  const buys = fills.filter(fill => fill.side === 'buy').length;
  const exits = fills.filter(fill => fill.side === 'sell');
  const results = exits.flatMap(fill => fill.total - fill.pnl > 0 ? [fill.pnl / (fill.total - fill.pnl)] : []);
  const winners = results.filter(returns => returns > 0).length;
  const winRate = results.length ? winners / results.length * 100 : 0;
  el('account-performance').innerHTML = metric('Total P&L', '<span class="' + cls(realized + unrealized) + '">' + accountAmount(realized + unrealized, true) + '</span>') +
    metric('Realized P&L', accountAmount(realized, true)) + metric('Total TXNS', fills.length + ' <span class="up">' + buys + '</span> / <span class="down">' + exits.length + '</span>') +
    metric('Win rate', results.length ? fixed(winRate, 1) + '%' : '—') +
    buckets.map(([label, filter]) => metric(label, results.filter(filter).length)).join('') +
    '<div class="account-distribution" aria-hidden="true"><span style="width:' + winRate + '%"></span><span style="width:' + (results.length ? 100 - winRate : 0) + '%"></span></div>';
}

function renderPortfolio() {
  const positions = state.tokens.filter(token => state.positions[token.id]);
  const ledger = state.ledger;
  const trades = ledger.filter(fill => fill.side === 'buy' || fill.side === 'sell');
  const transfers = ledger.filter(fill => fill.side === 'deposit');
  const funded = transfers.reduce((total, fill) => total + fill.total, 0);
  const cutoff = accountRange ? state.now - accountRange : -Infinity;
  const rangeTrades = trades.filter(fill => fill.t >= cutoff);
  const realized = rangeTrades.reduce((total, fill) => total + (fill.pnl ?? 0), 0);
  const equity = accountValue();
  const unrealized = equity - state.balance - positions.reduce((total, token) => total + state.positions[token.id].cost, 0);
  el('account-wallet').textContent = sol(state.balance);
  el('account-units').textContent = accountUnit === 'usd' ? '⇅ USD' : '⇅ SOL';
  el('portfolio-summary').innerHTML = metric('Total Value', accountAmount(equity)) +
    metric('Unrealized P&L', '<span class="' + cls(unrealized) + '">' + accountAmount(unrealized, true) + '</span>');
  el('account-funding').innerHTML = metric('Tradeable Balance', accountAmount(state.balance)) + metric('Wallet Funding', accountAmount(funded));
  el('account-chart-total').textContent = accountAmount(realized, true);
  el('account-chart-total').className = cls(realized);
  performanceCard(rangeTrades, unrealized, realized);

  const directory = new Map(marketDirectory().map(token => [token.id, token]));
  const query = el('portfolio-search').value.trim().toLowerCase();
  const matches = (token, fallback = '') => [token?.name, token?.symbol, token?.id, fallback].join(' ').toLowerCase().includes(query);
  const asset = (token, fallback) => token ? tokenLink(token) : esc(fallback);
  const byToken = new Map();
  for (const fill of trades) {
    const totals = byToken.get(fill.id) ?? { bought: 0, sold: 0, opened: fill.t, realized: 0 };
    totals[fill.side === 'buy' ? 'bought' : 'sold'] += fill.total;
    totals.opened = Math.min(totals.opened, fill.t);
    totals.realized += fill.pnl ?? 0;
    byToken.set(fill.id, totals);
  }
  if (!el('holdings').contains(document.activeElement)) {
    el('holdings').innerHTML = (positionTab === 'active' ? positions.filter(token => matches(token)).map(token => {
      const holding = state.positions[token.id];
      const value = holding.qty * price(token), totals = byToken.get(token.id);
      const pnl = value - holding.cost + (totals?.realized ?? 0);
      return '<tr><td>' + tokenLink(token) + '</td><td class="up">' + accountAmount(totals?.bought ?? holding.cost) +
        '</td><td class="down">' + accountAmount(totals?.sold ?? 0) + '</td><td>' + accountAmount(value) + '<small>' + fixed(holding.qty, 2) + ' ' + esc(token.symbol) +
        '</small></td><td class="' + cls(pnl) + '">' + accountAmount(pnl, true) + '</td><td>' + (totals ? accountAge(totals.opened) : '—') +
        '</td><td><button class="quiet" data-token="' + esc(token.id) + '" data-exit>Sell</button></td></tr>';
    }) : rangeTrades.filter(fill => matches(directory.get(fill.id), fill.symbol)).slice(0, 180).map(fill => '<tr><td>' + asset(directory.get(fill.id), fill.symbol) +
      '</td><td>' + (fill.side === 'buy' ? accountAmount(fill.total) : '—') + '</td><td>' + (fill.side === 'sell' ? accountAmount(fill.total) : '—') + '</td><td>—</td><td>' +
      (fill.pnl === undefined ? '—' : '<span class="' + cls(fill.pnl) + '">' + accountAmount(fill.pnl, true) + '</span>') + '</td><td>' + accountAge(fill.t) + '</td><td>' + (fill.side === 'buy' ? 'Buy' : 'Sell') + '</td></tr>')
    ).join('') || empty(7, positionTab === 'active' ? 'No open positions' : 'No trade history');
  }
  if (!el('ledger').contains(document.activeElement)) {
    const activity = activityTab === 'trades' ? rangeTrades : transfers.filter(fill => fill.t >= cutoff);
    el('ledger').innerHTML = activity.slice(0, 180).map(fill => '<tr><td class="' + (fill.side === 'sell' ? 'down' : 'up') + '">' +
      ({ buy: 'Buy', sell: 'Sell', deposit: 'Deposit' }[fill.side]) + '</td><td>' + asset(directory.get(fill.id), fill.symbol) +
      '</td><td>' + accountAmount(fill.total) + '</td><td>' + (fill.cap === undefined ? '—' : short(fill.cap)) + '</td><td>' + accountAge(fill.t) + '</td></tr>'
    ).join('') || empty(5, activityTab === 'trades' ? 'No recent activity' : 'No transfers');
  }

  const exits = rangeTrades.filter(fill => fill.side === 'sell').reverse();
  const realizedStart = Number.isFinite(cutoff) ? cutoff : rangeTrades.at(-1)?.t ?? state.now - 60;
  let cumulative = 0;
  const points = [{ t: realizedStart, value: 0 }, ...exits.map(fill => ({ t: fill.t, value: cumulative += fill.pnl ?? 0 })), { t: state.now, value: cumulative }];
  el('portfolio-chart-empty').hidden = exits.length > 0;
  drawAccountChart(el('portfolio-chart'), points, true);
  const snapshots = state.accountEquity.filter(point => point.t >= cutoff);
  drawAccountChart(el('balance-chart'), [...snapshots, { t: state.now, value: equity }], false);
}

function drawAccountChart(canvas, points, wide) {
  const width = canvas.clientWidth;
  const height = canvas.clientHeight;
  if (!width || !height) return;
  const scale = window.devicePixelRatio || 1;
  const pixelWidth = Math.round(width * scale), pixelHeight = Math.round(height * scale);
  if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
    canvas.width = pixelWidth;
    canvas.height = pixelHeight;
  }
  const ctx = canvas.getContext('2d');
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  ctx.clearRect(0, 0, width, height);
  const top = wide ? 12 : 7, bottom = height - (wide ? 20 : 7), right = width - (wide ? 67 : 5), left = wide ? 11 : 5;
  const start = points[0].t, span = Math.max(1, points.at(-1).t - start);
  const series = points.map(item => item.value);
  const pad = Math.max((Math.max(...series) - Math.min(...series)) * .14, .007);
  const min = Math.min(...series) - pad, max = Math.max(...series) + pad;
  const x = t => left + (t - start) / span * (right - left);
  const y = v => bottom - (v - min) / (max - min) * (bottom - top);
  ctx.font = '10px system-ui';
  for (let line = 0; line < 4; line++) {
    const value = min + (max - min) * line / 3;
    const height = y(value);
    ctx.strokeStyle = '#23262e';
    ctx.beginPath();
    ctx.moveTo(left, height);
    ctx.lineTo(right, height);
    ctx.stroke();
    if (wide) {
      ctx.fillStyle = '#8a909e';
      ctx.fillText(accountAmount(value), right + 5, height + 3);
    }
  }
  ctx.strokeStyle = wide ? '#8b9cff' : '#6f84d3';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(x(points[0].t), y(points[0].value));
  points.slice(1).forEach((point, index) => {
    if (wide) ctx.lineTo(x(point.t), y(points[index].value));
    ctx.lineTo(x(point.t), y(point.value));
  });
  ctx.stroke();
  if (wide) {
    ctx.fillStyle = '#9296a6';
    for (let step = 0; step < 5; step++) {
      const t = start + span * step / 4;
      ctx.fillText(span > 86400 ? new Date(t * 1000).toLocaleDateString(undefined, { month:'short', day:'numeric' }) : utc(t, false),
        Math.max(1, x(t) - 13), height - 5);
    }
  }
}

function bindPortfolio() {
  const bindTabs = (key, update) => {
    const tabs = all('[data-' + key + ']');
    for (const tab of tabs) tab.addEventListener('click', () => {
      update(tab.getAttribute('data-' + key));
      for (const button of tabs) button.classList.toggle('active', tab === button);
      renderPortfolio();
    });
  };
  bindTabs('account-range', value => { accountRange = Number(value); });
  bindTabs('account-positions', value => { positionTab = value; });
  bindTabs('account-activity', value => { activityTab = value; });
  el('account-units').addEventListener('click', () => {
    accountUnit = accountUnit === 'usd' ? 'sol' : 'usd';
    renderPortfolio();
  });
  el('portfolio-search').addEventListener('input', renderPortfolio);
  new ResizeObserver(() => { if (view === 'portfolio') renderPortfolio(); }).observe(el('account-funding').closest('.account-overview'));
}
