'use strict';

const SEEDS = [
  ['CHIBI', 'Chibi Neko', 'chibi', 85620, 64],
  ['JIMMY', 'Jimmy Rustles', 'jimmy', 54730, 28],
  ['FOOD', 'Foodcoin', 'food', 39142, 81],
  ['cCAT', 'Confidential Cat', 'ccat', 63390, 16],
  ['OpenIndex', 'OpenIndex.ai', 'openindex', 105670, 126],
  ['JENSEN', 'Jensen the White', 'jensen', 27230, 11],
  ['Singularity', 'Singularity', 'singularity', 72690, 57],
];
const HANDLES = ['wickwatch', 'candlebyte', 'mintmoth', 'bytebadger', 'lunarbid', 'trenchkit', 'orbitape', 'dustbuyer', 'solsparrow', 'chartferret', 'bagbuffer', 'velvetwick', 'mintmint', 'clamvault', 'spreadowl', 'microbot'];
const PAGE_SIZE = 24;
const MAX_ACTIVE_MARKETS = 24;
const SUPPLY = 1e9;
const SOL_USD = 154.82;
const BASE = 5;
const MARKET_STEP_MS = 50;
const CANDLE_MS = 1500;
const NORMAL_QUOTE_MS = 300;
const VIRAL_QUOTE_MS = 150;
const VIRAL_MIN_CAP = 200_000;
const VIRAL_MAX_CAP = 3_000_000;
const MAX_CANDLES = 720;
const STORAGE = 'axiom-paper-terminal-v1';
const el = id => document.getElementById(id);
const all = selector => [...document.querySelectorAll(selector)];
const rand = (lo, hi) => lo + Math.random() * (hi - lo);
const pick = list => list[Math.floor(Math.random() * list.length)];
const clamp = (value, low, high) => Math.min(high, Math.max(low, value));
const price = token => last(token).c / (SUPPLY * SOL_USD);
const last = token => token.candles.at(-1);
const current = () => state.tokens.find(token => token.id === selected) ?? state.tokens[0];
const fixed = (n, max = 4) => n.toLocaleString('en-US', { maximumFractionDigits: max });
const sol = n => fixed(n, 6) + ' SOL';
const usd = n => '$' + fixed(n, n < 1 ? 8 : 2);
const short = n => n >= 1e6 ? '$' + fixed(n / 1e6, 2) + 'M' : n >= 1000 ? '$' + fixed(n / 1000, 1) + 'K' : usd(n);
const signed = (n, max = 2) => (n > 0 ? '+' : '') + fixed(n, max);
const pct = n => signed(n) + '%';
const cls = n => n >= 0 ? 'up' : 'down';
const utc = (t, seconds = true) => new Date(t * 1000).toISOString().slice(11, seconds ? 19 : 16);
const empty = (columns, message) => '<tr><td class="empty" colspan="' + columns + '">' + message + '</td></tr>';
const esc = s => String(s).replace(/[&<>"']/g, ch => ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'}[ch]));

function candle(t, open, close, weight = 1) {
  const delta = Math.abs(close - open);
  const wick = Math.min(open, close) * rand(.001, .009) + delta * rand(.04, .45);
  return { t, o: open, h: Math.max(open, close) + wick * rand(.22, 1.1), l: Math.max(1, Math.min(open, close) - wick * rand(.2, 1.1)), c: close, v: (rand(45, 410) + delta * rand(.12, .72)) * weight };
}

function marketFill(bar) {
  const chance = bar.c >= bar.o ? .66 : .36;
  return { t: bar.t, side: Math.random() < chance ? 'buy' : 'sell', trader: pick(HANDLES), cap: bar.c, total: Math.max(.003, Math.pow(Math.random(), 3.2) * bar.v / SOL_USD) };
}

function buildToken({ id, symbol, name, image, icon, color, cap, age, now, fresh = false }) {
  const candles = [];
  const length = fresh ? 32 : Math.min(MAX_CANDLES, age * 12 + 1);
  const anchors = Array.from({ length: 29 }, (_, i) => cap * (0.73 + Math.sin(i * .51) * .15 + rand(-.12, .17) + i * .008));
  anchors[anchors.length - 1] = cap;
  let open = anchors[0];
  for (let i = 0; i < length; i++) {
    const segment = i / (length - 1) * (anchors.length - 1);
    const j = Math.floor(segment);
    const mix = segment - j;
    const target = anchors[j] * (1 - mix) + (anchors[j + 1] ?? cap) * mix;
    const adjustment = rand(-.018, .018) * (Math.random() < .04 ? 2.75 : 1);
    const close = i === length - 1 ? cap : Math.max(cap * .15, open * (1 + adjustment) + (target - open) * (fresh ? .72 : .15));
    candles.push(candle(now - (length - 1 - i) * BASE, open, close, rand(.35, 1.35)));
    open = close;
  }
  const tape = candles.slice(-55).map(marketFill).reverse();
  return { id, symbol, name, image, icon, color, launched: fresh ? candles[0].t : now - age * 60, candles, tape, liquidityRatio: rand(.18, .35), momentum: 0, phase: null };
}

function freshState() {
  const now = Math.floor(Date.now() / 5000) * BASE;
  return {
    now, ratio: 50, balance: 0, positions: {}, ledger: [],
    tokens: SEEDS.map(([symbol, name, id, cap, age]) => buildToken({ id, symbol, name, image: id, icon: symbol.slice(0, 2), color: '#403362', cap, age, now })),
  };
}

let state;
try {
  const saved = JSON.parse(localStorage.getItem(STORAGE));
  state = saved?.tokens?.length ? saved : freshState();
} catch { state = freshState(); }

const catalogTokens = (window.PUMP_TOKEN_CATALOG ?? []).map(([id, name, symbol, launched], photoIndex) => {
  const seed = [...id].reduce((hash, c) => (Math.imul(hash, 33) + c.charCodeAt(0)) >>> 0, 5381);
  return {
    id, name, symbol, launched, seed, photoIndex, image: 'catalog', color: '#30334b',
    cap: 3900 + Math.round((seed % 10000) ** 1.6 / 51), fromCatalog: true,
  };
});
const catalogById = new Map(catalogTokens.map(token => [token.id, token]));
const starterIds = new Set(SEEDS.map(entry => entry[2]));
const LAUNCH_DELAY = 55;
const LAUNCH_FEED_SIZE = 28;
const launchMarkets = new Map();
state.launchFeed ??= [];
state.launchCursor ??= 0;
state.launchPaused ??= false;
state.nextLaunchAt ??= state.now + LAUNCH_DELAY;
state.godMode ??= false;
state.accountEquity ??= [];

function marketDirectory() {
  const active = new Map(state.tokens.map(token => [token.id, token]));
  return [...catalogTokens.map(token => active.get(token.id) ?? launchMarkets.get(token.id) ?? token), ...state.tokens.filter(token => !catalogById.has(token.id))];
}

function activateMarket(id) {
  const existing = state.tokens.find(token => token.id === id);
  if (existing) return existing;
  const entry = catalogById.get(id);
  if (!entry) return null;
  if (state.tokens.length >= MAX_ACTIVE_MARKETS) {
    const pinned = new Set(state.pendingOrders.map(order => order.token));
    const obsolete = state.tokens.findLastIndex(token => token.id !== selected && !starterIds.has(token.id) && !Object.hasOwn(state.positions, token.id) &&
      !pinned.has(token.id) && !Object.hasOwn(state.exitOrders, token.id));
    if (obsolete === -1) {
      toast('All active market slots are in use. Close a position or cancel an order to open another.');
      return null;
    }
    state.tokens.splice(obsolete, 1);
  }
  const token = launchMarkets.get(id) ?? buildToken({ ...entry, age: 20 + entry.seed % 41, now: state.now });
  token.realLaunch = entry.launched;
  token.fromCatalog = true;
  launchMarkets.delete(id);
  state.tokens.unshift(token);
  return token;
}

let selected = state.tokens[0].id;
let side = 'buy';
let frame = 60;
let view = 'discover';
let sort = 'new';
let catalogPage = 0;
let statsWindow = 300;
let sourceFilter = 'all';
let headerRoute = 'discover';
state.trackedMarkets ??= [];
let chartRange = 1800;
let fromLaunch = false;
let chartValue = 'cap';
const BUY_PRESET_GROUPS = [[.1, .25, .5, 1], [.25, .5, 1, 2], [1, 2, 5, 10]];
const USD_PRESET_GROUPS = [[10, 25, 50, 100], [25, 50, 100, 250], [100, 250, 500, 1000]];
const SOL_LOGO = '<img class="sol-logo" src="icons/solana.png" alt="">';
let zoom = 1;
let candleOffset = 0;
let chartWindow = null;
let pinch = null;
let presetGroup = 0;
let orderMode = 'market';
let orderCurrency = 'usd';
let sellPresetPercent = null;
let exitEditorToken = null;
state.pendingOrders ??= [];
state.exitOrders ??= {};
state.orderSequence ??= 0;
let searchOpen = false;
let tapeMode = 'market';
let mouse = null;
let toastTimer;
let storageFailed = false;

function save() {
  try { localStorage.setItem(STORAGE, JSON.stringify(state)); }
  catch {
    if (!storageFailed) toast('Browser storage unavailable. Changes will last for this session.');
    storageFailed = true;
  }
}

function startPhase(token, position, roll = Math.random()) {
  const ratio = state.ratio;
  const entry = position.cost / position.qty * SUPPLY * SOL_USD;
  const start = last(token).c;
  if (state.godMode) {
    if (token.phase?.viral) return;
    const minimum = clamp(start * 1.35, VIRAL_MIN_CAP, VIRAL_MAX_CAP);
    const peak = minimum * Math.pow(VIRAL_MAX_CAP / minimum, Math.random());
    token.phase = { viral: true, entry, start, target: peak, elapsed: 0, duration: Math.floor(rand(7, 12)) };
    return;
  }
  const win = ratio > 50 || (ratio >= 30 && roll < ratio / 100);
  const target = entry * (win ? rand(1.16, 1.53) : rand(.55, .88));
  token.phase = { win, entry, target, start, elapsed: 0, duration: Math.floor(rand(13, 24)), protect: ratio < 30 };
  if (token.phase.protect && start > entry) {
    const bar = last(token);
    bar.c = entry;
    bar.l = Math.min(bar.l, entry);
    bar.h = Math.max(bar.h, entry);
  }
}

function organicMove(token, previous, time) {
  const age = Math.max(0, time - token.launched);
  const young = token.simLaunch && age < 300;
  const trend = token.simTrend;
  if (!trend || trend.until <= time) {
    const bias = pick([0, 0, 0, .008, -.011, .021, -.035]);
    token.simTrend = { until: time + BASE * Math.floor(rand(9, 37)), bias, heat: rand(.6, 1.8) };
  }
  const { bias, heat } = token.simTrend;
  const correction = previous > 5e6 ? -.019 : previous < 2400 ? .009 : 0;
  const youngHeat = young ? 1.85 : 1;
  token.momentum = clamp(token.momentum * .71 + rand(-.008, .008) * heat, -.034, .034);
  const jump = Math.random() < (young ? .15 : .032) ? pick([-.16, -.083, .069, .12, .22]) * rand(.6, 1.05) : 0;
  const change = (token.momentum + bias + rand(-.013, .013) * heat) * youngHeat + correction + jump;
  return { close: Math.max(950, previous * (1 + change)), activity: heat * youngHeat };
}

function controlledMove(token, previous) {
  const phase = token.phase;
  phase.elapsed++;
  const progress = Math.min(1, phase.elapsed / phase.duration);
  if (phase.viral) {
    const peak = clamp(phase.target, VIRAL_MIN_CAP, VIRAL_MAX_CAP);
    const cooldown = Math.max(0, phase.elapsed - phase.duration);
    const trend = cooldown ? peak * Math.max(.44, 1 - cooldown * .023) :
      phase.start * Math.pow(peak / phase.start, Math.pow(progress, 1.2));
    let close = trend * rand(.90, 1.08);
    if (phase.elapsed % 3 === 2) close = Math.min(close, previous * rand(.75, .94));
    if (phase.elapsed === phase.duration) close = peak;
    if (cooldown >= 24) token.phase = null;
    return { close: clamp(close, 950, peak), activity: (6 + 10 * progress) / (1 + cooldown * .16) };
  }
  const trend = phase.start + (phase.target - phase.start) * progress;
  const noise = phase.entry * (rand(-.024, .023) + Math.sin(phase.elapsed * 1.4) * .019);
  let close = previous + (trend - previous) * (progress < 1 ? .66 : .34) + noise;
  if (phase.elapsed === phase.duration) close = phase.target;
  if (phase.win && progress >= 1) close = Math.max(phase.entry * 1.03, close);
  if (phase.protect || (!phase.win && progress >= 1)) close = Math.min(phase.entry, close);
  return { close, activity: progress < 1 ? 1.7 : 1 };
}

function planCandle(token, time) {
  const previous = last(token).c;
  const { close, activity } = token.phase ? controlledMove(token, previous) : organicMove(token, previous, time);
  return { bar: candle(time, previous, close, activity * rand(.63, 1.4)), activity };
}

function appendCandle(token, bar) {
  token.candles.push(bar);
  if (token.candles.length > MAX_CANDLES) token.candles.shift();
}

function advanceToken(token, time = state.now) {
  const { bar, activity } = planCandle(token, time);
  appendCandle(token, bar);
  settleCandle(token, bar, activity);
}

function openLiveCandle(token) {
  const phase = token.phase;
  const { bar: target, activity } = planCandle(token, state.now);
  const open = target.o;
  const close = target.c;
  const reference = Math.min(open, close);
  const viral = Boolean(phase?.viral);
  const volatile = token.simLaunch || Math.random() < .18;
  const swing = reference * (viral ? rand(.16, .34) : volatile ? rand(.09, .25) : rand(.01, .05));
  const peak = phase?.viral ? Math.max(open, clamp(phase.target, VIRAL_MIN_CAP, VIRAL_MAX_CAP)) :
    phase?.protect || (phase && !phase.win && phase.elapsed >= phase.duration) ? Math.max(open, phase.entry) : Infinity;
  const high = Math.min(peak, Math.max(target.h, Math.max(open, close) + swing));
  const low = Math.max(950, Math.min(target.l, reference - swing * rand(.45, 1.15)));
  const middle = (open + close) / 2;
  const extremes = Math.random() < .5 ? [low, high] : [high, low];
  const quoteInterval = viral ? VIRAL_QUOTE_MS : NORMAL_QUOTE_MS;
  const quotes = viral ? viralQuotes(open, close, low, high, extremes) :
    [extremes[0], middle, extremes[1], middle + (close - middle) * .55];
  const bar = { t: target.t, o: open, h: open, l: open, c: open, v: 0, buys: 0, sells: 0 };
  appendCandle(token, bar);
  return { bar, quotes, quoteInterval, close, activity, volume: target.v };
}

function viralQuotes(open, close, low, high, extremes) {
  const count = Math.ceil(CANDLE_MS / VIRAL_QUOTE_MS) - 1;
  const firstSpike = Math.floor(rand(1, 5));
  const secondSpike = Math.floor(rand(6, count));
  return Array.from({ length: count }, (_, index) => {
    if (index === firstSpike) return extremes[0];
    if (index === secondSpike) return extremes[1];
    const progress = (index + 1) / (count + 1);
    const trend = open + (close - open) * progress;
    return clamp(trend + (high - low) * rand(-.37, .37), low, high);
  });
}

function settleCandle(token, bar, activity) {
  const { t: time, o: previous, c: close } = bar;
  const mean = Math.min(12, .95 * activity + Math.abs(close / previous - 1) * 10);
  const count = Math.floor(mean * rand(.2, 2.1) + Math.random());
  const direction = clamp(.5 + (close / previous - 1) * 4, .17, .83);
  const fills = Array.from({ length: count }, () => ({
    t: time, side: Math.random() < direction ? 'buy' : 'sell', trader: pick(HANDLES), cap: rand(bar.l, bar.h),
    total: 0,
  }));
  const weights = fills.map(() => .04 + Math.pow(Math.random(), 3.1));
  const weightSum = weights.reduce((sum, weight) => sum + weight, 0);
  fills.forEach((fill, index) => { fill.total = bar.v * weights[index] / weightSum / SOL_USD; });
  if (count === 0) bar.v = 0;
  bar.buys = fills.filter(item => item.side === 'buy').length;
  bar.sells = fills.length - bar.buys;
  token.tape.unshift(...fills);
  token.tape.length = Math.min(token.tape.length, 145);
}

function seedLaunch(record) {
  const entry = catalogById.get(record.id);
  if (!entry || state.tokens.some(token => token.id === record.id)) return;
  const base = 3400 + entry.seed % 2900;
  const token = {
    ...entry, launched: record.t, realLaunch: entry.launched, simLaunch: true,
    candles: [candle(record.t, base, base)], tape: [], liquidityRatio: .23 + (entry.seed % 14) / 100, momentum: 0, phase: null,
  };
  token.candles[0].v = 0;
  token.candles[0].buys = 0;
  token.candles[0].sells = 0;
  const steps = Math.min(260, Math.floor((state.now - record.t) / BASE));
  for (let step = 1; step <= steps; step++) advanceToken(token, record.t + step * BASE);
  if (last(token).t < state.now) advanceToken(token, state.now);
  launchMarkets.set(record.id, token);
}

function addLaunch(time) {
  const occupied = new Set(state.tokens.map(token => token.id));
  let entry = catalogTokens[state.launchCursor];
  while (entry && occupied.has(entry.id)) entry = catalogTokens[++state.launchCursor];
  if (!entry) return false;
  state.launchCursor++;
  const record = { id: entry.id, t: time };
  state.launchFeed.unshift(record);
  seedLaunch(record);
  if (state.launchFeed.length > LAUNCH_FEED_SIZE) launchMarkets.delete(state.launchFeed.pop().id);
  return true;
}

function tickLaunches() {
  for (const token of launchMarkets.values()) advanceToken(token);
  if (state.launchPaused || state.now < state.nextLaunchAt) return;
  state.nextLaunchAt = state.now + LAUNCH_DELAY;
  addLaunch(state.now);
}

function pauseLaunches() {
  state.launchPaused = !state.launchPaused;
  if (!state.launchPaused) state.nextLaunchAt = state.now + BASE;
  save();
  renderLaunches();
}

function renderLaunches() {
  el('pause-launches').textContent = state.launchPaused ? 'Resume feed' : 'Pause feed';
  el('pause-launches').setAttribute('aria-pressed', String(state.launchPaused));
  const exhausted = state.launchCursor >= catalogTokens.length;
  el('launch-status').innerHTML = state.launchPaused ? 'Paused' : exhausted ? 'Launch pool exhausted' : '<i></i> Auto updating';
  const table = el('launch-table');
  if (table.contains(document.activeElement)) return;
  const active = new Map(state.tokens.map(token => [token.id, token]));
  table.innerHTML = state.launchFeed.map(record => {
    const token = active.get(record.id) ?? launchMarkets.get(record.id) ?? catalogById.get(record.id);
    if (!token) return '';
    const { cap, liquidity, volume, buyCount, sellCount } = stats(token);
    const label = token.phase?.viral ? '<span class="launch-tag viral">Viral</span>' : '<span class="launch-tag">New</span>';
    return '<tr><td class="pair-cell">' + tokenLink(token) + '</td><td>' + accountAge(record.t) + ' ago</td><td>' + short(cap) +
      '</td><td>' + short(liquidity) + '</td><td>' + short(volume) + '</td><td><span class="up">' + buyCount + '</span> / <span class="down">' +
      sellCount + '</span></td><td>' + label + '</td><td><button class="quick-button" data-token="' + esc(record.id) + '">Trade</button></td></tr>';
  }).join('') || empty(8, 'New launches will appear here.');
}

function stats(token, duration = 300) {
  if (!token.candles) {
    const span = Math.sqrt(duration / 300);
    const buyCount = Math.round((12 + token.seed % 69) * span);
    const sellCount = Math.round((8 + (token.seed >>> 8) % 59) * span);
    const volume = (280 + (token.seed >>> 4) % 18200) * span;
    const change = ((token.seed >>> 11) % 2050 - 880) * span / 100;
    return { cap: token.cap, volume, change, buyCount, sellCount, liquidity: token.cap * (.18 + token.seed % 15 / 100) };
  }
  const recent = token.candles.slice(-(duration / BASE + 1));
  const cap = last(token).c;
  const volume = recent.reduce((n, c) => n + c.v, 0);
  const change = (cap / recent[0].c - 1) * 100;
  const buys = token.tape.filter(item => item.t >= state.now - duration && item.side === 'buy');
  const sells = token.tape.filter(item => item.t >= state.now - duration && item.side === 'sell');
  const byTime = new Map();
  for (const fill of [...buys, ...sells]) {
    const counts = byTime.get(fill.t) ?? [0, 0];
    counts[fill.side === 'buy' ? 0 : 1]++;
    byTime.set(fill.t, counts);
  }
  const buyCount = recent.reduce((n, bar) => n + (bar.buys ?? byTime.get(bar.t)?.[0] ?? 0), 0);
  const sellCount = recent.reduce((n, bar) => n + (bar.sells ?? byTime.get(bar.t)?.[1] ?? 0), 0);
  return { cap, volume, change, buys, sells, buyCount, sellCount, liquidity: cap * token.liquidityRatio };
}

function icon(token, large = false) {
  const initials = [...token.symbol].filter(char => /[\p{L}\p{N}]/u.test(char)).slice(0, 2).join('').toUpperCase() || '·';
  const photoIndex = catalogById.get(token.id)?.photoIndex;
  let artwork = '';
  if (photoIndex !== undefined) {
    const sheet = Math.floor(photoIndex / 256);
    const local = photoIndex % 256;
    const left = local % 16 * 100 / 15;
    const top = Math.floor(local / 16) * 100 / 15;
    artwork = '<span class="token-art" style="background-image:url(icons/catalog-' + sheet + '.webp);background-position:' + left + '% ' + top + '%"></span>';
  } else if (token.image) {
    artwork = '<img alt="" ' + (large ? '' : 'loading="lazy" ') + 'decoding="async" src="icons/' + esc(token.image) + '.webp" onerror="this.remove()">';
  }
  return '<span class="icon ' + (large ? 'large' : '') + '" style="--token:' + esc(token.color) + '" aria-hidden="true">' + esc(initials) + artwork + '</span>';
}
function tokenName(token) {
  return '<span class="name"><strong>' + esc(token.symbol) + '</strong><small>' + esc(token.name) + '</small></span>';
}
function tokenLink(token) {
  return '<button class="token-link" aria-label="' + esc(token.symbol + ' ' + token.name) + '" data-token="' + esc(token.id) + '">' + icon(token) + tokenName(token) + '</button>';
}
function filtered(query) {
  const value = query.trim().toLowerCase();
  return (value ? marketDirectory() : state.tokens).filter(token => (token.symbol + ' ' + token.name + ' ' + token.id).toLowerCase().includes(value));
}
function renderMarkets() {
  const input = el('side-search');
  const menu = el('markets');
  const focused = menu.contains(document.activeElement);
  if (!focused) {
    const list = filtered(input.value).slice(0, 8);
    menu.innerHTML = list.map(token => {
      const { cap, change } = stats(token);
      return '<button data-token="' + esc(token.id) + '" class="market-item ' + (token.id === selected ? 'active' : '') + '">' +
        icon(token) + tokenName(token) + '<span class="market-numbers"><b>' + short(cap) + '</b><small class="' + cls(change) + '">' + pct(change) + '</small></span></button>';
    }).join('') || '<p class="empty">No matching tokens</p>';
  }
  menu.hidden = !searchOpen;
  input.setAttribute('aria-expanded', searchOpen);
  el('ticker').innerHTML = state.tokens.slice(0, 8).map(token => {
    const { change } = stats(token);
    return '<button data-token="' + esc(token.id) + '"><b>' + esc(token.symbol) + '</b><span class="' + cls(change) + '">' + pct(change) + '</span></button>';
  }).join('');
}
function metric(label, value) {
  return '<div><span>' + label + '</span><b>' + value + '</b></div>';
}
function row(label, value, style = '') {
  return '<div class="position-row"><span>' + label + '</span><b class="' + style + '">' + value + '</b></div>';
}
function renderQuote(cap, change) {
  el('quote').textContent = short(cap);
  el('quote-change').textContent = pct(change) + ' · 5m';
  el('quote-change').className = cls(change);
}

function renderTerminal() {
  const token = current();
  const { cap, volume, change, buys, sells, buyCount, sellCount, liquidity } = stats(token);
  if (el('token-title').dataset.token !== token.id) {
    el('token-title').dataset.token = token.id;
    el('token-title').innerHTML = icon(token, true) + '<div><h1>' + esc(token.symbol) + '</h1><p>' + esc(token.name) + ' / SOL <span class="launch-tag viral" id="viral-badge" hidden>Viral</span></p></div>';
  }
  el('viral-badge').hidden = !token.phase?.viral;
  renderQuote(cap, change);
  el('metrics').innerHTML = metric('Price (USD)', usd(cap / SUPPLY)) + metric('Liquidity', short(liquidity)) + metric('Volume · 5m', short(volume)) + metric('Trades · 5m', buyCount + sellCount) + metric('Supply', '1B') + metric('ATH', short(Math.max(...token.candles.map(bar => bar.h))));
  const buyFlow = buys.reduce((total, item) => total + item.total, 0);
  const sellFlow = sells.reduce((total, item) => total + item.total, 0);
  const buyShare = buyFlow + sellFlow ? buyFlow / (buyFlow + sellFlow) * 100 : 50;
  const buyUSD = volume * buyShare / 100;
  const sellUSD = volume - buyUSD;
  const net = buyUSD - sellUSD;
  el('flow').innerHTML = '<div class="rail-metrics">' + metric('5m Vol', short(volume)) +
    metric('Buys', '<span class="up">' + buyCount + ' / ' + short(buyUSD) + '</span>') +
    metric('Sells', '<span class="down">' + sellCount + ' / ' + short(sellUSD) + '</span>') +
    metric('Net Vol', '<span class="' + cls(net) + '">' + (net < 0 ? '−' : '+') + short(Math.abs(net)) + '</span>') +
    '</div><div class="flow-bar"><span style="width:' + buyShare + '%"></span><span style="width:' + (100 - buyShare) + '%"></span></div>';
  renderTokenInfo(token);
  renderPending(token);
  renderPosition(token);
  renderOrder(token);
  renderTape(token);
  drawChart();
}
function renderPosition(token) {
  const pos = state.positions[token.id];
  const value = pos ? price(token) * pos.qty : 0;
  const pnl = value - (pos?.cost ?? 0);
  const trades = state.ledger.filter(item => item.id === token.id);
  const bought = trades.reduce((total, item) => total + (item.side === 'buy' ? item.total : 0), 0);
  const sold = trades.reduce((total, item) => total + (item.side === 'sell' ? item.total : 0), 0);
  const totalPnL = pnl + trades.reduce((total, item) => total + (item.pnl ?? 0), 0);
  el('position-summary').innerHTML = metric('Bought', solValue(bought, 'up')) + metric('Sold', solValue(sold, 'down')) +
    metric('Holding', solValue(value)) + metric('PnL', solValue(totalPnL, cls(totalPnL), true));
  el('position-details').hidden = !pos;
  el('callout-value').textContent = usd(value * SOL_USD);
  if (!pos) return;
  el('position').innerHTML = row('Holdings', fixed(pos.qty, 3) + ' ' + esc(token.symbol)) + row('Cost basis', sol(pos.cost)) +
    row('Current value', sol(value)) + row('Unrealized P&L', signed(pnl, 6) + ' SOL (' + pct(pnl / pos.cost * 100) + ')', cls(pnl));
}
function solValue(value, tone = '', withSign = false) {
  return '<span class="inline-sol ' + tone + '">' + SOL_LOGO + ' ' + (withSign ? signed(value, 4) : fixed(value, 4)) + '</span>';
}
function renderTokenInfo(token) {
  if (el('info-token').dataset.token === token.id) return;
  el('info-token').dataset.token = token.id;
  // Deterministic holder figures keep this paper profile stable across refresh.
  const key = [...token.id].reduce((hash, char) => (Math.imul(hash, 33) + char.charCodeAt(0)) >>> 0, 5381);
  const fraction = offset => ((key >>> offset) & 255) / 255;
  const holders = 450 + Math.round(fraction(2) * 2900);
  const pros = Math.round(holders * (.17 + fraction(11) * .32));
  el('token-cards').innerHTML = metric('Tax % ⓘ', '％ 0%') + metric('Audit ⓘ', '<span class="up">◇ Paper</span>');
  el('trader-cards').innerHTML = metric('Top 10 H.', '<span class="down">♙ ' + fixed(12 + fraction(0) * 17, 2) + '%</span>') +
    metric('Dev H.', '<span class="up">⬡ 0%</span>') + metric('Snipers H.', '<span class="up">◎ 0%</span>') +
    metric('Insiders', '<span class="up">♙ ' + fixed(fraction(5) * 6, 2) + '%</span>') +
    metric('Bundlers', '<span class="down">♧ ' + fixed(2 + fraction(8) * 10, 2) + '%</span>') +
    metric('Fresh Wallets', '<span class="up">◇ ' + fixed(fraction(14) * 4, 2) + '%</span>') +
    metric('Pro Traders Holding', '<span class="up">♙ ' + fixed(26 + fraction(19) * 29, 2) + '%</span>') +
    metric('Holders', '♙ ' + fixed(holders, 0)) + metric('Pro Traders', '♙ ' + fixed(pros, 0));
  el('audit-cards').innerHTML = metric('Mint Auth', '<span class="up">◈ No</span>') + metric('Freeze Auth', '<span class="up">✣ No</span>') +
    metric('Transfer Fee', '<span class="up">％ No</span>') + metric('Transfer Hook', '<span class="up">◎ No</span>');
  renderRelated(token);
}
function renderRelated(token) {
  el('info-related').innerHTML = marketDirectory().filter(other => other.id !== token.id)
    .sort((left, right) => Number(Boolean(right.image) === Boolean(token.image)) - Number(Boolean(left.image) === Boolean(token.image)))
    .slice(0, 6).map(tokenLink).join('');
}
function orderAmount(token, mark = price(token)) {
  if (side === 'sell' && sellPresetPercent !== null) {
    return (state.positions[token.id]?.qty ?? 0) * (sellPresetPercent / 100);
  }
  const entered = Number(el('amount').value);
  if (orderCurrency !== 'usd') return entered;
  return side === 'buy' ? entered / SOL_USD : entered / (mark * SOL_USD);
}
function renderOrder(token = current()) {
  const qty = state.positions[token.id]?.qty ?? 0;
  el('rail-wallet').textContent = fixed(state.balance, 4);
  el('group-label').textContent = state.walletGroup || 'Create a wallet group';
  el('available').textContent = 'Available ' + (side === 'buy' ? sol(state.balance) : fixed(qty, 4));
  el('unit').textContent = orderCurrency === 'usd' ? '$' : (side === 'buy' ? 'SOL' : token.symbol);
  el('execute').textContent = (side === 'buy' ? 'Buy ' : 'Sell ') + token.symbol;
  el('execute').classList.toggle('sell', side === 'sell');
  el('estimate-label').textContent = side === 'buy' ? 'Est. tokens' : 'Est. proceeds';
  const limit = Number(el('limit-price').value);
  const mark = orderMode === 'limit' && limit > 0 ? limit / SOL_USD : price(token);
  const quantity = orderAmount(token, mark);
  if (side === 'sell' && sellPresetPercent !== null) {
    const amount = el('amount');
    const display = String(orderCurrency === 'usd' ? quantity * mark * SOL_USD : quantity);
    if (amount.value !== display) amount.value = display;
  }
  el('estimate').textContent = quantity > 0 ? (side === 'buy' ? fixed(quantity / mark, 2) : sol(quantity * mark)) : '—';
}
function renderPresets() {
  const usdOrder = orderCurrency === 'usd';
  const options = side === 'buy' ? (usdOrder ? USD_PRESET_GROUPS : BUY_PRESET_GROUPS)[presetGroup] : [25, 50, 75, 100];
  el('presets').innerHTML = options.map(n => '<button type="button" data-preset="' + n + '">' +
    (side === 'buy' ? usdOrder ? '$' + n : n + ' SOL' : n + '%') + '</button>').join('') +
    '<button type="button" id="custom-amount" title="Custom amount" aria-label="Custom amount">✎</button>';
}
function renderPending(token) {
  const list = el('pending-orders');
  if (list.contains(document.activeElement)) return;
  const pending = state.pendingOrders.filter(order => order.token === token.id);
  list.hidden = pending.length === 0;
  list.innerHTML = pending.map(order => '<div class="pending-line"><span>' +
    (order.side === 'buy' ? 'Buy' : 'Sell') + ' at ' + usd(order.limit) + '</span><button type="button" data-cancel-order="' +
    order.id + '" aria-label="Cancel limit order">×</button></div>').join('');
}
function renderTape(token) {
  const fills = tapeMode === 'market' ? token.tape : state.ledger.filter(fill => fill.id === token.id);
  const status = el('tape-status');
  status.hidden = tapeMode !== 'market';
  el('tape').innerHTML = fills.slice(0, 22).map(item => {
    const name = item.trader ?? 'You';
    return '<tr><td>' + utc(item.t) + '</td><td class="' + (item.side === 'buy' ? 'up' : 'down') + '">' + (item.side === 'buy' ? 'Buy' : 'Sell') +
      '</td><td><span class="trader-dot">' + esc(name[0].toUpperCase()) + '</span>' + esc(name) + '</td><td class="right">' + short(item.cap) + '</td><td class="right">' + fixed(item.total, 5) + '</td></tr>';
  }).join('') || empty(5, 'Your filled orders will appear here.');
}
function spark(token, change) {
  const interval = Math.max(5, Math.round(statsWindow / 12 / 5) * 5);
  const data = token.candles ? group(token.candles.slice(-(statsWindow / BASE + 1)), interval).map(c => c.c) :
    Array.from({ length: 16 }, (_, i) => 60 + Math.sin(i * .65 + token.seed % 17) * 7 + ((token.seed >>> i) % 11) + change * i / 12);
  const min = Math.min(...data), max = Math.max(...data);
  const points = data.map((c, i) => (i * 93 / Math.max(1, data.length - 1)).toFixed(1) + ',' + (28 - 25 * (c - min) / (max - min || 1)).toFixed(1)).join(' ');
  return '<svg class="spark ' + cls(change) + '" viewBox="0 0 95 32" aria-hidden="true"><polygon points="0,32 ' + points + ' 93,32" fill="currentColor" opacity=".1"/><polyline fill="none" stroke="currentColor" stroke-width="1.45" points="' + points + '"/></svg>';
}
function ageLabel(token) {
  const launched = token.simLaunch ? token.launched : token.realLaunch ?? token.launched;
  const clock = token.fromCatalog && !token.simLaunch ? Date.now() / 1000 : state.now;
  const minutes = Math.max(0, Math.floor((clock - launched) / 60));
  return minutes >= 1440 ? Math.floor(minutes / 1440) + 'd' : minutes >= 60 ? Math.floor(minutes / 60) + 'h' : minutes ? minutes + 'm' : '<1m';
}
function renderDiscover() {
  if (el('discover-table').contains(document.activeElement)) return;
  const quickAmount = Number(el('quick-buy').value);
  const markets = sourceFilter === 'active' ? state.tokens : marketDirectory();
  const tokens = markets.filter(matchesMarketSource)
    .map(token => ({ token, ...stats(token, statsWindow) }));
  tokens.sort((a, b) => sort === 'new' ? (b.token.realLaunch ?? b.token.launched) - (a.token.realLaunch ?? a.token.launched) :
    sort === 'change' ? Math.abs(b.change) - Math.abs(a.change) : b[sort] - a[sort]);
  const pages = Math.max(1, Math.ceil(tokens.length / PAGE_SIZE));
  catalogPage = clamp(catalogPage, 0, pages - 1);
  const from = catalogPage * PAGE_SIZE;
  el('catalog-count').textContent = (tokens.length ? (from + 1) + '–' + Math.min(from + PAGE_SIZE, tokens.length) : '0') + ' of ' + fixed(tokens.length, 0) + ' markets';
  el('catalog-page').textContent = (catalogPage + 1) + ' / ' + pages;
  el('catalog-prev').disabled = catalogPage === 0;
  el('catalog-next').disabled = catalogPage === pages - 1;
  el('discover-table').innerHTML = tokens.slice(from, from + PAGE_SIZE).map(({ token, cap, change, liquidity, volume, buyCount, sellCount }) => {
    const count = buyCount + sellCount;
    const share = count ? buyCount / count * 100 : 0;
    const traderCount = token.tape ? new Set(token.tape.filter(item => item.t >= state.now - statsWindow).map(item => item.trader)).size : Math.min(count, 8 + token.seed % 24);
    return '<tr><td class="pair-cell"><button class="token-link pair-link" aria-label="' + esc(token.symbol + ' ' + token.name) + '" data-token="' + esc(token.id) + '">' +
      icon(token) + '<span class="name"><span class="pair-title"><strong>' + esc(token.symbol) + '</strong> <small>' + esc(token.name) +
      '</small></span><span class="pair-meta"><span>' + esc(ageLabel(token)) + '</span><span class="source-dot ' + (token.image ? 'from-pump' : '') +
      '">' + (token.image ? '◈' : '✦') + '</span><span>' + (token.image ? 'Pump.fun' : 'Generated') + '</span></span><span class="pair-stats">' + SOL_LOGO + ' ' +
      fixed(volume / SOL_USD, 2) + ' <span class="muted">◉</span> ' + traderCount + '</span></span></button></td><td class="trend-cell">' +
      spark(token, change) + '</td><td class="cap-cell"><b>' + short(cap) + '</b><small class="' + cls(change) + '">' + pct(change) +
      '</small></td><td>' + short(liquidity) + '</td><td>' + short(volume) + '</td><td><b>' + count +
      '</b><small><span class="up">' + buyCount + '</span><span class="muted"> / </span><span class="down">' + sellCount +
      '</span></small></td><td class="flow-cell"><div class="token-info"><span class="up" title="Buy percentage">↑ ' + Math.round(share) +
      '%</span><span class="down" title="Sell percentage">↓ ' + (count ? 100 - Math.round(share) : 0) + '%</span><span title="Active traders">♙ ' + traderCount +
      '</span><span title="Liquidity to market-cap ratio">◇ ' + fixed(liquidity / cap * 100, 2) +
      '%</span><span title="Turnover in SOL">' + SOL_LOGO + ' ' + fixed(volume / SOL_USD, 2) + '</span><span title="Token supply">◎ 1B</span></div></td><td class="action-col"><button class="quick-button" data-quick="' +
      esc(token.id) + '">' + (quickAmount >= .0001 ? 'Buy ' + sol(quickAmount) : 'Buy 0 SOL') + '</button></td></tr>';
  }).join('') || empty(8, sourceFilter === 'tracked' ? 'Open a token chart and click the star to track it.' : 'No matching tokens');
}
function group(candles, seconds) {
  const groups = [];
  for (const bar of candles) {
    const t = Math.floor(bar.t / seconds) * seconds;
    const entry = groups.at(-1);
    if (!entry || entry.t !== t) {
      groups.push({ ...bar, t });
    } else {
      entry.h = Math.max(entry.h, bar.h);
      entry.l = Math.min(entry.l, bar.l);
      entry.c = bar.c;
      entry.v += bar.v;
    }
  }
  return groups;
}
function drawChart() {
  const canvas = el('chart');
  const width = canvas.clientWidth, height = canvas.clientHeight;
  if (!width || !height) return;
  const dpr = window.devicePixelRatio || 1;
  const pixelsWide = Math.round(width * dpr), pixelsHigh = Math.round(height * dpr);
  if (canvas.width !== pixelsWide || canvas.height !== pixelsHigh) {
    canvas.width = pixelsWide;
    canvas.height = pixelsHigh;
  }
  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, width, height);
  const right = width - (chartValue === 'price' ? 78 : 65), bottom = height - 25, top = 30;
  const showVolume = el('volume').checked;
  const volumeHeight = showVolume ? Math.round(height * .15) : 0;
  const priceBottom = bottom - volumeHeight;
  const token = current();
  const grouped = group(token.candles, frame);
  const count = visibleCandles(grouped.length);
  const first = fromLaunch ? 0 : Math.max(0, grouped.length - count - Math.round(candleOffset));
  const data = grouped.slice(first, first + count);
  el('chart-scale').textContent = count + (count === 1 ? ' candle' : ' candles');
  const pos = state.positions[token.id];
  const basis = pos ? pos.cost / pos.qty * SUPPLY * SOL_USD : null;
  const prices = data.flatMap(bar => [bar.h, bar.l]);
  if (basis !== null) prices.push(basis);
  const rawMin = Math.min(...prices), rawMax = Math.max(...prices);
  const pad = Math.max((rawMax - rawMin) * .12, rawMax * .002);
  const min = Math.max(0, rawMin - pad), max = rawMax + pad;
  const y = value => top + (max - value) / (max - min) * (priceBottom - top);
  const spread = width >= 1450 ? .20 : .39;
  const zoomedSpread = clamp(spread * Math.pow(1 / zoom, .18), spread, .75);
  const step = Math.min(52, right * zoomedSpread / count);
  const startX = Math.max(5, right * (width >= 1450 ? .68 : .80) - step * count);
  const x = index => startX + step * (index + .5);
  chartWindow = { first, count, total: grouped.length, x0: x(0), step };
  const chartNumber = value => chartValue === 'price' ? usd(value / SUPPLY) : short(value);
  const latest = data.at(-1);
  const volumeMax = Math.max(...data.map(bar => bar.v), 1);
  ctx.font = '10px ui-monospace, monospace';
  const horizontalLines = clamp(Math.floor(height / 33), 6, 23);
  for (let i = 0; i <= horizontalLines; i++) {
    const value = max - (max - min) * i / horizontalLines;
    const gy = Math.round(y(value)) + .5;
    line(0, gy, right, gy, '#252837');
    ctx.fillStyle = '#9198b2';
    ctx.fillText(chartNumber(value), right + 5, gy + 3);
  }
  const spacing = Math.max(1, Math.ceil((width < 580 ? 74 : 101) / step));
  for (let i = -(Math.floor(startX / (spacing * step)) * spacing); x(i) < right - 30; i += spacing) {
    const gx = x(i);
    line(gx, top - 5, gx, bottom, '#22252b');
    ctx.fillStyle = '#9198a5';
    ctx.fillText(utc(data[0].t + i * frame, frame <= 15), Math.max(2, gx - 15), height - 8);
  }
  line(right + .5, 0, right + .5, bottom, '#2b3042');
  line(0, bottom + .5, width, bottom + .5, '#2b3042');
  if (showVolume) line(0, priceBottom + .5, right, priceBottom + .5, '#252837');
  data.forEach((bar, i) => {
    const gx = x(i), positive = bar.c >= bar.o;
    const color = positive ? '#24be97' : '#e75872';
    const candleWidth = Math.max(1, step * .64);
    line(gx, y(bar.h), gx, y(bar.l), color);
    ctx.fillStyle = color;
    ctx.fillRect(gx - candleWidth / 2, Math.min(y(bar.o), y(bar.c)), candleWidth, Math.max(1, Math.abs(y(bar.o) - y(bar.c))));
    if (showVolume) {
      const v = (bar.v / volumeMax) * (volumeHeight - 3);
      ctx.globalAlpha = .34;
      ctx.fillRect(gx - candleWidth / 2, bottom - v, candleWidth, v);
      ctx.globalAlpha = 1;
    }
  });
  if (el('markers').checked) {
    const byCandle = new Map();
    for (const item of token.tape) {
      const slot = Math.floor(item.t / frame) * frame;
      const entries = byCandle.get(slot) ?? [];
      if (item.total >= .22 && entries.length < 4) entries.push(item);
      byCandle.set(slot, entries);
    }
    const tags = ['#d5a525', '#526cde', '#378878', '#7762a8', '#647782'];
    const radius = width >= 1450 ? 9 : 6;
    ctx.font = 'bold ' + (radius + 1) + 'px system-ui, sans-serif';
    ctx.textAlign = 'center';
    data.forEach((bar, i) => {
      const entries = byCandle.get(bar.t) ?? [];
      entries.forEach((item, j) => {
        const high = item.side === 'buy' ? bar.h : Math.max(bar.o, bar.c);
        const markerY = clamp(y(high) - 10 - j * (radius * 1.7), top + radius, priceBottom - radius);
        const markerX = x(i) + (j % 2 === 0 ? -1 : 4);
        const color = item.side === 'buy' ? '#3bbb9c' : '#d95d74';
        ctx.beginPath();
        ctx.arc(markerX, markerY, radius, 0, Math.PI * 2);
        ctx.fillStyle = tags[HANDLES.indexOf(item.trader) % tags.length] ?? tags[4];
        ctx.fill();
        ctx.strokeStyle = color;
        ctx.stroke();
        ctx.fillStyle = '#f7f7f7';
        ctx.fillText(item.trader.slice(0, 2).toUpperCase(), markerX, markerY + 3);
      });
    });
    ctx.textAlign = 'left';
    ctx.font = '10px ui-monospace, monospace';
  }
  if (basis !== null) {
    const by = y(basis);
    line(0, by, right, by, '#a698ff', [5, 4]);
    ctx.fillStyle = '#a698ff';
    ctx.fillText('ENTRY', Math.max(2, right - 39), by - 4);
  }
  const quoteColor = latest.c >= latest.o ? '#41d7a6' : '#f36b87';
  const qy = y(latest.c);
  line(0, qy, right, qy, quoteColor, [3, 4]);
  ctx.fillStyle = quoteColor;
  ctx.fillRect(right + 1, qy - 8, width - right - 1, 16);
  ctx.fillStyle = '#11141e';
  ctx.fillText(chartNumber(latest.c), right + 5, qy + 3);
  let focus = latest;
  if (mouse && mouse.x < right && mouse.y >= top && mouse.y < bottom) {
    const idx = clamp(Math.round((mouse.x - x(0)) / step), 0, data.length - 1);
    focus = data[idx];
    line(x(idx), top, x(idx), bottom, '#8886a5', [3, 3]);
    line(0, mouse.y, right, mouse.y, '#8886a5', [3, 3]);
  }
  el('ohlc').textContent = token.symbol + ' / USD  ·  ' + (frame >= 60 ? frame / 60 + 'm' : frame + 's') + '   O ' + chartNumber(focus.o) + '   H ' + chartNumber(focus.h) + '   L ' + chartNumber(focus.l) + '   C ' + chartNumber(focus.c);
  function line(x1, y1, x2, y2, color, dash = []) {
    ctx.strokeStyle = color;
    ctx.setLineDash(dash);
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
    ctx.setLineDash([]);
  }
}

function render() {
  el('wallet').textContent = state.balance.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 4 });
  renderHeaderStar();
  renderMarkets();
  if (view === 'terminal') renderTerminal();
  if (view === 'discover') renderDiscover();
  if (view === 'portfolio') renderPortfolio();
  if (view === 'launches') renderLaunches();
  el('clock').textContent = utc(state.now) + ' UTC';
  el('chart-clock').textContent = utc(state.now) + ' UTC';
}

