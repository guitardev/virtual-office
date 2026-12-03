import asyncio
import json
import os
import re
import subprocess
import sys
import urllib.error
import urllib.request
from pathlib import Path

import imageio_ffmpeg

PROVIDER = os.environ.get("TTS_PROVIDER", "edge").lower()  # "edge" หรือ "elevenlabs"
VOICE = os.environ.get("TTS_VOICE", "th-TH-NiwatNeural")  # สำหรับ edge-tts
RATE = os.environ.get("TTS_RATE", "+8%")

# ElevenLabs settings (ใช้เมื่อ TTS_PROVIDER=elevenlabs)
ELEVENLABS_API_KEY = os.environ.get("ELEVENLABS_API_KEY", "").strip()
ELEVENLABS_VOICE_ID = os.environ.get("ELEVENLABS_VOICE_ID", "hpp4J3VqNfWAUOO0d1Us").strip()  # Bella (Premade)
ELEVENLABS_MODEL_ID = os.environ.get("ELEVENLABS_MODEL_ID", "eleven_v3").strip()

GAP_MS = 350


def get_audio_duration_ms(ffmpeg_exe: str, audio_path: Path) -> int:
    proc = subprocess.run(
        [ffmpeg_exe, "-i", str(audio_path)],
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
        text=True,
        encoding="utf-8",
        errors="replace",
    )
    m = re.search(r"Duration:\s*(\d+):(\d+):(\d+)\.(\d+)", proc.stderr)
    if not m:
        raise RuntimeError(f"ไม่สามารถอ่านความยาวไฟล์เสียงได้: {audio_path}")
    h, mn, s = int(m.group(1)), int(m.group(2)), int(m.group(3))
    frac_ms = int(round(float(f"0.{m.group(4)}") * 1000))
    return ((h * 3600) + (mn * 60) + s) * 1000 + frac_ms


async def synth_edge(text: str, out_mp3: Path):
    import edge_tts
    communicate = edge_tts.Communicate(text=text, voice=VOICE, rate=RATE)
    await communicate.save(str(out_mp3))


def synth_elevenlabs(text: str, out_mp3: Path):
    if not ELEVENLABS_API_KEY:
        raise RuntimeError(
            "ยังไม่ได้ตั้งค่า ELEVENLABS_API_KEY! กรุณารัน:\n"
            '  $env:ELEVENLABS_API_KEY="sk_..."\n'
            '  $env:TTS_PROVIDER="elevenlabs"'
        )

    url = f"https://api.elevenlabs.io/v1/text-to-speech/{ELEVENLABS_VOICE_ID}"
    payload = json.dumps(
        {
            "text": text,
            "model_id": ELEVENLABS_MODEL_ID,
            "language_code": "th",
            "voice_settings": {
                "stability": 0.50,
                "similarity_boost": 0.75,
                "style": 0.15,
                "use_speaker_boost": True,
            },
        }
    ).encode("utf-8")

    req = urllib.request.Request(
        url,
        data=payload,
        headers={
            "xi-api-key": ELEVENLABS_API_KEY,
            "Content-Type": "application/json",
            "Accept": "audio/mpeg",
        },
        method="POST",
    )

    try:
        with urllib.request.urlopen(req, timeout=60) as resp:
            out_mp3.write_bytes(resp.read())
    except urllib.error.HTTPError as e:
        err_body = e.read().decode("utf-8", errors="replace")
        raise RuntimeError(f"ElevenLabs API Error ({e.code}): {err_body}") from e


async def synth_scene(text: str, out_mp3: Path):
    if PROVIDER == "elevenlabs":
        synth_elevenlabs(text, out_mp3)
    else:
        await synth_edge(text, out_mp3)


async def main():
    if len(sys.argv) < 3:
        print("Usage: python generate-voiceover.py <scenes.json> <output-prefix>")
        sys.exit(1)

    scenes_path = Path(sys.argv[1]).resolve()
    out_prefix = sys.argv[2]

    out_dir = Path("video-recordings").resolve()
    parts_dir = out_dir / f"{out_prefix}-audio-parts"
    parts_dir.mkdir(parents=True, exist_ok=True)

    scenes = json.loads(scenes_path.read_text(encoding="utf-8"))
    ffmpeg_exe = imageio_ffmpeg.get_ffmpeg_exe()

    # Create a short silence clip for natural pauses between scenes
    silence_mp3 = parts_dir / "_silence.mp3"
    subprocess.run(
        [
            ffmpeg_exe,
            "-y",
            "-f",
            "lavfi",
            "-i",
            "anullsrc=r=44100:cl=mono",
            "-t",
            f"{GAP_MS / 1000:.3f}",
            "-q:a",
            "9",
            "-acodec",
            "libmp3lame",
            str(silence_mp3),
        ],
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
        check=True,
    )

    timings = []
    concat_entries = []
    current_start_ms = 0

    voice_label = f"ElevenLabs ({ELEVENLABS_VOICE_ID} / {ELEVENLABS_MODEL_ID})" if PROVIDER == "elevenlabs" else f"Edge TTS ({VOICE})"
    print(f"🎙️ กำลังสร้างเสียงบรรยายภาษาไทยด้วย {voice_label} ({len(scenes)} ฉาก)...")

    for idx, scene in enumerate(scenes):
        part_mp3 = parts_dir / f"{idx:02d}-{scene['id']}.mp3"
        await synth_scene(scene["narration"], part_mp3)
        dur_ms = get_audio_duration_ms(ffmpeg_exe, part_mp3)

        scene_info = {
            **scene,
            "startMs": current_start_ms,
            "audioDurationMs": dur_ms,
            "totalDurationMs": dur_ms + GAP_MS,
        }
        timings.append(scene_info)
        current_start_ms += dur_ms + GAP_MS

        concat_entries.append(f"file '{part_mp3.as_posix()}'")
        concat_entries.append(f"file '{silence_mp3.as_posix()}'")
        print(f"  ✓ [{idx+1}/{len(scenes)}] {scene['id']}: {dur_ms/1000:.2f}s")

    concat_list = parts_dir / "concat.txt"
    concat_list.write_text("\n".join(concat_entries), encoding="utf-8")

    final_mp3 = out_dir / f"{out_prefix}-voiceover.mp3"
    subprocess.run(
        [
            ffmpeg_exe,
            "-y",
            "-f",
            "concat",
            "-safe",
            "0",
            "-i",
            str(concat_list),
            "-ar",
            "44100",
            "-c:a",
            "libmp3lame",
            "-b:a",
            "192k",
            str(final_mp3),
        ],
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
        check=True,
    )

    timings_path = out_dir / f"{out_prefix}-timings.json"
    timings_path.write_text(
        json.dumps(
            {
                "provider": PROVIDER,
                "voice": voice_label,
                "totalDurationMs": current_start_ms,
                "scenes": timings,
            },
            ensure_ascii=False,
            indent=2,
        ),
        encoding="utf-8",
    )

    print(f"\n✅ สร้างเสียงบรรยายเสร็จแล้ว ({current_start_ms/1000:.1f} วินาที)")
    print(f"🔊 ไฟล์เสียง: {final_mp3}")
    print(f"⏱️ ไฟล์ไทม์ไลน์: {timings_path}\n")


if __name__ == "__main__":
    asyncio.run(main())
