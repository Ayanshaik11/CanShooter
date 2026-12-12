// Small 3D rigid-body engine: gravity, collisions, friction, stacking. Also the bullet.
var GRAV=14, CR=0.5, CHH=0.6, SIDES=12, TZ=14, TABLE_HW=5.5, TABLE_HD=0.55, CAMY=3, MUZZLE=40, PUNCH=8.5;
function V(x,y,z){return [x,y,z];}
function add(a,b){return [a[0]+b[0],a[1]+b[1],a[2]+b[2]];}
function sub(a,b){return [a[0]-b[0],a[1]-b[1],a[2]-b[2]];}
function mul(a,s){return [a[0]*s,a[1]*s,a[2]*s];}
function dot(a,b){return a[0]*b[0]+a[1]*b[1]+a[2]*b[2];}
function cross(a,b){return [a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];}
function len(a){return Math.sqrt(dot(a,a));}
function norm(a){var l=len(a)||1;return mul(a,1/l);}
function matQ(q){var x=q[0],y=q[1],z=q[2],w=q[3];return [
  [1-2*(y*y+z*z),2*(x*y+z*w),2*(x*z-y*w)],
  [2*(x*y-z*w),1-2*(x*x+z*z),2*(y*z+x*w)],
  [2*(x*z+y*w),2*(y*z-x*w),1-2*(x*x+y*y)]];} // columns = body axes
function rot(R,v){return [R[0][0]*v[0]+R[1][0]*v[1]+R[2][0]*v[2],R[0][1]*v[0]+R[1][1]*v[1]+R[2][1]*v[2],R[0][2]*v[0]+R[1][2]*v[1]+R[2][2]*v[2]];}
function irot(R,v){return [dot(R[0],v),dot(R[1],v),dot(R[2],v)];}

function prism(){
  var v=[],f=[],n=[],e=[[0,1,0]],i,a;
  for(var t=0;t<2;t++)for(i=0;i<SIDES;i++){a=i/SIDES*Math.PI*2;v.push([CR*Math.cos(a),t?CHH:-CHH,CR*Math.sin(a)]);}
  for(i=0;i<SIDES;i++){var j=(i+1)%SIDES;a=(i+.5)/SIDES*Math.PI*2;
    f.push([i,j,j+SIDES,i+SIDES]);n.push([Math.cos(a),0,Math.sin(a)]);
    if(i<SIDES/2)e.push(norm(sub(v[j],v[i])));}
  var lo=[],hi=[];for(i=0;i<SIDES;i++){lo.push(i);hi.push(i+SIDES);}
  f.push(lo);n.push([0,-1,0]);f.push(hi);n.push([0,1,0]);
  return {v:v,f:f,n:n,e:e};
}
function box(hx,hy,hz){
  var v=[];for(var i=0;i<8;i++)v.push([i&1?hx:-hx,i&2?hy:-hy,i&4?hz:-hz]);
  return {v:v,f:[[0,2,6,4],[1,3,7,5],[0,1,5,4],[2,3,7,6],[0,1,3,2],[4,5,7,6]],
    n:[[-1,0,0],[1,0,0],[0,-1,0],[0,1,0],[0,0,-1],[0,0,1]],e:[[1,0,0],[0,1,0],[0,0,1]]};
}
var PRISM=prism();
function Body(shape,pos,mass){
  var b={s:shape,p:pos.slice(),q:[0,0,0,1],v:[0,0,0],w:[0,0,0],im:mass?1/mass:0,
    ii:mass?[12/(mass*(3*CR*CR+4*CHH*CHH)),2/(mass*CR*CR),12/(mass*(3*CR*CR+4*CHH*CHH))]:[0,0,0],
    rad:0,gone:false,holes:[]};
  shape.v.forEach(function(p){b.rad=Math.max(b.rad,len(p));});
  refresh(b);return b;
}
function refresh(b){
  b.R=matQ(b.q);
  b.wv=b.s.v.map(function(p){return add(b.p,rot(b.R,p));});
  b.wn=b.s.n.map(function(p){return rot(b.R,p);});
  b.we=b.s.e.map(function(p){return rot(b.R,p);});
}
function invI(b,v){if(!b.im)return [0,0,0];var l=irot(b.R,v);return rot(b.R,[l[0]*b.ii[0],l[1]*b.ii[1],l[2]*b.ii[2]]);}