function matchesMarketSource(token) {
  if (sourceFilter === 'tracked') return state.trackedMarkets.includes(token.id);
  if (sourceFilter === 'pump') return Boolean(token.image);
  if (sourceFilter === 'generated') return !token.image;
  return true;
}
function syncMarketFilters() {
  for (const button of all('.market-tabs [data-sort]')) button.classList.toggle('active', button.dataset.sort === sort);
  for (const button of all('.market-filter [data-source]')) button.classList.toggle('active', button.dataset.source === sourceFilter);
}
function openHeaderMarket(route, filter, updateHash = true) {
  headerRoute = route;
  sourceFilter = route === 'trackers' ? 'tracked' : filter || 'all';
  sort = route === 'pulse' ? 'volume' : 'new';
  catalogPage = 0;
  syncMarketFilters();
  navigate('discover', updateHash);
}
function renderHeaderStar() {
  const onChart = view === 'terminal';
  const tracked = onChart && state.trackedMarkets.includes(selected);
  const button = el('header-star');
  const label = onChart ? (tracked ? 'Untrack token' : 'Track token') : 'Open tracked markets';
  button.textContent = tracked ? '★' : '☆';
  button.setAttribute('aria-label', label);
  button.title = label;
  if (onChart) button.setAttribute('aria-pressed', String(tracked));
  else button.removeAttribute('aria-pressed');
}
function navigate(next, updateHash = true) {
  if (next === 'pulse' || next === 'trackers') {
    openHeaderMarket(next, undefined, updateHash);
    return;
  }
  view = ['terminal', 'discover', 'portfolio', 'launches'].includes(next) ? next : 'discover';
  for (const page of ['terminal', 'discover', 'portfolio', 'launches']) el(page).hidden = page !== view;
  for (const button of all('nav [data-view], nav [data-header-route]')) {
    const active = button.dataset.view === view || (view === 'discover' && button.dataset.headerRoute === headerRoute);
    button.classList.toggle('active', active);
    if (active) button.setAttribute('aria-current', 'page');
    else button.removeAttribute('aria-current');
  }
  const route = view === 'discover' ? headerRoute : view;
  if (updateHash && location.hash !== '#' + route) history.pushState(null, '', '#' + route);
  render();
}

