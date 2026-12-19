from pathlib import Path
import urllib.request as http
base='https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.22-rc.20250304/'
root=Path('.loom-data/vision')
(root/'wasm').mkdir(parents=True,exist_ok=True)
for file in ['vision_bundle.mjs','wasm/vision_wasm_internal.js','wasm/vision_wasm_internal.wasm','wasm/vision_wasm_nosimd_internal.js','wasm/vision_wasm_nosimd_internal.wasm','pose_landmarker_lite.task']:
    url=base+file if not file.endswith('.task') else 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/'+file
    data=http.urlopen(url,timeout=35).read()
    print(file,len(data),flush=True)
    (root/file).write_bytes(data)