// ---- collision (separating axis + face clipping) ----
function faceSep(A,B){
  var best=-1e9,bi=0;
  for(var i=0;i<A.wn.length;i++){
    var n=A.wn[i],o=dot(n,A.wv[A.s.f[i][0]]),m=1e9;
    for(var k=0;k<B.wv.length;k++){var d=dot(n,B.wv[k]);if(d<m)m=d;}
    if(m-o>best){best=m-o;bi=i;if(best>0.01)break;}
  }
  return {d:best,i:bi};
}
function edgeSep(A,B){
  var best=-1e9,axis=null,ai,bi,dAB=sub(B.p,A.p);
  for(var i=0;i<A.we.length;i++)for(var j=0;j<B.we.length;j++){
    var n=cross(A.we[i],B.we[j]),l=len(n);if(l<0.05)continue;
    n=mul(n,1/l);if(dot(n,dAB)<0)n=mul(n,-1);
    var ma=-1e9,mb=1e9,k,d;
    for(k=0;k<A.wv.length;k++){d=dot(n,A.wv[k]);if(d>ma)ma=d;}
    for(k=0;k<B.wv.length;k++){d=dot(n,B.wv[k]);if(d<mb)mb=d;}
    if(mb-ma>best){best=mb-ma;axis=n;ai=i;bi=j;if(best>0.01)return {d:best};}
  }
  return {d:best,n:axis,i:ai,j:bi};
}
function support(B,dir,n){ // point on the edge of B (parallel to dir) furthest along n
  var best=-1e9,s;
  for(var i=0;i<B.wv.length;i++){var d=dot(n,B.wv[i]);if(d>best){best=d;s=B.wv[i];}}
  return s;
}
function clip(poly,n,o){
  var out=[];
  for(var i=0;i<poly.length;i++){
    var a=poly[i],b=poly[(i+1)%poly.length],da=dot(n,a)-o,db=dot(n,b)-o;
    if(da<=0)out.push(a);
    if(da*db<0)out.push(add(a,mul(sub(b,a),da/(da-db))));
  }
  return out;
}
function reduce(pts,n){
  if(pts.length<=4)return pts;
  var t1=norm(cross(n,Math.abs(n[0])<0.7?[1,0,0]:[0,1,0])),t2=cross(n,t1),out=[];
  [t1,mul(t1,-1),t2,mul(t2,-1)].forEach(function(t){
    var best=-1e9,p;pts.forEach(function(c){var d=dot(c.p,t);if(d>best){best=d;p=c;}});
    if(out.indexOf(p)<0)out.push(p);});
  return out;
}
function collide(A,B){
  var fa=faceSep(A,B);if(fa.d>0.01)return null;
  var fb=faceSep(B,A);if(fb.d>0.01)return null;
  var ed=edgeSep(A,B);if(ed.d>0.01)return null;
  if(ed.n&&ed.d>Math.max(fa.d,fb.d)+0.02){
    var n=ed.n,ea=A.we[ed.i],eb=B.we[ed.j],pa=support(A,ea,n),pb=support(B,eb,mul(n,-1));
    var r=sub(pa,pb),b=dot(ea,eb),c=dot(ea,r),f=dot(eb,r),den=1-b*b;
    var s=den>1e-6?(b*f-c)/den:0,t=b*s+f;
    return {n:n,pts:[{p:mul(add(add(pa,mul(ea,s)),add(pb,mul(eb,t))),.5),d:ed.d}]};
  }
  var flip=fb.d>fa.d+0.001,R=flip?B:A,I=flip?A:B,ri=flip?fb.i:fa.i,rn=R.wn[ri];
  var ii=0,m=1e9;for(var k=0;k<I.wn.length;k++){var d=dot(I.wn[k],rn);if(d<m){m=d;ii=k;}}
  var poly=I.s.f[ii].map(function(x){return I.wv[x];}),face=R.s.f[ri].map(function(x){return R.wv[x];});
  var mid=[0,0,0];face.forEach(function(p){mid=add(mid,mul(p,1/face.length));});
  for(var e=0;e<face.length&&poly.length;e++){
    var p0=face[e],side=norm(cross(sub(face[(e+1)%face.length],p0),rn));
    if(dot(side,sub(mid,p0))>0)side=mul(side,-1);
    poly=clip(poly,side,dot(side,p0));
  }
  var o=dot(rn,face[0]),pts=[];
  poly.forEach(function(p){var d=dot(rn,p)-o;if(d<=0.01)pts.push({p:sub(p,mul(rn,d*.5)),d:d});});
  if(!pts.length)return null;
  return {n:flip?mul(rn,-1):rn,pts:reduce(pts,rn)};
}

