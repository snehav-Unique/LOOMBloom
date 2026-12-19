"""Collect local, normalized pose measurements from the first two story clips."""
import cv2, mediapipe as mp
import numpy as np
import sys
from mediapipe.tasks.python import vision, BaseOptions

options = vision.PoseLandmarkerOptions(base_options=BaseOptions(model_asset_path=".loom-data/vision/pose_landmarker_lite.task"))
with vision.PoseLandmarker.create_from_options(options) as detector:
    for name in (sys.argv[1:] or ["l_ilkal","l_ikat"]):
        cap = cv2.VideoCapture("assets/stories/textile-"+name+".webm")
        rows = []
        for i in range(int(cap.get(cv2.CAP_PROP_FRAME_COUNT))):
            ok,frame = cap.read()
            if not ok: break
            if name=="l_ikat":
                if i%2: continue
                frame=frame[:,360:1260]
            if name=="l_ilkal" and i>100: continue
            w=round(frame.shape[1]*540/frame.shape[0])
            rgb = cv2.cvtColor(cv2.resize(frame,(w,540)),cv2.COLOR_BGR2RGB)
            poses = detector.detect(mp.Image(image_format=mp.ImageFormat.SRGB,data=rgb)).pose_landmarks
            if not poses: continue
            points = np.array([[p.x*w,p.y*540,p.z*w,p.visibility] for p in poses[0]])
            if min(points[[11,12,23,24,25,26],3])<.55: continue
            shoulder,hip,knee,foot = [points[j:j+2].mean(axis=0) for j in (11,23,25,31)]
            width = abs(points[11,0]-points[12,0])
            if width<30 or abs(points[11,2]-points[12,2])>width*1.05: continue
            rows.append([i,width,abs(points[23,0]-points[24,0]),hip[1]-shoulder[1],knee[1]-hip[1],foot[1]-knee[1]])
        cap.release()
        if len(rows)<3: continue
        np.savetxt(".loom-data/"+name+".csv",rows,delimiter=",")
        print(name,len(rows),np.median(rows,axis=0),flush=True)
