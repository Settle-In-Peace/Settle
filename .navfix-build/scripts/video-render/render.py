"""Render faceless vertical shorts (1080x1920 mp4) from videos.json.

Pipeline per video:
  1. edge-tts narrates each transcript paragraph -> per-paragraph mp3
  2. Pillow renders a caption slide per paragraph + title card + end card
  3. ffmpeg concatenates slides (duration-matched to audio) and muxes narration

Usage: .venv/bin/python render.py [slug ...]   (no args = all videos)
Output: out/<slug>.mp4  (+out/<slug>/ intermediates for debugging)
"""
import asyncio, json, os, subprocess, sys, textwrap
from PIL import Image, ImageDraw, ImageFont

BASE = os.path.dirname(os.path.abspath(__file__))
W, H = 1080, 1920
BG = (15, 23, 42)        # slate-900
BG2 = (2, 6, 23)         # slate-950
ACCENT = (16, 185, 129)  # emerald-500
WHITE = (241, 245, 249)  # slate-100
MUTED = (148, 163, 184)  # slate-400
VOICE = 'en-US-AndrewNeural'

FONT_BOLD = '/System/Library/Fonts/Helvetica.ttc'
def font(size, idx=1):
    return ImageFont.truetype(FONT_BOLD, size, index=idx)

def wrap(draw, text, f, maxw):
    words, lines, cur = text.split(), [], ''
    for w in words:
        t = (cur + ' ' + w).strip()
        if draw.textlength(t, font=f) <= maxw:
            cur = t
        else:
            lines.append(cur); cur = w
    if cur: lines.append(cur)
    return lines

def slide_base():
    img = Image.new('RGB', (W, H), BG)
    d = ImageDraw.Draw(img)
    # subtle vertical gradient feel: darker bottom band
    for y in range(H - 500, H):
        a = (y - (H - 500)) / 500
        r = int(BG[0] + (BG2[0] - BG[0]) * a)
        g = int(BG[1] + (BG2[1] - BG[1]) * a)
        b = int(BG[2] + (BG2[2] - BG[2]) * a)
        d.line([(0, y), (W, y)], fill=(r, g, b))
    # accent bar top
    d.rectangle([0, 0, W, 14], fill=ACCENT)
    return img, d

def brand_footer(d):
    f = font(34, 1)
    t = 'settleinpeace.com'
    tw = d.textlength(t, font=f)
    d.text(((W - tw) / 2, H - 120), t, font=f, fill=MUTED)

def center_text(d, lines, f, ystart, fill, spacing=1.35):
    y = ystart
    lh = int(f.size * spacing)
    for ln in lines:
        tw = d.textlength(ln, font=f)
        d.text(((W - tw) / 2, y), ln, font=f, fill=fill)
        y += lh
    return y

def render_title_card(title, path):
    img, d = slide_base()
    f = font(78)
    lines = wrap(d, title, f, W - 160)
    blockh = len(lines) * int(78 * 1.35)
    y = (H - blockh) // 2 - 60
    center_text(d, lines, f, y, WHITE)
    # small eyebrow
    ef = font(36)
    et = 'SETTLE IN PEACE'
    ew = d.textlength(et, font=ef)
    d.text(((W - ew) / 2, y - 110), et, font=ef, fill=ACCENT)
    brand_footer(d)
    img.save(path)

def render_caption(text, path, num, total):
    img, d = slide_base()
    f = font(62)
    lines = wrap(d, text, f, W - 150)
    lh = int(62 * 1.35)
    blockh = len(lines) * lh
    y = (H - blockh) // 2
    center_text(d, lines, f, y, WHITE)
    # progress dots
    totalw = total * 54
    x0 = (W - totalw) / 2
    for i in range(total):
        c = ACCENT if i < num else (51, 65, 85)
        d.ellipse([x0 + i * 54, H - 210, x0 + i * 54 + 22, H - 188], fill=c)
    brand_footer(d)
    img.save(path)

def render_end_card(tool_label, path):
    img, d = slide_base()
    f1 = font(54)
    t1 = 'Free tool:'
    tw1 = d.textlength(t1, font=f1)
    ymid = H // 2 - 160
    d.text(((W - tw1) / 2, ymid), t1, font=f1, fill=MUTED)
    f2 = font(72)
    lines = wrap(d, tool_label, f2, W - 160)
    center_text(d, lines, f2, ymid + 100, WHITE)
    # pill button
    pill_txt = 'Try it free — link below'
    fp = font(46)
    pw = d.textlength(pill_txt, font=fp) + 110
    px = (W - pw) / 2
    py = ymid + 100 + len(lines) * 97 + 90
    d.rounded_rectangle([px, py, px + pw, py + 108], radius=54, fill=ACCENT)
    d.text((px + 55, py + 28), pill_txt, font=fp, fill=(2, 6, 23))
    brand_footer(d)
    img.save(path)

def ffprobe_dur(path):
    r = subprocess.run(['ffprobe', '-v', 'quiet', '-show_entries', 'format=duration',
                        '-of', 'csv=p=0', path], capture_output=True, text=True)
    return float(r.stdout.strip())

