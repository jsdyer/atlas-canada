// Pure functions for the Atlas Canada page. No DOM access here.

export function captureList(index) {
  if (!index || !Array.isArray(index.captures)) throw new TypeError('Unexpected index data');
  return [...index.captures].sort((a, b) => b.id.localeCompare(a.id));
}

export function percent(part, whole) {
  return whole ? Math.round((part / whole) * 1000) / 10 : 0;
}

const asKey = asn => (asn == null ? 'unknown' : String(asn).replace(/^AS/i, ''));

export function asNames(capture) {
  const names = {};
  for (const trace of capture.traces ?? []) {
    for (const hop of trace.hops ?? []) {
      if (hop.asn && hop.as_name) names[asKey(hop.asn)] = hop.as_name;
    }
  }
  return names;
}

export function networkRows(capture) {
  const names = asNames(capture);
  return Object.entries(capture.summary?.by_probe_network ?? {})
    .map(([asn, counts]) => ({
      asn: asn === 'unknown' ? null : `AS${asKey(asn)}`,
      name: names[asKey(asn)] ?? null,
      traces: counts.traces,
      leftCountry: counts.left_country,
      eligible: counts.eligible ?? 0,
      pct: counts.eligible ? percent(counts.left_country, counts.eligible) : null,
    }))
    .sort((a, b) => b.pct - a.pct || b.traces - a.traces || String(a.asn).localeCompare(String(b.asn)));
}

export function targetRows(capture) {
  const rows = new Map();
  for (const trace of capture.traces ?? []) {
    const row = rows.get(trace.target) ?? { target: trace.target, label: trace.target_label, measurement: trace.measurement, traces: 0, eligible: 0, leftCountry: 0 };
    row.traces += 1;
    row.eligible += trace.eligible ? 1 : 0;
    row.leftCountry += trace.left_country ? 1 : 0;
    rows.set(trace.target, row);
  }
  return [...rows.values()].map(r => ({ ...r, pct: r.eligible ? percent(r.leftCountry, r.eligible) : null }))
    .sort((a, b) => b.pct - a.pct || a.label.localeCompare(b.label));
}

export function pathText(trace) {
  return (trace.countries ?? []).length ? trace.countries.join(' → ') : 'no located hops';
}

export function foreignNetworks(trace, home = 'CA') {
  const seen = new Map();
  for (const hop of trace.hops ?? []) {
    if (hop.country && hop.country !== home && hop.asn && !seen.has(hop.asn)) seen.set(hop.asn, hop.as_name ?? '');
  }
  return [...seen].map(([asn, name]) => (name ? `${asn} ${name}` : asn));
}

export function filterTraces(capture, { onlyLeft = false, network = '', target = '' } = {}) {
  return (capture.traces ?? []).filter(t =>
    (!onlyLeft || t.left_country)
    && (!network || `AS${asKey(t.probe_asn)}` === network)
    && (!target || t.target === target));
}

export function trend(index) {
  return [...index.captures].filter(c => c.eligible > 0).sort((a, b) => a.id.localeCompare(b.id))
    .map(c => ({ id: c.id, at: c.at, traces: c.eligible, leftCountry: c.left_country, pct: percent(c.left_country, c.eligible) }));
}

export function parseProbeId(input) {
  const text = String(input ?? '').trim().replace(/^#/, '');
  if (!/^\d{1,8}$/.test(text) || Number(text) < 1) throw new Error('Enter a probe number, such as 1234');
  return Number(text);
}

export function probeSummary(data) {
  if (!data || typeof data.id !== 'number') throw new Error('Unexpected probe data');
  return {
    id: data.id,
    status: data.status?.name ?? 'Unknown',
    since: data.status?.since ?? null,
    asn: data.asn_v4 ?? data.asn_v6 ?? null,
    country: data.country_code ?? null,
    description: data.description ?? '',
    anchor: Boolean(data.is_anchor),
    firstConnected: data.first_connected ?? null,
    connected: data.status?.name === 'Connected',
  };
}

// Gaps without a recorded position cannot be drawn between specific replies.
export function groups(trace) {
  const out = [];
  for (const hop of trace.hops ?? []) {
    const country = hop.country || null;
    if (out.at(-1)?.country !== country) out.push({country, replies: []});
    out.at(-1).replies.push(hop);
  }
  return out;
}

export function verdict(t) {
  if (!t.reached) return 'Destination not confirmed · excluded';
  if (!t.eligible) return 'Canadian endpoints not confirmed · excluded';
  if (t.left_country) return 'Possible detour outside Canada';
  if (!(t.hops ?? []).some(h => h.country)) return 'No public replies with a country label';
  return 'No outside address identified';
}

export const routeKey = t => [t.measurement, t.probe].join('/');
export const routeHash = (capture, t) => '#' + new URLSearchParams({capture, measurement:t.measurement, probe:t.probe});
export const destination = t => t.target_label.replace(/ anchor \(.*\)$/, '');
export function alternative(traces, t) {
  const others = traces.filter(x => x.measurement === t.measurement && x.target === t.target && x.probe !== t.probe);
  return others.find(x => x.eligible && x.left_country !== t.left_country) || others.find(x => x.eligible) || others[0];
}