function changeSide(next) {
  side = next;
  sellPresetPercent = null;
  for (const button of all('[data-side]')) {
    const active = button.dataset.side === side;
    button.classList.toggle('active', active);
    button.setAttribute('aria-pressed', active);
  }
  el('amount').value = '';
  el('trade-feedback').textContent = '';
  if (exitEditorToken !== current().id && !el('exit-editor').hidden) setExitEditor(true);
  renderPresets();
  renderOrder();
}

function toast(message) {
  clearTimeout(toastTimer);
  el('toast').textContent = message;
  el('toast').hidden = false;
  toastTimer = setTimeout(() => { el('toast').hidden = true; }, 2700);
}

function showRatio() {
  el('ratio').disabled = state.godMode;
  const ratio = state.ratio;
  el('ratio').value = ratio;
  el('ratio-value').textContent = ratio + '%';
  el('ratio-help').textContent = state.godMode ? 'God Mode controls new buys while it is on.' : ratio < 30 ? 'Below 30% · Price stays at or below your average entry while you hold.' :
    ratio > 50 ? 'Above 50% · The price reaches a profitable target after about 20–35 real seconds.' :
    ratio + '% chance of a profitable price path. At 50%, the odds are even.';
}

function openMarket(id, sell = false, showTrade = false) {
  const token = activateMarket(id);
  if (!token) return false;
  if (selected !== id) el('limit-price').value = '';
  selected = id;
  searchOpen = false;
  el('side-search').value = '';
  mouse = null;
  resetChartZoom();
  fromLaunch = false;
  if (sell || showTrade) setTradePanel(true);
  changeSide(sell ? 'sell' : 'buy');
  save();
  navigate('terminal');
  return true;
}

