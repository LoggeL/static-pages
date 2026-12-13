#pragma once
// Clip incident polygons against the side planes of the reference face.
static int cut(const V* in,int count,V* out,V origin,V n) {
  int m=0;
  if(!count)return 0;
  V a=in[count-1];
  float da=dot(a-origin,n);
  for(int i=0;i<count;i++){
    V b=in[i];float db=dot(b-origin,n);
    if((da<0)!=(db<0))out[m++]=a+(b-a)*(da/(da-db));
    if(db>=0)out[m++]=b;
    a=b;da=db;
  }
  return m;
}

// Retain the deepest point and maximize the area covered by the other three.
// This matters for wide roof panels trying to settle on small bits of rubble.
static void reduce(Manifold &m,Anchor *in,int count) {
  if(count<=4){
    m.size=count;
    for(int i=0;i<count;i++)m.pt[i]=in[i];
    return;
  }
  int best=0;
  for(int i=1;i<count;i++)if(in[i].depth>in[best].depth)best=i;
  m.pt[0]=in[best];m.size=1;
  for(int k=1;k<4;k++){
    float value=1e-8f;
    const V a=m.pt[0].point;
    for(int i=0;i<count;i++){
      const V p=in[i].point;
      float score=length2(p-a);
      if(k==2)score=absf(dot(m.n,cross(m.pt[1].point-a,p-a)));
      if(k==3)score=low(score,low(length2(p-m.pt[1].point),length2(p-m.pt[2].point)));
      if(score>value){best=i;value=score;}
    }
    if(value<=1e-8f)break;
    m.pt[m.size++]=in[best];
  }
}

static void clipFaces(const Shape &a,const Shape &b,int f,Manifold &m) {
  const V n=a.norm[f];
  const Face &face=a.h->f[f];
  float best=huge;int inc=0;
  for(int i=0;i<b.h->nf;i++){
    const float d=dot(n,b.norm[i]);
    if(d<best){best=d;inc=i;}
  }
  const Face &incident=b.h->f[inc];
  V polys[2][2*LOOP+2];
  int count=incident.count,src=0;
  for(int i=0;i<count;i++)polys[0][i]=b.v[incident.idx[i]];
  V u=a.v[face.idx[face.count-1]];
  for(int i=0;i<face.count&&count;i++){
    V v=a.v[face.idx[i]];
    count=cut(polys[src],count,polys[1-src],u,cross(n,v-u));
    src=1-src;
    u=v;
  }
  Anchor pts[2*LOOP+2];
  int num=0;
  for(int i=0;i<count;i++){
    V p=polys[src][i];
    float d=dot(u-p,n);
    if(d>=-skin)pts[num++]={p+n*(d*.5f),d};
  }
  reduce(m,pts,num);
}

static V support(const Shape &s,V n){
  int best=0;float m=-huge;
  for(int i=0;i<s.h->nv;i++){
    const float v=dot(s.v[i],n);
    if(v>m){m=v;best=i;}
  }
  return s.v[best];
}
static float extent(const Shape &s,V n){
  const M &r=bodies[s.body].r;
  return dot(s.extent,absV(r.inv(n)));
}

struct SAT {
  float sep;
  int ref,face,ea,eb;
  V axis;
};
static bool facesTest(const Shape &a,const Shape &b,SAT &hit,int side){
  for(int i=0;i<a.h->nf;i++){
    const V n=a.norm[i];
    float g;
    if(b.box)g=dot(n,b.center-a.v[a.h->f[i].idx[0]])-extent(b,n);
    else g=dot(n,support(b,-n)-a.v[a.h->f[i].idx[0]]);
    if(g>skin)return false;
    if(g>hit.sep){hit.sep=g;hit.ref=side;hit.face=i;hit.axis=side==1?n:-n;}
  }
  return true;
}

static void edgeEndpoints(const Shape &s,V direction,V n,V &a,V &b){
  float best=-huge;
  for(int i=0;i<s.h->ne;i++){
    const Edge e=s.h->edge[i];
    const V v=s.v[e.b]-s.v[e.a];
    const float k=dot(v,direction);
    if(k*k<length2(v)*.9998f)continue;
    const float proj=dot(s.v[e.a],n);
    if(proj>best){a=s.v[e.a];b=s.v[e.b];best=proj;}
  }
}

static V segmentPair(V a,V b,V c,V d){
  const V u=b-a,v=d-c,r=a-c;
  const float A=length2(u),B=dot(u,v),C=length2(v);
  const float D=dot(u,r),E=dot(v,r);
  float s=clamp((B*E-C*D)/high(A*C-B*B,1.e-12f),0,1);
  const float t=clamp((B*s+E)/high(C,1.e-12f),0,1);
  s=clamp((B*t-D)/high(A,1.e-12f),0,1);
  return (a+u*s+c+v*t)*.5f;
}

