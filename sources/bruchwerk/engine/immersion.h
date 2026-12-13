#pragma once
// Included inside River. A submerged solid occupies space in the column.
// h is always the actual water volume per horizontal area. The GPU gets the
// surface height h + bed, never used to integrate the volume budget.
template<int W,int U,int H>
struct Immersion {
  struct Splash {float x,y,z,speed;};
  float bed[U][W],next[U][W],ceiling[U][W];
  Cell surface[H][W];
  Splash splashes[16];

  void reset(const Cell (&cells)[H][W]){
    for(auto &row:bed)for(float &v:row)v=0;
    for(int j=0;j<H;j++)for(int i=0;i<W;i++)surface[j][i]=cells[j][i];
  }
  // Clip a vertical line against the actual convex hull, including any
  // new fracture faces. Return only the part between the bottom and water.
  static bool chord(const Shape &s,float x,float z,float &bottom,float &topY){
    if(s.radius>0){
      const float a=x-s.center.x,b=z-s.center.z,d=s.radius*s.radius-a*a-b*b;
      if(d<0)return false;
      const float r=sqrtf_(d);
      bottom=high(bottom,s.center.y-r);
      topY=low(topY,s.center.y+r);
      return topY>bottom;
    }
    for(int f=0;f<s.h->nf;f++){
      const V n=s.norm[f],q=s.v[s.h->f[f].idx[0]];
      const float d=n.x*(q.x-x)+n.z*(q.z-z)+n.y*q.y;
      if(n.y>.00001f)topY=low(topY,d/n.y);
      else if(n.y<-.00001f)bottom=high(bottom,d/n.y);
      else if(d<0)return false;
      if(topY<=bottom)return false;
    }
    return true;
  }
  // Hydrostatic reconstruction over a moving bed. Equal free surfaces at
  // rest have zero transport even at an abrupt step in solid thickness.
  static Cell trim(const Cell &c,float depth){
    const float f=depth/high(c.h,1.e-6f);
    return {depth,c.x*f,c.z*f,c.foam*f};
  }
  template<bool Xaxis>
  void join(Cell &da,Cell &db,const Cell &a,const Cell &b,int i,int j){
    const float left=bed[j][i],right=bed[j+!Xaxis][i+Xaxis];
    if(absf(left-right)<1.e-6f){edge(da,db,flux<Xaxis>(a,b));return;}
    const float ha=high(0,a.h-low(a.h,high(0,right-left)));
    const float hb=high(0,b.h-low(b.h,high(0,left-right)));
    edge(da,db,flux<Xaxis>(trim(a,ha),trim(b,hb)));
    const float la=.5f*gravity*(a.h*a.h-ha*ha);
    const float lb=.5f*gravity*(b.h*b.h-hb*hb);
    if(Xaxis){da.x-=la;db.x+=lb;}
    else{da.z-=la;db.z+=lb;}
  }
  void couple(Cell (&cells)[H][W],float dx,float gap,float dt,int frame){
    const float area=dx*dx;
    int count=0;
    const float level=report[7]+(report[1]+report[13]-report[0])/(area*U*W);
    for(auto &row:next)for(float &v:row)v=0;
    for(auto &row:ceiling)for(float &v:row)v=huge;
    for(int id=1;id<=top;id++){
      const Shape &s=shapes[id];
      if(!s.active||!s.body||s.lo.z>=-gap||s.hi.z<=-gap-U*dx||s.lo.y>20||
        s.lo.x>W*.5f*dx||s.hi.x< -W*.5f*dx)continue;
      auto &b=bodies[s.body];
      const int i0=limit(int(s.lo.x/dx+W*.5f),W),i1=limit(int(s.hi.x/dx+W*.5f),W);
      const int j0=limit(int((s.lo.z+gap)/dx+U),U),j1=limit(int((s.hi.z+gap)/dx+U),U);
      V lift={},torque={};
      float displaced=0;
      for(int j=j0;j<=j1;j++)for(int i=i0;i<=i1;i++){
        const float h=cells[j][i].h+bed[j][i];
        if(h<=s.lo.y)continue;
        float y0=0,y1=s.hi.y;
        const float x=(i+.5f-.5f*W)*dx,z=(j+.5f-U)*dx-gap;
        if(!chord(s,x,z,y0,y1)||y0>=h)continue;
        // A rising pressure head under a falling rock is not a film of
        // water on its roof. Hide the covered mesh inside the convex body.
        if(y1>level+.45f&&y1-y0>.16f){
          const float cap=low(y1-.12f,high(y0+.25f,level+.25f));
          ceiling[j][i]=low(ceiling[j][i],cap);
        }
        y1=low(y1,h);
        const float dh=y1-y0;
        next[j][i]+=dh;
        Cell &c=cells[j][i];
        const V p={x,.5f*(y0+y1),z},v=b.velocity(p);
        if(b.sleeping&&length2({c.x,0,c.z})<.6f*c.h*c.h)continue;
        const float inv=1.f/high(.15f,c.h);
        const V rel={c.x*inv-v.x,-v.y,c.z*inv-v.z};
        const V drag=limited(rel,441.f)*low(4.5f,.62f+.18f*sqrtf_(length2(rel)));
        const float mass=dh*area*1000.f;
        const V push=(up*gravity+drag)*(mass*dt);
        lift+=push;torque+=cross(p-b.p,push);displaced+=mass;
        // Transfer the opposite horizontal drag impulse to this column.
        const float transfer=low(dh,.42f*c.h)*dt;
        c.x-=drag.x*transfer;c.z-=drag.z*transfer;
        if(v.y<-2.4f&&y0>h-.63f){
          c.foam=c.h;
          if(count<16&&(i*13+j*23+frame*7)%7==0)splashes[count++]={x,h,z,-v.y};
        }
      }
      if(displaced>.01f&&!b.controlled){
        // A thin object smaller than a cell can cover its sample entirely.
        // Bound its acceleration, conservatively limiting this quadrature error.
        const float f=low(1.f,s.mass*2.15f/displaced);
        if(b.sleeping)b.wake();
        b.v+=lift*(f*b.im);
        b.w+=b.inv*(torque*f);
      }
    }
    float volume=0;
    for(int j=0;j<U;j++)for(int i=0;i<W;i++){
      const float d=clamp(next[j][i]-bed[j][i],-25*dt,25*dt);
      bed[j][i]+=d;
      auto &c=cells[j][i];
      c.foam=low(c.h,c.foam+absf(d)*.75f);
      volume+=bed[j][i]*area;
    }
    report[13]=volume;
    report[15]=float(count);
  }
  void publish(const Cell (&cells)[H][W]){
    float peak=0;
    for(int j=0;j<H;j++)for(int i=0;i<W;i++){
      auto &dst=surface[j][i];
      dst=cells[j][i];
      if(j>=U)continue;
      const float h=low(ceiling[j][i],dst.h+bed[j][i]);
      const float factor=h/high(dst.h,.02f);
      dst.h=h;dst.x*=factor;dst.z*=factor;dst.foam*=factor;
      peak=high(peak,h);
    }
    report[12]=peak;
    report[14]=high(report[14],report[5]);
  }
};
