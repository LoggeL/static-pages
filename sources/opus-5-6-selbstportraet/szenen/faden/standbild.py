import sys; sys.argv=['film.py','0','0']
import film,comp,numpy as np,cv2
s=comp.Szene(True); im=s.fertig(0,0).astype(np.float32); g=np.random.default_rng(3); k=(film.KY[...,None]*.9+(g.random(im.shape)-g.random(im.shape))*.6)/255
cv2.imwrite('bild.jpg',np.clip((im+k)*255+.5,0,255).astype(np.uint8),[cv2.IMWRITE_JPEG_QUALITY,95,cv2.IMWRITE_JPEG_SAMPLING_FACTOR,cv2.IMWRITE_JPEG_SAMPLING_FACTOR_444])
