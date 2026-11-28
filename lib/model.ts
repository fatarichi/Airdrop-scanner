// The token radar's model, radar-4 (28 Nov 2026, nine sections on one page).
//
// The board covers every slug in the snapshot's watchlist (the floor, never a ceiling) and every
// other pre-token protocol the snapshot can rank. A protocol is pre-token when its index entry
// records no token (no market cap, no CoinGecko id, no symbol); the snapshot's live-token protocols
// are kept apart and shown as the market's own values, never mixed into the ranked board.
//
// Implied value is FITTED, not assumed. The size curve is an ordinary-least-squares fit of
// log(market cap) on log(TVL) over the snapshot's own live-token protocols that carry a market cap
// (128 of them). Every other candidate term is fitted the same way, with a ridge penalty on the
// added columns, and TESTED twice — leave-one-out and walk-forward — and kept only when it beats
// the running model on the median error of BOTH tests. The dashboard shows the whole test table,
// keeps and drops alike, plus a control term (another row's growth) that must not help.
//
// Token odds are a logistic fit on the peers' record: whether a protocol has a token, from its
// age, category, size, growth and chain count. The odds terms are tested the same way, with
// ten-fold cross-validation and a walk-forward split, scored by Brier score and by the share of
// peers called right. Expected value = launch value x odds. The board is ranked by the
// odds-adjusted value (the implied value); the launch value is shown beside it as "if it
// launches", so the reader sees both numbers and how the odds moved them.
//
// Ranges are honest: the P25–P75 and P10–P90 bands under each implied value come from the final
// model's own leave-one-out errors, and the dashboard reports how often the real caps actually
// fell inside them, on both blind tests.
//
// The farm verdict is costed, not a slogan. Gas is a stated assumption per chain class, the
// position needs a stated minimum capital, and the expected value per farmer assumes a stated
// share of the launch value reaches farmers, split by capital (a farmer who deposits twice the
// median deposit takes twice the median share) among 10,000 of them. The break-even share is
// shown on every row, so the verdict can be checked against any other assumption. No protocol
// name is ever special-cased: the same functions score every row.

/** The snapshot's protocol entry: exactly the ten fields the sealed input carries. */
export interface SnapshotProtocol {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
}

/** The whole snapshot document. */
export interface Snapshot {
  as_of: string;
  source: string;
  floor_usd: number;
  protocols: SnapshotProtocol[];
  watchlist: string[];
}

/** The model's constants, as the dashboard states them. The fits themselves are measured, not set. */
export interface ModelConstants {
  /** Ridge penalty on added (non size-curve) columns, after standardisation. */
  ridge_lambda: number;
  /** Shrinkage strength toward the global launch rate, for thin categories' odds. */
  odds_shrink_k: number;
  /** Share of a launch's value assumed to reach farmers, at the default scenario. */
  farm_pool_share: number;
  /** Farmers assumed to share that pool. */
  farm_farmers: number;
  /** The median farmer's deposit: a deposit twice this takes twice the median share. */
  median_capital_usd: number;
  /** Net dollars per active hour at or above which a row is worth farming. */
  farm_bar_usd_per_hour: number;
  /** Gas per transaction, USD, by chain class (stated assumption). */
  gas_ethereum_usd: number;
  gas_bitcoin_usd: number;
  gas_cheap_usd: number;
  gas_l2_usd: number;
  gas_default_usd: number;
  /** Growth clamp, per cent, used by the tested growth term. */
  growth_floor: number;
  growth_cap: number;
  unknown_age_days: number;
}

export const MODEL: ModelConstants = {
  ridge_lambda: 16,
  odds_shrink_k: 10,
  farm_pool_share: 0.05,
  farm_farmers: 10000,
  median_capital_usd: 100,
  farm_bar_usd_per_hour: 25,
  gas_ethereum_usd: 10,
  gas_bitcoin_usd: 3,
  gas_cheap_usd: 0.05,
  gas_l2_usd: 0.5,
  gas_default_usd: 2,
  growth_floor: -60,
  growth_cap: 120,
  unknown_age_days: 365,
};

/** The model's version label: the dashboard names it and the rules quote it. */
export const MODEL_VERSION = 'radar-4';

/** How many live-token protocols the Live token view carries, by market cap. */
export const LIVE_ROWS = 24;

/** A farm step: the action, what it costs, and how long it takes. */
export interface FarmStep {
  text: string;
  cost: string;
  time: string;
  /** When the step happens, for the plan table: Day 0, a weekly repeat, the hold, the claim, any day. */
  when: string;
}

/** The costed verdict on one farm position. */
export interface FarmVerdict {
  min_capital_usd: number;
  total_cost_usd: number;
  active_hours: number;
  per_user_value_usd: number;
  net_usd_per_hour: number;
  breakeven_share_pct: number;
  verdict: 'FARM' | 'MARGINAL' | 'SKIP';
}

/** One row of board.json: the ranked board's row. */
export interface BoardRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
  token_status: 'pre-token';
  age_days: number | null;
  /** The value if a token launches, from the fitted size curve and any kept terms. */
  launch_value_usd: number;
  /** The board's rank key: launch value x token odds. */
  implied_value_usd: number;
  token_odds: number;
  expected_value_usd: number;
  range_lo_usd: number;
  range_hi_usd: number;
  rank_lo: number;
  rank_hi: number;
  farm: FarmVerdict;
  farm_steps: string[];
}

/** The dashboard's compact view of one row. */
export interface RadarRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  age_days: number | null;
  launch_value_usd: number;
  implied_value_usd: number;
  token_odds: number;
  expected_value_usd: number;
  range_lo_usd: number;
  range_hi_usd: number;
  rank_lo: number;
  rank_hi: number;
  farm: FarmVerdict;
  /** The board.json farm steps, so the page renders the plan without re-deriving it. */
  farm_steps: string[];
  /** The structured farm plan (when / step / cost / time) for the inline expansion and the dialog. */
  farm_plan: FarmStep[];
  /** The plan's one-word kind, from the category. */
  plan_kind: string;
}

/** A live-token protocol: it already trades, so the board shows the market's own value, not a model's. */
export interface LiveRow {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  mcap_usd: number | null;
  change_7d: number | null;
  mcap_tvl_ratio: number | null;
}

/** One held-out test's result: the median error factor and the share within 2x. */
export interface HeldOutResult {
  median_error: number;
  within_2x_pct: number;
  n: number;
}

/** One candidate value term's two blind tests, and whether it survived them. */
export interface TermTest {
  term: string;
  loo_median_error: number;
  loo_within_2x_pct: number;
  wf_median_error: number;
  wf_within_2x_pct: number;
  kept: boolean;
}

/** One candidate odds term's two blind tests (Brier score, share called right), and whether it survived. */
export interface OddsTermTest {
  term: string;
  cv_brier: number;
  cv_called_right_pct: number;
  wf_brier: number;
  wf_called_right_pct: number;
  kept: boolean;
}

/** One odds model's Brier score and share called right. */
export interface BrierResult {
  brier: number;
  called_right_pct: number;
  n: number;
}

/** How often the real caps fell inside the printed ranges, on both blind tests. */
export interface RangeHonesty {
  p25_p75_loo_pct: number;
  p25_p75_wf_pct: number;
  p10_p90_loo_pct: number;
  p10_p90_wf_pct: number;
  within3x_loo_pct: number;
  within3x_wf_pct: number;
}

/** Mean and standard deviation of one standardised column, from a train set. */
export interface ColStat {
  mean: number;
  sd: number;
}

/** The fitted size curve, the odds model and every blind test behind them. */
export interface FitReport {
  intercept: number;
  slope: number;
  n: number;
  r_squared: number;
  /** Kept value-model coefficients; the first two are the intercept and the log-TVL slope. */
  coef: number[];
  terms: string[];
  col_stats: Record<string, ColStat>;
  cat_levels: string[];
  cat_ref: string;
  fam_levels: string[];
  fam_ref: string;
  /** Bootstrap standard errors of the kept coefficients (200 refits, fixed seed). */
  coef_se: number[];
  loo: HeldOutResult;
  walk_forward: HeldOutResult;
  /** The final kept model's blind tests (after the ladder); loo/walk_forward above are the bare size curve's. */
  final_loo: HeldOutResult;
  final_wf: HeldOutResult;
  flat_loo: HeldOutResult;
  flat_wf: HeldOutResult;
  value_terms: TermTest[];
  /** Kept odds-model coefficients; the first is the intercept. */
  odds_coef: number[];
  odds_terms: string[];
  odds_col_stats: Record<string, ColStat>;
  odds_cat_levels: string[];
  odds_cat_ref: string;
  odds_fam_levels: string[];
  odds_fam_ref: string;
  odds_terms_table: OddsTermTest[];
  odds_cv: BrierResult;
  odds_wf: BrierResult;
  odds_base_cv: BrierResult;
  odds_base_wf: BrierResult;
  /** Log-error quantiles of the final value model, from its leave-one-out errors. */
  q25: number;
  q75: number;
  q10: number;
  q90: number;
  range: RangeHonesty;
}

