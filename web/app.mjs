import { captureList, networkRows, targetRows, pathText, foreignNetworks, filterTraces, asNames, alternative, groups, destination, routeKey, routeHash, verdict, parseProbeId, probeSummary, percent } from './model.mjs';

const $ = selector => document.querySelector(selector);

const TRACE_LIMIT = 200;
let index = null;
let capture = null;
let captureLoad = 0;
let probeLoad = 0;

function el(tag, text, attrs = {}) {
  const node = document.createElement(tag);
  if (text != null) node.textContent = text;
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
  return node;
}

function when(value) {
  if (value == null) return '—';
  const date = new Date(typeof value === 'number' ? value * 1000 : value);
  return Number.isNaN(date.valueOf()) ? String(value) : date.toISOString().replace('T', ' ').slice(0, 16) + ' UTC';
}

const atlasLink = id => el('a', `#${id}`, { href: `https://atlas.ripe.net/measurements/${id}/`, rel: 'noreferrer' });

const button = (label, action, cls = '') => {
  const b = el('button', label, {type:'button', class:cls});
  b.addEventListener('click', action);
  return b;
};
const countryNames = new Intl.DisplayNames(['en-CA'], {type:'region'});
const country = code => code && /^[A-Z]{2}$/.test(code) ? countryNames.of(code) : 'Unknown';
const plural = (n, one, many = one + 's') => n + ' ' + (n === 1 ? one : many);
function jump(id) {
  $(id).focus({preventScroll:true});
  $(id).scrollIntoView({block:'start'});
}
function renderTrend() {
  const points = captureList(index);
  $('#trend-section').hidden = points.length < 2;
  const box = $('#trend');
  box.replaceChildren();
  for (const p of points) {
    const pct = p.eligible ? percent(p.left_country, p.eligible) : null;
    const b = button('', () => openDate(p, '#capture-title'), 'trend-row');
    b.setAttribute('aria-pressed',p.id === capture.id);
    const bar = el('span',null,{class:'track'});
    const fill = el('span');
    fill.style.width = (pct ?? 0) + '%';
    bar.append(fill);
    b.append(el('span',when(p.at)),bar,el('span',pct == null ? 'No qualifying tests' :
      pct + '% · ' + p.left_country + ' of ' + p.eligible));
    box.append(b);
  }
  const active = box.querySelector('[aria-pressed=true]');
  if (active) box.scrollTop = active.offsetTop;
}

