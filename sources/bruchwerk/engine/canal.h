#pragma once
// The urban canal uses a damped wave equation around its mean level. Keep
// walls reflective and inject equal and opposite impulses into the contact
// patch and the surrounding rim. No solver cost while the canal is quiet.
namespace Canal {
constexpr int W=41,H=601;
struct Water {float level,foam;};
struct Impact {float x,y,z,strength;};
static Water water[H][W];
static Impact hits[12];
static float velocity[H][W],wet[MAX];
static int oldest,newest,stamp,contactCount,cycle;
static float dx,level,remaining;
using Probe=River::Immersion<1,1,1>;
static void reset(float cx,float width,float length,float depth,float h){
  hasCanal=true;canalX=cx;canalHalfWidth=.5f*width;canalHalfLength=.5f*length;canalDepth=depth;
  level=h;dx=width/(W-1);
  for(auto &row:water)for(auto &slot:row)slot={};
  for(auto &row:velocity)for(auto &slot:row)slot=0;
  for(auto &amount:wet)amount=0;
  oldest=H;newest=-1;stamp=contactCount=cycle=0;
  remaining=0;
}
static inline int ix(float x){return River::limit(int((x-canalX+canalHalfWidth)/dx+.5f),W);}
static inline int iz(float z){return River::limit(int((z+canalHalfLength)/dx+.5f),H);}
static void wake(V p,float strength,float radius){
  const int cx=ix(p.x),cz=iz(p.z);
  const int r=int(clamp(radius/dx+.5f,2,6));
  if(cz-r<oldest)oldest=River::limit(cz-r,H);
  if(cz+r>newest)newest=River::limit(cz+r,H);
  remaining=8;
  const float scale=strength/(r*r);
  float balance=0;
  int outer=0;
  for(int j=-r;j<=r;j++)for(int i=-r;i<=r;i++){
    const int z=cz+j,x=cx+i;
    if(z<0||x<0||z>=H||x>=W||i*i+j*j>r*r)continue;
    if(i*i+j*j>r*r*.32f){outer++;continue;}
    const float d=scale*(1.f-.84f*(i*i+j*j)/(.32f*r*r));
    velocity[z][x]-=d;balance+=d;
    water[z][x].foam=low(1,water[z][x].foam+absf(strength)*.25f);
  }
  if(outer)for(int j=-r;j<=r;j++)for(int i=-r;i<=r;i++){
    const int z=cz+j,x=cx+i;
    if(z<0||x<0||z>=H||x>=W||i*i+j*j>r*r||i*i+j*j<=r*r*.32f)continue;
    velocity[z][x]+=balance/outer;
    water[z][x].foam=low(1,water[z][x].foam+absf(strength)*.15f);
  }
}
// Submerged chord quadrature produces a buoyant torque on long floating
// hulls. The same samples drive relative drag and the displacement wake.
static void forces(float dt){
  contactCount=0;
  cycle=(cycle+1)%6;
  for(int id=1;id<=top;id++){
    const Shape &s=shapes[id];
    if(!s.active||!s.body||bodies[s.body].controlled)continue;
    if(s.lo.y>level+1.5f||absf(s.center.x-canalX)>canalHalfWidth+10||absf(s.center.z)>canalHalfLength+10){
      wet[id]=0;continue;
    }
    auto &b=bodies[s.body];
    if(b.sleeping)continue;
    const V dims=s.hi-s.lo;
    const int nx=int(clamp(1+dims.x/dx,3,14)),nz=int(clamp(1+dims.z/dx,3,18));
    const float wx=dims.x/nx,wz=dims.z/nz;
    float volume=0;
    V force={},torque={},center={};
    for(int izo=0;izo<nz;izo++)for(int ixo=0;ixo<nx;ixo++){
      const float x=s.lo.x+(ixo+.5f)*wx,z=s.lo.z+(izo+.5f)*wz;
      if(absf(x-canalX)>canalHalfWidth||absf(z)>canalHalfLength)continue;
      float y0=-canalDepth,y1=level+water[iz(z)][ix(x)].level;
      if(y1<=s.lo.y||!Probe::chord(s,x,z,y0,y1))continue;
      const float dv=(y1-y0)*wx*wz;
      const V p={x,.5f*(y0+y1),z};
      const V rel=V{0,0,.79f}-b.velocity(p);
      const V push=(up*9.81f+limited(rel,400)*low(4.f,.81f+.25f*sqrtf_(length2(rel))))*dv;
      volume+=dv;center+=p*dv;
      force+=push;torque+=cross(p-b.p,push);
    }
    const float old=wet[id];wet[id]=volume;
    if(volume<.001f)continue;
    center=center/volume;
    const float speed=-b.velocity(center).y;
    const float factor=1000.f*dt*low(1.f,s.mass*2.35f/(1000*volume));
    b.v+=force*(factor*b.im);
    b.w+=b.inv*(torque*factor);
    if(old<.002f&&speed>1.4f&&contactCount<12){
      const float weight=clamp(sqrtf_(s.mass)*.011f,.24f,1.31f);
      hits[contactCount++]={center.x,level,center.z,clamp(.17f*speed*weight,.19f,1.53f)};
    }
    // A long hull moving faster than the current piles up a bow wave.
    // The stern leaves two divergent foam trails. Both disturb nearby loads.
    if(!cycle&&volume>35&&s.mass>50000&&dims.z>14){
      const V rel=b.v-V{0,0,.79f};
      const float speed=dot(rel,b.r.z);
      if(speed>.46f){
        const float strength=low(1.37f,speed*.57f);
        for(int i=-1;i<=1;i+=2){
          wake(s.center+b.r.z*8.15f+b.r.x*(i*3.35f),-strength,2.4f);
          wake(s.center-b.r.z*8.55f+b.r.x*(i*2.75f),strength*.71f,2.13f);
        }
      }
    }
    const float change=volume-old;
    if(absf(change)>.021f&&absf(speed)>.42f){
      const float r=clamp(.67f*sqrtf_(dims.x*dims.z)+.75f,1.8f,5.4f);
      wake(center,clamp(change*low(4.f,.35f*absf(speed)),-2.5f,6.f),r);
    }
  }
}
static void advance(float dt){
  forces(dt);
  if(remaining<=0)return;
  stamp++;
  remaining-=dt;
  if(remaining<=0){
    for(auto &row:water)for(auto &slot:row)slot={};
    for(auto &row:velocity)for(auto &slot:row)slot=0;
    oldest=H;newest=-1;return;
  }
  if(oldest>0)oldest--;
  if(newest<H-1)newest++;
  const float scale=9.81f*canalDepth*dt/(dx*dx);
  for(int j=oldest;j<=newest;j++)for(int i=0;i<W;i++){
    const float h=water[j][i].level;
    const float lap=water[j][i>0?i-1:i].level+water[j][i<W-1?i+1:i].level+
      water[j>0?j-1:j][i].level+water[j<H-1?j+1:j][i].level-4*h;
    velocity[j][i]=clamp((velocity[j][i]+lap*scale)*.991f,-6.5f,6.5f);
  }
  for(int j=oldest;j<=newest;j++)for(int i=0;i<W;i++){
    auto &a=water[j][i];
    a.level=clamp((a.level+velocity[j][i]*dt)*.998f,-.89f,1.28f);
    a.foam=clamp(a.foam*.977f+high(0,absf(velocity[j][i])-1.2f)*.006f,0,1);
  }
}
}
API(canalReset) void canalReset(float x,float width,float length,float depth,float level){
  Canal::reset(x,width,length,depth,level);
  io[0]=Canal::W;io[1]=Canal::H;
}
API(canalData) float* canalData(){return &Canal::water[0][0].level;}
API(canalImpacts) float* canalImpacts(){return &Canal::hits[0].x;}
API(canalStep) int canalStep(float dt){
  Canal::advance(dt);
  io[0]=Canal::stamp;io[1]=Canal::oldest;io[2]=Canal::newest;
  return Canal::contactCount;
}