function launch() {
  const active = new Set(state.tokens.map(token => token.id));
  const options = catalogTokens.filter(token => !active.has(token.id));
  if (!options.length) return;
  openMarket(pick(options).id);
}

function turnCatalogPage(delta) {
  catalogPage += delta;
  el('discover-table').closest('.table-scroll').scrollTop = 0;
  renderDiscover();
}

function orderError(token, side, amount) {
  if (!Number.isFinite(amount) || amount <= 0) return 'Enter a positive amount.';
  if (side === 'buy') {
    if (amount < .0001) return 'Minimum order is 0.0001 SOL.';
    if (amount > state.balance) return 'Insufficient virtual SOL. Use Deposit to add funds.';
  } else if (amount > (state.positions[token.id]?.qty ?? 0) * (1 + 1e-12)) {
    return 'That exceeds your available token balance.';
  }
  return '';
}
function tradeFeedback(message) {
  el('trade-feedback').textContent = message;
}
function placeOrder(event) {
  event.preventDefault();
  const token = current();
  const limit = orderMode === 'limit' ? Number(el('limit-price').value) : null;
  if (orderMode === 'limit' && !(limit > 0 && Number.isFinite(limit))) {
    tradeFeedback('Enter a positive limit price.');
    return;
  }
  const amount = orderAmount(token, limit === null ? price(token) : limit / SOL_USD);
  const error = orderError(token, side, amount);
  if (error) {
    tradeFeedback(error);
    return;
  }
  if (limit !== null) {
    state.pendingOrders.push({ id: ++state.orderSequence, token: token.id, side, amount, limit });
    tradeFeedback('Limit order placed at ' + usd(limit));
    save();
    renderPending(token);
  } else {
    executeOrder(token, side, amount, tradeFeedback);
  }
  sellPresetPercent = null;
  el('amount').value = '';
  renderOrder();
}

