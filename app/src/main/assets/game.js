var F=880,HOR=150,W=960,H=480;
var $=function(id){return document.getElementById(id);};
var glc=$('gl'),top2=$('top').getContext('2d');
var gl=glc.getContext('webgl',{antialias:true,alpha:true});
var SC=Math.min(2,window.devicePixelRatio||1);glc.width=W*SC;glc.height=H*SC;   // sharp on phones

function fit(){var s=Math.min(innerWidth/W,innerHeight/H);$('stage').style.transform='translate(-50%,-50%) scale('+s+')';}
addEventListener('resize',fit);fit();

// ---------- shaders ----------
function shader(type,src){var s=gl.createShader(type);gl.shaderSource(s,src);gl.compileShader(s);
  if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))console.error(gl.getShaderInfoLog(s));return s;}
var prog=gl.createProgram();
gl.attachShader(prog,shader(gl.VERTEX_SHADER,
 'attribute vec3 p,n;attribute vec2 t;uniform mat4 M;varying vec3 wp,nn;varying vec2 uv;'+
 'void main(){vec4 w=M*vec4(p,1.);wp=w.xyz;nn=(M*vec4(n,0.)).xyz;uv=t;'+
 'gl_Position=vec4(w.x*'+(2*F/W).toFixed(5)+',(w.y-3.0)*'+(2*F/H).toFixed(5)+'+w.z*'+(1-2*HOR/H).toFixed(5)+',w.z*1.0202-2.0202,w.z);}'));
gl.attachShader(prog,shader(gl.FRAGMENT_SHADER,
 'precision mediump float;varying vec3 wp,nn;varying vec2 uv;uniform vec4 col;uniform float metal,glow,useTex;uniform sampler2D tex;'+
 'void main(){vec4 c=col;if(useTex>.5)c*=texture2D(tex,uv);vec3 N=normalize(nn),V=normalize(vec3(0.,3.,0.)-wp);'+
 'if(dot(N,V)<0.)N=-N;vec3 L=normalize(vec3(-.45,.75,-.55));'+
 'float d=max(dot(N,L),0.),s=pow(max(dot(N,normalize(L+V)),0.),40.);vec3 r=reflect(-V,N);'+
 'float env=smoothstep(.2,.9,sin(r.x*5.+r.y*3.))*metal*.35;'+
 'float rim=pow(1.-max(dot(N,V),0.),3.);'+
 'vec3 o=c.rgb*(.32+.75*d)+vec3(s*(.25+metal*.7))+vec3(env)+vec3(.25,.6,1.)*rim*.35;'+
 'gl_FragColor=vec4(mix(o,c.rgb,glow),c.a);}'));
gl.linkProgram(prog);gl.useProgram(prog);
var A={p:gl.getAttribLocation(prog,'p'),n:gl.getAttribLocation(prog,'n'),t:gl.getAttribLocation(prog,'t')},U={};
['M','col','metal','glow','useTex'].forEach(function(k){U[k]=gl.getUniformLocation(prog,k);});
gl.enable(gl.DEPTH_TEST);gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);