function routeTitle(t) {
  return 'Probe ' + t.probe + ' → ' + destination(t);
}
function showRoute(t) {
  const hash = routeHash(capture.id,t);
  const card = $('#route-card');
  $('#journey').hidden = false;
  $('#route-select').value = routeKey(t);
  $('#permalink').href = hash;
  let note = '';
  for (const a of document.querySelectorAll('#examples a')) {
    if (a.hash === hash) {
      note = a.dataset.note;
      a.setAttribute('aria-current','true');
    } else a.removeAttribute('aria-current');
  }
  const network = t.probe_asn ? 'AS' + t.probe_asn : 'Network unknown';
  const name = asNames(capture)[String(t.probe_asn)];
  const source = 'Starting network · '+[name,network].filter(Boolean).join(' · ');
  card.replaceChildren(el('p',when(capture.at)+' · Saved internet test',{class:'eyebrow'}),
    el('h3',routeTitle(t)),el('p',source),el('strong',verdict(t),{class:'verdict'}));
  const bands = el('ol',null,{class:'bands','aria-label':'Consecutive public replies by country label'});
  const parts = groups(t);
  const evidence = $('#evidence');
  function inspect(i) {
    for (const [j,b] of [...bands.querySelectorAll('button')].entries()) {
      b.setAttribute('aria-pressed',String(i === j));
    }
    evidence.replaceChildren();
    if (!parts.length) return;
    const group = parts[i];
    evidence.append(el('h4','Group '+(i+1)+' · '+country(group.country)));
    const list = el('ul',null,{class:'hops'});
    for (const h of group.replies) {
      list.append(el('li',[h.ip,h.asn,h.as_name,h.ix?.name].filter(Boolean).join(' · ')));
    }
    evidence.append(list,el('p','Network names identify address records. A country label can be wrong even when the address belongs to a known network.',{class:'muted'}));
  }
  parts.forEach((g,i) => {
    const kind = g.country === 'CA' ? 'home' : g.country ? 'away' : 'unknown';
    const b = button('', () => inspect(i),kind);
    b.setAttribute('aria-controls','evidence');
    b.append(el('strong',country(g.country)),el('span',plural(g.replies.length,'reply','replies')));
    const li = el('li'); li.append(b); bands.append(li);
  });
  if (parts.length > 5) bands.classList.add('long');
  if (parts.length) card.append(el('p','Country labels in reply order · Select a group to see its addresses below.',{class:'muted'}),bands);
  else card.append(el('p','No public replies were saved.'));
  const gaps = t.unanswered_hops == null ? 'Silent step count unavailable' :
    plural(t.unanswered_hops,'unanswered step');
  card.append(el('p',plural(t.hops.length,'public reply','public replies')+' · '+gaps+
    ' · '+(t.unknown_hops ?? 'Unknown number of')+' unlocated public '+(t.unknown_hops===1?'reply':'replies'),
    {class:'muted'}));
  if (t.reached && t.eligible && t.left_country) {
    card.append(el('p','A boomerang route leaves Canada on the way to another Canadian endpoint and comes back. This test fits the address pattern. The boxes are database guesses about reply addresses, so even several flags can come from one network.'));
  }
  if (note) card.append(el('p',note,{class:'note'}));
  const japan = t.hops.find(h=>h.ip==='184.104.196.66' && h.country==='JP');
  if (japan) {
    const warning = el('p', note && t.measurement===249185741 && t.probe===20733 ? '' :
      'Why Japan? On December 6, 2026 the reverse name for '+japan.ip+' included yvr1, a Vancouver clue. Another test with this address helps explain why the Japan label is doubtful. ',{class:'note'});
    warning.append(el('a','Check the router names and reply times for probe 20733 →',{href:'routes/#mississauga'}));
    card.append(warning);
  }
  card.append(el('small','Boxes show order only. Missing steps have no saved position. These labels cannot confirm a border crossing.'));
  inspect(Math.max(0,parts.findIndex(g=>g.country && g.country!=='CA')));
  const links = el('p');
  links.append('RIPE Atlas measurement ',atlasLink(t.measurement),' · ',
    el('a','Original hop numbers and times for probe '+t.probe+' (JSON)',{
      href:'https://atlas.ripe.net/api/v2/measurements/'+encodeURIComponent(t.measurement)+'/results/?probe_ids='+encodeURIComponent(t.probe),
      rel:'noreferrer'}));
  card.append(links);
  const other = alternative(capture.traces,t);
  const actions = $('#alternatives');
  actions.replaceChildren();
  if (other) actions.append(button('Same destination, try probe '+other.probe,()=>choose(other)));
  if (capture.traces.length>1) actions.append(button('Next test →',()=>choose(capture.traces[(capture.traces.indexOf(t)+1)%capture.traces.length])));
}

function choose(t) {
  const hash = routeHash(capture.id,t);
  if (location.hash === hash) { showRoute(t); jump('#walk-title'); }
  else location.hash = hash;
}
function browse(network,target) {
  $('#only-left').checked = false;
  $('#network-filter').value = network;
  $('#target-filter').value = target;
  renderTraces();
  jump('#trace-title');
}

function fillSelect(select, options) {
  const keep = select.value;
  select.replaceChildren(select.options[0]);
  for (const [value, label] of options) select.append(el('option', label, { value }));
  select.value = options.some(([value]) => value === keep) ? keep : '';
}

