"""Train on fabric closeups, rank catalogue crops within declared fabric groups."""
import io, json, sys, zipfile
from pathlib import Path
import numpy as np
from PIL import Image
from sklearn.ensemble import ExtraTreesClassifier

def features(stream):
    with Image.open(stream) as im:
        im = im.convert("L")
        w,h = im.size
        patch = im.crop((w//4,h//4,3*w//4,3*h//4))
        result = []
        for size in (96,48,24):
            a = np.asarray(patch.resize((size,size)), dtype=float)
            a = (a-a.mean())/(a.std()+1)
            for axis in (0,1):
                d = np.abs(np.diff(a,axis=axis))
                result.extend([d.mean(),d.std(),*np.percentile(d,[25,50,90,98])])
        return result

labels = {"Cotton":"cotton","Silk":"silk","Cotton MIxed":"mixed"}
samples = {"train":[],"test":[]}
with zipfile.ZipFile(sys.argv[1]) as archive:
    for name in archive.namelist():
        parts = name.split("/")
        if len(parts)==3 and parts[0] in samples and parts[1] in labels:
            samples[parts[0]].append((features(io.BytesIO(archive.read(name))),labels[parts[1]]))
model = ExtraTreesClassifier(n_estimators=160,random_state=12).fit(*zip(*samples["train"]))
print(len(samples["train"]),len(samples["test"]),model.score(*zip(*samples["test"])))
scores = {}
for file in sorted(Path("assets/collection").glob("collection-*.jpg")):
    prob = model.predict_proba([features(file)])[0]
    scores[file.stem[11:]] = dict(zip(model.classes_,prob.round(4).tolist()))
Path("js/texture-scores.js").write_text("const textureScores = "+json.dumps(scores,indent=2)+";\n")