// ---------- meshes ----------
function mesh(data){var b=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(data),gl.STATIC_DRAW);return{b:b,n:data.length/8};}
// spin a [radius,height] profile around the Y axis
function lathe(prof,seg,uRep,y0,y1){
  var d=[];
  for(var k=0;k<prof.length-1;k++){
    var a=prof[k],b=prof[k+1],dr=b[0]-a[0],dy=b[1]-a[1],l=Math.hypot(dr,dy),nr=dy/l,ny=-dr/l;
    for(var i=0;i<seg;i++){
      var q=[[a,i],[b,i],[b,i+1],[a,i],[b,i+1],[a,i+1]];
      q.forEach(function(v){var an=v[1]/seg*Math.PI*2,c=Math.cos(an),s=Math.sin(an),r=v[0][0],y=v[0][1];
        d.push(r*c,y,r*s,nr*c,ny,nr*s,v[1]/seg*(uRep||1),y1===undefined?0:(y1-y)/(y1-y0));});
    }
  }
  return mesh(d);
}
function cube(){
  var d=[],F6=[[0,0,1],[0,0,-1],[1,0,0],[-1,0,0],[0,1,0],[0,-1,0]];
  F6.forEach(function(n){
    var u=n[0]?[0,0,1]:[1,0,0],v=n[1]?[0,0,1]:[0,1,0];
    [[-1,-1],[1,-1],[1,1],[-1,-1],[1,1],[-1,1]].forEach(function(c){
      for(var i=0;i<3;i++)d.push((n[i]+u[i]*c[0]+v[i]*c[1])*.5);
      d.push(n[0],n[1],n[2],(c[0]+1)/2,(c[1]+1)/2);});
  });
  return mesh(d);
}
var CUBE=cube();
var LABEL=lathe([[.497,-.51],[.497,.51]],40,2,-.51,.51);
var METAL=lathe([[0,-.55],[.42,-.55],[.45,-.6],[.5,-.55],[.5,-.51],[.488,-.5],[.488,.5],[.5,.51],[.5,.57],[.47,.6],[.44,.57],[.42,.56],[.2,.575],[0,.56]],40);
var CYL=lathe([[0,-.5],[.5,-.5],[.5,.5],[0,.5]],24);
var DISC=lathe([[0,0],[.5,0]],14),RING=lathe([[.5,0],[.78,.05],[1,-.02]],11);

function texture(w,h,paint){
  var c=document.createElement('canvas');c.width=w;c.height=h;paint(c.getContext('2d'),w,h);
  var t=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,t);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,c);
  gl.generateMipmap(gl.TEXTURE_2D);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.REPEAT);return t;
}
var JUICE=[['#ff7043','#bf360c','ORANGE','#ff9800'],['#66bb6a','#1b5e20','APPLE','#8bc34a'],['#42a5f5','#0d47a1','BERRY','#5e35b1'],['#ffca28','#e65100','MANGO','#ffb300'],['#ab47bc','#4a148c','GRAPE','#7b1fa2']];
var TEX=JUICE.map(function(j){return texture(512,256,function(x,w,h){
  var g=x.createLinearGradient(0,0,0,h);g.addColorStop(0,j[0]);g.addColorStop(1,j[1]);x.fillStyle=g;x.fillRect(0,0,w,h);
  x.fillStyle='#fff8e1';x.beginPath();x.moveTo(0,70);x.bezierCurveTo(150,30,330,110,512,70);x.lineTo(512,190);x.bezierCurveTo(330,230,150,150,0,190);x.fill();
  x.fillStyle=j[3];x.beginPath();x.arc(256,116,38,0,7);x.fill();x.fillStyle='rgba(255,255,255,.6)';x.beginPath();x.arc(243,104,11,0,7);x.fill();
  x.fillStyle='#2e7d32';x.beginPath();x.ellipse(276,76,24,10,-.5,0,7);x.fill();
  x.textAlign='center';x.fillStyle=j[1];x.font='900 46px sans-serif';x.fillText('JUICE',256,196);
  x.fillStyle='#fff';x.font='bold 30px sans-serif';x.fillText(j[2],256,40);x.fillText('100% • 330ml',256,240);
  x.fillText('★',40,140);x.fillStyle=j[1];x.fillText('★',470,140);
});});
var WOOD=texture(512,128,function(x,w,h){
  x.fillStyle='#a9682f';x.fillRect(0,0,w,h);
  for(var i=0;i<70;i++){x.strokeStyle=i%3?'rgba(70,35,10,.35)':'rgba(255,200,140,.25)';x.lineWidth=1+i%4;
    var y=(i*47)%h;x.beginPath();x.moveTo(0,y);x.bezierCurveTo(170,y+9*Math.sin(i),340,y-9*Math.sin(i*2),512,y);x.stroke();}
});

