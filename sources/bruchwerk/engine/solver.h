#pragma once
static float response(const Body &b,V p,V n){
  if(!b.active)return 0;
  const V r=cross(p-b.p,n);
  return b.im+dot(r,b.inv*r);
}
static void submit(Manifold &m,int i,int j){
  if(!m.size)return;
  m.a=i;m.b=j;
  auto &a=bodies[shapes[i].body],&b=bodies[shapes[j].body];
  float speed=0;V p={};
  for(int k=0;k<m.size;k++){
    const V q=m.pt[k].point;
    const float v=dot(a.velocity(q)-b.velocity(q),m.n);
    if(v>speed){p=q;speed=v;}
  }
  if(speed>.47f){
    a.wake();b.wake();
    if(speed>1.3f){
      const float im=response(a,p,m.n)+response(b,p,m.n);
      events[nEvents++]={(float)i,(float)j,p,m.n,speed,1.f/high(1.e-6f,im)};
    }
  }
  nMan++;
}
static int cell(float f){return int(__builtin_floorf(f*.4f));}
// Limit total hash work, not the physical length of a thin wall.
static bool oversized(int x,int y,int z){
  return x>64||y>64||z>64||(x+1)*(y+1)*(z+1)>17*17*17;
}
static u32 bucket(int x,int y,int z){
  return ((u32(x)*73856093u)^(u32(y)*19349663u)^(u32(z)*83492791u))&(NBUCKET-1);
}
static bool awake(const Shape &s){
  return s.body&&!bodies[s.body].sleeping;
}
static void pairTest(Shape &a,Shape &b) {
  if(a.body==b.body||(a.id>b.id&&b.moving))return;
  if(a.lo.y>b.hi.y+skin||b.lo.y>a.hi.y+skin||
     a.lo.x>b.hi.x+skin||b.lo.x>a.hi.x+skin||
     a.lo.z>b.hi.z+skin||b.lo.z>a.hi.z+skin)return;
  if(nMan>=NMAN){overflow|=2;return;}
  Manifold &m=manifolds[nMan];m.size=0;
  if(a.radius>0){
    if(b.radius>0)ballPair(a,b,m);
    else ballPoly(a,b,m);
  }else if(b.radius>0){ballPoly(b,a,m);m.n=-m.n;}
  else polyPair(a,b,m);
  submit(m,a.id,b.id);
}

API(sync) void sync(){
  for(int i=1;i<=top;i++){
    auto &s=shapes[i];if(s.active&&s.pending)transform(s);
  }
}

// Query before resolving. At this point the bond solver can release a wall
// and replace it with free convex pieces. Its impulse is then solved once
// against the new, finite inertia instead of bouncing off an infinite mass.
API(detect) int detect() {
  int n=0;
  nMan=nEvents=0;
  for(auto &b:buckets)b=0;
  for(int i=1;i<=top;i++){
    Shape &s=shapes[i];tested[i]=0;
    if(!s.active)continue;
    s.moving=awake(s);
    if(!s.body&&i<=fixedTop)continue;
    if(s.pending)transform(s);
    int &count=s.body?n:nFixed;
    int *heads=s.body?buckets:fixedBuckets;
    Entry *items=s.body?entries:fixedEntries;
    const int x0=cell(s.lo.x-skin),y0=cell(s.lo.y-skin),z0=cell(s.lo.z-skin);
    const int x1=cell(s.hi.x+skin),y1=cell(s.hi.y+skin),z1=cell(s.hi.z+skin);
    if(oversized(x1-x0,y1-y0,z1-z0)){overflow|=4;continue;}
    for(int x=x0;x<=x1;x++)for(int y=y0;y<=y1;y++)for(int z=z0;z<=z1;z++){
      const int key=bucket(x,y,z);
      if(count+1>=NENTRY){overflow|=8;break;}
      items[++count]={i,heads[key]};
      heads[key]=count;
    }
  }
  fixedTop=top;
  for(int i=1;i<=top;i++){
    auto &a=shapes[i];if(!a.active||!a.moving)continue;
    if(a.lo.y<=skin&&nMan<NMAN){
      auto &m=manifolds[nMan];m.size=0;
      ground(a,m);submit(m,i,0);
    }
    const int x0=cell(a.lo.x),y0=cell(a.lo.y),z0=cell(a.lo.z);
    const int x1=cell(a.hi.x),y1=cell(a.hi.y),z1=cell(a.hi.z);
    if(oversized(x1-x0,y1-y0,z1-z0))continue;
    for(int x=x0;x<=x1;x++)for(int y=y0;y<=y1;y++)for(int z=z0;z<=z1;z++){
      const int key=bucket(x,y,z);
      for(int k=fixedBuckets[key];k;k=fixedEntries[k].next){
        const int j=fixedEntries[k].id;
        Shape &b=shapes[j];
        if(!b.active||b.body||tested[j]==i)continue;
        tested[j]=i;
        pairTest(a,b);
      }
      for(int k=buckets[key];k;k=entries[k].next){
        const int j=entries[k].id;
        if(tested[j]==i)continue;
        tested[j]=i;
        pairTest(a,shapes[j]);
      }
    }
  }
  return nEvents;
}
static Cached &cached(int a,int b){
  return cache[((u32(a)*0x9e3779b9u)^(u32(b)*0x85ebca6bu))&(NCACHE-1)];
}
static void apply(Constraint &s,const Contact &p,V j){
  auto &a=*s.a,&b=*s.b;
  a.v-=j*s.ma;a.w-=s.ia*cross(p.ra,j);
  b.v+=j*s.mb;b.w+=s.ib*cross(p.rb,j);
}
static float mass(const Constraint &s,const Contact &p,V axis){
  const V ra=cross(p.ra,axis),rb=cross(p.rb,axis);
  const float k=s.ma+s.mb+dot(ra,s.ia*ra)+dot(rb,s.ib*rb);
  return 1.f/high(1.e-10f,k);
}

