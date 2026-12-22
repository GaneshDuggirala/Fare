import { CalcContext, calculateProfitability, cmpValue, metricValue } from './calc';
import {
  formatKm,
  formatMinutes,
  formatPerHour,
  formatPerKm,
  formatRupees,
  uid,
} from './format';
import {
  CustomRule,
  Evaluation,
  FareRule,
  FilterSettings,
  Metric,
  Operator,
  PlatformId,
  RideOffer,
  RuleResult,
  Strictness,
  ThresholdKey,
  Thresholds,
  Verdict,
} from './types';

interface MetricMeta {
  name: string;
  short: string;
  fmt: (n: number) => string;
  /** Is a higher value better? Used to pick sensible default operators in the rule builder. */
  higherIsBetter: boolean;
  unitHint: string;
}

export const METRICS: Record<Metric, MetricMeta> = {
  fare: { name: 'Fare', short: 'Fare', fmt: n => formatRupees(n), higherIsBetter: true, unitHint: '₹' },
  perKm: { name: 'Earnings per km', short: '₹/km', fmt: n => formatPerKm(n), higherIsBetter: true, unitHint: '₹/km' },
  perHour: { name: 'Earnings per hour', short: '₹/hour', fmt: n => formatPerHour(n), higherIsBetter: true, unitHint: '₹/h' },
  netProfit: { name: 'Net profit', short: 'Net', fmt: n => formatRupees(n), higherIsBetter: true, unitHint: '₹' },
  pickupKm: { name: 'Pickup distance', short: 'Pickup km', fmt: n => formatKm(n), higherIsBetter: false, unitHint: 'km' },
  pickupMin: { name: 'Pickup time', short: 'Pickup min', fmt: n => formatMinutes(n), higherIsBetter: false, unitHint: 'min' },
  tripKm: { name: 'Trip distance', short: 'Trip km', fmt: n => formatKm(n), higherIsBetter: true, unitHint: 'km' },
  tripMin: { name: 'Trip duration', short: 'Trip min', fmt: n => formatMinutes(n), higherIsBetter: false, unitHint: 'min' },
  totalKm: { name: 'Total distance (with pickup)', short: 'Total km', fmt: n => formatKm(n), higherIsBetter: false, unitHint: 'km' },
};

export const OPERATORS: Operator[] = ['>=', '>', '<=', '<'];

const THRESHOLD_DEFS: Record<ThresholdKey, { metric: Metric; op: Operator; label: string }> = {
  minFare: { metric: 'fare', op: '>=', label: 'Minimum fare' },
  minPerKm: { metric: 'perKm', op: '>=', label: 'Minimum earnings per km' },
  minPerHour: { metric: 'perHour', op: '>=', label: 'Minimum earnings per hour' },
  maxPickupKm: { metric: 'pickupKm', op: '<=', label: 'Maximum pickup distance' },
  maxPickupMin: { metric: 'pickupMin', op: '<=', label: 'Maximum pickup time' },
  minNetProfit: { metric: 'netProfit', op: '>=', label: 'Minimum net profit' },
};
export const THRESHOLD_KEYS = Object.keys(THRESHOLD_DEFS) as ThresholdKey[];
export const thresholdLabel = (k: ThresholdKey): string => THRESHOLD_DEFS[k].label;
export const thresholdMetric = (k: ThresholdKey): Metric => THRESHOLD_DEFS[k].metric;

/** Effective thresholds for a platform: global values replaced by that platform's overrides. */
export function effectiveThresholds(filters: FilterSettings, platform: PlatformId): Thresholds {
  const o = filters.platformOverrides[platform] ?? {};
  const out = { ...filters.global };
  (Object.keys(o) as ThresholdKey[]).forEach(k => {
    if (o[k] !== undefined) {
      out[k] = o[k] as number | null;
    }
  });
  return out;
}

/** Flattens thresholds + custom rules into the single rule list both engines evaluate. */
export function buildRules(filters: FilterSettings, platform: PlatformId): FareRule[] {
  const t = effectiveThresholds(filters, platform);
  const rules: FareRule[] = [];
  THRESHOLD_KEYS.forEach(k => {
    const v = t[k];
    if (v !== null && v !== undefined) {
      const d = THRESHOLD_DEFS[k];
      rules.push({
        id: k,
        label: d.label,
        metric: d.metric,
        op: d.op,
        value: v,
        strictness: filters.strictness[k],
      });
    }
  });
  filters.customRules
    .filter(r => r.enabled && (r.platform === 'any' || r.platform === platform))
    .forEach(r => rules.push(stripCustom(r)));
  return rules;
}

function stripCustom(r: CustomRule): FareRule {
  return { id: r.id, label: r.label, metric: r.metric, op: r.op, value: r.value, strictness: r.strictness };
}

function compare(actual: number, op: Operator, threshold: number): boolean {
  const a = cmpValue(actual);
  const t = cmpValue(threshold);
  switch (op) {
    case '>=':
      return a >= t;
    case '>':
      return a > t;
    case '<=':
      return a <= t;
    case '<':
      return a < t;
  }
}

