import film as f, numpy as np, compose as c, cv2
A=f.key(22); B=f.key(23); a=c.ink(A[0],A[1].at(.25)); b=c.ink(B[0],B[1].at(.25)); m=(a+b)/2
s=lambda x:cv2.Laplacian(x[60:480,940:1500],cv2.CV_32F).std(); print('Schärfe a,mitte,b',s(a),s(m),s(b)); c.still(a,'c1.jpg'); c.still(m,'c2.jpg')
