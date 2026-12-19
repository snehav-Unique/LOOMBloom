"""Render continuous wardrobe motion from one generated poster per saree with Wan 2.2.

Requires Python requests and FFmpeg. Set HF_TOKEN to use own Hugging Face quota.
The hosted model receives only the demo posters. Source MP4s are cached so interrupted
batches can resume. Preview WebMs are staged in .loom-data/wan-video-agent/.
"""

import argparse
import json
import os
from pathlib import Path
import re
import subprocess
import uuid

import requests


ROOT = Path(__file__).resolve().parents[1]
API = "https://zerogpu-aoti-wan2-2-fp8da-aoti-faster.hf.space/gradio_api"
SHOTS = {
    "ilkal": ("deep red Ilkal saree with an antique gold border", "shifts her weight, takes a small step into a quarter turn, and guides the pallu with one hand"),
    "ikat": ("indigo Pochampally saree with cream ikat diamonds", "turns from a side angle toward the camera, takes one small step and lets the pallu fall against her side"),
    "checks": ("navy checked Gadwal saree with a gold border", "lifts the edge of her pallu a few inches with one hand and lowers it while leaning back to her resting stance"),
    "kanchi": ("forest green Kanchipuram silk saree with a gold temple border", "takes two slow steps along the veranda as the front pleats separate around her ankles and the pallu follows"),
    "mangalagiri": ("mustard Mangalagiri saree with a dark green border", "remains seated and lifts the green border off her lap with one hand, then smooths the cotton back over her knees"),
    "tussar": ("beige Bhagalpur tussar saree with narrow maroon stripes", "glances toward the window, gently adjusts the maroon edge at her hip and settles her weight onto one foot"),
}
NEGATIVE = (
    "ghosting, duplicate person, doubled hands, distorted feet, different outfit, "
    "fabric waves, billowing, strong wind, zoom, montage, dissolve, morphing, shaky camera, text"
)


def generate(http, name, destination, seed, endpoint, seconds, steps):
    textile, action = SHOTS[name]
    poster = ROOT / "assets/stories" / f"textile-l_{name}.jpg"
    prompt = (
        "One continuous full-length locked-camera realistic film shot. "
        f"The adult woman in the reference wears the same {textile}. She {action}. "
        "The fabric responds to her movement with natural weight and does not ripple on its own. "
        "Keep her face, modest drape, textile colour and pattern, background, and soft natural "
        "window light consistent. Visible body motion, realistic hands and feet. The background "
        "and camera scale remain fixed. Keep her entire head and both feet in view. No cuts or fades."
    )
    with poster.open("rb") as image:
        uploaded = http.post(f"{API}/upload", files={"files": (poster.name, image, "image/jpeg")}, timeout=30)
        uploaded.raise_for_status()
    file_data = {"path": uploaded.json()[0], "orig_name": poster.name, "meta": {"_type": "gradio.FileData"}}
    data = [file_data, prompt, steps, NEGATIVE, seconds, 1, 1, seed, False]
    session = uuid.uuid4().hex
    queued = http.post(f"{API}/queue/join", json={
        "data": data, "fn_index": endpoint, "session_hash": session,
    }, timeout=30)
    queued.raise_for_status()
    job = queued.json()["event_id"]
    print(f"{name}: queued {job}", flush=True)
    with http.get(f"{API}/queue/data", params={"session_hash": session}, stream=True, timeout=(15, 240)) as events:
        events.raise_for_status()
        for line in events.iter_lines(decode_unicode=True):
            if not line.startswith("data:"):
                continue
            payload = json.loads(line.partition(":")[2])
            if payload.get("msg") == "unexpected_error":
                raise RuntimeError(f"Wan rejected {name}: {payload.get('message')}")
            if payload.get("event_id") != job or payload.get("msg") != "process_completed":
                continue
            output = payload.get("output") or {}
            if not payload.get("success"):
                raise RuntimeError(f"Wan rejected {name}: {output.get('error') or 'no error details returned'}")
            video_url = output["data"][0]["url"]
            if not video_url.startswith(f"{API}/file="):
                raise RuntimeError(f"Unexpected Wan download origin for {name}")
            break
        else:
            raise RuntimeError(f"Wan ended the stream before returning {name}")

    temporary = destination.with_suffix(".part")
    with http.get(video_url, stream=True, timeout=60) as video:
        video.raise_for_status()
        with temporary.open("wb") as output:
            for chunk in video.iter_content(1024 * 1024):
                output.write(chunk)
    temporary.replace(destination)