function sentence(
  rule: FareRule,
  outcome: RuleResult['outcome'],
  actual: number | null,
  estimated: boolean,
): string {
  const m = METRICS[rule.metric];
  const t = m.fmt(rule.value);
  if (outcome === 'unknown' || actual === null) {
    return `${m.name} is not shown in this offer, so "${rule.label}" (${rule.op} ${t}) could not be checked.`;
  }
  const a = `${estimated ? '≈' : ''}${m.fmt(actual)}`;
  const pass = outcome === 'pass';
  switch (rule.op) {
    case '>=':
      return pass ? `${m.name} ${a} meets your ${t} minimum.` : `${m.name} ${a} is below your ${t} minimum.`;
    case '<=':
      return pass ? `${m.name} ${a} is within your ${t} limit.` : `${m.name} ${a} exceeds your ${t} limit.`;
    case '>':
      return pass ? `${m.name} ${a} is above ${t}.` : `${m.name} ${a} is not above ${t}.`;
    case '<':
      return pass ? `${m.name} ${a} is under ${t}.` : `${m.name} ${a} is not under ${t}.`;
  }
}

export function evaluateRule(
  rule: FareRule,
  offer: RideOffer,
  ctx: CalcContext,
  p = calculateProfitability(offer, ctx),
): RuleResult {
  const mv = metricValue(rule.metric, offer, p, ctx);
  const outcome: RuleResult['outcome'] =
    mv.value === null ? 'unknown' : compare(mv.value, rule.op, rule.value) ? 'pass' : 'fail';
  return {
    ruleId: rule.id,
    label: rule.label,
    metric: rule.metric,
    op: rule.op,
    threshold: rule.value,
    strictness: rule.strictness,
    actual: mv.value,
    estimated: mv.estimated,
    outcome,
    message: sentence(rule, outcome, mv.value, mv.estimated),
  };
}

/**
 * Verdict logic (deliberately simple so the driver can predict it):
 *  - any REQUIRED rule fails            -> REJECT
 *  - otherwise any PREFERRED rule fails,
 *    or any rule cannot be checked      -> REVIEW
 *  - otherwise                          -> ACCEPTABLE
 */
export function decide(results: RuleResult[]): Verdict {
  if (results.some(r => r.outcome === 'fail' && r.strictness === 'must')) {
    return 'REJECT';
  }
  if (results.some(r => r.outcome !== 'pass')) {
    return 'REVIEW';
  }
  return 'ACCEPTABLE';
}

export function evaluateOffer(offer: RideOffer, rules: FareRule[], ctx: CalcContext): Evaluation {
  const profitability = calculateProfitability(offer, ctx);
  const results = rules.map(r => evaluateRule(r, offer, ctx, profitability));
  const verdict = decide(results);
  return { verdict, results, profitability, headline: buildHeadline(offer, verdict, profitability, results) };
}

export function buildHeadline(
  offer: Pick<RideOffer, 'fare'>,
  verdict: Verdict,
  p: Evaluation['profitability'],
  results: RuleResult[],
): string {
  const bits: string[] = [];
  if (offer.fare !== null) {
    bits.push(formatRupees(offer.fare));
  }
  if (p.totalKm !== null) {
    bits.push(formatKm(p.totalKm));
  }
  if (p.netEarnings !== null) {
    bits.push(`net ≈${formatRupees(p.netEarnings)}`);
  }
  if (p.perKm !== null) {
    bits.push(formatPerKm(p.perKm));
  }
  const blocker = results.find(r => r.outcome === 'fail' && r.strictness === 'must') ??
    results.find(r => r.outcome !== 'pass');
  const tail = verdict === 'ACCEPTABLE' || !blocker ? '' : ` — ${blocker.message}`;
  return `${bits.join(' · ')}${tail}`;
}

export function verdictLabel(v: Verdict): string {
  return v === 'ACCEPTABLE' ? 'Acceptable' : v === 'REVIEW' ? 'Review' : 'Reject';
}

/* ---------------------------- custom rule helpers ---------------------------- */

export function newCustomRule(partial: Partial<CustomRule> = {}): CustomRule {
  const metric = partial.metric ?? 'perKm';
  return {
    id: uid('rule'),
    label: partial.label ?? '',
    metric,
    op: partial.op ?? (METRICS[metric].higherIsBetter ? '>=' : '<='),
    value: partial.value ?? 0,
    strictness: partial.strictness ?? 'prefer',
    enabled: true,
    platform: partial.platform ?? 'any',
  };
}

export function describeRule(r: FareRule): string {
  const m = METRICS[r.metric];
  return `${m.name} ${r.op} ${m.fmt(r.value)} · ${r.strictness === 'must' ? 'required' : 'preferred'}`;
}

export function autoRuleLabel(r: Pick<FareRule, 'metric' | 'op' | 'value'>): string {
  const m = METRICS[r.metric];
  const word = r.op === '>=' || r.op === '>' ? 'Minimum' : 'Maximum';
  return `${word} ${m.name.toLowerCase()}`;
}

export function validateRuleDraft(r: Pick<CustomRule, 'label' | 'value'>): string | null {
  if (!Number.isFinite(r.value) || r.value < 0) {
    return 'Enter a value of zero or more.';
  }
  if (r.label.trim().length > 40) {
    return 'Keep the name under 40 characters.';
  }
  return null;
}

export const strictnessLabel = (s: Strictness): string => (s === 'must' ? 'Required' : 'Preferred');
