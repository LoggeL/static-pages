#pragma once
// Conservative horizontal shallow water in a row of reservoirs. Each wall
// samples actual fixed and moving convex hulls. Water in free flight is held
// in a delayed, mass-carrying queue until it lands in the next basin.
namespace River {
constexpr int STREAMS=3,DELAY=240;
constexpr float gravity=9.81f;
struct Cell {float h,x,z,foam;};
struct Jet {float lowY,highY,speed,age;};
struct Drop {float amount,momentum,range;};
static float report[16],layout[10];
static bool cascade,surge;
static constexpr int limit(int a,int count){return a<0?0:a>=count?count-1:a;}

template<bool Xaxis>
static inline Cell flux(const Cell &a,const Cell &b){
  if(a.h<.00001f&&b.h<.00001f)return {};
  const float qa=Xaxis?a.x:a.z,qb=Xaxis?b.x:b.z;
  const float va=qa/high(.003f,a.h),vb=qb/high(.003f,b.h);
  const float speed=high(absf(va)+sqrtf_(gravity*a.h),absf(vb)+sqrtf_(gravity*b.h));
  const float pressure=.5f*gravity*(a.h*a.h+b.h*b.h);
  return {.5f*(qa+qb+speed*(a.h-b.h)),
          .5f*(va*a.x+vb*b.x+speed*(a.x-b.x)+(Xaxis?pressure:0)),
          .5f*(va*a.z+vb*b.z+speed*(a.z-b.z)+(Xaxis?0:pressure)),
          .5f*(va*a.foam+vb*b.foam+speed*(a.foam-b.foam))};
}
static inline void edge(Cell &da,Cell &db,Cell f){
  da.h-=f.h;da.x-=f.x;da.z-=f.z;da.foam-=f.foam;
  db.h+=f.h;db.x+=f.x;db.z+=f.z;db.foam+=f.foam;
}
#include "immersion.h"
// U is the first row after wall 1, B after wall 2. B == H for one wall.
// Contiguous arrays are sampled as textures by the renderer with no repack.
template<int W,int U,int B,int H,int CM,int LAYERS,bool SURGE=false>
struct System {
  static constexpr int N=B<H?2:1;
  static constexpr float dx=.01f*CM,area=dx*dx;
  static constexpr float gap=N==2?1.f:.8f;
  static constexpr float half=N==2?(B-U)*dx*.5f+gap:0;
  static constexpr int edgeRow(int wall){return !wall?U:B;}
  static constexpr float wallZ(int wall){return !wall?-half:half;}
  Cell cells[H][W],change[H][W];
  Immersion<SURGE?W:1,SURGE?U:1,SURGE?H:1> immersion;
  Jet jets[N][W][STREAMS];
  Drop pending[N][DELAY][W];
  u32 blocked[N][W];
  int frame;
  double flown,drained;
  bool open;

