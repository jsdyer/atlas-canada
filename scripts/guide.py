"""Build an illustrated reading guide from pinned, already published measurements."""
from html import escape as h
from itertools import groupby
import json
from urllib.parse import urlencode
from xml.etree import ElementTree as ET


def cards(stage):
    shortcuts, examples = [], []
    available = {c["id"]: c["file"] for c in json.loads((stage / "data/index.json").read_text())["captures"]}
    for item in json.loads((stage / "examples.json").read_text()):
        capture = json.loads((stage / "data" / available[item["capture"]]).read_text())
        t, = [t for t in capture["traces"] if all(t[k] == item[k] for k in ("measurement", "probe"))]
        fragment = '#' + h(urlencode({k: item[k] for k in ("capture", "measurement", "probe")}))
        label, note = h(item["label"]), h(item["note"])
        shortcuts.append(f'<a class="chip" href="{fragment}" data-note="{note}">{label}</a>')
        blocks = []
        for country, replies in groupby(t["hops"], key=lambda hop: hop.get("country")):
            kind = 'home' if country == 'CA' else 'away' if country else 'unknown'
            count = len(list(replies))
            blocks.append(f'<li class="{kind}"><strong>{h(country or "?")}</strong>{count} public {"reply" if count == 1 else "replies"}</li>')
        examples.append(f'''<section><h2>{label}</h2>
        <p>Probe {int(t["probe"])} → {h(t["target_label"].split(" anchor (")[0])} · {h(capture["at"][:16].replace("T", " "))} UTC</p>
        <ol class="bands">{"".join(blocks)}</ol><p>{note}</p>
        <p><a href="../{fragment}">Follow these replies</a> · <a href="https://atlas.ripe.net/measurements/{int(t["measurement"])}/">RIPE Atlas measurement</a></p></section>''')
    return ''.join(shortcuts), ''.join(examples)


def publish(stage, tool, counter):
    shortcuts, examples = cards(stage)
    base = 'https://coolcode.ca' + tool['url']
    title = 'How to read a Canadian internet route'
    intro = 'Compare two tests to the same Québec server and investigate a Japan label on the way to Mississauga. See what a traceroute can tell you about possible border crossings.'
    folder = stage / 'routes'
    folder.mkdir()
    (folder / 'index.html').write_text(f'''<!doctype html>
<html lang="en-CA"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>{title} · Atlas Canada</title><meta name="description" content="{intro}">
<link rel="canonical" href="{base}routes/"><link rel="stylesheet" href="../style.css">
<meta property="og:title" content="{title}"><meta property="og:description" content="{intro}">
<meta property="og:url" content="{base}routes/"><meta name="referrer" content="no-referrer">{counter}</head>
<body data-tool-id="{tool['id']}"><header><a href="../">← Atlas Canada</a><a href="https://coolcode.ca/">CoolCode.ca</a></header>
<main><p class="eyebrow">Three saved tests · RIPE Atlas</p><h1>{title}</h1><p class="intro">{intro}</p>
<p>No account · No ads · <a href="https://coolcode.ca/about/#our-commitments">How CoolCode works</a></p>
<h2>Read the replies from left to right</h2>
<p>A probe is a device that sends test traffic. A traceroute asks routers along the way to reply. Each step is a hop.
Some hops stay silent. For a public address that replies, a lookup may suggest a country.</p>
<p>Each box groups consecutive public replies with the same country label. CA means Canada, US means United States and JP means Japan.
Box widths carry no distance or timing information. Silent steps have no saved position in these diagrams.</p>{examples}
<h2>What does the percentage measure?</h2>
<p>Count the tests that reached their destination and have two known Canadian endpoints. Within that group, count the tests with at least one public address labelled outside Canada. Divide the second count by the first and multiply by 100.
Each test counts once, even if several addresses have foreign labels. A missing reply can hide a detour. A misplaced address can suggest one that never happened.</p>
<p>The sample describes those probes, servers and times. It cannot tell you the share of Canadian traffic that crosses a border, where a service stores data or which path a reply takes back.</p>
<p><a href="../">Explore the latest tests</a> · <a href="/packet-detour/">Read your own traceroute</a></p>
</main><footer>Measurements by <a href="https://atlas.ripe.net/">RIPE Atlas</a> · Address labels from <a href="https://ipinfo.io/">IPinfo</a> and <a href="https://www.peeringdb.com/">PeeringDB</a></footer></body></html>''')
    tree = ET.Element('urlset', xmlns='http://www.sitemaps.org/schemas/sitemap/0.9')
    for path in ('', 'routes/'):
        ET.SubElement(ET.SubElement(tree, 'url'), 'loc').text = base + path
    ET.ElementTree(tree).write(stage / 'sitemap.xml', encoding='utf-8', xml_declaration=True)
    return shortcuts
