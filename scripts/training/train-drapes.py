"""Learn robust missing-landmark distances; shrink sparse clips toward the mesh."""
import numpy as np
from pathlib import Path
import json
prior = np.array([107,292,205,268])
def train(rows):
    return (np.median(rows, axis=0)*len(rows)+prior*4)/(len(rows)+4)
profiles={}
for name in ["l_ilkal","l_ikat"]:
    data=np.loadtxt(".loom-data/"+name+".csv",delimiter=",",ndmin=2)
    ratios=data[:,2:]*205/data[:,1:2]
    check=np.array([train(np.delete(ratios,i,axis=0)) for i in range(len(data))])
    print(name,len(data),"leave-one-frame-out MAE, baseline / calibrated:",np.abs(ratios-prior).mean(),np.abs(ratios-check).mean())
    hip,torso,thigh,shin=train(ratios)
    profiles[name]=np.round([hip,253+torso,253+torso+thigh,253+torso+thigh+shin],2).tolist()
Path("js/drape-profiles.js").write_text("// Predicted hip span, hip Y, knee Y and foot Y at 205px shoulder width.\nconst drapeProfiles = "+json.dumps(profiles,indent=2)+";\n")