  void reset(float depth){
    frame=0;flown=0;drained=0;open=false;
    for(int z=0;z<H;z++)for(auto &c:cells[z])c={z<U?depth:0,0,0,0};
    for(auto &group:jets)for(auto &row:group)for(auto &j:row)j={};
    for(auto &group:pending)for(auto &row:group)for(auto &d:row)d={};
    for(auto &row:blocked)for(auto &m:row)m=0;
    for(float &v:report)v=0;
    report[0]=report[1]=depth*W*U*area;report[7]=depth;
    layout[0]=W;layout[1]=H;layout[2]=U;layout[3]=B;
    layout[4]=dx;layout[5]=half;layout[6]=gap;layout[7]=N;
    layout[8]=STREAMS;layout[9]=LAYERS;
    if constexpr(SURGE){immersion.reset(cells);report[12]=depth;}
  }
  void mask(){
    for(auto &row:blocked)for(auto &m:row)m=0;
    for(int wall=0;wall<N;wall++){
      const float z=wallZ(wall);
      for(int id=1;id<=top;id++){
        const Shape &s=shapes[id];
        if(!s.active||s.lo.z>z+.35f||s.hi.z<z-.35f||s.lo.y>LAYERS*dx||s.hi.y<0)continue;
        int x0=limit(int(s.lo.x/dx+W*.5f),W),x1=limit(int(s.hi.x/dx+W*.5f),W);
        int y0=limit(int(s.lo.y/dx),LAYERS),y1=limit(int(s.hi.y/dx),LAYERS);
        for(int x=x0;x<=x1;x++)for(int y=y0;y<=y1;y++){
          const V p={(x+.5f-W*.5f)*dx,(y+.5f)*dx,z};
          if(s.radius>0){
            if(length2(p-s.center)<s.radius*s.radius)blocked[wall][x]|=1u<<y;
            continue;
          }
          bool inside=true;
          for(int f=0;f<s.h->nf;f++)if(dot(s.norm[f],p-s.v[s.h->f[f].idx[0]])>.008f){inside=false;break;}
          if(inside)blocked[wall][x]|=1u<<y;
        }
      }
    }
    const u32 full=(1u<<int(__builtin_ceilf(report[7]/dx)))-1u;
    open=false;
    for(auto m:blocked[0])if((m&full)!=full){open=true;break;}
  }
  void flow(float dt){
    const float factor=dt/dx;
    for(auto &row:change)for(auto &c:row)c={};
    for(int z=0;z<H;z++)for(int x=0;x<W;x++){
      Cell &a=cells[z][x],&da=change[z][x];
      if(x+1<W){
        if(SURGE&&z<U)immersion.template join<true>(da,change[z][x+1],a,cells[z][x+1],x,z);
        else edge(da,change[z][x+1],flux<true>(a,cells[z][x+1]));
      }
      if(z+1<H&&z!=U-1&&z!=B-1){
        if(SURGE&&z<U)immersion.template join<false>(da,change[z+1][x],a,cells[z+1][x],x,z);
        else edge(da,change[z+1][x],flux<false>(a,cells[z+1][x]));
      }
      if(x==0||x==W-1){
        Cell wall=a;wall.x=-a.x;
        da.x+=x==0?flux<true>(wall,a).x:-flux<true>(a,wall).x;
      }
      if(z==0||z==U||z==B){
        Cell wall=a;wall.z=-a.z;da.z+=flux<false>(wall,a).z;
      }
      if(z==U-1||(N==2&&z==B-1)){
        Cell wall=a;wall.z=-a.z;da.z-=flux<false>(a,wall).z;
      }
      if(z==H-1){
        const Cell out=flux<false>(a,Cell{});
        da.h-=out.h;da.x-=out.x;da.z-=out.z;da.foam-=out.foam;
        drained+=double(out.h*factor*area);
      }
    }
    double up=0,mid=0,down=0;
    for(int z=0;z<H;z++)for(int x=0;x<W;x++){
      Cell &c=cells[z][x];const Cell &d=change[z][x];
      c.h=high(0,c.h+d.h*factor);
      if(c.h<.002f){c.x=c.z=c.foam=0;}
      else{
        const float drag=c.h<.055f?.965f:z<U?.998f:.994f;
        c.x=(c.x+d.x*factor)*drag;c.z=(c.z+d.z*factor)*drag;
        const float speed2=(c.x*c.x+c.z*c.z)/(c.h*c.h);
        if(speed2>169.f){const float scale=sqrtf_(169.f/speed2);c.x*=scale;c.z*=scale;}
        c.foam=clamp((c.foam+d.foam*factor)*.988f+absf(d.h)*factor*.34f,0,c.h);
      }
      if(z<U)up+=double(c.h)*area;
      else if(N==2&&z<B)mid+=double(c.h)*area;
      else down+=double(c.h)*area;
    }
    report[1]=float(up);report[2]=float(mid+down);
    report[3]=float(flown);report[4]=float(drained);
    report[8]=float(mid);report[9]=float(down);
  }
  void discharge(int wall,float dt){
    const int row=edgeRow(wall),end=wall==0?B:H;
    float rate=0,opening=0;
    const int now=frame%DELAY;
    for(int i=0;i<W;i++){
      auto &arrived=pending[wall][now][i];
      if(arrived.amount>0){
        const float z=arrived.range/arrived.amount;
        const int dest=limit(int(z/dx),end-row-1)+row;
        const float dh=arrived.amount/area;
        for(int j=0;j<2;j++){
          Cell &dst=cells[dest+j][i];
          dst.h+=dh*.5f;
          dst.z+=arrived.momentum*.5f/area;
          dst.foam+=dh*.48f;
        }
        flown-=arrived.amount;
        arrived={};
      }
      float level=.6f*cells[row-1][i].h+.25f*cells[row-2][i].h+.15f*cells[row-3][i].h;
      if constexpr(SURGE)level+=.6f*immersion.bed[row-1][i]+.25f*immersion.bed[row-2][i]+.15f*immersion.bed[row-3][i];
      const float bottom=cells[row][i].h;
      int j=0;
      for(int layer=0;layer<LAYERS&&j<STREAMS;){
        if(blocked[wall][i]&(1u<<layer)){layer++;continue;}
        int first=layer;
        while(layer<LAYERS&&!(blocked[wall][i]&(1u<<layer)))layer++;
        const float lo=first*dx,hi=low(level,layer*dx);
        if(hi<=lo+.002f||level<bottom+.004f)continue;
        const float mid=(lo+hi)*.5f;
        const float speed=sqrtf_(2.f*gravity*high(0,level-high(mid,bottom)))*.845f;
        const float quota=low(dt*dx*(hi-lo)*speed*.82f,.38f*area*cells[row-1][i].h);
        if(quota<1e-8f)continue;
        float volume=0;
        for(int k=0;k<3;k++){
          Cell &src=cells[row-1-k][i];
          const float h=low(src.h,quota*(k==0?.58f:k==1?.28f:.14f)/area);
          const float remain=clamp(1-h/high(.001f,src.h),0,1);
          src.h-=h;src.x*=remain;src.z*=remain;
          src.foam+=h*.5f;volume+=h*area;
        }
        Jet &jet=jets[wall][i][j++];
        const float travel=sqrtf_(2.f*high(mid-bottom,.015f)/gravity);
        if(absf(jet.lowY-lo)>.64f)jet.age=0;
        jet={lo,hi,speed,low(jet.age+dt,2)};
        const int ticks=limit(int(travel/dt),DELAY);
        Drop &dest=pending[wall][(now+(ticks>1?ticks:1))%DELAY][i];
        dest.amount+=volume;
        dest.momentum+=speed*volume*.85f;
        dest.range+=volume*travel*speed;
        rate+=volume/dt;opening+=(hi-lo)*dx;
        flown+=volume;
      }
      while(j<STREAMS)jets[wall][i][j++]={};
    }
    report[wall?10:5]=rate;report[wall?11:6]=opening;
  }

