#pragma once
// Minimal freestanding vector math. Matrices store columns. All units SI.
using u8 = unsigned char;
using u32 = unsigned int;
using i32 = int;
constexpr float huge = 1.e15f;
inline float sqrtf_(float n){return __builtin_sqrtf(n);}
inline float absf(float n){return __builtin_fabsf(n);}
inline float low(float a,float b){return a<b?a:b;}
inline float high(float a,float b){return a>b?a:b;}
inline float clamp(float a,float lo,float hi){return low(hi,high(a,lo));}
struct V {
  float x,y,z;
  V operator+(V v)const{return {x+v.x,y+v.y,z+v.z};}
  V operator-(V v)const{return {x-v.x,y-v.y,z-v.z};}
  V operator-()const{return {-x,-y,-z};}
  V operator*(float s)const{return {x*s,y*s,z*s};}
  V operator/(float s)const{return *this*(1.f/s);}
  V& operator+=(V v){return *this=*this+v;}
  V& operator-=(V v){return *this=*this-v;}
  V& operator*=(float s){return *this=*this*s;}
  float at(int i)const{return i==0?x:i==1?y:z;}
};
inline float dot(V a,V b){return a.x*b.x+a.y*b.y+a.z*b.z;}
inline V cross(V a,V b){return {a.y*b.z-a.z*b.y,a.z*b.x-a.x*b.z,a.x*b.y-a.y*b.x};}
inline float length2(V v){return dot(v,v);}
inline V unit(V a){return a/sqrtf_(high(1.e-20f,length2(a)));}
inline V absV(V a){return {absf(a.x),absf(a.y),absf(a.z)};}
inline V maxV(V a,V b){return {high(a.x,b.x),high(a.y,b.y),high(a.z,b.z)};}
inline V minV(V a,V b){return {low(a.x,b.x),low(a.y,b.y),low(a.z,b.z)};}
inline V limited(V a,float maxSq){const float l=length2(a);return l>maxSq?a*sqrtf_(maxSq/l):a;}
constexpr V up={0,1,0};
constexpr V ex={1,0,0};
constexpr V ez={0,0,1};
struct M {
  V x,y,z;
  V operator*(V v)const{return x*v.x+y*v.y+z*v.z;}
  V inv(V v)const{return {dot(v,x),dot(v,y),dot(v,z)};}
  M operator*(M b)const{return {*this*b.x,*this*b.y,*this*b.z};}
  M operator+(M b)const{return {x+b.x,y+b.y,z+b.z};}
  M operator-(M b)const{return {x-b.x,y-b.y,z-b.z};}
  M operator*(float s)const{return {x*s,y*s,z*s};}
  M transpose()const{return {{x.x,y.x,z.x},{x.y,y.y,z.y},{x.z,y.z,z.z}};}
  V col(int i)const{return i==0?x:i==1?y:z;}
  M inverse()const{
    const V p=cross(y,z),q=cross(z,x),r=cross(x,y);
    const float d=dot(x,p);
    return d>1.e-14f ? M{p,q,r}.transpose()*(1.f/d) : M{};
  }
};
constexpr M eye={ex,up,ez};
inline M outer(V a,V b){return {a*b.x,a*b.y,a*b.z};}
struct Q {
  V v;
  float w;
  M matrix()const{
    const float x=v.x,y=v.y,z=v.z;
    return {{1-2*(y*y+z*z),2*(x*y+z*w),2*(x*z-y*w)},
            {2*(x*y-z*w),1-2*(x*x+z*z),2*(y*z+x*w)},
            {2*(x*z+y*w),2*(y*z-x*w),1-2*(x*x+y*y)}};
  }
  void advance(V omega,float dt){
    const V h=omega*(dt*.5f);
    const V vb=v+h*w+cross(h,v);
    w-=dot(h,v);
    const float s=1.f/sqrtf_(w*w+length2(vb));
    w*=s;v=vb*s;
  }
};
