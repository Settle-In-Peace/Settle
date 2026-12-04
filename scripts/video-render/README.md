# video-render — faceless shorts pipeline

Renders the `/learn/videos` registry (`settle-web/src/content/videos.ts`) into
vertical 1080x1920 mp4 shorts: edge-tts narration + caption slides + ffmpeg.

## Usage

```
cd scripts/video-render
python3 -m venv .venv && .venv/bin/pip install edge-tts Pillow   # once
python3 extract_videos.py      # re-extract after editing videos.ts
.venv/bin/python render.py     # all videos — or pass slugs
```

Output: `out/<slug>.mp4` (faststart, ready for YouTube Shorts/TikTok/Reels).
Per-video intermediates (slides, audio segments) are in `out/<slug>/`.

Voice: `en-US-AndrewNeural` (edge-tts). Change `VOICE` in render.py.
