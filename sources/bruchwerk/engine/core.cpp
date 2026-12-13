// Bruchkern: allocation-free rigid bodies and impact queries for Bruchwerk.
// No imports. Fixed-size arenas keep the host views valid for the entire run.
#include "math.h"
#define API(name) extern "C" __attribute__((export_name(#name)))

extern "C" void* memset(void *p,int val,unsigned long n) {
  auto a=(u8*)p;
  while(n--) *a++=u8(val);
  return p;
}
extern "C" void* memcpy(void *d,const void *s,unsigned long n) {
  auto a=(u8*)d; auto b=(const u8*)s;
  while(n--) *a++=*b++;
  return d;
}

constexpr int MAX=16384, NV=40, NF=24, NE=64, LOOP=22, NMAN=12288;
constexpr int NCACHE=32768, NBUCKET=65536, NENTRY=MAX*24;
constexpr float skin=.011f;
static int sleepCount=0;
static bool hasCanal=false;
static float canalX,canalHalfWidth,canalHalfLength,canalDepth;
struct Body {
  // Host-visible prefix. Slot zero is the immovable world.
  V p; Q q; V v,w;
  float im,quiet;
  int sleeping;
  M r,inv,local;
  V biasV,biasW;
  bool active,touching,controlled,driven;
  int firstShape,lastShape;
  void wake(){
    if(!active)return;
    if(sleeping)sleepCount--;
    quiet=0; sleeping=0;
  }
  void setRotation(){ r=q.matrix();inv=r*local*r.transpose(); }
  V velocity(V point)const{ return v+cross(w,point-p); }
};
struct Face {V normal; u8 count,idx[LOOP];};
struct Edge {u8 a,b;};
struct Hull {
  V v[NV];
  Face f[NF];
  Edge edge[NE];
  V dir[NE];
  int nv,nf,ne,nd;
};
struct Shape {
  int id,body;
  V offset,center,extent,lo,hi;
  float radius,fric,bounce,mass,lift;
  // Spheres use radius > 0. Boxes are analytic for SAT but share face clipping.
  bool active,box,tool,pending,moving;
  V v[NV],norm[NF],dir[NE];
  Hull *h;
};
struct Hit {
  float a,b;
  V point,normal;
  float speed,effMass;
};
struct Anchor {
  V point;
  float depth;
};
struct Manifold {
  int a,b,size;
  V n;
  Anchor pt[4];
};
struct Contact {
  V ra,rb,jna,jnb;
  float normalMass,mu0,mu1,target,bias,jn,jb,ju,jv;
};
struct Constraint {
  Body *a,*b;
  V n,u,v;
  float friction,ma,mb;
  M ia,ib;
  int count;
  Contact p[4];
};
struct Cached {
  int a,b,tick;
  V n;
  int count;
  struct Point {V p,j;} pts[4];
};
struct Entry {int id,next;};

static Body bodies[MAX];
static Shape shapes[MAX];
static Hull hulls[MAX];
static Hit events[NMAN];
static Manifold manifolds[NMAN];
static Constraint constraints[NMAN];
static Cached cache[NCACHE];
// Intact buildings stay in a persistent spatial index. Detaching a piece
// invalidates its fixed entry via the body id. Only moving/debris entries get
// rebuilt per step, so an intact district has no recurring grid insertion cost.
static int buckets[NBUCKET],fixedBuckets[NBUCKET],tested[MAX];
static Entry entries[NENTRY],fixedEntries[NENTRY];
static int nFixed=0,fixedTop=0;
static int top,bodyTop,nEvents,nMan,iteration,overflow;
static float io[4096];

API(capacity) int capacity(){return MAX;}
API(input) float* input(){return io;}
API(states) Body* states(){return bodies;}
API(stride) int stride(){return sizeof(Body)/4;}
API(hits) Hit* hits(){return events;}
API(contacts) int contacts(){return nMan;}
API(asleep) int asleep(){return sleepCount;}
API(errors) int errors(){return overflow;}
API(reset) void reset() {
  hasCanal=false;
  for(int i=0;i<=top;i++) shapes[i].active=false;
  for(int i=0;i<=bodyTop;i++) bodies[i].active=false;
  top=0;bodyTop=0;iteration=1;nEvents=nMan=overflow=sleepCount=0;
  bodies[0]={};
  bodies[0].r=eye; bodies[0].q.w=1; bodies[0].sleeping=1;
  shapes[0].id=0;shapes[0].body=0;shapes[0].fric=.86f;shapes[0].bounce=.05f;
  for(auto &c:cache) c.tick=-2;
  for(auto &b:fixedBuckets)b=0;
  fixedTop=nFixed=0;
}