function executeOrder(token, side, amount, feedback, refresh = true) {
  const error = orderError(token, side, amount);
  if (error) {
    feedback(error);
    return false;
  }
  const mark = price(token);
  const fill = { t: state.now, id: token.id, symbol: token.symbol, side, cap: last(token).c };
  if (side === 'buy') {
    const pos = state.positions[token.id] ?? { qty: 0, cost: 0 };
    pos.qty += amount / mark;
    pos.cost += amount;
    state.balance = Math.max(0, state.balance - amount);
    state.positions[token.id] = pos;
    startPhase(token, pos);
    fill.total = amount;
  } else {
    const pos = state.positions[token.id];
    const quantity = Math.min(amount, pos.qty);
    const proceeds = quantity * mark;
    const cost = pos.cost * (quantity / pos.qty);
    fill.pnl = proceeds - cost;
    fill.total = proceeds;
    state.balance += proceeds;
    if (pos.qty - quantity <= pos.qty * 1e-12) {
      delete state.positions[token.id];
      if (!token.phase?.viral) token.phase = null;
      delete state.exitOrders[token.id];
    } else {
      pos.qty -= quantity;
      pos.cost -= cost;
    }
  }
  state.ledger.unshift(fill);
  recordAccountEquity(true);
  feedback((side === 'buy' ? 'Bought ' : 'Sold ') + token.symbol + ' · ' + sol(fill.total) + (side === 'buy' && state.godMode ? ' · Viral rally' : ''));
  if (refresh) {
    save();
    render();
  }
  return true;
}

