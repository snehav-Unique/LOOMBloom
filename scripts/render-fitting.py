"""Run FASHN virtual try-on locally, accepting photos on stdin and a JPEG on stdout."""

import argparse
import base64
from contextlib import redirect_stdout
import io
import json
import os
from pathlib import Path
import sys


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--weights", type=Path, required=True)
    args = parser.parse_args()
    os.environ.setdefault("HF_HOME", str(args.weights.resolve().parent / "fashn-cache"))

    if source := os.environ.get("FITTING_LOCAL_SOURCE"):
        sys.path.insert(0, source)
    if dependencies := os.environ.get("FITTING_LOCAL_DEPS"):
        sys.path.insert(0, dependencies)

    payload = json.load(sys.stdin)
    with redirect_stdout(sys.stderr):
        from PIL import Image
        import torch
        if not torch.cuda.is_available():
            sys.exit(3)
        from fashn_vton.pipeline import TryOnPipeline

        def image(key):
            return Image.open(io.BytesIO(base64.b64decode(payload[key], validate=True))).convert("RGB")

        pipeline = TryOnPipeline(weights_dir=str(args.weights), device="cuda")
        result = pipeline(
            person_image=image("person"), garment_image=image("garment"),
            garment_photo_type=payload["garmentType"], category="one-pieces",
            num_timesteps=25, guidance_scale=1.5, seed=42, segmentation_free=True,
        )
    result.images[0].save(sys.stdout.buffer, format="JPEG", quality=93)


if __name__ == "__main__":
    main()