static void prepare(Constraint &s,const Manifold &m,float dt){
  const Shape &sa=shapes[m.a],&sb=shapes[m.b];
  Body &a=bodies[sa.body],&b=bodies[sb.body];
  if((a.sleeping||a.controlled)&&(b.sleeping||b.controlled)){s.count=0;return;}
  a.touching=b.touching=true;
  s.a=&a;s.b=&b;
  s.ma=a.sleeping?0:a.im;s.mb=b.sleeping?0:b.im;
  s.ia=a.sleeping?M{}:a.inv;s.ib=b.sleeping?M{}:b.inv;
  s.n=m.n;
  s.u=unit(cross(s.n,absf(s.n.y)<.8f?up:ex));
  s.v=cross(s.n,s.u);
  s.count=m.size;
  s.friction=sqrtf_(sa.fric*sb.fric);
  const float bounce=high(sa.bounce,sb.bounce);
  const Cached &c=cached(m.a,m.b);
  const bool warm=c.tick==iteration-1&&c.a==m.a&&c.b==m.b&&dot(c.n,m.n)>.95f;
  int taken=0;
  for(int i=0;i<m.size;i++){
    Contact &p=s.p[i];
    const Anchor &pt=m.pt[i];
    p.ra=pt.point-a.p;p.rb=pt.point-b.p;
    p.normalMass=mass(s,p,s.n);
    p.mu0=mass(s,p,s.u);p.mu1=mass(s,p,s.v);
    p.jna=s.ia*cross(p.ra,s.n);p.jnb=s.ib*cross(p.rb,s.n);
    const float vel=dot(b.velocity(pt.point)-a.velocity(pt.point),s.n);
    p.target=vel<-1.8f?-bounce*vel:low(0,pt.depth/dt);
    p.bias=clamp(.32f*(pt.depth-.0012f)/dt,0,3.8f);
    p.jn=0;p.jb=0;p.ju=0;p.jv=0;
    if(!warm||vel<-1.3f||vel>.6f)continue;
    int match=-1;float minSq=.045f*.045f;
    for(int j=0;j<c.count;j++)if(!(taken&(1<<j))){
      float sq=length2(c.pts[j].p-pt.point);
      if(sq<minSq){match=j;minSq=sq;}
    }
    if(match>=0){
      taken|=1<<match;
      const V j=c.pts[match].j*.94f;
      p.jn=clamp(dot(j,s.n),0,p.normalMass*.85f);
      p.ju=dot(j,s.u);p.jv=dot(j,s.v);
      apply(s,p,s.n*p.jn+s.u*p.ju+s.v*p.jv);
    }
  }
}

