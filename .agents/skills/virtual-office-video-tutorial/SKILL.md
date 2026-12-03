---
name: virtual-office-video-tutorial
description: Produce 16:9 HD Thai tutorial videos for Smart MSO Virtual Office modules with Playwright screen recording, live HTML/CSS motion effects, synced Thai AI voiceover (ElevenLabs MCP eleven_v3 or Edge TTS), and FFmpeg MP4 muxing. Use when the user asks to create a tutorial, promo, or walkthrough video for any module in virtual-office (e.g., ตอนที่ 2, ทำคลิปแนะนำระบบ...).
---

# Virtual Office Video Tutorial Pipeline (16:9 HD + Motion Effects + Thai AI Voice)

End-to-end automated workflow for producing polished **16:9 HD (1280×720 H.264 MP4)** Thai tutorial videos for any module in `virtual-office` (`https://smso.site`).

## Reusable Tooling in Repo

All scripts live in `scripts/video-recorder/` (auth state and output videos are gitignored):

| File | Purpose |
| :--- | :--- |
| `scripts/video-recorder/login.mjs` | Interactive manual login on `https://smso.site` -> saves `scripts/video-recorder/.auth/storage-state.json` (never stores credentials or records login). |
| `scripts/video-recorder/recorder-utils.mjs` | Shared 16:9 HD Playwright recorder with 1:1 `1280x720` capture, `requestAnimationFrame` frame heartbeat, smooth cursor + click ripple, `navigateFromSidebar`, Intro/Outro full cards, glassmorphism Callout banners, Spotlight ring, Thai subtitle bar, and millisecond-accurate `runTimedScene`. |
| `scripts/video-recorder/assemble-audio-parts.py` | Combines per-scene ElevenLabs `.mp3` clips (with 350ms gaps) and writes exact millisecond `<prefix>-timings.json`. |
| `scripts/video-recorder/generate-voiceover.py` | Free unlimited fallback using `edge-tts` (`th-TH-NiwatNeural` / `th-TH-PremwadeeNeural`) or ElevenLabs API (`eleven_v3`). |
| `scripts/video-recorder/mux-final.py` | Trims initial page-load offset (`<prefix>-offset.txt`) and muxes raw `.webm` + `.mp3` into a 30fps H.264/AAC `.mp4` via `imageio-ffmpeg`. |
| `scripts/video-recorder/ep01-qrcode.mjs` & `ep01-scenes.json` | Reference implementation (Episode 1: QR Code). |

---

## Step-by-Step Production Workflow (For Each New Episode)

### Step 1: Inspect the Real Module Codebase
- Read the target module's route in `app/(app)/` and its component in `components/`.
- Extract **real UI labels, buttons, workflows, and concrete advantages** over external free tools. Never invent features or selectors.
- Check `lib/navigation.ts` for the exact sidebar `groupTitle` and `itemLabel`.

### Step 2: Author Script & Scene Storyboard
1. Create `docs/video-scripts/epNN-<module>.md` with:
   - Comparison table (External/Manual vs. Smart MSO Virtual Office)
   - Thai narration script
   - Shot list & on-screen text
2. Create `scripts/video-recorder/epNN-<module>-scenes.json` as an array of scenes:
   - `intro`: Full-screen animated title card (hook/pain point)
   - `navigate`: Start from `/dashboard` -> click sidebar menu to open target module
   - `benefit1` .. `benefitN`: Key advantages & live feature demos
   - `outro`: Full-screen animated CTA card (`smso.site`)
   - Match Thai polite particles to the voice gender (`ค่ะ / นะคะ / ไหมคะ` for Bella/Premwadee; `ครับ / นะครับ / ไหมครับ` for George/Niwat).

### Step 3: Generate Synced Thai AI Voiceover

#### Option A: ElevenLabs MCP (Preferred)
- **MUST use `model_id: "eleven_v3"`** for Thai (`eleven_multilingual_v2` does NOT support Thai and produces unintelligible audio).
- **Free Plan API voice rule:** Only `premade` voices work via API (`generated`/`professional` library voices fail with `402 paid_plan_required`).
  - Recommended female voice: **`Bella`** (`voice_id: "hpp4J3VqNfWAUOO0d1Us"`)
  - Recommended male voices: **`George`** (`JBFqnCBsd6RMkjVDRZzb`), **`Will`** (`bIHbv24MWmeRgasZH58o`), **`Charlie`** (`IKne3meq5aSn9XLyUdCD`)