// painted once: the shooting gallery behind the table
(function(){
  var x=$('bg').getContext('2d'),g=x.createLinearGradient(0,0,0,H);
  g.addColorStop(0,'#0b1030');g.addColorStop(.65,'#35175c');g.addColorStop(1,'#0b0716');x.fillStyle=g;x.fillRect(0,0,W,H);
  for(var i=0;i<24;i++){var s=x.createLinearGradient(i*40,0,i*40+40,0);s.addColorStop(0,'rgba(0,0,0,.28)');s.addColorStop(.5,'rgba(255,255,255,.05)');s.addColorStop(1,'rgba(0,0,0,.28)');x.fillStyle=s;x.fillRect(i*40,0,40,400);}
  var r=x.createRadialGradient(480,250,30,480,250,430);r.addColorStop(0,'rgba(120,190,255,.35)');r.addColorStop(1,'rgba(0,0,0,0)');x.fillStyle=r;x.fillRect(0,0,W,H);
  for(var k=0;k<22;k++){x.fillStyle='hsl('+k*47%360+',90%,65%)';x.shadowColor=x.fillStyle;x.shadowBlur=14;x.beginPath();x.arc(k*45+8,66+Math.sin(k*.8)*8,4,0,7);x.fill();}
  x.shadowColor='#29d9ff';x.strokeStyle='#29d9ff';x.lineWidth=2;x.beginPath();x.moveTo(0,405);x.lineTo(W,405);x.stroke();
})();

// ---------- drawing helpers ----------
function mat(R,p,s){return [R[0][0]*s[0],R[0][1]*s[0],R[0][2]*s[0],0, R[1][0]*s[1],R[1][1]*s[1],R[1][2]*s[1],0, R[2][0]*s[2],R[2][1]*s[2],R[2][2]*s[2],0, p[0],p[1],p[2],1];}
var I=[[1,0,0],[0,1,0],[0,0,1]],ALONG_Z=[[1,0,0],[0,0,1],[0,-1,0]];
function draw(m,M,col,metal,glow,tex){
  gl.bindBuffer(gl.ARRAY_BUFFER,m.b);
  gl.vertexAttribPointer(A.p,3,gl.FLOAT,false,32,0);gl.vertexAttribPointer(A.n,3,gl.FLOAT,false,32,12);gl.vertexAttribPointer(A.t,2,gl.FLOAT,false,32,24);
  gl.enableVertexAttribArray(A.p);gl.enableVertexAttribArray(A.n);gl.enableVertexAttribArray(A.t);
  gl.uniformMatrix4fv(U.M,false,M);gl.uniform4f(U.col,col[0],col[1],col[2],col.length>3?col[3]:1);
  gl.uniform1f(U.metal,metal||0);gl.uniform1f(U.glow,glow||0);gl.uniform1f(U.useTex,tex?1:0);
  if(tex)gl.bindTexture(gl.TEXTURE_2D,tex);
  gl.drawArrays(gl.TRIANGLES,0,m.n);
}
function basis(n){var t=norm(cross(n,Math.abs(n[1])<0.9?[0,1,0]:[1,0,0]));return [t,n,cross(t,n)];}