static V readV(int i){return {io[i],io[i+1],io[i+2]};}

API(beginBody) void beginBody(int i) {
  if(i<=0||i>=MAX){overflow|=1;return;}
  if(i>bodyTop)bodyTop=i;
  auto &b=bodies[i];
  if(b.active&&b.sleeping)sleepCount--;
  b={};b.active=true;b.firstShape=MAX;
  b.p=readV(0);b.q={readV(3),io[6]};
  b.v=readV(7);b.w=readV(10);
}
API(endBody) void endBody(int i){
  if(i<=0||i>=MAX)return;
  auto &b=bodies[i];
  b.im=1.f/high(.0001f,b.im);
  b.local=b.local.inverse();
  b.setRotation();
}
// A motor-driven slide has infinite effective mass. A prescribed velocity
// participates in contact resolution, but impacts cannot move its actuator.
API(motor) void motor(int i,float x,float y,float z){
  if(i<=0||i>=MAX||!bodies[i].active)return;
  auto &b=bodies[i];b.controlled=true;b.im=0;b.inv=b.local={};
  b.v={x,y,z};b.w={};b.wake();
}
static void transform(Shape &s);
// Rotary actuators prescribe an exact rigid pose as well as a point
// velocity. Contacts push loose rubble, never the driving machine itself.
API(drive) void drive(int id){
  if(id<=0||id>=MAX||!bodies[id].active)return;
  auto &b=bodies[id];
  b.controlled=true;b.driven=true;b.im=0;b.inv=b.local={};
  b.p=readV(0);b.q={readV(3),io[6]};
  b.v=readV(7);b.w=readV(10);b.wake();b.setRotation();
  for(int i=b.firstShape;i<=b.lastShape;i++)if(shapes[i].active&&shapes[i].body==id)transform(shapes[i]);
}
API(stopBody) void stopBody(int i){
  if(i>0&&i<MAX){
    auto &b=bodies[i];
    if(b.active&&b.sleeping)sleepCount--;
    b.active=false;
  }
}

static void addFace(Hull &h, const u8* idx,int n){
  Face &f=h.f[h.nf++];
  f.count=n;
  V normal={};
  for(int k=0;k<n;k++){
    const int a=idx[k], b=idx[(k+1)%n];
    f.idx[k]=a;
    normal+=cross(h.v[a],h.v[b]);
    if(a>b||h.ne>=NE)continue;
    h.edge[h.ne++]={(u8)a,(u8)b};
    V d=unit(h.v[a]-h.v[b]);
    bool unique=true;
    for(int j=0;j<h.nd;j++) if(absf(dot(d,h.dir[j]))>.999999f){unique=false;break;}
    if(unique)h.dir[h.nd++]=d;
  }
  f.normal=unit(normal);
}

static void transform(Shape &s){
  s.pending=false;
  auto &b=bodies[s.body];
  const M &r=b.r;
  s.center=b.p+r*s.offset;
  if(s.radius>0){
    V rad={s.radius,s.radius,s.radius};
    s.lo=s.center-rad;s.hi=s.center+rad;
    return;
  }
  auto &h=*s.h;
  V lo={huge,huge,huge},hi=-lo;
  for(int i=0;i<h.nv;i++){
    const V v=s.center+r*h.v[i];
    s.v[i]=v;
    lo=minV(lo,v);hi=maxV(hi,v);
  }
  s.lo=lo;s.hi=hi;
  for(int i=0;i<h.nf;i++)s.norm[i]=r*h.f[i].normal;
  for(int i=0;i<h.nd;i++)s.dir[i]=r*h.dir[i];
}

