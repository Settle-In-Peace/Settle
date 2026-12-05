# Video Library Production Pipeline

Status of the 5-video pilot series (scripts live at `settleinpeace.com/learn/videos/[slug]`).

## Pipeline (proven end-to-end 2026-12-04)

1. Script text extracted from `settle-web/src/content/videos.ts` transcript blocks
2. Narration: HeyGen `create_speech` — voice **Janet** (`4270665fc47f44aa989c093bb3dc2b99`, warm/approachable en-US) for series consistency. WAVs stored here.
3. Scene backgrounds: PIL-generated branded gradients (slate-950 + emerald glow + grid texture), `/tmp/settle-video1` gen script — varies glow position per scene
4. Composition: `python3 ~/.config/devin/skills/video-creator/gen-video.py spec.json .` — 1080×1920 9:16, ken-burns, xfade
   - **NOTE:** gen-video.py was patched 2026-12-04 for auto-fit text width (fixed font sizes overflowed vertical frames). If the skill is ever re-synced/reset, re-apply: shrink font until line width <= 90% frame width.
5. Verify: ffprobe duration/streams + frame extraction at multiple timestamps

## Series state

| # | Slug | Script | Narration | Render | YouTube |
|---|------|--------|-----------|--------|---------|
| 1 | validation-letter-stops-debt-collectors | done | vo1-validation-letter.wav (64.5s) | validation-letter-short.mp4 | pending channel |
| 2 | credit-score-dropped-after-paying-off-card | done | vo2-credit-score.wav (64.6s) | credit-score-short.mp4 | pending channel |
| 3 | billing-error-audit-find-hidden-money | done | vo3-billing-audit.wav (72.8s) | billing-audit-short.mp4 | pending channel |
| 4 | azeo-credit-utilization-trick | done | **blocked: HeyGen free monthly speech allowance exhausted 2026-12-04** — renews monthly or upgrade; alt: ElevenLabs key | — | — |
| 5 | read-credit-report-like-a-collector | done | same block as #4 | — | — |

## Publishing checklist per video

- [ ] Render verified (duration matches narration ±2s, frames legible)
- [ ] Upload to YouTube as Short (9:16 already correct), title = article title, description links `https://settleinpeace.com/learn/videos/[slug]` + tool CTA
- [ ] Drop youtubeId into `settle-web/src/content/videos.ts` — page auto-upgrades from coming-soon to embed
- [ ] Cross-post vertical mp4 to TikTok/Reels (same file, no re-render)

## Owner blockers

- YouTube channel creation (needs owner Google login, once) — recommend dedicated Settle In Peace channel
- HeyGen plan upgrade OR wait for monthly renewal for narrations 4-5 (or add ELEVENLABS_API_KEY to ~/.config/devin/.env)