def render(ffmpeg, name, source, destination):
    existing = ROOT / "assets/stories" / f"textile-l_{name}.webm"
    probe = subprocess.run([ffmpeg, "-hide_banner", "-i", str(source), "-t", "0", "-f", "null", "-"],
                           check=True, capture_output=True, text=True)
    duration = re.search(r"Duration: (\d+):(\d+):(\d+(?:\.\d+)?)", probe.stderr)
    if not duration:
        raise ValueError(f"No video duration reported for {source}")
    hours, minutes, seconds = map(float, duration.groups())
    source_seconds = 3600 * hours + 60 * minutes + seconds
    if source_seconds < 2:
        raise ValueError(f"Motion shot is too short: {source}")
    stretch = max(1, 5 / source_seconds)
    hd = ("scale=1620:1080:force_original_aspect_ratio=increase:flags=lanczos,"
          "crop=1620:1080,setsar=1,unsharp=5:5:0.25")
    filters = (
        f"[0:v]setpts={stretch:.6f}*(PTS-STARTPTS),minterpolate=fps=50:mi_mode=mci:mc_mode=aobmc,"
        f"tpad=stop_mode=clone:stop_duration=0.3,trim=end_frame=250,setpts=N/(50*TB),{hd}[opening];"
        f"[1:v]fps=50,trim=start_frame=250:end_frame=400,setpts=N/(50*TB),{hd}[ending];"
        "[opening][ending]concat=n=2:v=1:a=0[clip]"
    )
    temporary = destination.with_suffix(".part.webm")
    subprocess.run([
        ffmpeg, "-hide_banner", "-loglevel", "error", "-y",
        "-i", str(source), "-i", str(existing), "-filter_complex_threads", "4", "-filter_complex", filters,
        "-map", "[clip]", "-an", "-c:v", "libvpx-vp9", "-deadline", "good",
        "-cpu-used", "5", "-threads", "4", "-crf", "23", "-b:v", "0",
        "-pix_fmt", "yuv420p", str(temporary),
    ], check=True)
    temporary.replace(destination)
    print(f"{name}: staged {destination}", flush=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--only", choices=SHOTS, nargs="+", default=list(SHOTS))
    parser.add_argument("--output", type=Path, default=ROOT / ".loom-data" / "wan-video-agent")
    parser.add_argument("--ffmpeg", default="ffmpeg")
    parser.add_argument("--motion-seconds", type=float, default=5, choices=[2.5, 3, 4, 5])
    parser.add_argument("--steps", type=int, default=6, choices=[4, 6, 8])
    args = parser.parse_args()
    args.output.mkdir(parents=True, exist_ok=True)
    with requests.Session() as http:
        if token := os.environ.get("HF_TOKEN"):
            http.headers["Authorization"] = f"Bearer {token}"
        endpoint = None
        for name in args.only:
            source = args.output / f"l_{name}.mp4"
            if not source.exists():
                if endpoint is None:
                    config = http.get(f"{API.removesuffix('/gradio_api')}/config", timeout=20)
                    config.raise_for_status()
                    endpoint = next(item["id"] for item in config.json()["dependencies"]
                                    if item["api_name"] == "generate_video")
                generate(http, name, source, 107 + list(SHOTS).index(name), endpoint,
                         args.motion_seconds, args.steps)
            render(args.ffmpeg, name, source, args.output / f"textile-l_{name}.webm")


if __name__ == "__main__":
    main()