function renderTraces() {
  const list = filterTraces(capture, {
    onlyLeft: $('#only-left').checked, network: $('#network-filter').value, target: $('#target-filter').value });
  $('#trace-count').textContent = `${list.length} ${list.length === 1 ? 'traceroute' : 'traceroutes'}${list.length > TRACE_LIMIT ? `, first ${TRACE_LIMIT} shown` : ''}.`;
  const box = $('#traces');
  box.replaceChildren();
  for (const trace of list.slice(0, TRACE_LIMIT)) {
    const item = el('li', null, { class: trace.left_country ? 'trace left' : 'trace' });
    const head = el('p');
    head.append(el('strong', `Probe ${trace.probe}`), ` (AS${trace.probe_asn ?? '?'}) → ${trace.target_label} · `, atlasLink(trace.measurement));
    const path = el('p', pathText(trace), { class: 'path' });
    item.append(head, path, button('Follow this test',()=>choose(trace)));
    const foreign = foreignNetworks(trace);
    if (foreign.length) item.append(el('p', `Networks at outside addresses · ${foreign.join(', ')}`, { class: 'muted' }));
    if (trace.exchanges?.length) item.append(el('p', `Exchange points: ${trace.exchanges.join(', ')}`, { class: 'muted' }));
    if (!trace.reached) item.append(el('p', 'The test did not confirm arrival.', { class: 'muted' }));
    if (trace.unanswered_hops) item.append(el('p', `${trace.unanswered_hops} unanswered hops.`, {class:'muted'}));
    if (!trace.eligible) item.append(el('p', 'Excluded from the percentage: incomplete route or endpoints not both known Canadian.', {class:'muted'}));
    const details = el('details');
    details.append(el('summary', `${trace.hops.length} public replies in order`));
    const hops = el('ol', null, { class: 'hops' });
    for (const hop of trace.hops) {
      hops.append(el('li', `${hop.ip}  ${hop.country ?? '??'}  ${hop.asn ?? ''} ${hop.as_name ?? ''}${hop.ix ? `  [${hop.ix.name}]` : ''}`));
    }
    details.append(hops);
    item.append(details);
    box.append(item);
  }
}