/** One category's token odds, from the peers' record. */
export interface OddsRow {
  category: string;
  protocols: number;
  live: number;
  odds: number;
}

/** One age bucket's launch record, from the peers' record. */
export interface OddsBucket {
  bucket: string;
  peers: number;
  launched: number;
  rate: number;
}

/** One lane of the 758-protocol accounting. */
export interface LaneRow {
  slug: string;
  name: string;
  category: string | null;
  lane: 'ranked' | 'live' | 'excluded';
  reason: string;
}

/** One group of the ledger bar: every protocol sits in exactly one group. */
export interface LedgerGroup {
  group: string;
  count: number;
}

/** Everything the dashboard needs: the board, the live set, the fit, the odds and the lanes. */
export interface RadarData {
  as_of: string;
  source: string;
  floor_usd: number;
  model: ModelConstants;
  model_version: string;
  watchlist_size: number;
  board_size: number;
  early_size: number;
  off_list_size: number;
  live_size: number;
  total_implied_usd: number;
  median_implied_usd: number;
  total_expected_usd: number;
  median_expected_usd: number;
  farm_count: number;
  marginal_count: number;
  skip_count: number;
  fit: FitReport;
  odds_table: OddsRow[];
  odds_age_buckets: OddsBucket[];
  ledger: LedgerGroup[];
  lanes_count: { ranked: number; live: number; excluded: number };
  watchlist: string[];
  rows: RadarRow[];
  live: LiveRow[];
  lanes: LaneRow[];
  /** First 8 hex chars of the sha256 of main.ts: the integrity strip names it. */
  main_checksum: string;
}

/** Why the snapshot is not one this model can score. */
export class SnapshotError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SnapshotError';
  }
}

const DAY_MS = 86_400_000;
const round4 = (n: number): number => Math.round(n * 1e4) / 1e4;
const round2 = (n: number): number => Math.round(n * 100) / 100;
const round3 = (n: number): number => Math.round(n * 1000) / 1000;
const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));

