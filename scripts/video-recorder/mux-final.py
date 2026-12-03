import subprocess
import sys
from pathlib import Path

import imageio_ffmpeg


def main():
    if len(sys.argv) < 4:
        print("Usage: python mux-final.py <video.webm> <voiceover.mp3> <output.mp4>")
        sys.exit(1)

    video_path = Path(sys.argv[1]).resolve()
    audio_path = Path(sys.argv[2]).resolve()
    out_path = Path(sys.argv[3]).resolve()

    ffmpeg_exe = imageio_ffmpeg.get_ffmpeg_exe()

    # Check if offset file exists to trim initial page-load delay for frame-accurate sync
    derived_prefix = video_path.name.replace("-motion-raw.webm", "")
    offset_file = video_path.parent / f"{derived_prefix}-offset.txt"
    if not offset_file.exists():
        offset_file = video_path.parent / "ep01-qrcode-offset.txt"
    ss_args = []
    if offset_file.exists():
        try:
            offset_sec = float(offset_file.read_text(encoding="utf-8").strip())
            if offset_sec > 0.1:
                ss_args = ["-ss", f"{offset_sec:.3f}"]
                print(f"⏱️ ซิงก์จุดเริ่มต้นเป๊ะ (ตัดช่วงโหลดหน้าเว็บ {offset_sec:.2f} วินาทีแรกออก)")
        except ValueError:
            pass

    print("🎞️ กำลังรวมภาพ Motion Effects + เสียงบรรยายภาษาไทยเป็นไฟล์ MP4 (16:9 HD)...")

    cmd = [
        ffmpeg_exe,
        "-y",
        *ss_args,
        "-i",
        str(video_path),
        "-i",
        str(audio_path),
        "-map",
        "0:v:0",
        "-map",
        "1:a:0",
        "-c:v",
        "libx264",
        "-preset",
        "medium",
        "-crf",
        "20",
        "-pix_fmt",
        "yuv420p",
        "-r",
        "30",
        "-c:a",
        "aac",
        "-b:a",
        "192k",
        "-movflags",
        "+faststart",
        "-shortest",
        str(out_path),
    ]

    proc = subprocess.run(cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True, encoding="utf-8", errors="replace")
    if proc.returncode != 0:
        print("❌ FFmpeg error:\n", proc.stderr[-1500:])
        sys.exit(1)

    size_mb = out_path.stat().st_size / (1024 * 1024)
    print(f"\n✅ สร้างวิดีโอสมบูรณ์พร้อมเผยแพร่แล้ว! ({size_mb:.2f} MB)")
    print(f"🎬 ไฟล์สุดท้าย: {out_path}\n")


if __name__ == "__main__":
    main()