// ---- world ----
function World(cans){
  var table=Body(box(TABLE_HW,0.3,TABLE_HD),[0,-0.3,TZ],0);
  return {table:table,cans:cans,awake:false,cache:{},quiet:0,time:0};
}
function impulse(A,B,rA,rB,P){
  if(A.im){A.v=sub(A.v,mul(P,A.im));A.w=sub(A.w,invI(A,cross(rA,P)));}
  if(B.im){B.v=add(B.v,mul(P,B.im));B.w=add(B.w,invI(B,cross(rB,P)));}
}
function relVel(A,B,c){return sub(add(B.v,cross(B.w,c.rB)),add(A.v,cross(A.w,c.rA)));}
function effMass(A,B,c,d){
  return 1/(A.im+B.im+dot(cross(invI(A,cross(c.rA,d)),c.rA),d)+dot(cross(invI(B,cross(c.rB,d)),c.rB),d));
}
function step(W,dt){
  if(!W.awake)return;
  var live=W.cans.filter(function(c){return !c.gone;}),all=[W.table].concat(live),list=[],cache={};
  live.forEach(function(b){b.v[1]-=GRAV*dt;b.w=mul(b.w,0.998);});
  for(var i=0;i<all.length;i++)for(var j=i+1;j<all.length;j++){
    var A=all[i],B=all[j];
    if(i===0){if(B.p[1]>B.rad+0.05||B.p[1]<-1.5||Math.abs(B.p[2]-TZ)>TABLE_HD+B.rad)continue;}
    else if(len(sub(A.p,B.p))>A.rad+B.rad)continue;
    var m=collide(A,B);if(!m)continue;
    var key=(i?A.id:-1)+':'+B.id,old=W.cache[key]||[],n=m.n;
    var t1=norm(cross(n,Math.abs(n[0])<0.7?[1,0,0]:[0,1,0])),t2=cross(n,t1);
    var cs=m.pts.map(function(pt){
      var c={A:A,B:B,n:n,t1:t1,t2:t2,p:pt.p,rA:sub(pt.p,A.p),rB:sub(pt.p,B.p),jn:0,j1:0,j2:0};
      c.mn=effMass(A,B,c,n);c.m1=effMass(A,B,c,t1);c.m2=effMass(A,B,c,t2);
      c.bias=pt.d>0?-pt.d/dt:Math.min(2,0.2/dt*Math.max(0,-pt.d-0.005));
      for(var k=0;k<old.length;k++)if(len(sub(old[k].p,c.p))<0.08){
        c.jn=old[k].jn;impulse(A,B,c.rA,c.rB,mul(n,c.jn));break;}
      list.push(c);return c;});
    cache[key]=cs;
  }
  for(var it=0;it<8;it++)for(var q=0;q<list.length;q++){
    var c=list[q],max=0.55*c.jn;
    [['t1','m1','j1'],['t2','m2','j2']].forEach(function(k){
      var j=-dot(relVel(c.A,c.B,c),c[k[0]])*c[k[1]],was=c[k[2]];
      c[k[2]]=Math.max(-max,Math.min(max,was+j));
      impulse(c.A,c.B,c.rA,c.rB,mul(c[k[0]],c[k[2]]-was));});
    var jn=(c.bias-dot(relVel(c.A,c.B,c),c.n))*c.mn,prev=c.jn;
    c.jn=Math.max(0,prev+jn);impulse(c.A,c.B,c.rA,c.rB,mul(c.n,c.jn-prev));
  }
  W.cache=cache;
  var moving=false;
  live.forEach(function(b){
    b.p=add(b.p,mul(b.v,dt));
    var w=b.w,q=b.q,h=dt/2;
    var nq=[q[0]+h*(w[0]*q[3]+w[1]*q[2]-w[2]*q[1]),q[1]+h*(w[1]*q[3]+w[2]*q[0]-w[0]*q[2]),
            q[2]+h*(w[2]*q[3]+w[0]*q[1]-w[1]*q[0]),q[3]-h*(w[0]*q[0]+w[1]*q[1]+w[2]*q[2])];
    var l=Math.hypot(nq[0],nq[1],nq[2],nq[3]);b.q=[nq[0]/l,nq[1]/l,nq[2]/l,nq[3]/l];
    refresh(b);
    if(b.p[1]<-7)b.gone=true;
    if(len(b.v)>0.08||len(b.w)>0.15)moving=true;
  });
  W.time+=dt;W.quiet=moving?0:W.quiet+dt;
  if(W.quiet>0.5||W.time>7){W.awake=false;live.forEach(function(b){b.v=[0,0,0];b.w=[0,0,0];});}
}
function isDown(c){return c.p[1]<-0.8;}