function processOrders() {
  let changed = false;
  state.pendingOrders = state.pendingOrders.filter(order => {
    const token = state.tokens.find(item => item.id === order.token);
    if (!token) { changed = true; return false; }
    const mark = price(token) * SOL_USD;
    if (order.side === 'buy' ? mark > order.limit : mark < order.limit) return true;
    changed = true;
    const filled = executeOrder(token, order.side, order.amount, () => {}, false);
    toast(filled ? 'Limit order filled · ' + token.symbol : 'Limit order canceled · insufficient balance');
    return false;
  });
  for (const token of state.tokens) {
    const targets = state.exitOrders[token.id];
    const position = state.positions[token.id];
    if (!targets || !position) continue;
    const change = (price(token) * position.qty / position.cost - 1) * 100;
    const profit = targets.profit && change >= targets.profit;
    const loss = targets.loss && change <= -targets.loss;
    if (!profit && !loss) continue;
    const label = profit ? 'Take profit' : 'Stop loss';
    if (executeOrder(token, 'sell', position.qty, () => {}, false)) {
      changed = true;
      toast(label + ' filled · ' + token.symbol);
    }
  }
  if (changed) save();
  return changed;
}

function setExitEditor(open) {
  const token = current();
  if (open && (exitEditorToken !== token.id || el('exit-editor').hidden)) {
    const targets = state.exitOrders[token.id];
    el('take-profit').value = targets?.profit || '';
    el('stop-loss').value = targets?.loss || '';
    exitEditorToken = token.id;
  }
  el('exit-editor').hidden = !open;
  el('take-profit').disabled = !open;
  el('stop-loss').disabled = !open;
  el('toggle-exits').setAttribute('aria-expanded', String(open));
}
function setOrderMode(mode) {
  orderMode = mode;
  for (const button of all('[data-mode]')) {
    const selectedMode = button.dataset.mode === mode;
    button.classList.toggle('active', selectedMode);
    button.setAttribute('aria-pressed', String(selectedMode));
  }
  el('limit-field').hidden = mode !== 'limit';
  el('limit-price').required = mode === 'limit';
  el('limit-price').disabled = mode !== 'limit';
  setExitEditor(mode === 'advanced');
  renderOrder();
}

