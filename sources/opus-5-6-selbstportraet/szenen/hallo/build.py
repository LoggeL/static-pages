import sys,importlib; from shape import *
def main(name,out,relax=0):
    B=importlib.import_module(name).make(); pos,up,s=B.build(); tag=np.array(B.tag)[np.clip(np.round(B.idx).astype(int),0,len(B.tag)-1)]
    if relax: import phys; pos,up=phys.relax(pos,up,tag,relax)
    q=px(pos); 
    i=np.argmin(np.abs(q[:,0]-1920)+1e3*(np.arange(len(q))<len(q)*.8)); print('Laenge',s[-1],'n',len(pos),'Kante',q[i],80*DS/pos[i,1]); low=(pos[:,2]-.5*np.abs(up[:,2])); print('tiefster Punkt',low.min(),tag[low.argmin()])
    np.savez(out,pos=pos,up=up,tag=tag,D=D,DS=DS,H=H,LENS=LENS)
if __name__=='__main__': main(sys.argv[1],sys.argv[2],float(sys.argv[3]) if len(sys.argv)>3 else 0)
