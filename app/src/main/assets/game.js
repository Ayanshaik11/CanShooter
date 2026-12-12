var W=960,H=480,F=880,D=14,CAMY=3,HORIZON=166;
var cv=document.getElementById('c'),ctx=cv.getContext('2d');
var $=function(id){return document.getElementById(id);};
var COLORS=[['#ff8a65','#e64a19','#8c2500'],['#81c784','#2e7d32','#0d3f12'],['#64b5f6','#1565c0','#062d5c'],['#ffe082','#f9a825','#8a5200'],['#ce93d8','#8e24aa','#45095a']];
var level,cans,falling,bits,bullet,bullets,state='menu',t=0,offset=0,endTimer=0,recoil=0;
var store={get:function(k,d){try{var v=localStorage.getItem(k);return v===null?d:+v;}catch(e){return d;}},set:function(k,v){try{localStorage.setItem(k,v);}catch(e){}}};
var unlocked=store.get('unlocked',1),soundOn=store.get('sound',1),ac=null;

function fit(){var s=Math.min(innerWidth/W,innerHeight/H);$('stage').style.transform='translate(-50%,-50%) scale('+s+')';}
addEventListener('resize',fit);fit();

// ---- sound (generated, no files needed) ----
function tone(freq,dur,type,vol,slide){
  if(!soundOn)return;
  try{
    ac=ac||new (window.AudioContext||window.webkitAudioContext)();
    var o=ac.createOscillator(),g=ac.createGain(),n=ac.currentTime;
    o.type=type;o.frequency.setValueAtTime(freq,n);o.frequency.exponentialRampToValueAtTime(slide||freq,n+dur);
    g.gain.setValueAtTime(vol,n);g.gain.exponentialRampToValueAtTime(0.001,n+dur);
    o.connect(g);g.connect(ac.destination);o.start(n);o.stop(n+dur);
  }catch(e){}
}
function buzz(ms){if(navigator.vibrate)navigator.vibrate(ms);}

// ---- 3D projection ----
function P(x,y,z){var s=F/z;return{x:W/2+x*s,y:HORIZON+(CAMY-y)*s,s:s};}
function target(){
  var yaw=+$('yaw').value*Math.PI/180,pit=+$('pitch').value*Math.PI/180,k=level.sway;
  return{x:D*Math.tan(yaw)+k*Math.sin(t*2.3),y:CAMY+D*Math.tan(pit)+k*Math.cos(t*3.1)};
}

// ---- game flow ----
function start(n){
  level=makeLevel(n);cans=level.cans;falling=[];bits=[];bullet=null;bullets=3;offset=0;t=0;endTimer=0;state='play';
  $('yaw').value=0;$('pitch').value=-6;
  $('menu').classList.remove('show');$('result').classList.remove('show');
}
function menu(){
  state='menu';var g=$('grid');g.innerHTML='';
  for(var i=1;i<=TOTAL_LEVELS;i++){
    var b=document.createElement('button');b.disabled=i>unlocked;
    b.innerHTML=(i>unlocked?'🔒':i)+'<small>'+(i<unlocked||store.get('done'+i,0)?'★★★':'')+'</small>';
    b.onclick=start.bind(null,i);g.appendChild(b);
  }
  $('result').classList.remove('show');$('menu').classList.add('show');
}
function finish(win){
  state='end';
  $('title').textContent=win?(level.n===TOTAL_LEVELS?'🏆 ALL 100 CLEARED!':'LEVEL '+level.n+' CLEARED!'):'FAILED!';
  $('stars').innerHTML=win?'<span>★</span><span>★</span><span>★</span>':'';
  $('msg').textContent=win?'Bullets saved: '+bullets:'Out of bullets. Try again!';
  $('nextBtn').style.display=win&&level.n<TOTAL_LEVELS?'':'none';
  $('result').classList.add('show');
  if(win){
    store.set('done'+level.n,1);unlocked=Math.max(unlocked,Math.min(TOTAL_LEVELS,level.n+1));store.set('unlocked',unlocked);
    [523,659,784].forEach(function(f,i){setTimeout(function(){tone(f,.25,'triangle',.3);},i*180);});
  }else tone(300,.6,'sawtooth',.2,80);
}
function fire(){
  if(state!=='play'||bullet||bullets<=0||endTimer>0)return;
  bullets--;var a=target();bullet={x:a.x,y:a.y,p:0};recoil=1;
  tone(180,.18,'square',.35,40);buzz(30);
}
function impact(){
  var x=bullet.x-offset,y=bullet.y,hit=canAt(cans,x,y);bullet=null;
  if(hit){
    knock(cans,hit).forEach(function(c){
      var direct=c===hit,dir=(c.x-hit.x)||(Math.random()-.5);
      falling.push({x:c.x+offset,y:c.y,z:D,color:c.color,rot:0,spin:dir*4+(Math.random()-.5)*3,
        vx:dir*(1.5+Math.random()),vy:direct?4:1+Math.random()*2.5,vz:-2-Math.random()*2});
    });
    for(var i=0;i<18;i++)bits.push({x:x+offset,y:y,vx:(Math.random()-.5)*7,vy:(Math.random()-.3)*7,life:.6});
    tone(900,.3,'triangle',.4,200);buzz(60);
  }else tone(120,.1,'sine',.2);
  if(cans.every(function(c){return c.down;}))endTimer=1.4;
  else if(bullets===0)endTimer=1.4;
}
function update(dt){
  if(state!=='play')return;
  t+=dt;recoil=Math.max(0,recoil-dt*5);
  offset=level.move*Math.sin(t*level.speed);
  if(bullet){bullet.p+=dt/0.16;if(bullet.p>=1)impact();}
  falling.forEach(function(f){f.vy-=14*dt;f.x+=f.vx*dt;f.y+=f.vy*dt;f.z=Math.max(9,f.z+f.vz*dt);f.rot+=f.spin*dt;});
  falling=falling.filter(function(f){return f.y>-9;});
  bits.forEach(function(b){b.vy-=12*dt;b.x+=b.vx*dt;b.y+=b.vy*dt;b.life-=dt;});
  bits=bits.filter(function(b){return b.life>0;});
  if(endTimer>0){endTimer-=dt;if(endTimer<=0)finish(cans.every(function(c){return c.down;}));}
}