async def tts_one(text, out, sem):
    async with sem:
        import edge_tts
        for attempt in range(3):
            try:
                c = edge_tts.Communicate(text, VOICE, rate='+4%')
                await c.save(out)
                return
            except Exception as e:
                if attempt == 2: raise
                await asyncio.sleep(2 * (attempt + 1))

async def render_video(v):
    slug = v['slug']
    wd = os.path.join(BASE, 'out', slug)
    os.makedirs(wd, exist_ok=True)
    paras = v['paras']

    # 1. TTS all paragraphs in parallel (bounded)
    sem = asyncio.Semaphore(3)
    audio = []
    await asyncio.gather(*[
        tts_one(p, os.path.join(wd, f'a{i}.mp3'), sem) for i, p in enumerate(paras)
    ])
    for i in range(len(paras)):
        audio.append(os.path.join(wd, f'a{i}.mp3'))

    # 2. slides
    render_title_card(v['title'], os.path.join(wd, 's_title.png'))
    for i, p in enumerate(paras):
        render_caption(p, os.path.join(wd, f's{i}.png'), i + 1, len(paras))
    render_end_card(v['toolLabel'], os.path.join(wd, 's_end.png'))

    # 3. concat audio with small gaps -> one narration track
    adurs = [ffprobe_dur(a) for a in audio]
    gap = os.path.join(wd, 'silence.mp3')
    subprocess.run(['ffmpeg', '-y', '-v', 'quiet', '-f', 'lavfi', '-i',
                    'anullsrc=r=24000:cl=mono', '-t', '0.35', '-q:a', '9', gap], check=True)
    alist = os.path.join(wd, 'alist.txt')
    with open(alist, 'w') as f:
        for i, a in enumerate(audio):
            f.write(f"file '{os.path.basename(a)}'\n")
            f.write(f"file 'silence.mp3'\n")
    narration = os.path.join(wd, 'narration.mp3')
    subprocess.run(['ffmpeg', '-y', '-v', 'quiet', '-f', 'concat', '-safe', '0',
                    '-i', 'alist.txt', '-c:a', 'libmp3lame', '-q:a', '4',
                    os.path.basename(narration)], cwd=wd, check=True)

    # 4. slide timeline: title 2.0s, caption i = adur + 0.35 gap, end 4.5s
    # audio starts after the title card — pad narration start with silence
    entries = [('s_title.png', 2.0)]
    for i in range(len(paras)):
        entries.append((f's{i}.png', adurs[i] + 0.35))
    entries.append(('s_end.png', 4.5))
    vlist = os.path.join(wd, 'vlist.txt')
    with open(vlist, 'w') as f:
        for name, dur in entries:
            f.write(f"file '{name}'\n")
            f.write(f'duration {dur:.2f}\n')
        f.write(f"file '{entries[-1][0]}'\n")  # concat demuxer needs last file repeated

    # 5. pad narration with 2.0s leading silence (under the title card) + tail
    narr_total = sum(d + 0.35 for d in adurs)
    lead = os.path.join(wd, 'lead.mp3')
    subprocess.run(['ffmpeg', '-y', '-v', 'quiet', '-f', 'lavfi', '-i',
                    'anullsrc=r=24000:cl=mono', '-t', '2.0', '-q:a', '9', 'lead.mp3'], cwd=wd, check=True)
    full_audio = os.path.join(wd, 'full_audio.m4a')
    with open(os.path.join(wd, 'flist.txt'), 'w') as f:
        f.write("file 'lead.mp3'\nfile 'narration.mp3'\n")
    subprocess.run(['ffmpeg', '-y', '-v', 'quiet', '-f', 'concat', '-safe', '0',
                    '-i', 'flist.txt', '-c:a', 'aac', 'full_audio.m4a'], cwd=wd, check=True)

    # 6. assemble video + mux audio
    vtotal = 2.0 + narr_total + 4.5
    outmp4 = os.path.join(BASE, 'out', f'{slug}.mp4')
    subprocess.run([
        'ffmpeg', '-y', '-v', 'warning',
        '-f', 'concat', '-safe', '0', '-i', 'vlist.txt',
        '-i', 'full_audio.m4a',
        '-vf', 'scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,fps=30',
        '-c:v', 'libx264', '-preset', 'medium', '-crf', '20', '-pix_fmt', 'yuv420p',
        '-c:a', 'aac', '-b:a', '128k', '-t', f'{vtotal:.2f}',
        '-movflags', '+faststart', outmp4,
    ], cwd=wd, check=True)
    return outmp4, vtotal

async def main():
    videos = json.load(open(os.path.join(BASE, 'videos.json')))
    want = sys.argv[1:]
    for v in videos:
        if want and v['slug'] not in want:
            continue
        out, dur = await render_video(v)
        print(f"OK {v['slug']} -> {out} ({dur:.1f}s, {os.path.getsize(out)//1024} KB)")

asyncio.run(main())