// ---- bullet ----
function newBullet(yaw,pitch){
  return {p:[0,CAMY,0],v:[MUZZLE*Math.sin(yaw)*Math.cos(pitch),MUZZLE*Math.sin(pitch),MUZZLE*Math.cos(yaw)*Math.cos(pitch)]};
}
function rayCan(c,o,d){ // segment o..o+d against a true cylinder; returns {t,n}
  var lo=irot(c.R,sub(o,c.p)),ld=irot(c.R,d),best=null;
  var a=ld[0]*ld[0]+ld[2]*ld[2],b=lo[0]*ld[0]+lo[2]*ld[2],k=lo[0]*lo[0]+lo[2]*lo[2]-CR*CR,h=b*b-a*k;
  if(a>1e-9&&h>=0){var t=(-b-Math.sqrt(h))/a,y=lo[1]+ld[1]*t;
    if(t>=0&&t<=1&&Math.abs(y)<=CHH)best={t:t,n:[(lo[0]+ld[0]*t)/CR,0,(lo[2]+ld[2]*t)/CR]};}
  [-CHH,CHH].forEach(function(cy){
    if(Math.abs(ld[1])<1e-9)return;var t=(cy-lo[1])/ld[1],x=lo[0]+ld[0]*t,z=lo[2]+ld[2]*t;
    if(t>=0&&t<=1&&x*x+z*z<=CR*CR&&(!best||t<best.t))best={t:t,n:[0,cy>0?1:-1,0]};});
  return best;
}
// advance the bullet; returns {can,point,normal} on a hit, or null
function flyBullet(W,b,dt){
  b.v[1]-=GRAV*dt;var d=mul(b.v,dt),hit=null,can=null;
  W.cans.forEach(function(c){if(c.gone)return;var h=rayCan(c,b.p,d);if(h&&(!hit||h.t<hit.t)){hit=h;can=c;}});
  if(!hit){b.p=add(b.p,d);return null;}
  b.p=add(b.p,mul(d,hit.t));
  return {can:can,point:b.p.slice(),normal:rot(can.R,hit.n)};
}
function strike(W,h,vel,power){
  var c=h.can,r=sub(h.point,c.p),P=mul(norm(vel),PUNCH*(power||1));
  c.v=add(c.v,mul(P,c.im));c.w=add(c.w,invI(c,cross(r,P)));
  c.holes.push({p:irot(c.R,r),n:irot(c.R,h.normal)});
  W.awake=true;W.quiet=0;W.time=0;
}
