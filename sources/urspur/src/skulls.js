import {col,mix,hexMix,smooth,clamp,TAU} from './math.js'
const sides=[-1,1]
const bone=0xffe6aa, mouth=0x491e26, black=0x141820
const horn=(x,y,z,s,q,t)=>hexMix(0x937557,bone,smooth(.0,.45,t)).multiplyScalar(.92+.08*Math.sin(52*t))
const beak=(x,y,z,s,q,t)=>hexMix(0x29232a,0x775c46,.32+q*.4+.24*s)
export function makeSkull(m,id,S,head,jaw,pal,skin){
  const [base,dark,belly,mark,ink]=pal
  const p=(x,y,z,s,q,t)=>skin(x,y,z,s,q,t).lerp(base,.25)
  const eye=(x,y,z,r,side,shade=dark)=>{
    const a=side
    m.oval(a*(x-r*.36),y,z,r*.72,r*1.5,r*1.55,shade,head,12,8)
    m.oval(a*x,y,z,r*.52,r,r,black,head,12,8)
    m.oval(a*(x+.21*r),y,z+.15*r,r*.43,r*.74,r*.74,0xffac2c,head,12,8)
    m.oval(a*(x+.46*r),y,z+.23*r,r*.28,r*.55,r*.385,0x0f1721,head,10,7)
    m.oval(a*(x+.71*r),y+.24*r,z+.36*r,.12*r,.168*r,.15*r,0xfff5c5,head,7,5)
    m.oval(a*(x+.06*r),y+.98*r,z-.05*r,r*.56,r*.42,r*1.63,base,head,10,6,-.37*r)
  }
  function nostril(x,y,z,r,a){
    m.oval(a*x,y,z,r*.55,r*.61,r*1.33,ink,head,10,6,-.24*r)
  }
  if(id==='tri'){
    // Triceratops. The scalloped parietal shield is double surfaced.
    const n=80
    function frill(t,r,face){
      const u=Math.sin(t), v=Math.cos(t)
      const ripple=1+.026*Math.cos(t*18)
      const x=u*(1.16+.19*v)*r*ripple, y=v*(.98-.07*Math.cos(t*4))*r*ripple
      return [x,2.77+y,2.04-.67*y-.18*x*x+.29*(1-r*r)+face*(.139-.076*r)]
    }
    let baseIndex=m.p.length/3, layer=0
    for(const f of [-1,1]){
      for(let j=0;j<=16;j++,layer++){
        const r=f===-1?j/16:(16-j)/16
        for(let i=0;i<n;i++){
          const a=i*TAU/n, [x,y,z]=frill(a,r,f)
          let c=base.clone().lerp(dark,.25+.28*Math.cos(14*a)*r)
          if(f>0) {
            const b=r+.034*Math.cos(8*a)+.019*Math.sin(a*19)
            c.lerp(dark,smooth(.38,.57,b)).lerp(mark,smooth(.59,.78,b))
            c.lerp(ink,smooth(.85,.96,b))
            c.lerp(belly,smooth(.82,.93,Math.cos(a*11))*(r>.44&&r<.88?.71:0))
          }else c.lerp(mark,r*r*.41)
          if(r>.955)c.lerp(belly,.55)
          m.point(x,y,z,c,head)
        }
        if(layer>0)m.join(baseIndex+(layer-1)*n,n,true)
      }
    }
    for(let i=-6;i<=6;i++){
      const a=i*TAU/18, [x,y,z]=frill(a,1,0), sz=.15+.041*Math.cos(a*3)
      m.thorn(frill(a,.94,0),[x+Math.sin(a)*sz,y+Math.cos(a)*sz,z-sz*.7],.128,horn,head)
    }
    m.loft([[0,2.28,1.98,.49,.5],[0,2.39,2.32,.68,.67],[0,2.34,2.67,.67,.67],[0,2.23,2.99,.53,.532],[0,2.16,3.32,.404,.367],[0,2.15,3.57,.393,.31],[0,2.12,3.81,.223,.181],[0,2.09,3.96,0,0]],p,head,28,4,'z')
    m.oval(0,1.995,3.05,.47,.252,.79,belly,jaw,20,11,-.071)
    m.oval(0,2.025,3.33,.4,.041,.577,ink,jaw,16,6,-.083)
    m.loft([[0,2.02,3.44,.318,.156],[0,2.01,3.71,.346,.166],[0,1.958,3.92,.241,.15],[0,1.855,4.044,.12,.13],[0,1.7,4.052,.008,.01]],beak,head,18,3,'z')
    m.oval(0,1.835,3.65,.24,.135,.285,0x544137,jaw,14,7,.037)
    for(const a of sides){
      const x=a*.45
      m.oval(a*.55,2.118,2.636,.183,.342,.374,p,head)
      m.thorn([a*.46,2.079,2.67],[a*.89,1.741,2.43],.17,horn,head)
      m.oval(x,2.79,2.762,.243,.243,.357,dark,head)
      eye(.619,2.578,2.808,.093,a)
      nostril(.374,2.249,3.572,.078,a)
      m.loft([[x*.86,2.698,2.54,.223,.269],[x,2.889,2.847,.2,.208],[x*1.12,3.135,3.244,.142,.133],[x*1.22,3.263,3.65,.085,.081],[x*1.1,3.428,4.075,.001,.002]],horn,head,16,4)
      for(let i=0;i<5;i++)m.oval(a*(.45-.023*i),2.33+.041*i,3.2+i*.064,.04,.05,.058,mark,head,6,5)
    }
    m.thorn([0,2.36,3.511],[0,2.853,3.62],.173,horn,head,[0,.02,.055],12)
    return
  }
  if(['rex','spino','raptor'].includes(id)){
    const rex=id==='rex',spi=id==='spino'
    const [z0,y0]=S.head, factor=rex?1:spi?.812:.49
    const L=spi?2.89:rex?2.049:2.06, W=spi?.427:rex?.678:.57
    // Coordinates in a shared skull space; alligator-like muzzle for Spinosaurus.
    const X=x=>factor*x,Y=y=>y0+factor*y,Z=z=>z0+factor*z
    const pt=(z,y,w,h)=>[0,Y(y),Z(z),X(w),X(h)]
    const path=spi?[
      pt(-.28,.071,.21,.23),pt(.05,.13,W,.428),pt(.47,.15,W,.507),pt(.84,.087,.33,.396),
      pt(1.33,.026,.26,.238),pt(2.07,-.01,.213,.188),pt(2.53,-.043,.29,.232),pt(2.76,-.065,.233,.215),pt(L,-.149,.028,.021)
    ]:[
      pt(-.28,.061,.17,.232),pt(.064,.091,W*.873,.544),pt(.447,.167,W,.58),pt(.78,.165,W*.91,.533),
      pt(1.07,.05,W*.72,.434),pt(1.58,.017,W*.662,.369),pt(1.86,.014,W*.608,.354),pt(L-.067,-.049,W*.45,.275),pt(L,-.087,.041,.085)
    ]
    const teeth=rex?14:spi?19:11
    const yEdge=z=>spi?-.218-.043*Math.cos(z*2.33):-.279-.067*Math.sin(z*1.6)+.053*Math.cos(z*2.79)
    const width=z=>spi?(.356-.066*z+.079*Math.cos(z*2.2)*smooth(.9,2.5,z)):(W*(1-.253*z))
    const skullPaint=(x,y,z,s,q,t)=>{
      const h=(y-y0)/factor,k=(z-z0)/factor
      const mask=clamp(1.08-2.9*Math.abs(h-.301+Math.sin(k*3)*.131))
      return p(x,y,z,s,q,t).lerp(dark,mask*.73).lerp(belly,smooth(.03,-.33,h)*.82)
    }
    m.loft(path,skullPaint,head,28,4,'z',(v,s,q)=>{
      if(q>0)return
      const k=(v.z-z0)/factor
      v.y=mix(v.y,Y(yEdge(k)),smooth(-.12,-.78,q)*smooth(-.08,.29,k))
      v.x*=1+Math.sin(-q*Math.PI)*.136
    })
    let mandible=[],gums=[],inside=[],lip=[]
    for(let i=0;i<=12;i++){
      const f=i/12,k=.08+(L-.116)*f, w=width(k)*(.795-.05*f)*(i===12?.078:i===11?.86:1), edge=yEdge(k),g=spi?.11:.154
      mandible.push(pt(k,edge-g-.113,w,g*(1.52-.65*f)))
      gums.push(pt(k,edge-.092,w,.057))
      inside.push(pt(k,edge-.011,w*1.18,.047))
      lip.push(pt(k,edge+.042,w*1.218,.069))
    }
    m.loft(mandible,(x,y,z,s,q,t)=>hexMix(belly,base,.284+.214*q+.09*Math.sin(z*23)),jaw,18,2,'z')
    m.loft(gums,mouth,jaw,13,2,'z')
    m.loft(inside,0x311922,head,14,2,'z')
    m.loft(lip,(x,y,z,s,q)=>hexMix(base,belly,.4-.21*q),head,15,2,'z')
    m.oval(0,Y(-.486),Z(L*.55),X(W*.452),X(.103),X(L*.35),0xa44a49,jaw,12,8)
    for(const a of sides){
      m.oval(a*X(W*.705),Y(-.158),Z(.363),X(W*.276),X(.418),X(.376),p,head,14,7,-.053)
      m.oval(a*X(W*.701),Y(.487),Z(.572),X(W*.291),X(.221),X(.412),dark,head,12,8,-.091)
      const e=spi?.111:rex?.097:.142
      eye(X(W*.947),Y(.321),Z(.682),X(e),a)
      nostril(X(spi?.247:W*.591),Y(.081),Z(L-.293),X(.078),a)
      m.oval(a*X(.243),Y(.605),Z(.547),X(.167),X(.146),X(.424),hexMix(dark,mark,.346),head,14,7,-.129*factor)
      for(let i=0;i<teeth;i++){
        const f=i/(teeth-1),k=.568+(L-.704)*f,h=yEdge(k), w=width(k)*a*.934
        const l=(spi?.118:.143)*(.61+.45*Math.sin(i*1.9)**2+.31*Math.sin(f*Math.PI))
        m.thorn([X(w),Y(h+.015),Z(k)],[X(.94*w),Y(h-l),Z(k-.058)],X(spi?.041:.047),bone,head,[0,-X(.012),X(.017)],6)
        if(i%2||spi)m.thorn([X(w*.84),Y(h-.14),Z(k+.045)],[X(w*.88),Y(h-.041),Z(k+.066)],X(.031),bone,jaw,[0,0,.009],5)
      }
      if(!rex)for(let i=0;i<(spi?1:6);i++){
        const x=X(a*(.07+.042*i)), z=.61-.123*i
        m.thorn([x,Y(.603-.023*i),Z(z)],[x*1.25,Y((spi?.95:1.04)-.04*i),Z(z-.451-.062*i)],X(.109),mark,head,[0,.06,0],8)
      }
      for(let i=0;i<9;i++){
        const k=.242+.1*i
        m.oval(a*X(W*(.92-.037*i)),Y(-.175+.049*Math.sin(i)),Z(k),X(.061),X(.056),X(.056),i%3===0?mark:dark,head,6,4)
      }
    }
    return
  }
  const para=id==='para',bra=id==='brachio'
  const [z0,y0]=S.head,f=para?1:bra?1.32:.816
  function P(k,h,w,r){return [0,y0+h*f,z0+f*k,w*f,r*f]}
  m.loft([P(-.29,.014,.134,.175),P(.018,.012,.343,.383),P(.281,0,.369,.412),P(.491,-.067,.298,.318),P(.79,-.172,.237,.207),P(1,-.221,.199,.173),P(1.057,-.263,.043,.046)],p,head,20,3,'z')
  m.oval(0,y0-.299*f,z0+.499*f,.271*f,.132*f,.518*f,belly,jaw,18,9,-.08*f)
  m.oval(0,y0-.301*f,z0+.808*f,.23*f,.034*f,.321*f,ink,jaw,12,8,-.048*f)
  if(para){
    m.loft([P(.465,.194,.188,.113),P(.185,.313,.228,.201),P(-.258,.554,.171,.171),P(-.79,.766,.136,.128),P(-1.1,.794,.126,.134),P(-1.263,.754,.01,.021)],
      (x,y,z,s,q,t)=>hexMix(dark,mark,smooth(.12,.79,t)).lerp(belly,.105+.1*Math.cos(z*17)),head,16,3)
  }else if(bra)m.oval(0,y0+.26*f,z0+.364*f,.233*f,.216*f,.306*f,base,head,12,9,-.05*f)
  if(!bra){
    m.oval(0,y0-.26*f,z0+.954*f,.262*f,.119*f,.222*f,beak,head,14,7,-.07*f)
    m.oval(0,y0-.396*f,z0+.906*f,.218*f,.081*f,.186*f,0x674736,jaw,12,6)
  }
  for(const a of sides){
    eye(.356*f,y0+.093*f,z0+.294*f,.076*f,a)
    nostril((bra?.218:.202)*f,y0+(bra?.241:-.089)*f,z0+(bra?.49:.896)*f,.048*f,a)
    m.oval(a*.277*f,y0-.127*f,z0+.211*f,.11*f,.184*f,.213*f,dark,head)
    for(let j=0;j<3;j++)m.oval(a*(.38-.01*j)*f,y0-.143*f,z0+.15*f+j*.076*f,.022*f,.036*f,.021*f,mark,head,7,5)
  }
}