function renderCapture() {
  const s = capture.summary;
  $('#capture-info').textContent = `Capture taken ${when(capture.at)}: ${capture.targets.length} destinations, up to ${capture.settings.probes_per_target} ${capture.settings.probe_country} probes each, IPv${capture.settings.address_family} ${capture.settings.protocol}.`;
  $('#headline').hidden = false;
  $('#headline-pct').textContent = s.eligible ? `${percent(s.left_country, s.eligible)}%` : '—';
  $('#ratio').textContent = s.eligible ? s.left_country+' of '+s.eligible+' qualifying tests had an address labelled outside Canada.' : 'No qualifying tests. There is no percentage for this date.';
  const totals = $('#breakdown');
  totals.replaceChildren();
  for (const [cls,n,label] of [['away',s.left_country,'Possible detour'],['home',(s.eligible||0)-s.left_country,'No outside label seen'],['unknown',s.traces-(s.eligible||0),'Excluded']]) {
    const line = el('div',null,{class:'total'});
    const track = el('span',null,{class:'track'});
    const fill = el('span',null,{class:cls});
    fill.style.width = percent(n,s.traces)+'%';
    track.append(fill);
    line.append(el('span',label),track,el('strong',n));
    totals.append(line);
  }
  $('#headline-detail').textContent = 'The bars split all '+s.traces+' tests. Only tests that reached their destination with both ends known to be Canadian qualify for the percentage. Each counts once. '+(s.with_unanswered_hops == null ? 'The unanswered count is unavailable.' : s.with_unanswered_hops+' tests had unanswered steps.')+' Tests with unlocated public addresses · '+s.with_unknown_hops+'. Missing replies can hide detours. Address lookups can suggest crossings that never happened. This sample cannot measure the share of all Canadian traffic.'+(capture.geolocation ? '' : ' IPinfo labels were unavailable.');
  const select = $('#route-select');
  select.replaceChildren(...capture.traces.map(t=>new Option(routeTitle(t)+' · '+verdict(t),routeKey(t))));
  $('#only-left').checked = s.left_country > 0;
  $('#network-filter').value = $('#target-filter').value = '';

  const networks = networkRows(capture);
  const nbody = $('#networks tbody');
  nbody.replaceChildren();
  for (const row of networks) {
    const tr = el('tr');
    nbody.append(tr);
    const cell = el('td');
    if (row.asn) cell.append(button([row.asn,row.name].filter(Boolean).join(' · '),()=>browse(row.asn,''),'link'));
    else cell.textContent = 'Unknown';
    tr.append(cell, el('td', `${row.eligible} eligible / ${row.traces}`), el('td', row.pct == null ? '—' : `${row.leftCountry} (${row.pct}%)`));
  }
  const transit = $('#transit');
  transit.replaceChildren();
  for (const t of s.foreign_transit) transit.append(el('li', `${t.asn}${t.as_name ? ` ${t.as_name}` : ''}: ${t.traces} ${t.traces === 1 ? 'trace' : 'traces'}`));
  if (!s.foreign_transit.length) transit.append(el('li', 'None in this capture.'));

  const targets = targetRows(capture);
  const tbody = $('#targets tbody');
  tbody.replaceChildren();
  for (const row of targets) {
    const tr = el('tr');
    const link = el('td');
    link.append(atlasLink(row.measurement));
    const cell = el('td');
    cell.append(button(row.label,()=>browse('',row.target),'link'));
    tr.append(cell, el('td', `${row.eligible} eligible / ${row.traces}`), el('td', row.pct == null ? '—' : `${row.leftCountry} (${row.pct}%)`), link);
    tbody.append(tr);
  }
  fillSelect($('#network-filter'), networks.filter(r => r.asn).map(r => [r.asn, `${r.asn}${r.name ? ` ${r.name}` : ''}`]));
  fillSelect($('#target-filter'), targets.map(r => [r.target, r.label]));
  for (const id of ['#network-section', '#target-section', '#trace-section']) $(id).hidden = false;
  renderTraces();
  renderTrend();
}

async function loadCapture(entry, requested, focus) {
  const current = ++captureLoad;
  $('#route-status').textContent = '';
  try {
    if (!entry) {
      capture = null;
      $('#capture').selectedIndex = -1;
      for (const id of ['#headline','#network-section','#target-section','#trace-section','#trend-section']) $(id).hidden = true;
      throw Error('This saved date is unavailable. Choose a date below.');
    }
    $('#capture').value = entry.id;
    if (capture?.id !== entry.id) {
      capture = null;
      for (const id of ['#journey','#headline','#network-section','#target-section','#trace-section','#trend-section']) $(id).hidden = true;
      $('#capture-info').textContent = 'Loading '+when(entry.at)+'…';
      $('#route-status').textContent = 'Opening saved tests…';
      const response = await fetch('./data/'+entry.file);
      if (!response.ok) throw Error('That capture could not be loaded. Choose another date below.');
      const next = await response.json();
      if (current !== captureLoad) return;
      capture = next;
      renderCapture();
    }
    $('#journey').hidden = true;
    const rows = capture.traces;
    const t = requested ? rows.find(r=>routeKey(r)===requested) : rows.find(r=>r.left_country) || rows.find(r=>r.eligible) || rows[0];
    if (!t) {
      $('#route-status').textContent = requested ? 'That test is missing from this capture. Browse its tests below.' : 'No tests are available for this date.';
      return;
    }
    showRoute(t);
    $('#route-status').textContent = '';
    if (focus) jump(focus);
  } catch (error) {
    if (current !== captureLoad) return;
    $('#journey').hidden = true;
    $('#route-status').textContent = error.message;
    $('#capture-info').textContent = error.message;
  }
}
function openDate(entry,focus) {
  history.replaceState(null,'','#capture='+encodeURIComponent(entry.id));
  loadCapture(entry,null,focus);
}
function readLink(focus) {
  const params = new URLSearchParams(location.hash.slice(1));
  const id = params.get('capture');
  if (!id && location.hash) return;
  const entry = id ? index.captures.find(c=>c.id===id) : captureList(index)[0];
  const key = params.has('measurement') || params.has('probe') ? params.get('measurement')+'/'+params.get('probe') : null;
  loadCapture(entry,key,focus);
}