// ---------- the gun ----------
var DARK=[.09,.1,.14],STEEL=[.55,.6,.68],WHITE=[.85,.88,.93],NEON=[.15,.9,1],ORANGE=[1,.45,.1];
function drawGun(dir,kick,time){
  var f=norm(dir),r=norm(cross([0,1,0],f)),u=cross(f,r),R=[r,u,f],o=add([1.45,1.12,6],mul(f,-kick*.35));
  function part(m,x,y,z,sx,sy,sz,col,metal,glow,tube){
    var p=add(o,rot(R,[x,y,z]));
    var R2=tube?[R[0],R[2],mul(R[1],-1)]:R;                    // tube: cylinder along the barrel
    draw(m,mat(R2,p,tube?[sx,sz,sy]:[sx,sy,sz]),col,metal,glow);
  }
  part(CUBE,0,0,0, .34,.34,.95,DARK,.5);                        // body
  part(CUBE,0,.2,.05, .2,.09,.85,STEEL,1);                      // top rail
  [-.19,.19].forEach(function(x){part(CUBE,x,0,.1,.06,.25,.72,WHITE,.6);part(CUBE,x*1.19,0,.1,.015,.045,.64,NEON,0,1);});
  part(CYL,0,.05,1.0, .17,.17,1.1,STEEL,1,0,true);              // barrel
  for(var i=0;i<4;i++){var pulse=.55+.45*Math.sin(time*6-i);
    part(CYL,0,.05,.68+i*.22,.29,.29,.07,DARK,.8,0,true);
    part(CYL,0,.05,.73+i*.22,.25,.25,.025,[NEON[0],NEON[1]*pulse,NEON[2]],0,1,true);}
  part(CYL,0,.05,1.6,.25,.25,.16,DARK,.9,0,true);               // muzzle
  part(CYL,0,.05,1.685,.12,.12,.02,NEON,0,1,true);
  part(CYL,0,.36,.1,.19,.19,.55,DARK,.8,0,true);                // scope
  part(CYL,0,.36,-.19,.13,.13,.03,[1,.15,.2],0,1,true);
  part(CUBE,0,.27,.1,.07,.08,.2,STEEL,1);
  part(CUBE,0,-.34,-.27,.2,.46,.24,DARK,.3);                    // grip
  part(CUBE,0,-.29,.14,.16,.3,.22,STEEL,.9);                    // power cell
  part(CUBE,0,-.29,.14,.175,.07,.17,ORANGE,0,1);
  return add(o,rot(R,[0,.05,1.72]));
}

// ---------- sound ----------
var store={get:function(k,d){try{var v=localStorage.getItem(k);return v===null?d:+v;}catch(e){return d;}},set:function(k,v){try{localStorage.setItem(k,v);}catch(e){}}};
var unlocked=store.get('unlocked',1),soundOn=store.get('sound',1),ac=null,lastClink=0;
function tone(freq,dur,type,vol,slide){
  if(!soundOn)return;
  try{ac=ac||new (window.AudioContext||window.webkitAudioContext)();
    var o=ac.createOscillator(),g=ac.createGain(),n=ac.currentTime;
    o.type=type;o.frequency.setValueAtTime(freq,n);o.frequency.exponentialRampToValueAtTime(slide||freq,n+dur);
    g.gain.setValueAtTime(vol,n);g.gain.exponentialRampToValueAtTime(0.001,n+dur);
    o.connect(g);g.connect(ac.destination);o.start(n);o.stop(n+dur);}catch(e){}
}
function buzz(ms){if(navigator.vibrate)navigator.vibrate(ms);}