// Inertia of a convex solid about its centroid, integrated over a signed
// tetrahedral fan. The parallel-axis term is added on attachment.
static M moment(const Shape &s){
  if(s.radius>0)return eye*(.4f*s.radius*s.radius*s.mass);
  if(s.box){
    V v=s.extent;
    return (eye*length2(v)-M{ex*(v.x*v.x),up*(v.y*v.y),ez*(v.z*v.z)})*(s.mass/3);
  }
  M sum={};float vol=0;
  auto &h=*s.h;
  for(int i=0;i<h.nf;i++){
    const Face &f=h.f[i];
    V a=h.v[f.idx[0]];
    for(int j=2;j<f.count;j++){
      V b=h.v[f.idx[j-1]],c=h.v[f.idx[j]],t=a+b+c;
      float v=dot(a,cross(b,c));
      sum=sum+(outer(t,t)+outer(a,a)+outer(b,b)+outer(c,c))*v;
      vol+=v;
    }
  }
  return (eye*(sum.x.x+sum.y.y+sum.z.z)-sum)*(s.mass/(20*high(vol,1.e-10f)));
}

API(attach) void attach(int id,int group,float x,float y,float z){
  if(id<=0||id>=MAX||group<0||group>=MAX){overflow|=1;return;}
  Shape &s=shapes[id];
  s.body=group;s.offset={x,y,z};s.active=true;s.pending=true;
  if(group){
    auto &b=bodies[group];
    if(id<b.firstShape)b.firstShape=id;
    if(id>b.lastShape)b.lastShape=id;
    b.im+=s.mass;
    b.local=b.local+moment(s)+(eye*length2(s.offset)-outer(s.offset,s.offset))*s.mass;
  }else transform(s);
}

API(make) int make(int id,int type){
  if(id<=0||id>=MAX){overflow|=1;return 0;}
  if(id>top)top=id;
  Shape &s=shapes[id];
  s.id=id;s.box=type==0;s.tool=false;s.mass=io[0];s.fric=io[1];s.bounce=io[2];
  s.radius=type==1?io[3]:0;
  s.lift=type==1?2.12f:4.15f;
  auto &h=hulls[id];
  s.h=&h;
  h.nv=h.nf=h.ne=h.nd=0;
  if(s.box){
    const V e=readV(3);s.extent=e;
    for(int i=0;i<8;i++) h.v[h.nv++]={(i&1)?e.x:-e.x,(i&2)?e.y:-e.y,(i&4)?e.z:-e.z};
    constexpr u8 sides[][4]={{0,4,6,2},{5,1,3,7},{0,1,5,4},{6,7,3,2},{1,0,2,3},{4,5,7,6}};
    for(auto &face:sides)addFace(h,face,4);
  }else if(type==2){
    int vertices=int(io[3]),faces=int(io[4]),k=5;
    if(vertices<4||vertices>NV||faces<4||faces>NF)return 0;
    for(int i=0;i<vertices;i++,k+=3) h.v[h.nv++]=readV(k);
    for(int i=0;i<faces;i++){
      int n=int(io[k++]);
      if(n<3||n>LOOP)return 0;
      u8 idx[LOOP];
      for(int j=0;j<n;j++){
        idx[j]=u8(io[k++]);if(idx[j]>=vertices)return 0;
      }
      addFace(h,idx,n);
    }
  }
  return 1;
}
API(buoyancy) void buoyancy(int i,float v){if(i>0&&i<MAX)shapes[i].lift=v;}
API(markTool) void markTool(int i){if(i>0&&i<MAX)shapes[i].tool=true;}
API(removeShape) void removeShape(int i){
  if(i>0&&i<MAX)shapes[i].active=false;
}
API(wakeAt) void wakeAt(float x,float y,float z,float r){
  const V p={x,y,z};
  for(int i=1;i<=top;i++){
    auto &s=shapes[i];
    if(!s.active||!s.body||!bodies[s.body].sleeping)continue;
    if(length2(maxV(s.lo,minV(s.hi,p))-p)<r*r) bodies[s.body].wake();
  }
}
API(impulse) void impulse(int i,float x,float y,float z,float px,float py,float pz){
  if(i<=0||i>=MAX||!bodies[i].active)return;
  auto &b=bodies[i];
  V j={x,y,z}; b.v+=j*b.im;
  b.w+=b.inv*cross(V{px,py,pz}-b.p,j);
  b.w=limited(b.w,3600.f);b.v=limited(b.v,8100.f);
  b.wake();
}

#include "narrow.h"
#include "solver.h"


#include "water.h"
#include "foundry.h"
#include "canal.h"

#include "runoff.h"