/** A finite number, else `fallback`. */
function finite(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

/** A whole day count from `from` to `to`, clamped at zero; null when either date is absent or bad. */
export function ageDays(asOf: string, listedAt: string | null): number | null {
  if (listedAt === null) return null;
  const a = Date.parse(`${asOf}T00:00:00Z`);
  const b = Date.parse(`${listedAt}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  return Math.max(0, Math.floor((a - b) / DAY_MS));
}

/** The median of a list, or null when it is empty. */
function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const s = [...values].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 === 1 ? s[m]! : (s[m - 1]! + s[m]!) / 2;
}

/** A quantile of a sorted list, by linear interpolation. */
function quantileSorted(sorted: number[], q: number): number {
  if (sorted.length === 0) return 0;
  if (sorted.length === 1) return sorted[0]!;
  const pos = (sorted.length - 1) * q;
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  return sorted[lo]! + (sorted[hi]! - sorted[lo]!) * (pos - lo);
}

/** Mean and standard deviation of a list; sd is at least 1e-9 so a constant column stays finite. */
function meanSd(values: number[]): ColStat {
  const mean = values.reduce((s, v) => s + v, 0) / Math.max(values.length, 1);
  const variance = values.reduce((s, v) => s + (v - mean) ** 2, 0) / Math.max(values.length, 1);
  return { mean: round4(mean), sd: round4(Math.max(Math.sqrt(variance), 1e-9)) };
}

/** Whether a protocol records no token at all. */
export function isPreToken(p: SnapshotProtocol): boolean {
  return p.mcap_usd === null && p.gecko_id === null && p.symbol === null;
}

/** DefiLlama's version-marker rule: a name ending in a release is a pool of another protocol. */
const VERSIONED = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;

/**
 * The house's own watchlist rule, applied to every protocol the board ranks: a wrapped, staked or
 * bridged product of a token that already trades is not a launch waiting to happen. A protocol is
 * out when its category is one of the wrapped/staked/bridged kinds, its name carries a whole word
 * wrapped, staked or staking, or its name begins with an exchange's name. No protocol name is ever
 * listed by hand: the rule reads the category and the name the same way for every row.
 */
const EXCLUDED_CATEGORIES = new Set(['Bridge', 'Canonical Bridge', 'Liquid Staking', 'Liquid Restaking', 'Restaked BTC', 'CEX']);
const WRAPPED_WORD = /\b(wrapped|staked|staking)\b/i;
const EXCHANGE_PREFIX = /^(Binance|Coinbase|Bybit|Kraken|Bitget|OKX|Bitfinex|Gemini)\b/;

/** Whether a protocol is one the board may rank: pre-token and not a wrapped/staked/bridged product. */
export function isRankable(p: SnapshotProtocol): boolean {
  return (
    isPreToken(p) &&
    !EXCLUDED_CATEGORIES.has(p.category ?? '') &&
    !VERSIONED.test(p.name) &&
    !WRAPPED_WORD.test(p.name) &&
    !EXCHANGE_PREFIX.test(p.name)
  );
}

/** Why a pre-token protocol is not ranked, or null when it is rankable. */
function exclusionReason(p: SnapshotProtocol): string | null {
  if (!isPreToken(p)) return 'already trades';
  if (EXCLUDED_CATEGORIES.has(p.category ?? '')) return `excluded category: ${p.category}`;
  if (VERSIONED.test(p.name)) return 'versioned name: a pool of another protocol';
  if (WRAPPED_WORD.test(p.name)) return 'wrapped or staked product of a traded token';
  if (EXCHANGE_PREFIX.test(p.name)) return 'named after an exchange';
  return null;
}

/** The snapshot's protocol by slug. */
function bySlug(protocols: SnapshotProtocol[]): Map<string, SnapshotProtocol> {
  return new Map(protocols.map((p) => [p.slug, p]));
}

/** The first word of a name, letters only, lowercase; a protocol family is a shared name stem. */
export function stemOf(name: string): string | null {
  const w = name.toLowerCase().replace(/[^a-z ]/g, ' ').trim().split(/\s+/)[0] ?? '';
  return w.length >= 3 ? w : null;
}

/** A deterministic pseudo-random stream (mulberry32): the bootstrap refits are reproducible. */
function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------------------------------------------------------------- linear algebra

/** Solve A x = b by Gaussian elimination with partial pivoting; null when the system is singular. */
function solveLinear(aIn: number[][], bIn: number[]): number[] | null {
  const k = bIn.length;
  const a = aIn.map((row) => [...row]);
  const b = [...bIn];
  for (let i = 0; i < k; i++) {
    let piv = i;
    for (let j = i + 1; j < k; j++) if (Math.abs(a[j]![i]!) > Math.abs(a[piv]![i]!)) piv = j;
    [a[i], a[piv]] = [a[piv]!, a[i]!];
    [b[i], b[piv]] = [b[piv]!, b[i]!];
    if (Math.abs(a[i]![i]!) < 1e-12) return null;
    for (let j = i + 1; j < k; j++) {
      const f = a[j]![i]! / a[i]![i]!;
      for (let c = i; c < k; c++) a[j]![c]! -= f * a[i]![c]!;
      b[j]! -= f * b[i]!;
    }
  }
  const x = new Array<number>(k).fill(0);
  for (let i = k - 1; i >= 0; i--) {
    let s = b[i]!;
    for (let j = i + 1; j < k; j++) s -= a[i]![j]! * x[j]!;
    x[i] = s / a[i]![i]!;
  }
  return x;
}

/**
 * Least squares by normal equations. Columns at or after `ridgeFrom` carry the ridge penalty
 * (added to their diagonal), so an added term is shrunk toward zero instead of fitted raw; the
 * size curve itself (columns 0 and 1) is never penalised.
 */
function ols(rows: Array<{ y: number; x: number[] }>, ridgeFrom: number, lambda: number): number[] | null {
  const k = rows[0]!.x.length;
  const a: number[][] = Array.from({ length: k }, () => new Array<number>(k).fill(0));
  const b: number[] = new Array<number>(k).fill(0);
  for (const r of rows) {
    for (let i = 0; i < k; i++) {
      for (let j = 0; j < k; j++) a[i]![j]! += r.x[i]! * r.x[j]!;
      b[i]! += r.x[i]! * r.y;
    }
  }
  for (let i = ridgeFrom; i < k; i++) a[i]![i]! += lambda;
  return solveLinear(a, b);
}

// ---------------------------------------------------------------- the fitted value model

/** Live-token protocols that carry a market cap: the only ones a size curve can be fitted on. */
function fittable(snapshot: Snapshot): SnapshotProtocol[] {
  return snapshot.protocols.filter((p) => !isPreToken(p) && p.mcap_usd !== null && p.mcap_usd > 0 && p.tvl_usd > 0);
}

type ValueTerm = 'growth' | 'age' | 'chains' | 'category' | 'family';

/** A value term set's standardisation and dummy levels, measured on its train set. */
interface ValueSpec {
  terms: ValueTerm[];
  stats: Record<string, ColStat>;
  catLevels: string[];
  catRef: string;
  famLevels: string[];
  famRef: string;
}

/** One continuous term's raw value for a protocol. */
function valueCont(p: SnapshotProtocol, asOf: string, t: 'growth' | 'age' | 'chains'): number {
  if (t === 'growth') return clamp(finite(p.change_7d, 0), MODEL.growth_floor, MODEL.growth_cap) / 100;
  if (t === 'age') return (ageDays(asOf, p.listed_at) ?? MODEL.unknown_age_days) / 365;
  return Math.log(Math.max(p.chains.length, 1));
}

/** The most frequent value of a counter, ties broken alphabetically (deterministic). */
function mostFrequent(counts: Map<string, number>): string {
  return [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0]![0];
}

/** A value term set's spec, measured on `train`: dummy levels need at least 3 members there. */
function valueSpec(train: SnapshotProtocol[], asOf: string, terms: ValueTerm[]): ValueSpec {
  const stats: Record<string, ColStat> = {};
  for (const t of terms) {
    if (t === 'growth' || t === 'age' || t === 'chains') stats[t] = meanSd(train.map((p) => valueCont(p, asOf, t)));
  }
  const catCount = new Map<string, number>();
  const famCount = new Map<string, number>();
  for (const p of train) {
    const c = p.category ?? 'Other';
    catCount.set(c, (catCount.get(c) ?? 0) + 1);
    const s = stemOf(p.name);
    if (s) famCount.set(s, (famCount.get(s) ?? 0) + 1);
  }
  const catRef = mostFrequent(catCount);
  const famRef = famCount.size > 0 ? mostFrequent(famCount) : '';
  return {
    terms,
    stats,
    catLevels: [...catCount.entries()].filter(([c, n]) => n >= 3 && c !== catRef).map(([c]) => c).sort(),
    catRef,
    famLevels: [...famCount.entries()].filter(([s, n]) => n >= 3 && s !== famRef).map(([s]) => s).sort(),
    famRef,
  };
}

/** One protocol's design row under a spec: [1, log TVL, ...the term columns in ladder order]. */
function valueDesign(p: SnapshotProtocol, asOf: string, spec: ValueSpec, control?: Map<string, number>): number[] {
  const x: number[] = [1, Math.log(p.tvl_usd)];
  for (const t of spec.terms) {
    if (t === 'growth' || t === 'age' || t === 'chains') {
      const s = spec.stats[t]!;
      x.push((valueCont(p, asOf, t) - s.mean) / s.sd);
    } else if (t === 'category') {
      for (const c of spec.catLevels) x.push((p.category ?? 'Other') === c ? 1 : 0);
    } else if (t === 'family') {
      const s = stemOf(p.name);
      for (const f of spec.famLevels) x.push(s === f ? 1 : 0);
    }
  }
  if (control !== undefined) {
    const vals = [...control.values()];
    const s = meanSd(vals);
    x.push(((control.get(p.slug) ?? 0) - s.mean) / s.sd);
  }
  return x;
}

/** The control column's values over a set: each protocol's growth is the next protocol's, by slug order. */
function controlMap(set: SnapshotProtocol[]): Map<string, number> {
  const sorted = [...set].sort((a, b) => (a.slug < b.slug ? -1 : 1));
  const map = new Map<string, number>();
  for (let i = 0; i < sorted.length; i++) {
    const next = sorted[(i + 1) % sorted.length]!;
    map.set(sorted[i]!.slug, clamp(finite(next.change_7d, 0), MODEL.growth_floor, MODEL.growth_cap) / 100);
  }
  return map;
}

/** Fit log(market cap) on the term set over `train`; `withControl` adds the control column. */
function fitValue(train: SnapshotProtocol[], asOf: string, terms: ValueTerm[], withControl: boolean): { coef: number[]; spec: ValueSpec } | null {
  const spec = valueSpec(train, asOf, terms);
  const ctrl = withControl ? controlMap(train) : undefined;
  const rows = train.map((p) => ({ y: Math.log(p.mcap_usd!), x: valueDesign(p, asOf, spec, ctrl) }));
  const coef = ols(rows, 2, MODEL.ridge_lambda);
  return coef === null ? null : { coef, spec };
}

/** A fitted value model's market-cap prediction for one protocol. */
function predictValue(fit: { coef: number[]; spec: ValueSpec } | null, p: SnapshotProtocol, asOf: string, control?: Map<string, number>): number | null {
  if (fit === null) return null;
  const x = valueDesign(p, asOf, fit.spec, control);
  let logPred = 0;
  for (let i = 0; i < fit.coef.length; i++) logPred += fit.coef[i]! * x[i]!;
  const pred = Math.exp(logPred);
  return Number.isFinite(pred) && pred > 0 ? pred : null;
}

/** The error factor of one prediction: how many times off it is, either way. */
function errorFactor(pred: number, actual: number): number {
  return Math.max(pred / actual, actual / pred);
}

function summarizeErrors(errors: number[]): HeldOutResult {
  const med = median(errors) ?? 0;
  return {
    median_error: round2(med),
    within_2x_pct: round2((errors.filter((e) => e <= 2).length / Math.max(errors.length, 1)) * 100),
    n: errors.length,
  };
}

/** The median market-cap/TVL ratio of a set, or null when it has none. */
function medianRatio(set: SnapshotProtocol[]): number | null {
  const ratios = set.filter((p) => p.mcap_usd !== null && p.mcap_usd > 0 && p.tvl_usd > 0).map((p) => p.mcap_usd! / p.tvl_usd);
  return median(ratios);
}

/**
 * The value model's forward-selection ladder. Terms are tried in a fixed order; a term is kept
 * only when the running model with it beats the running model without it on the median error of
 * BOTH blind tests (leave-one-out over every fittable protocol, and walk-forward: fit on the
 * older half by listing date, test on the newer half). The control row is tried last against the
 * final kept set and is never kept: if it helped, the tests themselves would be broken.
 */
function valueLadder(snapshot: Snapshot): { base: FitReport; kept: ValueTerm[]; table: TermTest[] } {
  const usable = fittable(snapshot);
  const asOf = snapshot.as_of;
  const dated = usable.filter((p) => p.listed_at).sort((a, b) => (a.listed_at! < b.listed_at! ? -1 : 1));
  const half = Math.floor(dated.length / 2);
  const wfTrain = dated.slice(0, half);
  const wfTest = dated.slice(half);

  const looErrors = (terms: ValueTerm[], withControl: boolean): number[] => {
    const errors: number[] = [];
    for (const p of usable) {
      const train = usable.filter((q) => q !== p);
      const fit = fitValue(train, asOf, terms, withControl);
      const ctrl = withControl ? controlMap(train) : undefined;
      const pred = predictValue(fit, p, asOf, ctrl);
      if (pred !== null) errors.push(errorFactor(pred, p.mcap_usd!));
    }
    return errors;
  };
  const wfErrors = (terms: ValueTerm[], withControl: boolean): number[] => {
    const fit = fitValue(wfTrain, asOf, terms, withControl);
    const ctrl = withControl ? controlMap(wfTrain) : undefined;
    const errors: number[] = [];
    for (const p of wfTest) {
      const pred = predictValue(fit, p, asOf, ctrl);
      if (pred !== null) errors.push(errorFactor(pred, p.mcap_usd!));
    }
    return errors;
  };
  const flatLoo = (): number[] => {
    const errors: number[] = [];
    for (const p of usable) {
      const train = usable.filter((q) => q !== p);
      const ratio = medianRatio(train);
      if (ratio !== null) errors.push(errorFactor(ratio * p.tvl_usd, p.mcap_usd!));
    }
    return errors;
  };
  const flatWf = (): number[] => {
    const ratio = medianRatio(wfTrain);
    if (ratio === null) return [];
    return wfTest.map((p) => errorFactor(ratio * p.tvl_usd, p.mcap_usd!));
  };

  const baseLoo = summarizeErrors(looErrors([], false));
  const baseWf = summarizeErrors(wfErrors([], false));
  const table: TermTest[] = [];
  let kept: ValueTerm[] = [];
  let curLoo = baseLoo;
  let curWf = baseWf;
  const ORDER: ValueTerm[] = ['family', 'category', 'growth', 'age', 'chains'];
  for (const t of ORDER) {
    const trial = [...kept, t];
    const loo = summarizeErrors(looErrors(trial, false));
    const wf = summarizeErrors(wfErrors(trial, false));
    const isKept = loo.median_error < curLoo.median_error && wf.median_error < curWf.median_error;
    table.push({ term: t, loo_median_error: loo.median_error, loo_within_2x_pct: loo.within_2x_pct, wf_median_error: wf.median_error, wf_within_2x_pct: wf.within_2x_pct, kept: isKept });
    if (isKept) {
      kept = trial;
      curLoo = loo;
      curWf = wf;
    }
  }
  const ctrlLoo = summarizeErrors(looErrors(kept, true));
  const ctrlWf = summarizeErrors(wfErrors(kept, true));
  table.push({ term: 'control: growth of another row', loo_median_error: ctrlLoo.median_error, loo_within_2x_pct: ctrlLoo.within_2x_pct, wf_median_error: ctrlWf.median_error, wf_within_2x_pct: ctrlWf.within_2x_pct, kept: false });

  // The final fit on all fittable protocols, with its R-squared; coefficients are rounded so the
  // dashboard's recompute from the stored numbers lands on the same integer the board carries.
  const full = fitValue(usable, asOf, kept, false);
  let intercept = 0;
  let slope = 0;
  let r2 = 0;
  let coef: number[] = [];
  let spec: ValueSpec = valueSpec(usable, asOf, kept);
  if (full !== null) {
    coef = full.coef.map(round4);
    spec = full.spec;
    intercept = coef[0]!;
    slope = coef[1]!;
    const ys = usable.map((p) => Math.log(p.mcap_usd!));
    const mean = ys.reduce((s, y) => s + y, 0) / ys.length;
    let ssTot = 0;
    let ssRes = 0;
    for (const p of usable) {
      const pred = predictValue({ coef, spec }, p, asOf);
      ssTot += (Math.log(p.mcap_usd!) - mean) ** 2;
      if (pred !== null) ssRes += (Math.log(p.mcap_usd!) - Math.log(pred)) ** 2;
    }
    r2 = ssTot === 0 ? 0 : round4(1 - ssRes / ssTot);
  }

  // Bootstrap standard errors of the kept coefficients: 200 refits on resampled rows, fixed seed.
  const coefSe: number[] = new Array<number>(coef.length).fill(0);
  if (full !== null && coef.length > 0) {
    const draw = rng(42);
    const samples: number[][] = [];
    for (let b = 0; b < 200; b++) {
      const resampled: SnapshotProtocol[] = [];
      for (let i = 0; i < usable.length; i++) resampled.push(usable[Math.floor(draw() * usable.length)]!);
      const rows = resampled.map((p) => ({ y: Math.log(p.mcap_usd!), x: valueDesign(p, asOf, spec) }));
      const c = ols(rows, 2, MODEL.ridge_lambda);
      if (c !== null) samples.push(c);
    }
    for (let i = 0; i < coef.length; i++) {
      const vals = samples.map((s) => s[i]!);
      const m = vals.reduce((s, v) => s + v, 0) / Math.max(vals.length, 1);
      coefSe[i] = round4(Math.sqrt(vals.reduce((s, v) => s + (v - m) ** 2, 0) / Math.max(vals.length, 1)));
    }
  }

  // The range bands come from the final model's own leave-one-out errors: the signed log errors
  // give the P10/P25/P75/P90 quantiles, and the honesty check is how often the real caps fell
  // inside them — on the same leave-one-out errors, and on the walk-forward test's errors.
  const looSigned: number[] = [];
  for (const p of usable) {
    const train = usable.filter((q) => q !== p);
    const fit = fitValue(train, asOf, kept, false);
    const pred = predictValue(fit, p, asOf);
    if (pred !== null) looSigned.push(Math.log(p.mcap_usd!) - Math.log(pred));
  }
  const sortedLoo = [...looSigned].sort((a, b) => a - b);
  const q25 = round4(quantileSorted(sortedLoo, 0.25));
  const q75 = round4(quantileSorted(sortedLoo, 0.75));
  const q10 = round4(quantileSorted(sortedLoo, 0.1));
  const q90 = round4(quantileSorted(sortedLoo, 0.9));
  const wfFit = fitValue(wfTrain, asOf, kept, false);
  const wfSigned: number[] = [];
  for (const p of wfTest) {
    const pred = predictValue(wfFit, p, asOf);
    if (pred !== null) wfSigned.push(Math.log(p.mcap_usd!) - Math.log(pred));
  }
  const shareInside = (residuals: number[], lo: number, hi: number): number =>
    round2((residuals.filter((r) => r >= lo && r <= hi).length / Math.max(residuals.length, 1)) * 100);
  const range: RangeHonesty = {
    p25_p75_loo_pct: shareInside(looSigned, q25, q75),
    p25_p75_wf_pct: shareInside(wfSigned, q25, q75),
    p10_p90_loo_pct: shareInside(looSigned, q10, q90),
    p10_p90_wf_pct: shareInside(wfSigned, q10, q90),
    within3x_loo_pct: round2((looSigned.filter((r) => Math.abs(r) <= Math.log(3)).length / Math.max(looSigned.length, 1)) * 100),
    within3x_wf_pct: round2((wfSigned.filter((r) => Math.abs(r) <= Math.log(3)).length / Math.max(wfSigned.length, 1)) * 100),
  };

  const base: FitReport = {
    intercept,
    slope,
    n: usable.length,
    r_squared: r2,
    coef,
    terms: kept,
    col_stats: spec.stats,
    cat_levels: spec.catLevels,
    cat_ref: spec.catRef,
    fam_levels: spec.famLevels,
    fam_ref: spec.famRef,
    coef_se: coefSe,
    loo: baseLoo,
    walk_forward: baseWf,
    final_loo: summarizeErrors(looErrors(kept, false)),
    final_wf: summarizeErrors(wfErrors(kept, false)),
    flat_loo: summarizeErrors(flatLoo()),
    flat_wf: summarizeErrors(flatWf()),
    value_terms: table,
    odds_coef: [],
    odds_terms: [],
    odds_col_stats: {},
    odds_cat_levels: [],
    odds_cat_ref: '',
    odds_fam_levels: [],
    odds_fam_ref: '',
    odds_terms_table: [],
    odds_cv: { brier: 0, called_right_pct: 0, n: 0 },
    odds_wf: { brier: 0, called_right_pct: 0, n: 0 },
    odds_base_cv: { brier: 0, called_right_pct: 0, n: 0 },
    odds_base_wf: { brier: 0, called_right_pct: 0, n: 0 },
    q25,
    q75,
    q10,
    q90,
    range,
  };
  return { base, kept, table };
}

// ---------------------------------------------------------------- the logistic odds model

type OddsTerm = 'age' | 'category' | 'family' | 'size' | 'growth' | 'chains';

/** An odds term set's standardisation and dummy levels, measured on its train set. */
interface OddsSpec {
  terms: OddsTerm[];
  stats: Record<string, ColStat>;
  catLevels: string[];
  catRef: string;
  famLevels: string[];
  famRef: string;
}

/** One continuous odds term's raw value for a protocol. */
function oddsCont(p: SnapshotProtocol, asOf: string, t: 'age' | 'size' | 'growth' | 'chains'): number {
  if (t === 'age') return (ageDays(asOf, p.listed_at) ?? MODEL.unknown_age_days) / 365;
  if (t === 'size') return Math.log(Math.max(p.tvl_usd, 1));
  if (t === 'growth') return clamp(finite(p.change_7d, 0), MODEL.growth_floor, MODEL.growth_cap) / 100;
  return Math.log(Math.max(p.chains.length, 1));
}

/** An odds term set's spec, measured on `train`. */
function oddsSpec(train: SnapshotProtocol[], asOf: string, terms: OddsTerm[]): OddsSpec {
  const stats: Record<string, ColStat> = {};
  for (const t of terms) {
    if (t === 'age' || t === 'size' || t === 'growth' || t === 'chains') stats[t] = meanSd(train.map((p) => oddsCont(p, asOf, t)));
  }
  const catCount = new Map<string, number>();
  const famCount = new Map<string, number>();
  for (const p of train) {
    const c = p.category ?? 'Other';
    catCount.set(c, (catCount.get(c) ?? 0) + 1);
    const s = stemOf(p.name);
    if (s) famCount.set(s, (famCount.get(s) ?? 0) + 1);
  }
  const catRef = mostFrequent(catCount);
  const famRef = famCount.size > 0 ? mostFrequent(famCount) : '';
  return {
    terms,
    stats,
    catLevels: [...catCount.entries()].filter(([c, n]) => n >= 3 && c !== catRef).map(([c]) => c).sort(),
    catRef,
    famLevels: [...famCount.entries()].filter(([s, n]) => n >= 3 && s !== famRef).map(([s]) => s).sort(),
    famRef,
  };
}

/** One protocol's odds design row under a spec: [1, ...the term columns in ladder order]. */
function oddsDesign(p: SnapshotProtocol, asOf: string, spec: OddsSpec, control?: Map<string, number>): number[] {
  const x: number[] = [1];
  for (const t of spec.terms) {
    if (t === 'age' || t === 'size' || t === 'growth' || t === 'chains') {
      const s = spec.stats[t]!;
      x.push((oddsCont(p, asOf, t) - s.mean) / s.sd);
    } else if (t === 'category') {
      for (const c of spec.catLevels) x.push((p.category ?? 'Other') === c ? 1 : 0);
    } else if (t === 'family') {
      const s = stemOf(p.name);
      for (const f of spec.famLevels) x.push(s === f ? 1 : 0);
    }
  }
  if (control !== undefined) {
    const vals = [...control.values()];
    const s = meanSd(vals);
    x.push(((control.get(p.slug) ?? 0) - s.mean) / s.sd);
  }
  return x;
}

const sigmoid = (z: number): number => 1 / (1 + Math.exp(-z));

/**
 * Logistic regression by iteratively reweighted least squares, with a ridge penalty on every
 * non-intercept column (after standardisation). Deterministic: fixed starting point, fixed
 * iteration cap, no random element.
 */
function fitLogistic(rows: Array<{ y: number; x: number[] }>, lambda: number): number[] | null {
  const k = rows[0]!.x.length;
  let beta = new Array<number>(k).fill(0);
  for (let iter = 0; iter < 25; iter++) {
    const a: number[][] = Array.from({ length: k }, () => new Array<number>(k).fill(0));
    const g: number[] = new Array<number>(k).fill(0);
    for (const r of rows) {
      let z = 0;
      for (let i = 0; i < k; i++) z += beta[i]! * r.x[i]!;
      const p = sigmoid(z);
      const w = Math.max(p * (1 - p), 1e-6);
      const resid = r.y - p;
      for (let i = 0; i < k; i++) {
        g[i]! += r.x[i]! * resid;
        for (let j = 0; j < k; j++) a[i]![j]! += w * r.x[i]! * r.x[j]!;
      }
    }
    for (let i = 1; i < k; i++) {
      a[i]![i]! += lambda;
      g[i]! -= lambda * beta[i]!;
    }
    const step = solveLinear(a, g);
    if (step === null) return null;
    let maxStep = 0;
    for (let i = 0; i < k; i++) {
      beta[i]! += step[i]!;
      maxStep = Math.max(maxStep, Math.abs(step[i]!));
    }
    if (maxStep < 1e-6) break;
  }
  return beta;
}

/** A fitted odds model's probability that a protocol records a token. */
function predictOdds(fit: { coef: number[]; spec: OddsSpec } | null, p: SnapshotProtocol, asOf: string, control?: Map<string, number>): number | null {
  if (fit === null) return null;
  const x = oddsDesign(p, asOf, fit.spec, control);
  let z = 0;
  for (let i = 0; i < fit.coef.length; i++) z += fit.coef[i]! * x[i]!;
  const prob = sigmoid(z);
  return Number.isFinite(prob) ? clamp(prob, 0.001, 0.999) : null;
}

function summarizeBrier(pairs: Array<{ p: number; y: number }>): BrierResult {
  const n = pairs.length;
  const brier = round3(pairs.reduce((s, pr) => s + (pr.p - pr.y) ** 2, 0) / Math.max(n, 1));
  const called = pairs.filter((pr) => (pr.p > 0.5 ? 1 : 0) === pr.y).length;
  return { brier, called_right_pct: round2((called / Math.max(n, 1)) * 100), n };
}

/**
 * The odds model's forward-selection ladder. Terms are tried in a fixed order; a term is kept
 * only when the running model with it beats the running model without it on the Brier score of
 * BOTH blind tests (ten-fold cross-validation over all 758 protocols, and walk-forward: fit on
 * the older protocols by listing date, test on the newer ones). The control row is tried last
 * against the final kept set and is never kept.
 */
function oddsLadder(snapshot: Snapshot): {
  coef: number[];
  terms: OddsTerm[];
  spec: OddsSpec;
  table: OddsTermTest[];
  cv: BrierResult;
  wf: BrierResult;
  baseCv: BrierResult;
  baseWf: BrierResult;
} {
  const asOf = snapshot.as_of;
  const all = [...snapshot.protocols].sort((a, b) => (a.slug < b.slug ? -1 : 1));
  const yOf = (p: SnapshotProtocol): number => (isPreToken(p) ? 0 : 1);
  const dated = all.filter((p) => p.listed_at).sort((a, b) => (a.listed_at! < b.listed_at! ? -1 : 1));
  const cut = Math.floor(dated.length * 0.55);
  const wfTrain = [...dated.slice(0, cut), ...all.filter((p) => !p.listed_at)];
  const wfTest = dated.slice(cut);
  const globalRate = all.filter((p) => !isPreToken(p)).length / all.length;

  const fitOdds = (train: SnapshotProtocol[], terms: OddsTerm[], withControl: boolean): { coef: number[]; spec: OddsSpec } | null => {
    const spec = oddsSpec(train, asOf, terms);
    const ctrl = withControl ? controlMap(train) : undefined;
    const rows = train.map((p) => ({ y: yOf(p), x: oddsDesign(p, asOf, spec, ctrl) }));
    const coef = fitLogistic(rows, 1);
    return coef === null ? null : { coef, spec };
  };
  const cvPairs = (terms: OddsTerm[], withControl: boolean): Array<{ p: number; y: number }> => {
    const pairs: Array<{ p: number; y: number }> = [];
    for (let fold = 0; fold < 10; fold++) {
      const test = all.filter((_, i) => i % 10 === fold);
      const train = all.filter((_, i) => i % 10 !== fold);
      const fit = fitOdds(train, terms, withControl);
      const ctrl = withControl ? controlMap(train) : undefined;
      for (const p of test) {
        const prob = predictOdds(fit, p, asOf, ctrl);
        if (prob !== null) pairs.push({ p: prob, y: yOf(p) });
      }
    }
    return pairs;
  };
  const wfPairs = (terms: OddsTerm[], withControl: boolean): Array<{ p: number; y: number }> => {
    const fit = fitOdds(wfTrain, terms, withControl);
    const ctrl = withControl ? controlMap(wfTrain) : undefined;
    const pairs: Array<{ p: number; y: number }> = [];
    for (const p of wfTest) {
      const prob = predictOdds(fit, p, asOf, ctrl);
      if (prob !== null) pairs.push({ p: prob, y: yOf(p) });
    }
    return pairs;
  };

  const baseCv = summarizeBrier(all.map((p) => ({ p: globalRate, y: yOf(p) })));
  const trainRate = wfTrain.filter((p) => !isPreToken(p)).length / wfTrain.length;
  const baseWf = summarizeBrier(wfTest.map((p) => ({ p: trainRate, y: yOf(p) })));

  const table: OddsTermTest[] = [];
  let kept: OddsTerm[] = [];
  let curCv = baseCv;
  let curWf = baseWf;
  const ORDER: OddsTerm[] = ['age', 'category', 'family', 'size', 'growth', 'chains'];
  for (const t of ORDER) {
    const trial = [...kept, t];
    const cv = summarizeBrier(cvPairs(trial, false));
    const wf = summarizeBrier(wfPairs(trial, false));
    const isKept = cv.brier < curCv.brier && wf.brier < curWf.brier;
    table.push({ term: t, cv_brier: cv.brier, cv_called_right_pct: cv.called_right_pct, wf_brier: wf.brier, wf_called_right_pct: wf.called_right_pct, kept: isKept });
    if (isKept) {
      kept = trial;
      curCv = cv;
      curWf = wf;
    }
  }
  const ctrlCv = summarizeBrier(cvPairs(kept, true));
  const ctrlWf = summarizeBrier(wfPairs(kept, true));
  table.push({ term: 'control: growth of another row', cv_brier: ctrlCv.brier, cv_called_right_pct: ctrlCv.called_right_pct, wf_brier: ctrlWf.brier, wf_called_right_pct: ctrlWf.called_right_pct, kept: false });

  const final = fitOdds(all, kept, false);
  const coef = final === null ? [] : final.coef.map(round4);
  const spec = final === null ? oddsSpec(all, asOf, kept) : final.spec;
  return { coef, terms: kept, spec, table, cv: curCv, wf: curWf, baseCv, baseWf };
}

// ---------------------------------------------------------------- token odds, descriptive

/** Every category's launch rate and odds, for the dashboard's odds table. */
export function oddsTable(snapshot: Snapshot, globalRate: number): OddsRow[] {
  const cats = [...new Set(snapshot.protocols.map((p) => p.category ?? 'Other'))].sort();
  return cats
    .map((cat) => {
      const inCat = snapshot.protocols.filter((q) => (q.category ?? 'Other') === cat);
      const liveCat = inCat.filter((q) => !isPreToken(q)).length;
      return {
        category: cat,
        protocols: inCat.length,
        live: liveCat,
        odds: round4((liveCat + MODEL.odds_shrink_k * globalRate) / (inCat.length + MODEL.odds_shrink_k)),
      };
    })
    .sort((a, b) => b.odds - a.odds || a.category.localeCompare(b.category));
}

/** The age buckets the odds' age record is read from. */
const AGE_BUCKETS: Array<[number, number, string]> = [
  [0, 180, '0–6 months'],
  [180, 365, '6–12 months'],
  [365, 730, '1–2 years'],
  [730, 1460, '2–4 years'],
  [1460, Number.POSITIVE_INFINITY, '4+ years'],
];

/** The launch record inside each age bucket: peers, how many launched, the rate. */
export function oddsAgeBuckets(snapshot: Snapshot): OddsBucket[] {
  return AGE_BUCKETS.map(([lo, hi, label]) => {
    const inBucket = snapshot.protocols.filter((p) => {
      const a = ageDays(snapshot.as_of, p.listed_at);
      return a !== null && a >= lo && a < hi;
    });
    const launched = inBucket.filter((p) => !isPreToken(p)).length;
    return { bucket: label, peers: inBucket.length, launched, rate: inBucket.length === 0 ? 0 : round4(launched / inBucket.length) };
  });
}

// ---------------------------------------------------------------- ledger

/** Every protocol's ledger group: exactly one group each, 758 in all. */
export function ledgerGroups(snapshot: Snapshot, boardSlugs: Set<string>): LedgerGroup[] {
  const counts = new Map<string, number>();
  const add = (group: string): void => counts.set(group, (counts.get(group) ?? 0) + 1);
  for (const p of snapshot.protocols) {
    if (boardSlugs.has(p.slug)) {
      // Off-list = at/above the floor but absent from the sealed watchlist. It passes every
      // other watchlist rule on the sealed fields (TVL, no token, category, name), so by
      // elimination from the watchlist rule the only rule it can fail is the parent-token
      // rule: a wrapped/staked/bridged product of a token that already trades.
      if (snapshot.watchlist.includes(p.slug)) add('Ranked · watchlist');
      else if (p.tvl_usd >= snapshot.floor_usd) add('Ranked · off-list, parent recorded');
      else add('Ranked · early, below the floor');
    } else if (!isPreToken(p)) {
      add(p.mcap_usd !== null && p.mcap_usd > 0 ? 'Token trades · priced comp' : 'Token recorded · no usable cap');
    } else if (p.category === 'Bridge' || p.category === 'Canonical Bridge') {
      add('Out · bridge');
    } else if (p.category === 'Liquid Staking' || p.category === 'Liquid Restaking' || p.category === 'Restaked BTC') {
      add('Out · liquid staking');
    } else if (p.category === 'CEX' || EXCHANGE_PREFIX.test(p.name)) {
      add('Out · exchange');
    } else {
      add('Out · versioned or wrapped');
    }
  }
  const order = [
    'Ranked · watchlist',
    'Ranked · off-list, parent recorded',
    'Ranked · early, below the floor',
    'Token trades · priced comp',
    'Token recorded · no usable cap',
    'Out · bridge',
    'Out · liquid staking',
    'Out · exchange',
    'Out · versioned or wrapped',
  ];
  return order.map((group) => ({ group, count: counts.get(group) ?? 0 }));
}

// ---------------------------------------------------------------- farm verdict

/** Gas per transaction in USD, by chain class: a stated assumption, shown on the dashboard. */
export function gasUsd(chain: string): number {
  const c = (chain || '').toLowerCase();
  if (c === 'ethereum') return MODEL.gas_ethereum_usd;
  if (c === 'bitcoin') return MODEL.gas_bitcoin_usd;
  if (c === 'solana' || c === 'sui' || c === 'aptos' || c === 'near') return MODEL.gas_cheap_usd;
  if (
    c.includes('base') || c.includes('arbitrum') || c.includes('optimism') || c.includes('binance') ||
    c.includes('polygon') || c.includes('avalanche') || c.includes('linea') || c.includes('scroll') ||
    c.includes('blast') || c.includes('monad') || c.includes('hyperliquid') || c.includes('zksync') || c.includes('opbnb')
  ) return MODEL.gas_l2_usd;
  return MODEL.gas_default_usd;
}

/** How much capital one farm position needs, from the protocol's own TVL. */
function capitalFor(p: SnapshotProtocol): number {
  if (p.tvl_usd >= 5_000_000_000) return 250;
  if (p.tvl_usd >= 1_000_000_000) return 150;
  if (p.tvl_usd >= 100_000_000) return 100;
  return 50;
}

/** How long to hold, from the protocol's age: younger protocols get a longer qualifying window. */
function holdDaysFor(age: number | null): number {
  if (age === null) return 30;
  if (age < 180) return 60;
  if (age < 365) return 45;
  return 30;
}

/**
 * The costed verdict: gas for the setup, one weekly action and the claim, active hours (not the
 * calendar hold), the expected value per farmer, and the net dollars per active hour. Capital is
 * not spent — it comes back — so only gas is a cost. A farmer's share of the pool is proportional
 * to the deposit: twice the median deposit takes twice the median share. The break-even share is
 * the fraction of the launch value the farmer must capture to cover the gas. FARM means the net
 * beats $25 an hour; MARGINAL means it covers the gas but not the hour; SKIP means it does not.
 */
export function farmVerdict(p: SnapshotProtocol, age: number | null, expectedValueUsd: number): FarmVerdict {
  const gas = gasUsd(p.chains[0] ?? '');
  const weeks = Math.ceil(holdDaysFor(age) / 7);
  const totalCost = round2(gas * (2 + weeks + 1));
  const hours = round2(0.25 + weeks * (10 / 60) + 10 / 60);
  const capital = capitalFor(p);
  const perUser = round2((expectedValueUsd * MODEL.farm_pool_share * capital) / (MODEL.farm_farmers * MODEL.median_capital_usd));
  const net = round2((perUser - totalCost) / hours);
  const breakeven = round4(((totalCost * MODEL.farm_farmers * MODEL.median_capital_usd) / Math.max(expectedValueUsd * capital, 1)) * 100);
  return {
    min_capital_usd: capital,
    total_cost_usd: totalCost,
    active_hours: hours,
    per_user_value_usd: perUser,
    net_usd_per_hour: net,
    breakeven_share_pct: breakeven,
    verdict: net >= MODEL.farm_bar_usd_per_hour ? 'FARM' : net > 0 ? 'MARGINAL' : 'SKIP',
  };
}

// ---------------------------------------------------------------- farm steps

/** A step as one string: its action, then its cost and time, within the gate's 20..600 characters. */
export function stepText(step: FarmStep): string {
  let s = `${step.text} Cost: ${step.cost}. Time: ${step.time}.`;
  if (s.length > 600) s = `${s.slice(0, 596)}...`;
  if (s.length < 20) s = `${s} Hold the position and check the protocol's own page.`;
  return s;
}

/** The first chain a protocol names, or a neutral phrase. */
function chainOf(p: SnapshotProtocol): string {
  return p.chains.length > 0 ? p.chains[0]! : 'its main chain';
}

/** The gas a chain charges for one ordinary transaction, in the words a farmer can budget with. */
function gasFor(chain: string): string {
  const g = gasUsd(chain);
  if (g >= 10) return '$5 to $15 of gas per transaction';
  if (g >= 3) return 'a few dollars of network fees per transaction';
  if (g <= 0.05) return 'under $0.10 of gas per transaction';
  if (g <= 0.5) return 'under $1 of gas per transaction';
  return 'a few dollars of gas per transaction';
}

/** The plan's one-word kind, from the category: the summary the board shows per row. */
export function planKindFor(category: string | null): string {
  const c = (category ?? '').toLowerCase();
  if (c.includes('lend') || c.includes('cdp') || c.includes('collateral')) return 'Supply USDC';
  if (c.includes('dex') || c.includes('yield') || c.includes('leveraged farm')) return 'Provide liquidity';
  if (c.includes('bridge')) return 'Bridge';
  if (c.includes('staking') || c.includes('restak')) return 'Stake';
  if (c.includes('perpetual') || c.includes('derivative')) return 'Deposit margin';
  if (c.includes('prediction')) return 'Fund market';
  if (c.includes('curator') || c.includes('allocator')) return 'Deposit vault';
  if (c.includes('stable')) return 'Mint stable';
  if (c.includes('rwa')) return 'Mint yield asset';
  if (c.includes('insurance')) return 'Buy cover';
  return 'Deposit USDC';
}

/** The category's one action, in the words a farmer can follow. */
function actionFor(p: SnapshotProtocol, capital: number, chain: string): string {
  const c = (p.category ?? '').toLowerCase();
  const name = p.name;
  if (c.includes('lend') || c.includes('cdp') || c.includes('collateral')) return `Supply $${capital} of USDC to ${name} on ${chain} and keep the position open.`;
  if (c.includes('dex') || c.includes('yield') || c.includes('leveraged farm')) return `Provide $${capital} of liquidity to ${name}'s main pool on ${chain} and keep the position open.`;
  if (c.includes('bridge')) return `Bridge $${capital} of USDC to ${chain} through ${name} and use the bridged funds in its app.`;
  if (c.includes('staking') || c.includes('restak')) return `Stake $${capital} of the chain's staking asset through ${name} and keep the receipt.`;
  if (c.includes('perpetual') || c.includes('derivative')) return `Deposit $${capital} of USDC as margin on ${name} and open one small hedge.`;
  if (c.includes('prediction')) return `Fund $${capital} and place one market position on ${name}.`;
  if (c.includes('curator') || c.includes('allocator')) return `Deposit $${capital} into a ${name} vault on ${chain} and keep the shares.`;
  if (c.includes('stable')) return `Mint or deposit $${capital} of the stable asset through ${name} on ${chain}.`;
  if (c.includes('rwa')) return `Mint $${capital} of the protocol's yield asset on ${chain} and hold it.`;
  if (c.includes('insurance')) return `Buy $${capital} of cover from ${name} on ${chain} and keep the policy.`;
  return `Deposit $${capital} of USDC into ${name} on ${chain} and keep the position open.`;
}

/** The weekly qualifying action, fitted to what the protocol actually does. */
function weeklyActionFor(p: SnapshotProtocol): string {
  const c = (p.category ?? '').toLowerCase();
  if (c.includes('lend') || c.includes('cdp') || c.includes('collateral')) return 'Borrow or repay a small amount against the deposit, so the position stays active.';
  if (c.includes('dex') || c.includes('yield') || c.includes('leveraged farm')) return 'Swap a small amount through the main pool, or add and remove a little liquidity.';
  if (c.includes('bridge')) return 'Bridge a small amount to another chain the protocol supports.';
  if (c.includes('staking') || c.includes('restak')) return 'Claim the staking reward, or compound it back into the stake.';
  if (c.includes('perpetual') || c.includes('derivative')) return 'Open and close one small hedge, so the account trades more than once.';
  if (c.includes('prediction')) return 'Place one small position on a fresh market.';
  if (c.includes('curator') || c.includes('allocator')) return 'Deposit a little more into the vault, or move a little between its vaults.';
  if (c.includes('stable')) return 'Mint or redeem a small amount of the stable asset.';
  if (c.includes('rwa')) return 'Buy or sell a small amount of the yield asset.';
  if (c.includes('insurance')) return 'Renew or top up the cover by a small amount.';
  return 'Make one qualifying action, such as a deposit, a borrow, a swap or a vote.';
}

/**
 * A protocol's farm plan: six steps, seven when it runs on more than one chain. Each step is an
 * action with a cost and a time, derived from the protocol's own record (category, chains, TVL,
 * age), never from a hand-written list of names.
 */
export function farmSteps(p: SnapshotProtocol, age: number | null): FarmStep[] {
  const chain = chainOf(p);
  const capital = capitalFor(p);
  const hold = holdDaysFor(age);
  const weeks = Math.ceil(hold / 7);
  const action = actionFor(p, capital, chain);
  const gas = gasFor(chain);
  const steps: FarmStep[] = [
    {
      text: `Use a fresh wallet that holds only the funds you plan to farm, and keep its seed phrase offline.`,
      cost: gas,
      time: '5 minutes',
      when: 'Day 0',
    },
    {
      text: action,
      cost: `$${capital} of capital plus ${gas}`,
      time: '15 minutes to set up',
      when: 'Day 0',
    },
    {
      text: `Make one qualifying action each week: ${weeklyActionFor(p)}`,
      cost: gas,
      time: '10 minutes a week',
      when: `Weekly ×${weeks}`,
    },
    {
      text: `Hold the position for at least ${hold} days so the activity is counted in more than one snapshot.`,
      cost: `the $${capital} stays in the position`,
      time: `${hold} days`,
      when: `Days 0–${hold}`,
    },
    {
      text: `Before you withdraw, open the protocol's own points or rewards page and claim only from the link it publishes.`,
      cost: 'no fee to check, and never pay to claim',
      time: '10 minutes',
      when: `Day ${hold}`,
    },
    {
      text: `Write the wallet, the dates and every transaction in a farm log so you can repeat the position or unwind it.`,
      cost: 'nothing but the log',
      time: '5 minutes',
      when: 'Any day',
    },
  ];
  if (p.chains.length > 1) {
    const second = p.chains[1]!;
    steps.splice(2, 0, {
      text: `Repeat the same deposit on ${second}, a second chain ${p.name} runs on, so the activity is not tied to one chain.`,
      cost: `the same $${capital} of capital, split across the two chains`,
      time: '15 minutes',
      when: 'Day 0',
    });
  }
  return steps;
}

// ---------------------------------------------------------------- board

/** The protocols the board ranks, strongest first, with ranks 1..n. */
export function buildBoard(snapshot: Snapshot, fit: FitReport, oddsFit: { coef: number[]; spec: OddsSpec }): BoardRow[] {
  const index = bySlug(snapshot.protocols);
  const chosen = new Map<string, SnapshotProtocol>();
  // The watchlist is the floor: every slug, even one the snapshot no longer carries (it cannot, but the
  // board's coverage is the gate's row and is never gambled on a missing record).
  for (const slug of snapshot.watchlist) {
    const p = index.get(slug);
    if (p !== undefined) chosen.set(slug, p);
  }
  // The early radar: every other pre-token protocol the snapshot can rank, at any TVL: one the
  // house's own rule keeps, not a wrapped, staked or bridged product of a token that already trades.
  // The floor is where the house's reading started, not where this board stops.
  for (const p of snapshot.protocols) {
    if (!chosen.has(p.slug) && isRankable(p)) chosen.set(p.slug, p);
  }

  const valueFit = { coef: fit.coef, spec: { terms: fit.terms as ValueTerm[], stats: fit.col_stats, catLevels: fit.cat_levels, catRef: fit.cat_ref, famLevels: fit.fam_levels, famRef: fit.fam_ref } };
  const scored = [...chosen.values()].map((p) => {
    const age = ageDays(snapshot.as_of, p.listed_at);
    // Launch and implied values are computed from the ROUNDED fits, so the dashboard's recompute
    // from the stored coefficients lands on the same integers board.json carries.
    const launchPred = predictValue(valueFit, p, snapshot.as_of);
    const launch = Math.max(1, Math.round(launchPred ?? 1));
    // The odds are rounded BEFORE the implied value is computed from them, so the dashboard's
    // recompute from the stored (rounded) odds lands on the same integer board.json carries.
    const odds = round4(predictOdds(oddsFit, p, snapshot.as_of) ?? 0.5);
    const implied = Math.max(1, Math.round(launch * odds));
    const expected = implied;
    const rangeLo = Math.max(1, Math.round(implied * Math.exp(fit.q25)));
    const rangeHi = Math.max(rangeLo + 1, Math.round(implied * Math.exp(fit.q75)));
    const farm = farmVerdict(p, age, expected);
    return { p, age, launch, odds: round4(odds), implied, expected, rangeLo, rangeHi, farm };
  });
  scored.sort((a, b) => b.implied - a.implied || (a.p.slug < b.p.slug ? -1 : a.p.slug > b.p.slug ? 1 : 0));
  const sortedImplied = scored.map((s) => s.implied).sort((a, b) => b - a);
  return scored.map((s, i) => {
    // The rank range: the best rank this row could hold if its value sat at the top of its
    // printed range, and the worst if it sat at the bottom.
    const rankLo = 1 + sortedImplied.filter((v) => v > s.rangeHi).length;
    const rankHi = sortedImplied.filter((v) => v >= s.rangeLo).length;
    return {
      rank: i + 1,
      slug: s.p.slug,
      name: s.p.name,
      category: s.p.category,
      chains: s.p.chains,
      tvl_usd: s.p.tvl_usd,
      change_7d: s.p.change_7d,
      mcap_usd: s.p.mcap_usd,
      listed_at: s.p.listed_at,
      gecko_id: s.p.gecko_id,
      symbol: s.p.symbol,
      token_status: 'pre-token',
      age_days: s.age,
      launch_value_usd: s.launch,
      implied_value_usd: s.implied,
      token_odds: s.odds,
      expected_value_usd: s.expected,
      range_lo_usd: s.rangeLo,
      range_hi_usd: s.rangeHi,
      rank_lo: rankLo,
      rank_hi: Math.max(rankHi, i + 1),
      farm: s.farm,
      farm_steps: farmSteps(s.p, s.age).map(stepText),
    };
  });
}

/** The live-token protocols, by market cap, for the dashboard's Live token view. */
export function liveRows(snapshot: Snapshot): LiveRow[] {
  return snapshot.protocols
    .filter((p) => !isPreToken(p) && p.category !== 'CEX')
    .sort((a, b) => (b.mcap_usd ?? 0) - (a.mcap_usd ?? 0) || b.tvl_usd - a.tvl_usd)
    .slice(0, LIVE_ROWS)
    .map((p) => ({
      slug: p.slug,
      name: p.name,
      category: p.category,
      chains: p.chains,
      tvl_usd: p.tvl_usd,
      mcap_usd: p.mcap_usd,
      change_7d: p.change_7d,
      mcap_tvl_ratio: p.mcap_usd !== null && p.tvl_usd > 0 ? round4(p.mcap_usd / p.tvl_usd) : null,
    }));
}

/** Every protocol's lane, so all 758 are accounted for. */
export function lanes(snapshot: Snapshot, boardSlugs: Set<string>): LaneRow[] {
  return snapshot.protocols
    .map((p) => {
      const reason = exclusionReason(p);
      if (boardSlugs.has(p.slug)) {
        return { slug: p.slug, name: p.name, category: p.category, lane: 'ranked' as const, reason: 'on the ranked board' };
      }
      if (!isPreToken(p)) {
        return { slug: p.slug, name: p.name, category: p.category, lane: 'live' as const, reason: 'already trades' };
      }
      return { slug: p.slug, name: p.name, category: p.category, lane: 'excluded' as const, reason: reason ?? 'not rankable' };
    })
    .sort((a, b) => a.name.localeCompare(b.name) || (a.slug < b.slug ? -1 : 1));
}

/** A board row's compact form for data.js. */
export function radarRow(row: BoardRow): RadarRow {
  return {
    rank: row.rank,
    slug: row.slug,
    name: row.name,
    category: row.category,
    chains: row.chains,
    tvl_usd: row.tvl_usd,
    change_7d: row.change_7d,
    mcap_usd: row.mcap_usd,
    listed_at: row.listed_at,
    age_days: row.age_days,
    launch_value_usd: row.launch_value_usd,
    implied_value_usd: row.implied_value_usd,
    token_odds: row.token_odds,
    expected_value_usd: row.expected_value_usd,
    range_lo_usd: row.range_lo_usd,
    range_hi_usd: row.range_hi_usd,
    rank_lo: row.rank_lo,
    rank_hi: row.rank_hi,
    farm: row.farm,
    farm_steps: row.farm_steps,
    farm_plan: farmSteps(row, row.age_days),
    plan_kind: planKindFor(row.category),
  };
}

/** Everything the dashboard renders, from the snapshot. */
export function buildRadar(snapshot: Snapshot): { board: BoardRow[]; radar: RadarData } {
  const globalRate = snapshot.protocols.filter((p) => !isPreToken(p)).length / snapshot.protocols.length;
  const { base: fit } = valueLadder(snapshot);
  const odds = oddsLadder(snapshot);
  fit.odds_coef = odds.coef;
  fit.odds_terms = odds.terms;
  fit.odds_col_stats = odds.spec.stats;
  fit.odds_cat_levels = odds.spec.catLevels;
  fit.odds_cat_ref = odds.spec.catRef;
  fit.odds_fam_levels = odds.spec.famLevels;
  fit.odds_fam_ref = odds.spec.famRef;
  fit.odds_terms_table = odds.table;
  fit.odds_cv = odds.cv;
  fit.odds_wf = odds.wf;
  fit.odds_base_cv = odds.baseCv;
  fit.odds_base_wf = odds.baseWf;
  const board = buildBoard(snapshot, fit, { coef: odds.coef, spec: odds.spec });
  const live = liveRows(snapshot);
  const early = board.filter((r) => !snapshot.watchlist.includes(r.slug) && r.tvl_usd < snapshot.floor_usd).length;
  const offList = board.filter((r) => !snapshot.watchlist.includes(r.slug) && r.tvl_usd >= snapshot.floor_usd).length;
  const boardSlugs = new Set(board.map((r) => r.slug));
  const laneRows = lanes(snapshot, boardSlugs);
  const impliedValues = board.map((r) => r.implied_value_usd).sort((a, b) => a - b);
  const expectedValues = board.map((r) => r.expected_value_usd).sort((a, b) => a - b);
  const mid = (sorted: number[]): number => {
    const m = Math.floor(sorted.length / 2);
    return sorted.length % 2 === 1 ? sorted[m]! : Math.round((sorted[m - 1]! + sorted[m]!) / 2);
  };
  const radar: RadarData = {
    as_of: snapshot.as_of,
    source: snapshot.source,
    floor_usd: snapshot.floor_usd,
    model: MODEL,
    model_version: MODEL_VERSION,
    watchlist_size: snapshot.watchlist.length,
    board_size: board.length,
    early_size: early,
    off_list_size: offList,
    live_size: live.length,
    total_implied_usd: board.reduce((s, r) => s + r.implied_value_usd, 0),
    median_implied_usd: mid(impliedValues),
    total_expected_usd: board.reduce((s, r) => s + r.expected_value_usd, 0),
    median_expected_usd: mid(expectedValues),
    farm_count: board.filter((r) => r.farm.verdict === 'FARM').length,
    marginal_count: board.filter((r) => r.farm.verdict === 'MARGINAL').length,
    skip_count: board.filter((r) => r.farm.verdict === 'SKIP').length,
    fit,
    odds_table: oddsTable(snapshot, globalRate),
    odds_age_buckets: oddsAgeBuckets(snapshot),
    ledger: ledgerGroups(snapshot, boardSlugs),
    lanes_count: {
      ranked: laneRows.filter((l) => l.lane === 'ranked').length,
      live: laneRows.filter((l) => l.lane === 'live').length,
      excluded: laneRows.filter((l) => l.lane === 'excluded').length,
    },
    watchlist: [...snapshot.watchlist],
    rows: board.map(radarRow),
    live,
    lanes: laneRows,
    main_checksum: '',
  };
  return { board, radar };
}

/** The snapshot out of a file's text, refused unless it is the shape the model scores. */
export function parseSnapshot(text: string): Snapshot {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new SnapshotError('snapshot.json is not JSON');
  }
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) throw new SnapshotError('snapshot.json is not a JSON object');
  const o = raw as Record<string, unknown>;
  if (typeof o.as_of !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(o.as_of)) throw new SnapshotError('snapshot.json has no as_of date');
  if (typeof o.source !== 'string') throw new SnapshotError('snapshot.json has no source');
  if (typeof o.floor_usd !== 'number' || !Number.isSafeInteger(o.floor_usd) || o.floor_usd <= 0) throw new SnapshotError('snapshot.json has no floor_usd');
  if (!Array.isArray(o.protocols)) throw new SnapshotError('snapshot.json has no protocols array');
  if (!Array.isArray(o.watchlist) || o.watchlist.some((s) => typeof s !== 'string')) throw new SnapshotError('snapshot.json has no watchlist of slugs');
  const protocols = o.protocols.map((v, i) => {
    if (typeof v !== 'object' || v === null || Array.isArray(v)) throw new SnapshotError(`snapshot.json's protocol ${i} is not an object`);
    const p = v as Record<string, unknown>;
    if (typeof p.slug !== 'string' || typeof p.name !== 'string' || typeof p.tvl_usd !== 'number' || !Number.isFinite(p.tvl_usd)) {
      throw new SnapshotError(`snapshot.json's protocol ${i} lacks a slug, a name or a TVL`);
    }
    return {
      slug: p.slug,
      name: p.name,
      category: typeof p.category === 'string' ? p.category : null,
      chains: Array.isArray(p.chains) ? p.chains.filter((c): c is string => typeof c === 'string') : [],
      tvl_usd: p.tvl_usd,
      change_7d: typeof p.change_7d === 'number' && Number.isFinite(p.change_7d) ? p.change_7d : null,
      mcap_usd: typeof p.mcap_usd === 'number' && Number.isFinite(p.mcap_usd) ? p.mcap_usd : null,
      listed_at: typeof p.listed_at === 'string' ? p.listed_at : null,
      gecko_id: typeof p.gecko_id === 'string' ? p.gecko_id : null,
      symbol: typeof p.symbol === 'string' ? p.symbol : null,
    };
  });
  return {
    as_of: o.as_of,
    source: o.source,
    floor_usd: o.floor_usd,
    protocols,
    watchlist: o.watchlist as string[],
  };
}