// Projected Gauss-Seidel with a circular Coulomb friction cone. Nonphysical
// penetration correction has its own velocities so it cannot launch debris.
static void solve(Constraint &s,bool correct){
  if(!s.count)return;
  Body &a=*s.a,&b=*s.b;
  for(int i=0;i<s.count;i++){
    Contact &p=s.p[i];
    const float vn=dot(s.n,b.v+cross(b.w,p.rb)-a.v-cross(a.w,p.ra));
    const float normal=high(0,p.jn+(p.target-vn)*p.normalMass);
    const float dn=normal-p.jn;
    p.jn=normal;
    const V impulse=s.n*dn;
    a.v-=impulse*s.ma;b.v+=impulse*s.mb;
    a.w-=p.jna*dn;b.w+=p.jnb*dn;
    const V diff=b.v+cross(b.w,p.rb)-a.v-cross(a.w,p.ra);
    float ju=p.ju-dot(diff,s.u)*p.mu0,jv=p.jv-dot(diff,s.v)*p.mu1;
    const float limit=s.friction*normal;
    const float sq=ju*ju+jv*jv;
    if(sq>limit*limit){
      const float scale=limit/sqrtf_(sq);
      ju*=scale;jv*=scale;
    }
    apply(s,p,s.u*(ju-p.ju)+s.v*(jv-p.jv));
    p.ju=ju;p.jv=jv;
    if(correct&&p.bias>0){
      const float v=dot(s.n,b.biasV+cross(b.biasW,p.rb)-a.biasV-cross(a.biasW,p.ra));
      const float j=high(0,p.jb+(p.bias-v)*p.normalMass);
      const float d=j-p.jb;
      a.biasV-=s.n*(s.ma*d);a.biasW-=p.jna*d;
      b.biasV+=s.n*(s.mb*d);b.biasW+=p.jnb*d;
      p.jb=j;
    }
  }
}

// Vertical support loads for the structural solver. Reuse the impact
// buffer after contact resolution, excluding the bias impulses that only
// separate overlapping geometry. Keep a single resultant per manifold.
API(reactions) int reactions(float invDt,float minimum){
  int count=0;
  for(int i=0;i<nMan;i++){
    const Constraint &s=constraints[i];
    if(!s.count||absf(s.n.y)<.57f)continue;
    const Manifold &m=manifolds[i];
    float sum=0;V point={};
    for(int j=0;j<s.count;j++){
      const float mag=s.p[j].jn;
      sum+=mag;point+=m.pt[j].point*mag;
    }
    const float load=sum*absf(s.n.y)*invDt;
    if(load>=minimum&&sum>0)events[count++]={(float)m.a,(float)m.b,point/sum,s.n,load,0};
  }
  return count;
}
API(step) void step(float dt,int passes,float gravity) {
  for(int i=1;i<=bodyTop;i++){
    Body &b=bodies[i];if(!b.active||b.sleeping)continue;
    b.biasW=b.biasV={};b.touching=false;
    if(!b.controlled)b.v.y-=gravity*dt;
  }
  for(int k=0;k<nMan;k++)prepare(constraints[k],manifolds[k],dt);
  for(int pass=0;pass<passes;pass++){
    if(pass&1)for(int k=nMan-1;k>=0;k--)solve(constraints[k],pass<6);
    else for(int k=0;k<nMan;k++)solve(constraints[k],pass<6);
  }
  for(int i=0;i<nMan;i++){
    const Constraint &s=constraints[i];const Manifold &m=manifolds[i];
    Cached &c=cached(m.a,m.b);
    c.tick=iteration;c.a=m.a;c.b=m.b;c.n=s.n;c.count=s.count;
    for(int j=0;j<s.count;j++){
      const auto &p=s.p[j];
      c.pts[j]={m.pt[j].point,s.n*p.jn+s.u*p.ju+s.v*p.jv};
    }
  }
  sleepCount=0;
  for(int i=1;i<=bodyTop;i++){
    Body &b=bodies[i];if(!b.active)continue;
    if(b.sleeping){sleepCount++;continue;}
    b.v=limited(b.v,8100.f);b.w=limited(b.w,3600.f);
    if(!b.driven){
      b.p+=(b.v+b.biasV)*dt;
      b.q.advance(b.w+b.biasW,dt);
      b.setRotation();
    }
    if(b.controlled){
      if(length2(b.v)+length2(b.w)<1.e-7f){b.sleeping=1;sleepCount++;}
      continue;
    }
    b.v*=1.f-.025f*dt;
    b.w*=1.f-(b.touching?.82f:.13f)*dt;
    if(b.touching&&length2(b.v)<.018f&&length2(b.w)<.042f){
      b.quiet+=dt;
      if(b.quiet>.5f){b.sleeping=1;b.v=b.w={};sleepCount++;}
    }else b.quiet=0;
  }
  for(int i=1;i<=top;i++)if(shapes[i].active&&shapes[i].body){
    const Body &b=bodies[shapes[i].body];
    if(!b.sleeping||shapes[i].moving)transform(shapes[i]);
  }
  iteration++;
}
