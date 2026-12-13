#pragma once
// Molten material on a casting floor. Staggered volume fluxes with
// hydrostatic head, inertia and temperature-dependent drag. Each face
// transfers exactly the same heat and volume out of one cell and into
// its neighbour. Cold material becomes an immobile layer of the bed.
namespace Casting {
constexpr int W=104,H=96;
constexpr float dx=.2f,area=dx*dx,z0=-7.6f;
struct Basin {
  float depth,heat,solid,bed,obstacle;
  float qx,qz,dh,dT;
};
struct Texel {float height,x,z,hot;};
static Basin cells[H][W];
static Texel frame[H][W];
static float report[8];
static int frameNo;
static int ix(float x){return River::limit(int(x/dx+W*.5f),W);}
static int iz(float z){return River::limit(int((z-z0)/dx),H);}
static float px(int x){return (x+.5f-W*.5f)*dx;}
static float pz(int z){return z0+(z+.5f)*dx;}
static void reset(){
  frameNo=0;
  for(float &v:report)v=0;
  for(int j=0;j<H;j++)for(int i=0;i<W;i++){
    auto &b=cells[j][i];b={};
    const float x=absf(px(i)),z=pz(j);
    if(absf(x-4.8f)<2.5f&&z> -6.2f&&z<4)b.bed=.059f*(4-z);
    frame[j][i]={};
  }
}
// Intersect low debris with the casting floor. A broken or displaced
// side wall changes the channel immediately, including in the free mode.
static void mask(){
  for(auto &row:cells)for(auto &b:row)b.obstacle=0;
  for(int id=1;id<=top;id++){
    const Shape &s=shapes[id];
    if(!s.active||s.lo.y>1.8f||s.hi.y<.09f)continue;
    int x0=ix(s.lo.x),x1=ix(s.hi.x),y0=iz(s.lo.z),y1=iz(s.hi.z);
    for(int j=y0;j<=y1;j++)for(int i=x0;i<=x1;i++){
      Basin &b=cells[j][i];
      const V p={px(i),b.bed+.12f,pz(j)};
      if(s.lo.y>p.y||s.hi.y<p.y)continue;
      if(s.radius>0){
        if(length2(p-s.center)>s.radius*s.radius)continue;
      }else{
        bool inside=true;
        for(int k=0;k<s.h->nf;k++)if(dot(s.norm[k],p-s.v[s.h->f[k].idx[0]])>.006f){inside=false;break;}
        if(!inside)continue;
      }
      b.obstacle=high(b.obstacle,low(2.4f,s.hi.y-b.bed));
    }
  }
}
static void pour(float x,float z,float volume,float velocity){
  int cx=ix(x),cz=iz(z);
  // A continuous sheet from the pouring lip disperses over a few rows.
  for(int j=-1;j<=1;j++)for(int i=-8;i<=8;i++){
    Basin &b=cells[River::limit(cz+j,H)][River::limit(cx+i,W)];
    const float dh=volume/(area*68)*(j==0?2:1);
    b.depth+=dh;b.heat+=dh;
    b.qz+=dh*velocity*.63f;
    b.qx+=dh*.091f*i;
  }
}
static inline float heat(const Basin &s){return s.depth>1e-6f?s.heat/s.depth:0.f;}
static inline void edge(Basin &a,Basin &b,float &q,float dt){
  const float ha=a.bed+a.solid+a.obstacle,hb=b.bed+b.solid+b.obstacle;
  const float d=high(ha,hb);
  const float aa=high(0.f,a.depth+ha-d),bb=high(0.f,b.depth+hb-d);
  if(aa+bb<1.e-6f){q=0;return;}
  const float hot=clamp(high(heat(a),heat(b)),0,1);
  const float drag=.48f+16*(1-hot)*(1-hot)+.015f/high(.001f,aa+bb);
  q=(q+4.905f*(aa+bb)*(aa-bb)*dt/dx)/(1+drag*dt);
  // Four outgoing faces can never collectively drain a donor below zero.
  const float limit=.238f*dx/dt;
  q=clamp(q,-bb*limit,aa*limit);
  const float mass=q*dt/dx,energy=mass*(mass>0?heat(a):heat(b));
  a.dh-=mass;b.dh+=mass;a.dT-=energy;b.dT+=energy;
}
static void advance(float dt){
  if(frameNo++%4==0)mask();
  for(int j=0;j<H;j++)for(int i=0;i<W;i++){
    auto &a=cells[j][i];
    if(i<W-1)edge(a,cells[j][i+1],a.qx,dt);
    if(j<H-1)edge(a,cells[j+1][i],a.qz,dt);
  }
  double total=0,mold[2]={},cold=0,escape=0,heatSum=0;
  for(int j=0;j<H;j++)for(int i=0;i<W;i++){
    auto &b=cells[j][i];
    b.depth=high(0,b.depth+b.dh);b.heat=clamp(b.heat+b.dT,0,b.depth);
    b.dh=b.dT=0;
    const float h=b.depth+b.solid;
    if(h<=0){frame[j][i]={};continue;}
    const float x=px(i),z=pz(j);
    const bool target=z>4&&z<10.4f&&absf(absf(x)-4.8f)<3.6f;
    if(b.depth>0){
      const float loss=dt*(.0036f+.015f*b.depth+.0014f*sqrtf_(b.depth));
      b.heat=high(0,b.heat-loss);
      const float ratio=heat(b);
      if(ratio<.56f){
        const float freeze=low(b.depth,(.56f-ratio)*dt*1.86f);
        b.solid+=freeze;b.depth-=freeze;b.heat=high(0,b.heat-freeze*ratio);
      }
    }
    const float qx=(b.qx+(i>0?cells[j][i-1].qx:0))*.5f;
    const float qz=(b.qz+(j>0?cells[j-1][i].qz:0))*.5f;
    frame[j][i]={h,qx,qz,b.heat};
    const double vol=double(h)*area;
    total+=vol;cold+=double(b.solid)*area;heatSum+=b.heat*area;
    if(target)mold[x<0?0:1]+=vol;
    else if(z>10.4f||z< -6.2f||absf(absf(x)-4.8f)>(z<4?2.54f:3.74f))escape+=vol;
  }
  report[0]=float(total);report[1]=float(mold[0]);report[2]=float(mold[1]);
  report[3]=float(escape);report[4]=float(cold);report[5]=float(heatSum);
}
}
API(castReset) void castReset(){Casting::reset();}
API(castData) float* castData(){return &Casting::frame[0][0].height;}
API(castReport) float* castReport(){return Casting::report;}
API(castPour) void castPour(float x,float z,float vol,float velocity){Casting::pour(x,z,vol,velocity);}
API(castStep) void castStep(float dt){Casting::advance(dt);}