document.addEventListener('click', event => {
  if (searchOpen && !event.target.closest('.global-search')) {
    searchOpen = false;
    el('markets').hidden = true;
    el('side-search').setAttribute('aria-expanded', 'false');
  }
  const button = event.target.closest('button, [data-view]');
  if (!button) return;
  const data = button.dataset;
  for (const details of all('.header-menu[open]')) details.open = false;
  if (data.headerRoute) openHeaderMarket(data.headerRoute, data.headerFilter);
  if (data.view) {
    event.preventDefault();
    navigate(data.view);
  }
  if (data.token) openMarket(data.token, data.exit !== undefined);
  if (data.quick) {
    const amount = Number(el('quick-buy').value);
    if (amount >= .0001) {
      if (amount > state.balance) {
        toast('Insufficient virtual SOL. Use Deposit to add funds.');
        return;
      }
      const token = activateMarket(data.quick);
      if (!token) return;
      button.blur();
      executeOrder(token, 'buy', amount, toast);
    } else {
      openMarket(data.quick, false, true);
    }
  }
  if (data.sort || data.window) {
    catalogPage = 0;
    if (data.sort) sort = data.sort;
    if (data.window) statsWindow = Number(data.window);
    const key = data.sort ? 'sort' : 'window';
    for (const item of all('.discover-tools [data-' + key + ']')) item.classList.toggle('active', item.dataset[key] === data[key]);
    if (data.sort && data.view) navigate('discover');
    else if (data.sort && view === 'discover') navigate('discover', false);
    else renderDiscover();
  }
  if (data.chartValue) {
    chartValue = data.chartValue;
    for (const item of all('[data-chart-value]')) item.classList.toggle('active', item === button);
    drawChart();
  }
  if (data.open) {
    if (data.open === 'settings') { el('god-mode').checked = state.godMode; showRatio(); }
    if (data.open === 'wallet-group') el('wallet-group-name').value = state.walletGroup || '';
    const dialog = el(data.open);
    if (!dialog.open) dialog.showModal();
  }
  if (data.close !== undefined) button.closest('dialog').close();
  if (data.side) changeSide(data.side);
  if (data.mode) setOrderMode(data.mode);
  if (data.info) {
    el('info-token').hidden = data.info !== 'token';
    el('info-related').hidden = data.info !== 'related';
    if (data.info === 'related') renderRelated(current());
    for (const item of all('[data-info]')) {
      item.classList.toggle('active', item === button);
      item.setAttribute('aria-pressed', String(item === button));
    }
  }
  if (data.cancelOrder) {
    state.pendingOrders = state.pendingOrders.filter(order => order.id !== Number(data.cancelOrder));
    button.blur();
    renderPending(current());
    save();
  }
  if (button.id === 'custom-amount') el('amount').focus();
  if (data.deposit) el('deposit-amount').value = data.deposit;
  if (data.presetGroup !== undefined) {
    presetGroup = Number(data.presetGroup);
    for (const item of all('[data-preset-group]')) {
      item.classList.toggle('active', item === button);
      item.setAttribute('aria-pressed', String(item === button));
    }
    renderPresets();
  }
  if (data.preset) {
    const preset = Number(data.preset);
    sellPresetPercent = side === 'sell' ? preset : null;
    if (side === 'buy') el('amount').value = preset;
    renderOrder();
  }
  if (data.source) {
    if (headerRoute === 'trackers') headerRoute = 'discover';
    sourceFilter = data.source;
    catalogPage = 0;
    for (const item of all('[data-source]')) item.classList.toggle('active', item === button);
    navigate('discover');
  }
  if (data.range) {
    chartRange = Number(data.range);
    fromLaunch = false;
    resetChartZoom();
    for (const item of all('[data-range]')) item.classList.toggle('active', item === button);
    drawChart();
  }
  if (data.frame) {
    frame = Number(data.frame);
    resetChartZoom();
    fromLaunch = false;
    for (const item of all('[data-frame]')) item.classList.toggle('active', item === button);
    drawChart();
  }
  if (data.tape) {
    tapeMode = data.tape;
    for (const item of all('[data-tape]')) item.classList.toggle('active', item === button);
    renderTape(current());
  }
});
for (const dialog of all('dialog')) {
  dialog.addEventListener('click', event => {
    if (event.target !== dialog) return;
    const bounds = dialog.getBoundingClientRect();
    if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) dialog.close();
  });
}
el('header-star').addEventListener('click', () => {
  if (view !== 'terminal') {
    openHeaderMarket('trackers');
    return;
  }
  const token = current();
  const index = state.trackedMarkets.indexOf(token.id);
  if (index === -1) state.trackedMarkets.push(token.id);
  else state.trackedMarkets.splice(index, 1);
  renderHeaderStar();
  toast(index === -1 ? token.symbol + ' added to Trackers' : token.symbol + ' removed from Trackers');
  save();
});
for (const menu of all('.header-menu')) {
  menu.addEventListener('toggle', () => {
    if (!menu.open) return;
    for (const other of all('.header-menu[open]')) if (other !== menu) other.open = false;
  });
  menu.addEventListener('keydown', event => {
    if (event.key === 'Escape' && menu.open) {
      menu.open = false;
      menu.querySelector('summary').focus();
    }
  });
}
document.addEventListener('click', event => {
  if (!event.target.closest('.header-menu')) for (const menu of all('.header-menu[open]')) menu.open = false;
});
el('amount').addEventListener('input', () => {
  sellPresetPercent = null;
  renderOrder();
});
el('limit-price').addEventListener('input', () => renderOrder());
el('unit').addEventListener('click', () => {
  orderCurrency = orderCurrency === 'usd' ? 'native' : 'usd';
  sellPresetPercent = null;
  el('amount').value = '';
  renderPresets();
  renderOrder();
});
el('trade-more').addEventListener('click', event => {
  const details = el('order-more-info');
  details.hidden = !details.hidden;
  event.currentTarget.setAttribute('aria-expanded', String(!details.hidden));
});
el('toggle-exits').addEventListener('click', () => setExitEditor(el('exit-editor').hidden));
el('save-exits').addEventListener('click', () => {
  const token = current();
  const fields = [el('take-profit'), el('stop-loss')];
  if (fields.some(field => !field.reportValidity())) return;
  const [profit, loss] = fields.map(field => Number(field.value));
  if (profit || loss) state.exitOrders[token.id] = { profit, loss };
  else delete state.exitOrders[token.id];
  save();
  tradeFeedback(profit || loss ? 'TP/SL saved for ' + token.symbol : 'TP/SL cleared');
  setExitEditor(false);
});
function renderCallouts() {
  const visible = el('markers').checked;
  const button = el('toggle-callouts');
  button.setAttribute('aria-pressed', String(!visible));
  button.querySelector('b').textContent = visible ? 'Hide callouts' : 'Show callouts';
}
el('toggle-callouts').addEventListener('click', () => {
  el('markers').checked = !el('markers').checked;
  renderCallouts();
  drawChart();
});
el('wallet-group-form').addEventListener('submit', event => {
  event.preventDefault();
  const name = el('wallet-group-name').value.trim();
  if (!name) return;
  state.walletGroup = name;
  el('wallet-group').close();
  renderOrder();
  save();
});
el('order').addEventListener('submit', placeOrder);
el('deposit-form').addEventListener('submit', event => {
  event.preventDefault();
  const amount = Number(el('deposit-amount').value);
  if (!Number.isFinite(amount) || amount < .0001 || amount > 100000) return;
  state.balance += amount;
  state.ledger.unshift({ t: state.now, side: 'deposit', symbol: 'SOL', total: amount });
  recordAccountEquity(true);
  el('deposit').close();
  save();
  render();
  toast('Added ' + sol(amount) + ' to your virtual balance');
});
el('pause-launches').addEventListener('click', pauseLaunches);
el('god-mode').addEventListener('change', event => {
  state.godMode = event.target.checked;
  save();
  showRatio();
});
el('ratio').addEventListener('input', () => {
  state.ratio = Number(el('ratio').value);
  showRatio();
  save();
});
const searchInput = el('side-search');
function openSearch() {
  searchOpen = true;
  renderMarkets();
}
searchInput.addEventListener('focus', openSearch);
searchInput.addEventListener('click', openSearch);
searchInput.addEventListener('input', openSearch);
document.addEventListener('keydown', event => {
  if (event.key === '/' && !event.target.closest('input,textarea,[contenteditable],dialog') && !document.querySelector('dialog[open]')) {
    event.preventDefault();
    searchInput.focus();
  }
  if (event.key === 'Escape' && searchOpen) {
    searchOpen = false;
    renderMarkets();
  }
  if (event.key === 'Enter' && event.target === searchInput && searchOpen) el('markets').querySelector('button')?.click();
});
el('quick-buy').addEventListener('input', renderDiscover);
el('discover-launch').addEventListener('click', launch);
el('catalog-prev').addEventListener('click', () => turnCatalogPage(-1));
el('catalog-next').addEventListener('click', () => turnCatalogPage(1));
el('volume').addEventListener('change', drawChart);
el('markers').addEventListener('change', () => { renderCallouts(); drawChart(); });
function visibleCandles(total) {
  return Math.min(total, Math.round(clamp(chartRange / frame * zoom, 3, 720)));
}
function changeChartZoom(factor, anchorX) {
  if (!chartWindow) return;
  const { first, count, total, x0, step } = chartWindow;
  const desiredCount = Math.round(count * factor);
  const target = clamp(desiredCount === count ? count + Math.sign(factor - 1) : desiredCount, Math.min(3, total), total);
  if (target === count) return;
  zoom = target * frame / chartRange;
  const nextCount = visibleCandles(total);
  if (Number.isFinite(anchorX) && !fromLaunch) {
    const fraction = count > 1 ? clamp((anchorX - x0) / (step * (count - 1)), 0, 1) : 1;
    const nextFirst = Math.round(first + fraction * (count - nextCount));
    candleOffset = clamp(total - nextCount - nextFirst, 0, total - nextCount);
  } else {
    candleOffset = clamp(candleOffset, 0, total - nextCount);
  }
  drawChart();
}
function resetChartZoom() {
  zoom = 1;
  candleOffset = 0;
}
for (const id of ['zoom-in', 'plot-plus']) el(id).addEventListener('click', () => changeChartZoom(.75));
for (const id of ['zoom-out', 'plot-minus']) el(id).addEventListener('click', () => changeChartZoom(1.33));
for (const id of ['zoom-reset', 'plot-reset']) el(id).addEventListener('click', () => { resetChartZoom(); drawChart(); });