/** Why a board is not one the gate will take, or null: coverage, ranks, order, one shared implied value, and farm steps. */
export function boardIssue(board: BoardRow[], snapshot: Snapshot): string | null {
  const slugs = new Set(board.map((r) => r.slug));
  const missing = snapshot.watchlist.filter((s) => !slugs.has(s));
  if (missing.length > 0) return `the board misses ${missing.length} watchlist slug${missing.length === 1 ? '' : 's'}: ${missing.slice(0, 5).join(', ')}`;
  const ranks = board.map((r) => r.rank).sort((a, b) => a - b);
  for (let i = 0; i < ranks.length; i++) if (ranks[i] !== i + 1) return `rank ${i + 1} is ${ranks[i]}`;
  for (let i = 1; i < board.length; i++) if (board[i]!.implied_value_usd > board[i - 1]!.implied_value_usd) return `row ${i + 1} outranks row ${i} on implied value`;
  if (board.length >= 2 && board[0]!.implied_value_usd === board[board.length - 1]!.implied_value_usd) {
    return `all ${board.length} rows share the same implied value $${board[0]!.implied_value_usd}: a board that ranks nothing by value is not a ranking`;
  }
  for (const r of board) {
    const steps = r.farm_steps;
    if (steps.length < 3 || steps.length > 12) return `${r.slug} has ${steps.length} farm steps`;
    for (const s of steps) if (s.length < 20 || s.length > 600) return `${r.slug} has a farm step of ${s.length} characters`;
    if (!Number.isSafeInteger(r.implied_value_usd) || r.implied_value_usd <= 0) return `${r.slug} has implied value ${r.implied_value_usd}`;
    if (!Number.isSafeInteger(r.expected_value_usd) || r.expected_value_usd <= 0) return `${r.slug} has expected value ${r.expected_value_usd}`;
    if (!(r.token_odds > 0 && r.token_odds <= 1)) return `${r.slug} has odds ${r.token_odds}`;
    if (!(r.range_lo_usd > 0 && r.range_hi_usd > r.range_lo_usd)) return `${r.slug} has a broken value range`;
  }
  return null;
}

/** A compact data.js: the dashboard's whole dataset as one script, no fetch and no network. */
export function dataScript(radar: RadarData): string {
  return `window.RADAR=${JSON.stringify(radar)};\n`;
}