- **Pre-create numbered output folders first** (`elevenlabs-mcp` fails if the directory does not exist):
  ```powershell
  # Example: video-recordings/epNN-bella-v3-parts/00-intro, 01-navigate, ...
  ```
- Call `elevenlabs:text_to_speech` per scene (`language: "th"`, `model_id: "eleven_v3"`, `speed: 1.03`).
- Assemble combined audio + exact timings:
  ```powershell
  python scripts/video-recorder/assemble-audio-parts.py scripts/video-recorder/epNN-<module>-scenes.json video-recordings/epNN-bella-v3-parts epNN-<module>
  ```

#### Option B: Edge TTS (Free Unlimited Fallback)
```powershell
python scripts/video-recorder/generate-voiceover.py scripts/video-recorder/epNN-<module>-scenes.json epNN-<module>
```

### Step 4: Verify Auth Session
- Check if `scripts/video-recorder/.auth/storage-state.json` exists.
- If missing or expired, ask the user to run `node scripts/video-recorder/login.mjs` in **their own PowerShell / VS Code Terminal** (Windows background agent runners hide GUI windows, so Chromium won't appear if launched by the agent).

### Step 5: Write & Run Synced 16:9 Recorder (`epNN-<module>.mjs`)
- Copy `scripts/video-recorder/ep01-qrcode.mjs` as a template.
- Key rules:
  - Record `const recorderStartMs = Date.now()` before `startDesktopRecorder("epNN-<module>")`.
  - Load `${BASE_URL}/dashboard` first, then save `startOffsetSec` to `video-recordings/epNN-<module>-offset.txt` right before Scene 1 (`intro`).
  - Always navigate via `navigateFromSidebar(page, groupTitle, itemLabel)` in Scene 2.
  - Wrap every scene in `runTimedScene(page, byId.<sceneId>, async () => { ... })` so visual transitions align to the millisecond with the voiceover.
  - Use `showFullCard`, `hideFullCard`, `showCallout`, `hideCallout`, `spotlightElement`, `clearSpotlight`, `tapWithHighlight`, and `typeSlowly`.

### Step 6: Mux Final MP4 & Visually Verify
```powershell
node scripts/video-recorder/epNN-<module>.mjs
python scripts/video-recorder/mux-final.py video-recordings/epNN-<module>-motion-raw.webm video-recordings/epNN-<module>-bella-voiceover.mp3 video-recordings/epNN-<module>-FINAL-bella-v3-16x9.mp4
```
- Extract 2–3 verification frames (`t=2s`, mid, near end) using `imageio-ffmpeg` and inspect with `read_file` to confirm layout, Thai typography, overlays, and sync before sharing the final `.mp4` link.

---

## Known Pitfalls & Rules (Never Repeat These)

1. **ElevenLabs Thai Model:** Never use `eleven_multilingual_v2` for Thai — always use `eleven_v3`.
2. **Playwright Choppy Video:** Keep `viewport: 1280x720`, `deviceScaleFactor: 1`, `recordVideo.size: 1280x720` (1:1 exact match) AND keep the 1×1px `requestAnimationFrame` heartbeat in `recorder-utils.mjs` so CDP screencast never stalls during pauses.
3. **Sidebar Selectors:** Sidebar items in `AppShell.tsx` are `<button>` elements inside `aside:visible` (NOT `<a href>`), and groups may start collapsed. Always use `navigateFromSidebar(page, groupTitle, itemLabel)`.
4. **Windows GUI Login:** Never expect the user to see a Chromium login window launched from the agent's background `run_command` — have them run `login.mjs` in their own terminal once; subsequent headless/automated recordings reuse `storage-state.json` seamlessly.
5. **Production vs. Localhost:** Default to `https://smso.site` since local `localhost:3000` database auth may be unreachable.