// ---------- game ----------
var level=1,world=null,bullet=null,bullets=3,state='menu',t=0,kick=0,endT=0,acc=0,bits=[],muzzle=[0,1,7];
function angles(){
  var k=Math.min(.009,Math.max(0,level-20)*.00012);             // hand shake on later levels
  return [(+$('yaw').value)*Math.PI/180+k*Math.sin(t*2.1),(+$('pitch').value)*Math.PI/180+k*Math.cos(t*2.9)];
}
function predict(a){ // where this shot will really land, gravity included
  var b=newBullet(a[0],a[1]);
  while(b.p[2]<TZ){var h=flyBullet(world,b,1/240);if(h)return h.point;}
  return b.p;
}
function hud(){
  $('hud').textContent='LEVEL '+level+'  •  CANS '+world.cans.filter(function(c){return !isDown(c);}).length;
  $('ammo').textContent='▮▮▮'.slice(0,bullets);
}
function start(n){
  level=n;world=World(buildCans(LEVELS[n-1]));bullet=null;bullets=3;bits=[];t=0;endT=0;state='play';
  $('yaw').value=0;$('pitch').value=-3;hud();
  $('menu').classList.remove('show');$('result').classList.remove('show');
}
function menu(){
  state='menu';var g=$('grid');g.innerHTML='';
  for(var i=1;i<=TOTAL_LEVELS;i++){
    var b=document.createElement('button');b.disabled=i>unlocked;
    b.innerHTML=(i>unlocked?'🔒':i)+'<small>'+(store.get('done'+i,0)?'★★★':'')+'</small>';
    b.onclick=start.bind(null,i);g.appendChild(b);
  }
  $('result').classList.remove('show');$('menu').classList.add('show');
}
function finish(win){
  state='end';
  $('title').textContent=win?(level===TOTAL_LEVELS?'🏆 ALL 100 CLEARED!':'LEVEL '+level+' CLEARED!'):'FAILED!';
  $('stars').innerHTML=win?'<span>★</span><span>★</span><span>★</span>':'';
  $('msg').textContent=win?'Bullets saved: '+bullets:'Out of bullets. Try a different angle!';
  $('nextBtn').style.display=win&&level<TOTAL_LEVELS?'':'none';
  $('result').classList.add('show');
  if(win){store.set('done'+level,1);unlocked=Math.max(unlocked,Math.min(TOTAL_LEVELS,level+1));store.set('unlocked',unlocked);
    [523,659,784].forEach(function(f,i){setTimeout(function(){tone(f,.25,'triangle',.3);},i*180);});
  }else tone(300,.6,'sawtooth',.2,80);
}
function fire(){
  if(state!=='play'||bullet||bullets<=0)return;
  var a=angles();bullet=newBullet(a[0],a[1]);bullets--;kick=1;hud();
  tone(1400,.22,'sawtooth',.25,60);tone(140,.18,'square',.3,40);buzz(30);
}
function sparks(p,col,n){for(var i=0;i<n;i++)bits.push({p:p.slice(),v:[(Math.random()-.5)*7,Math.random()*5,-Math.random()*5],life:.3+Math.random()*.4,col:col});}
function update(dt){
  t+=dt;kick=Math.max(0,kick-dt*5);
  if(state!=='play')return;
  for(var i=0;bullet&&i<6;i++){
    var h=flyBullet(world,bullet,dt/6),p=bullet.p;
    if(h){strike(world,h,bullet.v);sparks(h.point,[1,.85,.3],22);tone(1100,.35,'triangle',.35,300);buzz(60);bullet=null;}
    else if(Math.abs(p[2]-TZ)<TABLE_HD&&p[1]<0&&p[1]>-.6&&Math.abs(p[0])<TABLE_HW){sparks(p,[.8,.55,.3],10);tone(120,.1,'sine',.3);bullet=null;}
    else if(p[2]>TZ+4||p[1]<-4)bullet=null;
  }
  acc+=dt;
  while(acc>=1/180){
    var before=world.cans.map(function(c){return c.v[1];});
    step(world,1/180);acc-=1/180;
    world.cans.forEach(function(c,k){ // clink when a falling can hits something
      if(before[k]<-2.5&&c.v[1]>before[k]+1.5&&t-lastClink>.07){lastClink=t;tone(600+Math.random()*700,.12,'triangle',.18,250);}});
  }
  bits.forEach(function(b){b.v[1]-=GRAV*dt;b.p=add(b.p,mul(b.v,dt));b.life-=dt;});
  bits=bits.filter(function(b){return b.life>0;});
  hud();
  var clear=world.cans.every(isDown);
  if(clear||(!bullets&&!bullet&&!world.awake)){endT+=dt;if(endT>1)finish(clear);}else endT=0;
}
function render(){
  gl.viewport(0,0,glc.width,glc.height);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
  top2.clearRect(0,0,W,H);
  if(!world)return;
  draw(CUBE,mat(I,[0,-.15,TZ],[TABLE_HW*2,.3,TABLE_HD*2]),[1,1,1],0,0,WOOD);
  draw(CUBE,mat(I,[0,-.31,TZ-TABLE_HD],[TABLE_HW*2,.04,.04]),NEON,0,1);
  [-5.1,5.1].forEach(function(x){draw(CUBE,mat(I,[x,-2.8,TZ],[.35,5,.5]),[.3,.34,.45],.8);});
  world.cans.forEach(function(c){
    if(c.gone)return;
    draw(LABEL,mat(c.R,c.p,[1,1,1]),[1,1,1],.25,0,TEX[c.color]);
    draw(METAL,mat(c.R,c.p,[1,1,1]),[.72,.75,.8],1);
    draw(CYL,mat(c.R,add(c.p,rot(c.R,[.14,.585,0])),[.2,.015,.14]),[.25,.27,.3],1);   // pull tab
    c.holes.forEach(function(h){ // torn bullet hole, stuck to the can
      var B=basis(rot(c.R,h.n)),p=add(c.p,rot(c.R,h.p));
      draw(DISC,mat(B,add(p,mul(B[1],.012)),[.2,1,.2]),[.02,.01,.01],0,1);
      draw(RING,mat(B,add(p,mul(B[1],.012)),[.11,.5,.11]),[.8,.82,.86],1);
    });
  });
  gl.depthMask(false);
  world.cans.forEach(function(c){ // soft shadows
    if(c.p[1]>0&&Math.abs(c.p[0])<TABLE_HW&&Math.abs(c.p[2]-TZ)<TABLE_HD&&c.p[1]<1)draw(DISC,mat(I,[c.p[0],.006,c.p[2]],[1.25,1,1.15]),[0,0,0,.4],0,1);
  });
  gl.depthMask(true);
  bits.forEach(function(b){draw(CUBE,mat(I,b.p,[.07,.07,.07]),b.col,0,1);});
  var a=angles(),aim=state==='play'?predict(a):[0,1,TZ];
  var muz=drawGun(sub(aim,[1.45,1.12,6]),kick,t);
  if(bullet){
    var q=Math.min(1,bullet.p[2]/TZ),vis=add(bullet.p,mul(sub(muz,[0,CAMY,0]),1-q)),B=basis(norm(bullet.v));
    draw(CYL,mat(B,vis,[.11,.55,.11]),[1,.85,.3],0,1);
  }
  if(kick>.6){draw(CYL,mat(ALONG_Z,muz,[.5*kick,.03,.5*kick]),[.5,.95,1,.8],0,1);draw(CYL,mat(ALONG_Z,muz,[.22,.05,.22]),[1,1,1],0,1);}
  if(state==='play'){
    var s=F/aim[2],x=W/2+aim[0]*s,y=HOR-(aim[1]-CAMY)*s,c=top2;
    c.strokeStyle='#ff1744';c.lineWidth=2.5;c.shadowColor='#fff';c.shadowBlur=4;
    c.beginPath();c.arc(x,y,17,0,7);c.stroke();c.beginPath();c.arc(x,y,7,0,7);c.stroke();
    c.beginPath();[[1,0],[-1,0],[0,1],[0,-1]].forEach(function(d){c.moveTo(x+d[0]*11,y+d[1]*11);c.lineTo(x+d[0]*27,y+d[1]*27);});c.stroke();
    c.fillStyle='#ff1744';c.fillRect(x-2,y-2,4,4);c.shadowBlur=0;
  }
}

// ---------- input ----------
var drag=null;
$('top').onpointerdown=function(e){drag={x:e.clientX,y:e.clientY};};
addEventListener('pointerup',function(){drag=null;});
addEventListener('pointercancel',function(){drag=null;});
$('top').onpointermove=function(e){
  if(!drag)return;
  $('yaw').value=+$('yaw').value+(e.clientX-drag.x)*.05;
  $('pitch').value=+$('pitch').value-(e.clientY-drag.y)*.05;
  drag={x:e.clientX,y:e.clientY};
};
$('fire').onpointerdown=fire;
$('menuBtn').onclick=$('levelsBtn').onclick=menu;
$('retryBtn').onclick=function(){start(level);};
$('nextBtn').onclick=function(){start(level+1);};
$('soundBtn').textContent=soundOn?'🔊':'🔇';
$('soundBtn').onclick=function(){soundOn=soundOn?0:1;store.set('sound',soundOn);this.textContent=soundOn?'🔊':'🔇';};

var last=0;
function loop(now){var dt=Math.min(.033,(now-last)/1000)||0;last=now;update(dt);render();requestAnimationFrame(loop);}
menu();requestAnimationFrame(loop);
