"""Extract video entries (slug, title, transcript paragraphs, CTA) from
settle-web/src/content/videos.ts into videos.json for the render pipeline.

The registry is pure data with a uniform shape — regex extraction is safe here
because string literals are double-quoted and contain no embedded unescaped
double quotes. Verified output by inspection after each run.
"""
import json, re, sys

SRC = '/Users/obdulreid/Sites/Settle/settle-web/src/content/videos.ts'
raw = open(SRC).read()

# Split on video object boundaries: each video object starts with `slug: '...'`
videos = []
# grab blocks between `slug: '` occurrences inside the videos array
blocks = re.split(r"\n  \{\n    slug: ", raw)[1:]
for b in blocks:
    slug = re.match(r"'([^']+)'", b).group(1)
    title = re.search(r"title: '((?:[^'\\]|\\.)*)'", b)
    title = title.group(1) if title else slug
    dur = re.search(r"durationSec: (\d+)", b)
    dur = int(dur.group(1)) if dur else 75
    tool_label = re.search(r"relatedToolLabel: '([^']+)'", b)
    tool_label = tool_label.group(1) if tool_label else 'Free Tool'
    # transcript: all `text: "..."` entries inside the transcript array,
    # up to relatedTool:
    tpart = b.split('relatedTool')[0]
    paras = re.findall(r'text: "((?:[^"\\]|\\.)*)"', tpart)
    paras = [p.replace('\\"', '"').replace("\\'", "'").replace('\\n', ' ') for p in paras]
    videos.append({
        'slug': slug, 'title': title, 'durationSec': dur,
        'toolLabel': tool_label, 'paras': paras,
    })

out = '/Users/obdulreid/Sites/Settle/scripts/video-render/videos.json'
json.dump(videos, open(out, 'w'), indent=2)
print(f"{len(videos)} videos extracted:")
for v in videos:
    print(f"  {v['slug']}: {len(v['paras'])} paras, ~{v['durationSec']}s")
