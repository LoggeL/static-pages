#pragma once
// Local street flooding around the four municipal tanks. Each patch has a
// 1 m grid, reflecting solid facades and open drains at the perimeter. Units
// of depth and volume coincide for the one square metre control volumes.
namespace Runoff {
using River::Cell;
using River::edge;
using River::flux;
constexpr int N=88,COUNT=4;
static Cell change[N][N];
struct Patch {
  Cell grid[N][N];
  bool solid[N][N];
  float x,z;
  double drained;
  int phase;
  static int at(float d){return River::limit(int(N*.5f+d),N);}
  void walls(){
    memset(solid,0,sizeof(solid));
    for(int i=1;i<=top;i++){
      const Shape &s=shapes[i];
      if(!s.active||s.body||s.lo.y>.49f||s.hi.y<0||absf(s.center.x-x)>60||absf(s.center.z-z)>60)continue;
      if(s.hi.x<x-N*.5f||s.lo.x>x+N*.5f||s.hi.z<z-N*.5f||s.lo.z>z+N*.5f)continue;
      const int i0=at(s.lo.x-x+.07f),i1=at(s.hi.x-x-.07f);
      const int j0=at(s.lo.z-z+.07f),j1=at(s.hi.z-z-.07f);
      for(int j=j0;j<=j1;j++)for(int k=i0;k<=i1;k++)solid[j][k]=true;
    }
  }
  void reset(float cx,float cz){
    memset(grid,0,sizeof(grid));
    x=cx;z=cz;phase=0;drained=0;walls();
  }
  void land(float a,float b,float u,float v,float volume){
    int i=at(a),j=at(b);
    // A stream striking a facade runs down onto its near side.
    if(solid[j][i]){
      for(int k=1;k<=32;k++){
        const float q=1-k/32.f;
        i=at(a*q);j=at(b*q);
        if(!solid[j][i])break;
      }
    }
    if(solid[j][i]){drained+=volume;return;}
    Cell &c=grid[j][i];
    c.h+=volume;c.x+=u*volume;c.z+=v*volume;c.foam+=volume;
  }
  template<bool Xaxis>
  void boundary(Cell &d,const Cell &c,bool outside,float sign,float dt){
    if(c.h<.00001f)return;
    Cell m=c;
    if(outside)m={};
    else if(Xaxis)m.x=-m.x;
    else m.z=-m.z;
    const auto f=sign>0?flux<Xaxis>(c,m):flux<Xaxis>(m,c);
    if(outside){
      d.h-=sign*f.h;d.foam-=sign*f.foam;drained+=double(sign*f.h*dt);
    }
    d.x-=sign*f.x;d.z-=sign*f.z;
  }
  // Estimate the submerged fraction of small rubble and transfer drag.
  // Never move a fixed building or let a shallow sheet launch heavy slabs.
  void debris(float dt){
    for(int i=1;i<=top;i++){
      const Shape &s=shapes[i];
      if(!s.active||!s.body||s.lo.y>2.65f||absf(s.center.x-x)>N*.5f||absf(s.center.z-z)>N*.5f)continue;
      Body &b=bodies[s.body];
      if(b.controlled)continue;
      Cell &c=grid[at(s.center.z-z)][at(s.center.x-x)];
      if(c.h<=s.lo.y+.03f||c.h<.045f)continue;
      const V stream={c.x/c.h,0,c.z/c.h};
      if(b.sleeping){
        if(length2(stream)*c.h<2.5f||s.mass>13000)continue;
        b.wake();
      }
      const float cover=clamp((c.h-s.lo.y)/high(.05f,s.hi.y-s.lo.y),0,1);
      const float f=low(1.f,s.mass*b.im);
      const V rel=stream-b.v;
      b.v+=limited(rel,144.f)*(cover*f*dt*2.15f)+up*(cover*f*dt*5.45f);
    }
  }
  void step(float dt){
    if(!(++phase%15))walls();
    memset(change,0,sizeof(change));
    for(int j=0;j<N;j++)for(int i=0;i<N;i++){
      if(solid[j][i])continue;
      const Cell &a=grid[j][i];
      Cell &d=change[j][i];
      if(!i||solid[j][i-1])boundary<true>(d,a,!i,-1,dt);
      if(!j||solid[j-1][i])boundary<false>(d,a,!j,-1,dt);
      if(i+1==N||solid[j][i+1])boundary<true>(d,a,i+1==N,1,dt);
      else edge(d,change[j][i+1],flux<true>(a,grid[j][i+1]));
      if(j+1==N||solid[j+1][i])boundary<false>(d,a,j+1==N,1,dt);
      else edge(d,change[j+1][i],flux<false>(a,grid[j+1][i]));
    }
    double wet=0;
    for(int j=0;j<N;j++)for(int i=0;i<N;i++){
      auto &a=grid[j][i];
      const Cell &d=change[j][i];
      if(!a.h&&!d.h)continue;
      const float h=high(0,a.h+dt*d.h);
      const float drain=low(h,dt*(.0038f+.026f*h));
      drained+=drain; a.h=h-drain;
      if(a.h<.002f){a.x=a.z=a.foam=0;}
      else{
        const float friction=(a.h<.055f?.965f:.996f)*(a.h/h);
        a.x=(a.x+d.x*dt)*friction;
        a.z=(a.z+d.z*dt)*friction;
        const float v2=(a.x*a.x+a.z*a.z)/(a.h*a.h);
        if(v2>169){const float scale=sqrtf_(169.f/v2);a.x*=scale;a.z*=scale;}
        a.foam=clamp((a.foam+d.foam*dt)*.987f+absf(d.h)*dt*.29f,0,a.h);
      }
      wet+=a.h;
    }
    if(wet>.3)debris(dt);
    io[0]=float(wet);io[1]=float(drained);
  }
};
static Patch patches[COUNT];
}
API(streetInit) float* streetInit(int id,float cx,float cz){
  auto &p=Runoff::patches[id];p.reset(cx,cz);io[0]=Runoff::N;
  return &p.grid[0][0].h;
}
API(streetDrop) void streetDrop(int id,float x,float z,float u,float v,float amount){
  Runoff::patches[id].land(x,z,u,v,amount);
}
API(streetStep) void streetStep(int id,float dt){Runoff::patches[id].step(dt);}