  void forces(float dt){
    // Estimate submerged volume from the shape's vertical interval. The
    // horizontal current contributes relative quadratic drag and head force.
    for(int id=1;id<=top;id++){
      const auto &s=shapes[id];
      if(!s.active||!s.body||s.lo.y>LAYERS*dx||absf(s.center.x)>dx*W*.5f+.18f)continue;
      auto &b=bodies[s.body];
      const V p=s.center;
      if(SURGE&&p.z< -gap)continue;
      if(p.z< -half-gap-dx*U||p.z>half+gap+dx*(H-(N==2?B:U)))continue;
      const int x=limit(int(p.x/dx+W*.5f),W);
      const int z=p.z< -half+gap*.74f?limit(int((p.z+half+gap)/dx)+U,U):
        N==1||p.z<half+gap*.74f?limit(int((p.z+half-gap)/dx),B-U)+U:
        limit(int((p.z-half-gap)/dx),H-B)+B;
      const Cell &c=cells[z][x];
      const float head=c.h-s.lo.y;
      if(head<=0||c.h<.04f)continue;
      const V dims=s.hi-s.lo;
      const float portion=clamp(head/high(.015f,dims.y),0,1);
      const float wall=N==1||p.z<0?-half:half;
      const bool barrier=s.lo.z<wall+.23f&&s.hi.z>wall-gap-.12f;
      if(b.sleeping&&!barrier&&absf(c.z)<.84f&&s.lift<9.81f)continue;
      V relative=V{c.x/c.h,0,c.z/c.h}-b.velocity(p);
      const float speed=sqrtf_(length2(relative));
      V delta=relative*(portion*low(4.f,.47f+.25f*speed));
      delta.y+=portion*s.lift;
      if(barrier)delta.z+=low(31.f,high(0,c.h-p.y)*5.7f);
      if(length2(delta)>.04f){
        if(b.sleeping)b.wake();
        V impulse=delta*(dt*s.mass);
        b.v+=impulse*b.im;
        b.w+=b.inv*cross(p-b.p,impulse);
      }
      if(relative.y>2.42f&&portion<.91f){
        cells[z][x].foam=c.h;
        cells[z][x].z+=clamp(relative.y*.017f,0,.17f);
      }
    }
  }
  void advance(float dt){
    if(frame%3==0)mask();
    if constexpr(SURGE)immersion.couple(cells,dx,gap,dt,frame);
    if(SURGE||open||report[1]<report[0]-.001f){
      for(int wall=0;wall<N;wall++)discharge(wall,dt);
      flow(dt);
    }
    if constexpr(SURGE)immersion.publish(cells);
    forces(dt);frame++;
  }
};
static System<56,54,120,120,40,24> lake;
static System<80,48,100,150,80,24> canyon;
static System<80,56,104,104,55,26,true> quarry;
}

API(waterReset) void waterReset(float depth,int stages){
  River::cascade=stages==2;River::surge=stages==3;
  if(River::surge){River::quarry.reset(depth);return;}
  if(River::cascade)River::canyon.reset(depth);
  else River::lake.reset(depth);
}
API(waterStep) void waterStep(float dt){
  if(River::surge)River::quarry.advance(dt);
  else if(River::cascade)River::canyon.advance(dt);
  else River::lake.advance(dt);
}
API(splashes) float* splashes(){return &River::quarry.immersion.splashes[0].x;}
API(waterData) float* waterData(){
  if(River::surge)return &River::quarry.immersion.surface[0][0].h;
  return River::cascade?&River::canyon.cells[0][0].h:&River::lake.cells[0][0].h;
}
API(jetData) float* jetData(){
  if(River::surge)return &River::quarry.jets[0][0][0].lowY;
  return River::cascade?&River::canyon.jets[0][0][0].lowY:&River::lake.jets[0][0][0].lowY;
}
API(waterReport) float* waterReport(){return River::report;}
API(waterLayout) float* waterLayout(){return River::layout;}