// ---- drawing ----
function poly(pts,fill){ctx.beginPath();pts.forEach(function(p,i){i?ctx.lineTo(p.x,p.y):ctx.moveTo(p.x,p.y);});ctx.closePath();ctx.fillStyle=fill;ctx.fill();}
function grad(x0,y0,x1,y1,stops){var g=ctx.createLinearGradient(x0,y0,x1,y1);stops.forEach(function(c,i){g.addColorStop(i/(stops.length-1),c);});return g;}
function ellipse(x,y,rx,ry,fill){ctx.beginPath();ctx.ellipse(x,y,rx,ry,0,0,Math.PI*2);ctx.fillStyle=fill;ctx.fill();}
function background(){
  ctx.fillStyle=grad(0,0,0,H,['#2a1466','#7b3fa0','#ff9a5a']);ctx.fillRect(0,0,W,H);
  for(var i=0;i<16;i++){ctx.fillStyle=i%2?'#e53935':'#fff3e0';ctx.beginPath();ctx.moveTo(i*60,0);ctx.lineTo(i*60+60,0);ctx.lineTo(i*60+60,28);ctx.arc(i*60+30,28,30,0,Math.PI);ctx.fill();}
  for(var j=0;j<20;j++)ellipse(j*50+25,78+Math.sin(j*.9)*7,5,5,'hsl('+(j*47)%360+',90%,'+(60+20*Math.sin(t*4+j))+'%)');
  ctx.fillStyle=grad(0,370,0,H,['#6d3b1f','#2b1409']);ctx.fillRect(0,400,W,80);
}
function table(){
  var a=P(-6.3,0,D-.9),b=P(6.3,0,D-.9),c=P(6.3,0,D+.9),d=P(-6.3,0,D+.9);
  [-5.6,5.6].forEach(function(x){var p=P(x,0,D);ctx.fillStyle=grad(p.x-16,0,p.x+16,0,['#4e2a14','#a1663a','#4e2a14']);ctx.fillRect(p.x-16,p.y,32,H-p.y);});
  poly([d,c,b,a],grad(0,d.y,0,a.y,['#8d5524','#d99a5b']));
  ctx.fillStyle=grad(0,a.y,0,a.y+24,['#a1662f','#5d3310']);ctx.fillRect(a.x,a.y,b.x-a.x,24);
}
function can(x,y,z,color,rot){
  var p=P(x,y+CH/2,z),w=CW*p.s,h=CH*p.s*0.94,c=COLORS[color],e=w*.13;
  ctx.save();ctx.translate(p.x,p.y+CH*p.s*.03);ctx.rotate(rot||0);
  var body=grad(-w/2,0,w/2,0,[c[2],c[1],c[0],c[1],c[2]]);
  ctx.fillStyle=body;ctx.fillRect(-w/2,-h/2+e/2,w,h-e);
  ellipse(0,h/2-e/2,w/2,e,body);
  ctx.fillStyle=grad(-w/2,0,w/2,0,['#999','#fff','#ddd','#777']);ctx.fillRect(-w/2,-h*.2,w,h*.42);
  ellipse(-w*.04,h*.03,w*.17,h*.13,'#ff9800');ellipse(w*.03,-h*.08,w*.09,h*.035,'#43a047');
  ctx.fillStyle=c[2];ctx.font='bold '+Math.round(w*.2)+'px sans-serif';ctx.textAlign='center';ctx.fillText('JUICE',0,h*.2);
  ellipse(0,-h/2+e/2,w/2,e,'#cfd8dc');ellipse(0,-h/2+e/2,w*.38,e*.7,'#90a4ae');ellipse(w*.1,-h/2+e/2,w*.09,e*.25,'#455a64');
  ctx.restore();
}
function gun(a){
  var p=P(a.x,a.y,D),bx=W/2+40,by=H+30,ang=Math.atan2(p.y-by,p.x-bx),k=recoil*22;
  ctx.save();ctx.translate(bx,by);ctx.rotate(ang);ctx.translate(-k,0);
  ctx.fillStyle=grad(0,-22,0,22,['#cfd8dc','#546e7a','#1c262b']);ctx.fillRect(40,-20,135,30);
  ctx.fillRect(150,-30,12,10);ellipse(175,-5,6,15,'#10171a');
  ctx.fillStyle=grad(0,-30,0,35,['#90a4ae','#37474f','#11181c']);ctx.fillRect(0,-28,85,55);
  ellipse(52,0,25,23,grad(0,-23,0,23,['#b0bec5','#37474f']));
  if(recoil>.6){ellipse(200,-5,34,18,'#ffeb3b');ellipse(192,-5,18,10,'#fff');}
  ctx.restore();
  return{x:bx+Math.cos(ang)*175,y:by+Math.sin(ang)*175};
}
function redTarget(a){
  var p=P(a.x,a.y,D);ctx.strokeStyle='#ff1744';ctx.lineWidth=3;ctx.shadowColor='#fff';ctx.shadowBlur=4;
  [20,9].forEach(function(r){ctx.beginPath();ctx.arc(p.x,p.y,r,0,7);ctx.stroke();});
  ctx.beginPath();ctx.moveTo(p.x-30,p.y);ctx.lineTo(p.x+30,p.y);ctx.moveTo(p.x,p.y-30);ctx.lineTo(p.x,p.y+30);ctx.stroke();
  ellipse(p.x,p.y,3,3,'#ff1744');ctx.shadowBlur=0;
}
function draw(){
  background();if(!level)return;
  table();
  cans.filter(function(c){return !c.down;}).sort(function(a,b){return a.row-b.row;}).forEach(function(c){
    if(c.row===0){var s=P(c.x+offset,0,D);ellipse(s.x,s.y+3,s.s*.58,s.s*.09,'rgba(0,0,0,.35)');}
    can(c.x+offset,c.y,D,c.color,0);
  });
  falling.forEach(function(f){can(f.x,f.y,f.z,f.color,f.rot);});
  bits.forEach(function(b){var p=P(b.x,b.y,D);ellipse(p.x,p.y,4,4,b.life>.3?'#fff59d':'#ff9800');});
  var a=target(),m=gun(a);
  if(bullet){var e=P(bullet.x,bullet.y,D),q=bullet.p;ellipse(m.x+(e.x-m.x)*q,m.y+(e.y-m.y)*q,9-5*q,9-5*q,'#ffd740');}
  if(state==='play')redTarget(a);
  ctx.textAlign='center';ctx.font='bold 24px sans-serif';ctx.fillStyle='#fff';ctx.shadowColor='#000';ctx.shadowBlur=6;
  ctx.fillStyle="rgba(0,0,0,.6)";ctx.fillRect(W/2-130,6,260,34);ctx.fillStyle="#fff";ctx.fillText("LEVEL "+level.n+"   •   CANS "+cans.filter(function(c){return !c.down;}).length,W/2,31);
  ctx.shadowBlur=0;
  for(var i=0;i<3;i++){var x=W-195+i*22,on=i<bullets;ctx.fillStyle=on?'#ffc107':'#555';ctx.fillRect(x,360,14,28);ellipse(x+7,360,7,11,on?'#ff8f00':'#444');}
}

// ---- input ----
var drag=null;
cv.onpointerdown=function(e){drag={x:e.clientX,y:e.clientY};};
addEventListener('pointerup',function(){drag=null;});
cv.onpointermove=function(e){
  if(!drag)return;
  $('yaw').value=+$('yaw').value+(e.clientX-drag.x)*.07;
  $('pitch').value=+$('pitch').value-(e.clientY-drag.y)*.07;
  drag={x:e.clientX,y:e.clientY};
};
$('fire').onpointerdown=fire;
$('menuBtn').onclick=$('levelsBtn').onclick=menu;
$('retryBtn').onclick=function(){start(level.n);};
$('nextBtn').onclick=function(){start(level.n+1);};
$('soundBtn').textContent=soundOn?'🔊':'🔇';
$('soundBtn').onclick=function(){soundOn=soundOn?0:1;store.set('sound',soundOn);this.textContent=soundOn?'🔊':'🔇';};

var last=0;
function loop(now){var dt=Math.min(.033,(now-last)/1000)||0;last=now;update(dt);draw();requestAnimationFrame(loop);}
menu();requestAnimationFrame(loop);