// Convex SAT, including edge-edge axes. Slight face preference avoids switching
// between an edge and a four-point manifold when flat faces are nearly parallel.
static void polyPair(const Shape &a,const Shape &b,Manifold &m){
  SAT h={-huge,0,0,0,0,{}};
  if(!facesTest(a,b,h,1)||!facesTest(b,a,h,2))return;
  const V delta=b.center-a.center;
  for(int i=0;i<a.h->nd;i++)for(int j=0;j<b.h->nd;j++){
    V n=cross(a.dir[i],b.dir[j]);
    const float mag=length2(n);
    if(mag<.00001f)continue;
    n=n/sqrtf_(mag);
    float s;
    if(a.box&&b.box){
      float d=dot(n,delta);
      s=absf(d)-extent(a,n)-extent(b,n);
      if(d<0)n=-n;
    }else{
      float amin=huge,amax=-huge,bmin=huge,bmax=-huge;
      for(int k=0;k<a.h->nv;k++){
        float p=dot(a.v[k],n);amin=low(amin,p);amax=high(amax,p);
      }
      for(int k=0;k<b.h->nv;k++){
        float p=dot(b.v[k],n);bmin=low(bmin,p);bmax=high(bmax,p);
      }
      s=high(bmin-amax,amin-bmax);
      if(amin-bmax>bmin-amax)n=-n;
    }
    if(s>skin)return;
    if(s>h.sep+(h.ref?.002f:0)){
      h.sep=s;h.ea=i;h.eb=j;h.ref=0;h.axis=n;
    }
  }
  m.n=h.axis;
  if(h.ref==1)clipFaces(a,b,h.face,m);
  else if(h.ref==2)clipFaces(b,a,h.face,m);
  else {
    V a0=a.center,a1=a.center,b0=b.center,b1=b.center;
    edgeEndpoints(a,a.dir[h.ea],m.n,a0,a1);
    edgeEndpoints(b,b.dir[h.eb],-m.n,b0,b1);
    m.size=1;m.pt[0]={segmentPair(a0,a1,b0,b1),-h.sep};
  }
  if(m.size==0){
    m.size=1;
    m.pt[0]={(support(a,m.n)+support(b,-m.n))*.5f,-h.sep};
  }
}

static void ballPair(const Shape &a,const Shape &b,Manifold &m){
  const V diff=b.center-a.center;
  const float rr=a.radius+b.radius;
  const float d=sqrtf_(length2(diff));
  if(d>rr+skin)return;
  m.n=d>1e-6f?diff/d:up;
  m.size=1;m.pt[0]={a.center+m.n*(a.radius+(d-rr)*.5f),rr-d};
}

static void ballPoly(const Shape &a,const Shape &b,Manifold &m){
  V nearest={};V n={}; float minSq=huge,maxSep=-huge;
  for(int i=0;i<b.h->nf;i++){
    V axis=b.norm[i];
    V ref=b.v[b.h->f[i].idx[0]];
    const float g=dot(a.center-ref,axis);
    if(g>a.radius+skin)return;
    if(g>maxSep){maxSep=g;n=axis;}
  }
  if(maxSep<=0){
    m.n=-n;m.size=1;m.pt[0]={a.center-n*maxSep,a.radius-maxSep};return;
  }
  for(int i=0;i<b.h->nf;i++){
    const Face &f=b.h->f[i];
    V axis=b.norm[i];
    V u=b.v[f.idx[f.count-1]];
    const float d=dot(a.center-u,axis);
    if(d<0||d*d>=minSq)continue;
    V p=a.center-axis*d;
    bool inside=true;
    for(int k=0;k<f.count;k++){
      V v=b.v[f.idx[k]];
      const V edge=v-u;
      if(dot(cross(axis,edge),p-u)<0){
        inside=false;
        const V q=u+edge*clamp(dot(a.center-u,edge)/high(length2(edge),1.e-12f),0,1);
        const float sq=length2(q-a.center);
        if(sq<minSq){minSq=sq;nearest=q;}
      }
      u=v;
    }
    if(inside){nearest=p;minSq=d*d;}
  }
  if(minSq>(a.radius+skin)*(a.radius+skin))return;
  m.n=minSq>1.e-12f?unit(nearest-a.center):-n;
  m.size=1;m.pt[0]={nearest,a.radius-sqrtf_(minSq)};
}

static void ground(const Shape &s,Manifold &m){
  const float y=hasCanal&&absf(s.center.x-canalX)<canalHalfWidth&&absf(s.center.z)<canalHalfLength?-canalDepth:0;
  if(s.lo.y>y+skin)return;
  m.n=-up;
  if(s.radius>0){
    m.size=1;m.pt[0]={s.center-up*s.radius,y-s.lo.y};
  }else{
    Anchor pts[NV];int count=0;
    for(int i=0;i<s.h->nv;i++){
      const V p=s.v[i];if(p.y<=y+skin)pts[count++]={p,y-p.y};
    }
    reduce(m,pts,count);
  }
}

// Half-space clipping also handles rays that start inside a shape.
API(ray) int ray(float x,float y,float z,float dx,float dy,float dz,int ignoreTools){
  const V origin={x,y,z},direction={dx,dy,dz};
  float t=huge;int best=-1;V n=up;
  if(dy<-.00001f&&y>=0){t=-y/dy;best=0;}
  for(int i=1;i<=top;i++){
    const Shape &s=shapes[i];
    if(!s.active||(ignoreTools&&s.tool))continue;
    float enter=0,exit=t; V normal=-direction;
    if(s.radius>0){
      const V u=s.center-origin;
      const float dist=dot(u,direction),disc=dist*dist-length2(u)+s.radius*s.radius;
      if(disc<0||dist<0)continue;
      enter=high(0,dist-sqrtf_(disc));
      normal=unit(origin+direction*enter-s.center);
    }else{
      for(int j=0;j<s.h->nf;j++){
        const V a=s.norm[j];
        const float d=dot(s.v[s.h->f[j].idx[0]]-origin,a);
        const float slope=dot(direction,a);
        if(absf(slope)<.000001f){if(d<0){exit=-1;break;}}
        else if(slope<0){if(d/slope>enter){enter=d/slope;normal=a;}}
        else exit=low(exit,d/slope);
        if(enter>exit)break;
      }
    }
    if(enter<=exit&&enter<t){t=enter;best=i;n=normal;}
  }
  io[0]=t;io[1]=n.x;io[2]=n.y;io[3]=n.z;
  return best;
}
