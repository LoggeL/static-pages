"""Fünf Bildtafeln aus exakt den in studie.js ausgewählten Trainingsbildern."""
import json
from pathlib import Path
import subprocess
import sys
import cv2
import numpy as np
cv2.setNumThreads(1)
def sheets(folder):
    script = (Path(__file__).parent / 'studie.js').read_text() + '\nconsole.log(JSON.stringify(EVENTS))'
    events = json.loads(subprocess.check_output(['node', '-e', script], text=True))
    assert len(events) == 18
    keys = ('jab','wind','drive','hold','back')
    frames = {e[k] for e in events for k in keys if e[k] is not None}
    cap = cv2.VideoCapture(str(folder/'training.mp4'))
    cuts = {}
    for f in range(max(frames)+1):
        if f in frames:
            ok, image = cap.read()
            assert ok and image.shape[:2] == (1024,576)
            cuts[f] = cv2.resize(image[0:720],(360,450),interpolation=cv2.INTER_AREA)
        else:
            assert cap.grab()
    cap.release()
    for k in keys:
        slate = np.full((450,360,3), (38,27,19), dtype=np.uint8)
        views = [slate if e[k] is None else cuts[e[k]] for e in events]
        sheet = np.vstack([np.hstack(views[i:i+6]) for i in [0,6,12]])
        assert cv2.imwrite(str(folder/('serie-'+k+'.jpg')),sheet,[cv2.IMWRITE_JPEG_QUALITY,91])
if __name__=='__main__': sheets(Path(sys.argv[1]))