const chartCanvas = el('chart');
chartCanvas.addEventListener('wheel', event => {
  if (event.deltaY === 0) return;
  event.preventDefault();
  const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? chartCanvas.clientHeight : 1;
  const factor = Math.exp(clamp(event.deltaY * unit / 430, -.65, .65));
  changeChartZoom(factor, event.clientX - chartCanvas.getBoundingClientRect().left);
}, { passive: false });

function pinchGeometry(touches) {
  const [first, second] = touches;
  return {
    distance: Math.hypot(first.clientX - second.clientX, first.clientY - second.clientY),
    x: (first.clientX + second.clientX) / 2 - chartCanvas.getBoundingClientRect().left,
  };
}
chartCanvas.addEventListener('touchstart', event => {
  if (event.touches.length !== 2) return;
  pinch = pinchGeometry(event.touches);
}, { passive: true });
chartCanvas.addEventListener('touchmove', event => {
  if (!pinch || event.touches.length !== 2) return;
  event.preventDefault();
  const next = pinchGeometry(event.touches);
  if (next.distance < 10 || Math.abs(next.distance - pinch.distance) < 10) return;
  changeChartZoom(pinch.distance / next.distance, next.x);
  pinch = next;
}, { passive: false });
chartCanvas.addEventListener('touchend', () => { pinch = null; });
chartCanvas.addEventListener('touchcancel', () => { pinch = null; });

function renderPanelControls() {
  const terminal = el('terminal');
  const expanded = terminal.classList.contains('chart-expanded');
  const tradeOpen = !expanded && !terminal.classList.contains('trade-collapsed');
  el('toggle-order').setAttribute('aria-expanded', String(tradeOpen));
  el('toggle-order').textContent = tradeOpen ? 'Hide trade' : 'Show trade';
  const expand = el('toggle-chart');
  const label = expanded ? 'Restore chart' : 'Expand chart';
  expand.setAttribute('aria-label', label);
  expand.setAttribute('aria-pressed', String(expanded));
  expand.title = label;
}
function setTradePanel(open) {
  el('terminal').classList.remove('chart-expanded');
  el('terminal').classList.toggle('trade-collapsed', !open);
  renderPanelControls();
  drawChart();
}
el('toggle-order').addEventListener('click', event => setTradePanel(event.currentTarget.getAttribute('aria-expanded') !== 'true'));
el('chart-first').addEventListener('click', () => {
  fromLaunch = !fromLaunch;
  el('chart-first').setAttribute('aria-pressed', String(fromLaunch));
  drawChart();
});
el('toggle-chart').addEventListener('click', () => {
  el('terminal').classList.toggle('chart-expanded');
  renderPanelControls();
  drawChart();
});
el('chart').addEventListener('pointermove', event => {
  const bounds = el('chart').getBoundingClientRect();
  mouse = { x: event.clientX - bounds.left, y: event.clientY - bounds.top };
  drawChart();
});
el('chart').addEventListener('pointerleave', () => { mouse = null; drawChart(); });
new ResizeObserver(drawChart).observe(el('chart'));
function openLocation() {
  const route = location.hash.slice(1);
  if (route === 'discover') openHeaderMarket(route, undefined, false);
  else navigate(route, false);
}
window.addEventListener('popstate', openLocation);
window.addEventListener('pagehide', save);
renderPresets();
bindPortfolio();
recordAccountEquity();
if (state.launchCursor === 0) {
  for (let i = 4; i >= 0; i--) addLaunch(state.now - i * 35);
} else {
  for (const record of state.launchFeed) seedLaunch(record);
}
openLocation();

let ticks = 0;
let candleElapsed = 0;
const liveCandles = new Map();

setInterval(() => {
  if (document.hidden) return;
  if (candleElapsed === 0) {
    state.now += BASE;
    for (const token of state.tokens) liveCandles.set(token, openLiveCandle(token));
  }

  candleElapsed += MARKET_STEP_MS;
  const candleClosed = candleElapsed === CANDLE_MS;
  const shownToken = view === 'terminal' ? current() : null;
  let quoteChanged = false;
  let shownQuoteChanged = false;
  for (const token of state.tokens) {
    const live = liveCandles.get(token);
    if (!live || (!candleClosed && candleElapsed % live.quoteInterval !== 0)) continue;
    const { bar, quotes, quoteInterval, close, activity, volume } = live;
    const quote = candleClosed ? close : quotes[candleElapsed / quoteInterval - 1];
    bar.c = token.phase?.protect ? Math.min(quote, token.phase.entry) : quote;
    quoteChanged = true;
    if (token === shownToken) shownQuoteChanged = true;
    bar.h = Math.max(bar.h, bar.c);
    bar.l = Math.min(bar.l, bar.c);
    if (candleClosed) {
      bar.v = volume;
      settleCandle(token, bar, activity);
    }
  }
  if (candleClosed) {
    liveCandles.clear();
    tickLaunches();
  }

  const ordersChanged = quoteChanged && processOrders();
  if (candleClosed) recordAccountEquity();
  if (candleClosed || ordersChanged) {
    render();
  } else if (shownQuoteChanged) {
    const token = shownToken;
    const cap = last(token).c;
    const baseCap = token.candles[Math.max(0, token.candles.length - (300 / BASE + 1))].c;
    const changePct = (cap / baseCap - 1) * 100;
    renderQuote(cap, changePct);
    renderPosition(token);
    renderOrder(token);
    drawChart();
  }
  if (candleClosed && ++ticks % 6 === 0) save();
  if (candleClosed) candleElapsed = 0;
}, MARKET_STEP_MS);