async function lookupProbe(event) {
  event.preventDefault();
  const current = ++probeLoad;
  const status = $('#probe-status');
  const result = $('#probe-result');
  result.hidden = true;
  let id;
  try {
    id = parseProbeId($('#probe-input').value);
  } catch (error) {
    status.textContent = error.message;
    return;
  }
  status.textContent = `Looking up probe ${id}…`;
  try {
    const response = await fetch(`https://atlas.ripe.net/api/v2/probes/${id}/`, { headers: { Accept: 'application/json' }, credentials:'omit', referrerPolicy:'no-referrer', signal:AbortSignal.timeout(12000) });
    if (current !== probeLoad) return;
    if (response.status === 404) { status.textContent = `There is no probe ${id}.`; return; }
    if (!response.ok) throw new Error(String(response.status));
    const probe = probeSummary(await response.json());
    if (current !== probeLoad) return;
    result.replaceChildren();
    const fact = (term, value) => { if (value) result.append(el('dt', term), el('dd', String(value))); };
    fact('Status', `${probe.connected ? '● ' : '○ '}${probe.status}${probe.since ? ` since ${when(probe.since)}` : ''}`);
    fact('Network', probe.asn ? `AS${probe.asn}` : null);
    fact('Country', probe.country);
    fact('Description', probe.description);
    fact('First connected', probe.firstConnected ? when(probe.firstConnected) : null);
    fact('Anchor', probe.anchor ? 'Yes' : null);
    result.hidden = false;
    status.textContent = '';
    const link = el('a', `Probe ${probe.id} on RIPE Atlas ↗`, { href: `https://atlas.ripe.net/probes/${probe.id}/`, rel: 'noreferrer' });
    status.append(link);
  } catch {
    if (current !== probeLoad) return;
    status.textContent = 'The lookup failed. Try again in a moment.';
  }
}

$('#probe-form').addEventListener('submit', lookupProbe);
for (const id of ['#only-left', '#network-filter', '#target-filter']) $(id).addEventListener('change', () => capture && renderTraces());

try {
  const response = await fetch('./data/index.json', { cache: 'no-cache' });
  if (!response.ok) throw new Error(String(response.status));
  index = await response.json();
  const captures = captureList(index);
  if (index.home_probe_id) $('#probe-input').value = String(index.home_probe_id);
  const select = $('#capture');
  for (const entry of captures) select.append(el('option', when(entry.at), { value: entry.id }));
  if (!captures.length) {
    $('#capture-info').textContent = '';
    $('#empty').hidden = false;
    select.disabled = true;
  } else {
    select.addEventListener('change', () => openDate(captures.find(c => c.id === select.value),'#walk-title'));
    $('#latest').onclick = () => openDate(captures[0],'#walk-title');
    $('#route-select').onchange = event => choose(capture.traces.find(t=>routeKey(t)===event.target.value));
    window.addEventListener('hashchange', () => readLink('#walk-title'));
    for (const id of ['capture-title','trace-title','main']) {
      document.querySelector('a[href="#'+id+'"]').addEventListener('click',event=>{
        event.preventDefault();
        if (id === 'trace-title' && capture) browse('','');
        else jump('#'+id);
      });
    }
    $('#examples').addEventListener('click', event => {
      if (event.target.hash === location.hash) { event.preventDefault(); readLink('#walk-title'); }
    });
    if (!new URLSearchParams(location.hash.slice(1)).has('capture')) await loadCapture(captures[0]);
    else readLink('#walk-title');
  }
} catch {
  $('#capture-info').textContent = $('#route-status').textContent = 'The captures could not be loaded. Try the explained routes above.';
}
