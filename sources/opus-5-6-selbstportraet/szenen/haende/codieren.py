import sys, numpy as np; sys.path.insert(0,'../../kit'); import compose as c
M=np.memmap('frames.dat',np.uint8,'r',shape=(360,1080,1920,3)); c.video((m.astype(np.float32)/255 for m in M),sys.argv[1],crf=float(sys.argv[2]))
