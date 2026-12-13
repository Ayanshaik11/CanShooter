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
  var sk=WEAPONS[weapon],NEON=sk.neon,WHITE=sk.body,DARK=sk.dark;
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

// ---------- saving ----------
var store={get:function(k,d){try{var v=localStorage.getItem(k);return v===null?d:+v;}catch(e){return d;}},set:function(k,v){try{localStorage.setItem(k,v);}catch(e){}}};
var unlocked=store.get('unlocked',1),soundOn=store.get('sound',1),coins=store.get('coins',0),weapon=store.get('weapon',0),streak=store.get('streak',0);
var WEAPONS=[
 {name:'Blaster',cost:0,power:1,shake:1,coin:1,info:'Reliable starter',neon:[.15,.9,1],body:[.85,.88,.93],dark:[.09,.1,.14]},
 {name:'Steady Pulse',cost:400,power:1,shake:0,coin:1,info:'No hand shake',neon:[.3,1,.4],body:[.25,.32,.4],dark:[.07,.12,.1]},
 {name:'Thunder',cost:900,power:1.18,shake:1,coin:1,info:'18% more power',neon:[1,.25,.8],body:[.32,.18,.5],dark:[.1,.05,.15]},
 {name:'Nova Gold',cost:1800,power:1.1,shake:0,coin:1.5,info:'Power, steady, +50% coins',neon:[1,.95,.5],body:[1,.75,.2],dark:[.2,.14,.04]}];
function addCoins(n){coins+=n;store.set('coins',coins);}
function starsOf(n){return store.get('st'+n,store.get('done'+n,0)?3:0);}
function today(){var d=new Date();return d.getFullYear()*10000+(d.getMonth()+1)*100+d.getDate();}

// ---------- sound ----------
var ac=null,lastClink=0;
function tone(freq,dur,type,vol,slide){
  if(!soundOn)return;
  try{ac=ac||new (window.AudioContext||window.webkitAudioContext)();
    var o=ac.createOscillator(),g=ac.createGain(),n=ac.currentTime;
    o.type=type;o.frequency.setValueAtTime(freq,n);o.frequency.exponentialRampToValueAtTime(slide||freq,n+dur);
    g.gain.setValueAtTime(vol,n);g.gain.exponentialRampToValueAtTime(0.001,n+dur);
    o.connect(g);g.connect(ac.destination);o.start(n);o.stop(n+dur);}catch(e){}
}
function tune(list){list.forEach(function(f,i){setTimeout(function(){tone(f,.25,'triangle',.3);},i*140);});}
function buzz(ms){if(vibOn&&navigator.vibrate)navigator.vibrate(ms);}

// ---------- level rules ----------
var SHIELD_Z=10,SHIELD_Y=1.75;
// Levels 1-100 are hand-checked layouts. After that, the hardest ones repeat with every obstacle turned up.
function entry(n){
  if(n<=100)return LEVELS[n-1];
  if(n%10===0)return LEVELS[[49,59,69,79,89,99][(n/10)%6]];
  var i=50+(n*37)%49;if((i+1)%10===0)i++;return LEVELS[i];
}
function rules(n,daily){
  var d=entry(n),boss=!daily&&n%10===0,k=n/10;
  var move=daily||(boss?k>=2:(n>=15&&n%4===3)||(n>=60&&n%2===1));
  var shield=daily||(boss?k>=3:(n>=25&&n%6===1)||(n>=70&&n%6===4));
  var bullets=boss?Math.max(4,d.par+1):daily||n<=60||move||shield?Math.max(3,d.par+1):Math.max(3,d.par);
  return {spec:d.s,par:d.par,sol:d.sol,boss:boss,bullets:bullets,
    amp:move?Math.min(1.2,.5+n*.007):0,spd:Math.min(1.4,.6+n*.006),shield:shield,sspd:Math.min(2,1+n*.006),
    sway:Math.min(.009,Math.max(0,n-20)*.00012)};
}

// ---------- game ----------
var level=1,R=null,world=null,bullet=null,bullets=3,used=0,state='menu',daily=false,t=0,pt=0,off=0,kick=0,endT=0,acc=0,
    bits=[],texts=[],rings=[],confetti=[],muzzle=[0,1,7],shake=0,slow=0,downCount=0,shotDown=0,bought=false,hintPt=null,banner='',bannerT=0;
function shieldX(time){return 3.1*Math.sin(time*R.sspd);}
function angles(){
  var k=R.sway*WEAPONS[weapon].shake;
  return [(+$('yaw').value)*Math.PI/180+k*Math.sin(t*2.1),(+$('pitch').value)*Math.PI/180+k*Math.cos(t*2.9)];
}
function hitsShield(a,b,time){ // did the bullet cross the drone shield between points a and b?
  if(!R.shield||a[2]>=SHIELD_Z||b[2]<SHIELD_Z)return false;
  var q=(SHIELD_Z-a[2])/(b[2]-a[2]),x=a[0]+(b[0]-a[0])*q,y=a[1]+(b[1]-a[1])*q;
  return Math.abs(x-shieldX(time))<.62&&Math.abs(y-SHIELD_Y)<.24;
}
function predict(a){
  var b=newBullet(a[0],a[1]),time=pt,blocked=null;
  while(b.p[2]<TZ){var p=b.p.slice(),h=flyBullet(world,b,1/240);time+=1/240;
    if(hitsShield(p,b.p,time)){blocked=b.p.slice();break;}
    if(h)return {p:h.point};}
  return {p:blocked||b.p,blocked:!!blocked};
}
function left(){return world.cans.filter(function(c){return !isDown(c);}).length;}
function hud(){
  $('hud').textContent=(daily?'DAILY':R.boss?'👑 BOSS '+level:'LEVEL '+level)+'  •  CANS '+left();
  $('ammo').textContent=new Array(bullets+1).join('▮');
}
function start(n,isDaily){
  level=n;daily=!!isDaily;R=rules(n,daily);world=World(buildCans(R.spec));bullet=null;bullets=R.bullets;used=0;
  bits=[];texts=[];rings=[];confetti=[];t=0;pt=0;off=0;endT=0;state='play';bought=false;downCount=0;slow=0;hintPt=null;leaks=[];paused=false;spl.clearRect(0,0,W,H);
  if(!daily&&store.get('fail'+n,0)>=2)hintPt=predict([R.sol[0],R.sol[1]]).p;
  banner=R.boss?'👑 BOSS LEVEL':daily?'⚡ DAILY CHALLENGE':R.spec[2]&&R.spec[2].length?'STEEL CAN: it is heavy!':R.shield?'SHIELD DRONE: time your shot':R.amp?'MOVING TARGETS: aim ahead':'';
  if(hintPt)banner='HINT: try the blue marker';
  bannerT=2.5;
  $('yaw').value=0;$('pitch').value=-3;hud();closeScreens();tutorial();
}
function banner_(on){if(window.AndroidAds)AndroidAds.setBannerVisible(on);}
function closeScreens(){banner_(false);['menu','levels','result','armory','settings','daily','tip'].forEach(function(i){$(i).classList.remove('show');});}
// ---------- home ----------
function totalStars(){var t=0;for(var i=1;i<=unlocked;i++)t+=starsOf(i);return t;}
function menu(){
  state='menu';closeScreens();banner_(true);
  $('hello').textContent=nick?'Hi, '+nick+'!':'Welcome, shooter!';
  $('wallet').textContent='🪙 '+coins+'   ★ '+totalStars();
  $('playLevel').textContent='LEVEL '+unlocked+(unlocked%10===0?'  👑':'');
  $('dailyBtn').textContent=store.get('dailyDone',0)===today()?'⚡ Daily Challenge ✔':'⚡ Daily Challenge  +150 🪙';
  $('giftBtn').style.display=store.get('loginDay',0)===today()?'none':'';
  $('menu').classList.add('show');
}
// ---------- endless horizontal level strip (only visible buttons are built) ----------
var CELL=132;
function drawStrip(){
  var s=$('strip'),n=unlocked+30,first=Math.max(1,Math.floor(s.scrollLeft/CELL)-1),lastN=Math.min(n,first+10),inner=$('cells');
  inner.style.width=n*CELL+'px';inner.innerHTML='';
  for(var i=first;i<=lastN;i++){
    var b=document.createElement('button'),st=starsOf(i);b.disabled=i>unlocked;
    b.className='cell'+(i%10===0?' boss':'')+(i===unlocked?' now':'');b.style.left=(i-1)*CELL+6+'px';
    b.innerHTML=(i>unlocked?'🔒 ':i%10===0?'👑 ':'')+i+'<small>'+'★★★'.slice(0,st)+'</small>';
    b.onclick=start.bind(null,i,false);inner.appendChild(b);
  }
}
function levels(){
  state='menu';closeScreens();banner_(true);$('levels').classList.add('show');drawStrip();
  $('strip').scrollLeft=Math.max(0,(unlocked-3)*CELL);drawStrip();
}
// ---------- daily reward ----------
var gift=0,giftRun=1;
function dailyReward(){
  var d=today(),last=store.get('loginDay',0);if(last===d)return;
  var y=new Date();y.setDate(y.getDate()-1);
  giftRun=last===y.getFullYear()*10000+(y.getMonth()+1)*100+y.getDate()?store.get('loginRun',0)+1:1;
  gift=50+25*Math.min(giftRun-1,6);
  $('dayText').textContent='Day '+giftRun+' reward';$('giftText').textContent='🪙 '+gift;
  $('doubleBtn').textContent='▶ Watch Ad: get 🪙 '+gift*2;$('daily').classList.add('show');
}
function claim(mult){
  if(store.get('loginDay',0)===today())return;
  addCoins(gift*mult);store.set('loginDay',today());store.set('loginRun',giftRun);tune([523,784,1046]);menu();
}
// ---------- rewarded ads ----------
var waiting=null;
function watchAd(tag){
  if(!window.AndroidAds){toast('Ads work only in the app');return;}
  waiting=tag;AndroidAds.showRewarded(tag);
}
window.onReward=function(tag){
  if(tag!==waiting)return;waiting=null;
  if(tag==='daily')claim(2);
  if(tag==='bullet'&&state==='end'&&!bought){bought=true;bullets=1;state='play';endT=0;closeScreens();hud();}
};
window.onRewardFail=function(){waiting=null;toast('Ad not ready yet. Try again in a moment.');};
var toastT=0;
function toast(s){$('toast').textContent=s;$('toast').style.display='block';clearTimeout(toastT);toastT=setTimeout(function(){$('toast').style.display='none';},2500);}
// ---------- interstitial: after every 3rd finished game, never more than once a minute ----------
var games=0,lastAd=0,after=null;
function thenAd(go){
  if(window.AndroidAds&&games>=3&&Date.now()-lastAd>60000){games=0;lastAd=Date.now();after=go;AndroidAds.showInterstitial();}else go();
}
window.continueAfterInterstitial=function(){var f=after;after=null;if(f)f();};
// ---------- first-time tutorial and tips (the game pauses while one is open) ----------
var paused=false,tips=[];
var TIPS={
  aim:['🎯 How to aim','The RED TARGET shows where your bullet will land. Move it with the two sliders, or drag on the screen.'],
  fire:['🔫 Fire','Press FIRE to shoot. Knock every can OFF the table. The yellow bars are your bullets.'],
  stars:['★ Stars','Hit low to topple a whole stack. Use fewer bullets to earn 3 stars.'],
  move:['↔ Why is the table moving?','These are moving targets. The bullet needs a moment to fly, so shoot slightly AHEAD of the cans.'],
  shield:['🛡 What is the red line?','The grey bar with a red line is a SHIELD DRONE. It blocks bullets. Wait until it moves away. The target turns ORANGE when blocked.'],
  steel:['🥫 Steel can','Gold-striped cans are heavy. Hit them low or hit them twice.'],
  boss:['👑 Boss level','A bigger stack with extra bullets. Break the base first.'],
  sway:['✋ Hand shake','Your aim now drifts a little. Fire when the target is where you want it.']};
function tutorial(){
  var want=['aim','fire','stars'];
  if(R.boss)want.push('boss');if(R.amp)want.push('move');if(R.shield)want.push('shield');
  if(R.spec[2]&&R.spec[2].length)want.push('steel');if(R.sway)want.push('sway');
  tips=want.filter(function(k){return !store.get('tip_'+k,0);});nextTip();
}
function nextTip(){
  var k=tips.shift();
  if(!k){paused=false;$('tip').classList.remove('show');return;}
  paused=true;store.set('tip_'+k,1);$('tipTitle').textContent=TIPS[k][0];$('tipText').textContent=TIPS[k][1];$('tip').classList.add('show');
}
// ---------- settings ----------
var nick='';try{nick=localStorage.getItem('nick')||'';}catch(e){}
function settings(){
  state='menu';closeScreens();banner_(true);$('settings').classList.add('show');$('nick').value=nick;toggles();
  $('privacyBtn').style.display=window.AndroidAds&&AndroidAds.privacyRequired()?'':'none';
}
function toggles(){
  $('vibBtn').textContent='📳 Vibration: '+(vibOn?'ON':'OFF');
  $('musicBtn').textContent='🎵 Music: '+(musicOn?'ON':'OFF');
  $('sndBtn').textContent='🔊 Sound: '+(soundOn?'ON':'OFF');
}
// ---------- background music (generated, no files) ----------
var TUNE=[262,330,392,330,440,392,330,294,262,330,392,523,440,392,294,330],beat=0,hidden=false;
setInterval(function(){
  if(!musicOn||hidden||offline)return;
  var was=soundOn;soundOn=1;var f=TUNE[beat%TUNE.length];
  tone(f,.3,'sine',.05);if(beat%4===0)tone(f/2,.6,'triangle',.06);
  soundOn=was;beat++;
},320);
window.appPause=function(){hidden=true;if(ac&&ac.suspend)ac.suspend();};
window.appResume=function(){hidden=false;if(ac&&ac.resume)ac.resume();};
// ---------- internet is required ----------
var offline=false;
function checkNet(){
  offline=window.AndroidAds?!AndroidAds.isOnline():navigator.onLine===false;
  $('offline').classList.toggle('show',offline);
}
setInterval(checkNet,1500);
// ---------- Android back button ----------
window.onBack=function(){
  if(offline)return false;
  if($('tip').classList.contains('show')){tips=[];nextTip();return true;}
  if($('menu').classList.contains('show'))return false;
  menu();return true;
};
function armory(){
  state='menu';closeScreens();banner_(true);$('armory').classList.add('show');$('money').textContent='🪙 '+coins;
  var g=$('guns');g.innerHTML='';
  WEAPONS.forEach(function(w,i){
    var own=i===0||store.get('own'+i,0),b=document.createElement('button'),c=w.neon.map(function(v){return Math.round(v*255);}).join(',');
    b.innerHTML='<span style="display:block;height:8px;border-radius:4px;background:rgb('+c+')"></span>'+w.name+'<small>'+w.info+'</small><small>'+(i===weapon?'✔ EQUIPPED':own?'Tap to equip':'🪙 '+w.cost)+'</small>';
    b.disabled=!own&&coins<w.cost;
    b.onclick=function(){if(!own){addCoins(-w.cost);store.set('own'+i,1);tune([523,784,1046]);}weapon=i;store.set('weapon',i);armory();};
    g.appendChild(b);
  });
}
function finish(win){
  state='end';games++;var stars=0,reward=0,msg;
  if(win){
    stars=used<=R.par?3:used===R.par+1?2:1;streak++;
    if(daily){reward=store.get('dailyDone',0)===today()?0:150;store.set('dailyDone',today());}
    else{
      var old=starsOf(level);
      reward=old?5+10*Math.max(0,stars-old):20+10*stars+(R.boss?100:0);
      store.set('st'+level,Math.max(old,stars));store.set('fail'+level,0);
      unlocked=Math.max(unlocked,level+1);store.set('unlocked',unlocked);
    }
    var bonus=3*Math.min(10,streak-1);reward=Math.round((reward+bonus)*WEAPONS[weapon].coin);addCoins(reward);
    msg='+'+reward+' 🪙'+(streak>1?'   🔥 '+streak+' win streak':'')+(stars<3?'   •  Use '+R.par+' bullets for ★★★':'');
    for(var i=0;i<140;i++)confetti.push({x:Math.random()*W,y:-Math.random()*300,vx:(Math.random()-.5)*60,vy:90+Math.random()*130,c:'hsl('+i*37%360+',95%,60%)',a:Math.random()*6});
    tune([523,659,784,1046]);
  }else{
    streak=0;if(!daily)store.set('fail'+level,store.get('fail'+level,0)+1);
    var n=left();msg=(n===1?'So close! Only 1 can left.':n+' cans left.')+(!daily&&store.get('fail'+level,0)>=2?' A hint will show next try.':' Try a different angle.');
    tone(300,.6,'sawtooth',.2,80);
  }
  store.set('streak',streak);
  $('title').textContent=win?(daily?'CHALLENGE DONE!':R.boss?'👑 BOSS DEFEATED!':'LEVEL '+level+' CLEARED!'):'FAILED!';
  $('stars').innerHTML=win?[1,2,3].map(function(i){return '<span style="'+(i>stars?'color:#555':'')+'">★</span>';}).join(''):'';
  $('msg').textContent=msg;
  $('nextBtn').style.display=win&&!daily?'':'none';
  $('moreBtn').style.display=!win&&!bought&&coins>=40?'':'none';
  $('watchAdBtn').style.display=!win&&!bought?'':'none';
  $('skipBtn').style.display=!win&&!daily&&level===unlocked&&store.get('fail'+level,0)>=4&&coins>=150?'':'none';
  $('result').classList.add('show');banner_(true);
}
function fire(){
  if(state!=='play'||bullet||bullets<=0)return;
  var a=angles();bullet=newBullet(a[0],a[1]);bullet.trail=[];bullets--;used++;kick=1;shotDown=0;hintPt=null;hud();
  bits.push({p:[1.6,1.4,6.2],v:[2.5,4,-1],life:.8,col:[1,.75,.2],size:.09});   // empty shell
  tone(1400,.22,'sawtooth',.25,60);tone(140,.18,'square',.3,40);buzz(30);
}
function sparks(p,col,n){for(var i=0;i<n;i++)bits.push({p:p.slice(),v:[(Math.random()-.5)*9,Math.random()*6,-Math.random()*6],life:.25+Math.random()*.5,col:col,size:.04+Math.random()*.07});}
var spl=$('splat').getContext('2d'),leaks=[];
function splash(x,y,col,size){
  spl.fillStyle=col;spl.globalAlpha=.75;
  spl.beginPath();spl.arc(x,y,size,0,7);spl.fill();
  for(var i=0;i<7;i++){var a=Math.random()*7,d=size*(1+Math.random()*1.6);spl.beginPath();spl.arc(x+Math.cos(a)*d,y+Math.sin(a)*d,size*(.12+Math.random()*.25),0,7);spl.fill();}
  if(Math.random()<.5){spl.fillRect(x-size*.18,y,size*.36,size*(1.5+Math.random()*2.5));}   // drip
  spl.globalAlpha=1;
}
function drop(p,v,col,size){bits.push({p:p.slice(),v:v,life:.9+Math.random()*.5,col:col,size:size,juice:true});}
function juiceBurst(can,point){
  var k=JUICE[can.color],col=hex(k[3]);
  for(var i=0;i<70;i++)drop(point,[(Math.random()-.5)*8,Math.random()*6-1,(Math.random()-.35)*14],col,.05+Math.random()*.09);
  var s=screen2d(point);for(var j=0;j<6;j++)splash(s[0]+(Math.random()-.5)*220,s[1]-Math.random()*130+20,k[3],5+Math.random()*13);
  leaks.push({can:can,hole:can.holes[can.holes.length-1],col:col,time:1.6});
}
function hex(h){return [1,3,5].map(function(i){return parseInt(h.substr(i,2),16)/255;});}
function screen2d(p){var s=F/p[2];return [W/2+p[0]*s,HOR-(p[1]-CAMY)*s];}
function popup(txt,p,col){var s=screen2d(p);texts.push({s:txt,x:s[0],y:s[1],life:1,col:col});}
function update(real){
  if(paused||offline||hidden)return;
  var dt=real;if(slow>0){slow-=real;dt=real*.35;}
  t+=real;kick=Math.max(0,kick-real*5);shake=Math.max(0,shake-real*3);bannerT-=real;
  texts.forEach(function(x){x.y-=45*real;x.life-=real;});texts=texts.filter(function(x){return x.life>0;});
  rings.forEach(function(x){x.r+=260*real;x.life-=real*3;});rings=rings.filter(function(x){return x.life>0;});
  confetti.forEach(function(c){c.x+=c.vx*real;c.y+=c.vy*real;c.a+=real*7;});confetti=confetti.filter(function(c){return c.y<H+20;});
  if(state!=='play')return;
  pt+=dt;
  var nx=R.amp*Math.sin(pt*R.spd),d=nx-off;off=nx;
  if(d){world.table.p[0]+=d;refresh(world.table);world.cans.forEach(function(c){if(!c.gone&&!isDown(c)){c.p[0]+=d;refresh(c);}});}
  var bt=pt-dt;
  for(var i=0;bullet&&i<6;i++){
    var prev=bullet.p.slice(),h=flyBullet(world,bullet,dt/6),p=bullet.p;bt+=dt/6;
    if(hitsShield(prev,p,bt)){sparks(p,[.3,.9,1],20);popup('BLOCKED!',p,'#29d9ff');tone(200,.25,'square',.3,90);buzz(40);bullet=null;}
    else if(h){
      var last=left()===1;strike(world,h,bullet.v,WEAPONS[weapon].power);
      sparks(h.point,[1,.85,.3],18);juiceBurst(h.can,h.point);var s=screen2d(h.point);rings.push({x:s[0],y:s[1],r:8,life:1});
      shake=1;if(last)slow=.9;if(h.can.heavy)popup('CLANG!',h.point,'#cfd8dc');
      tone(h.can.heavy?500:1100,.35,'triangle',.35,300);buzz(60);bullet=null;
    }
    else if(Math.abs(p[2]-TZ)<TABLE_HD&&p[1]<0&&p[1]>-.6&&Math.abs(p[0]-off)<TABLE_HW){sparks(p,[.8,.55,.3],14);popup('LOW!',p,'#ffab91');tone(120,.1,'sine',.3);bullet=null;}
    else if(p[2]>TZ+4||p[1]<-4){popup('MISS',[p[0]*.6,Math.max(0,p[1]*.6),TZ],'#ff8a80');bullet=null;}
    if(bullet){bullet.trail.push(p.slice());if(bullet.trail.length>14)bullet.trail.shift();}
  }
  acc+=dt;
  while(acc>=1/180){
    var before=world.cans.map(function(c){return c.v[1];});
    step(world,1/180);acc-=1/180;
    world.cans.forEach(function(c,k){
      if(before[k]<-2.5&&c.v[1]>before[k]+1.5&&t-lastClink>.07){lastClink=t;tone(600+Math.random()*700,.12,'triangle',.18,250);}});
  }
  var down=world.cans.length-left();
  if(down>downCount){
    shotDown+=down-downCount;downCount=down;tone(500+shotDown*120,.15,'square',.12);
    popup(shotDown>=4?'UNSTOPPABLE! x'+shotDown:shotDown===3?'TRIPLE!':shotDown===2?'DOUBLE!':'+1',[off,2.5+shotDown*.3,TZ],'#ffd54f');
  }
  leaks.forEach(function(l){
    l.time-=dt;if(l.can.gone||!l.hole)return;
    var n=rot(l.can.R,l.hole.n),p=add(l.can.p,rot(l.can.R,l.hole.p));
    if(Math.random()<l.time)drop(p,[n[0]*2.5+(Math.random()-.5)*.4,n[1]*2.5,n[2]*2.5],l.col,.06);
  });
  leaks=leaks.filter(function(l){return l.time>0;});
  bits.forEach(function(b){
    b.v[1]-=GRAV*dt;b.p=add(b.p,mul(b.v,dt));b.life-=dt;
    if(b.juice&&b.p[2]>17){var s=screen2d(b.p);splash(s[0],s[1],'rgb('+b.col.map(function(v){return Math.round(v*255);})+')',2+b.size*50);b.life=0;}
  });
  bits=bits.filter(function(b){return b.life>0;});
  hud();
  var clear=left()===0;
  if(clear||(!bullets&&!bullet&&!world.awake)){endT+=real;if(endT>1)finish(clear);}else endT=0;
}
function marker(c,x,y,col){
  c.strokeStyle=col;c.lineWidth=2.5;c.shadowColor='#fff';c.shadowBlur=4;
  c.beginPath();c.arc(x,y,17,0,7);c.stroke();c.beginPath();c.arc(x,y,7,0,7);c.stroke();
  c.beginPath();[[1,0],[-1,0],[0,1],[0,-1]].forEach(function(d){c.moveTo(x+d[0]*11,y+d[1]*11);c.lineTo(x+d[0]*27,y+d[1]*27);});c.stroke();
  c.fillStyle=col;c.fillRect(x-2,y-2,4,4);c.shadowBlur=0;
}
function render(){
  gl.viewport(0,0,glc.width,glc.height);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
  var c=top2;c.clearRect(0,0,W,H);
  var fx=$('fx').getContext('2d');fx.clearRect(0,0,W,H);
  confetti.forEach(function(k){fx.save();fx.translate(k.x,k.y);fx.rotate(k.a);fx.fillStyle=k.c;fx.fillRect(-5,-3,10,6);fx.restore();});
  glc.style.transform=shake>0?'translate('+(Math.random()-.5)*shake*14+'px,'+(Math.random()-.5)*shake*14+'px)':'';
  if(!world)return;
  draw(CUBE,mat(I,[off,-.15,TZ],[TABLE_HW*2,.3,TABLE_HD*2]),[1,1,1],0,0,WOOD);
  draw(CUBE,mat(I,[off,-.31,TZ-TABLE_HD],[TABLE_HW*2,.04,.04]),R.boss?[1,.75,.2]:NEON,0,1);
  [-5.1,5.1].forEach(function(x){draw(CUBE,mat(I,[off+x,-2.8,TZ],[.35,5,.5]),[.3,.34,.45],.8);});
  world.cans.forEach(function(k){
    if(k.gone)return;
    draw(LABEL,mat(k.R,k.p,[1,1,1]),k.heavy?[.45,.48,.55]:[1,1,1],k.heavy?1:.25,0,k.heavy?null:TEX[k.color]);
    if(k.heavy)[-.3,.3].forEach(function(y){draw(CYL,mat(k.R,add(k.p,rot(k.R,[0,y,0])),[1.02,.09,1.02]),[1,.75,.2],1);});
    draw(METAL,mat(k.R,k.p,[1,1,1]),k.heavy?[.8,.65,.3]:[.72,.75,.8],1);
    draw(CYL,mat(k.R,add(k.p,rot(k.R,[.14,.585,0])),[.2,.015,.14]),[.25,.27,.3],1);
    k.holes.forEach(function(h){
      var B=basis(rot(k.R,h.n)),p=add(k.p,rot(k.R,h.p));
      draw(DISC,mat(B,add(p,mul(B[1],.012)),[.2,1,.2]),[.02,.01,.01],0,1);
      draw(RING,mat(B,add(p,mul(B[1],.012)),[.11,.5,.11]),[.8,.82,.86],1);
    });
  });
  if(R.shield){var sx=shieldX(pt);
    draw(CUBE,mat(I,[sx,SHIELD_Y,SHIELD_Z],[1.1,.34,.12]),[.2,.25,.35],1);
    draw(CUBE,mat(I,[sx,SHIELD_Y,SHIELD_Z-.07],[.95,.07,.02]),[1,.25,.3],0,1);
    [-.68,.68].forEach(function(x){draw(CYL,mat(I,[sx+x,SHIELD_Y+.2,SHIELD_Z],[.45,.04,.45]),[.3,.9,1,.7],0,1);});
  }
  gl.depthMask(false);
  world.cans.forEach(function(k){
    if(k.p[1]>0&&k.p[1]<1&&Math.abs(k.p[0]-off)<TABLE_HW&&Math.abs(k.p[2]-TZ)<TABLE_HD)draw(DISC,mat(I,[k.p[0],.006,k.p[2]],[1.25,1,1.15]),[0,0,0,.4],0,1);
  });
  gl.depthMask(true);
  bits.forEach(function(b){if(b.juice)draw(DISC,mat(ALONG_Z,b.p,[b.size*1.4,1,b.size*1.7]),b.col,0,.75);else draw(CUBE,mat(I,b.p,[b.size,b.size,b.size]),b.col,0,1);});
  var a=angles(),aim=state==='play'?predict(a):{p:[0,1,TZ]};
  var muz=drawGun(sub(aim.p,[1.45,1.12,6]),kick,t);
  if(bullet){
    var visual=function(p){return add(p,mul(sub(muz,[0,CAMY,0]),Math.max(0,1-p[2]/TZ)));};
    bullet.trail.forEach(function(p,i){var z=.015+i*.006;draw(CUBE,mat(I,visual(p),[z,z,z*3]),[1,.6,.15,i/14],0,1);});
    draw(CYL,mat(basis(norm(bullet.v)),visual(bullet.p),[.11,.55,.11]),[1,.85,.3],0,1);
  }
  if(kick>.6){draw(CYL,mat(ALONG_Z,muz,[.6*kick,.03,.6*kick]),[WEAPONS[weapon].neon[0],WEAPONS[weapon].neon[1],WEAPONS[weapon].neon[2],.8],0,1);draw(CYL,mat(ALONG_Z,muz,[.24,.05,.24]),[1,1,1],0,1);}
  rings.forEach(function(k){c.strokeStyle='rgba(255,230,150,'+k.life+')';c.lineWidth=5*k.life;c.beginPath();c.arc(k.x,k.y,k.r,0,7);c.stroke();});
  if(state==='play'){
    var s=screen2d(aim.p);marker(c,s[0],s[1],aim.blocked?'#ffa000':'#ff1744');
    if(hintPt){var h=screen2d([hintPt[0]+off,hintPt[1],hintPt[2]]);marker(c,h[0],h[1],'#29d9ff');}
  }
  c.textAlign='center';c.shadowColor='#000';c.shadowBlur=6;
  texts.forEach(function(x){c.globalAlpha=Math.min(1,x.life*2);c.font='900 30px sans-serif';c.fillStyle=x.col;c.fillText(x.s,x.x,x.y);});
  c.globalAlpha=1;
  if(bannerT>0&&banner){c.globalAlpha=Math.min(1,bannerT);c.font='900 26px sans-serif';c.fillStyle='#ffd54f';c.fillText(banner,W/2,70);c.globalAlpha=1;}
  c.shadowBlur=0;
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
$('menuBtn').onclick=menu;
$('levelsBtn').onclick=function(){thenAd(levels);};
$('retryBtn').onclick=function(){thenAd(function(){start(level,daily);});};
$('nextBtn').onclick=function(){thenAd(function(){start(level+1,false);});};
$('playBtn').onclick=function(){start(unlocked,false);};
$('mapBtn').onclick=levels;
$('strip').onscroll=drawStrip;
$('armoryBtn').onclick=armory;
$('giftBtn').onclick=dailyReward;
$('claimBtn').onclick=function(){claim(1);};
$('doubleBtn').onclick=function(){watchAd('daily');};
$('watchAdBtn').onclick=function(){watchAd('bullet');};
$('dailyBtn').onclick=function(){start(21+today()*7919%79,true);};
$('moreBtn').onclick=function(){addCoins(-40);bought=true;bullets=1;state='play';endT=0;closeScreens();hud();};
$('skipBtn').onclick=function(){addCoins(-150);unlocked=level+1;store.set('unlocked',unlocked);start(unlocked,false);};
$('tipBtn').onclick=nextTip;
$('setBtn').onclick=settings;
$('nick').oninput=function(){nick=this.value.slice(0,14);try{localStorage.setItem('nick',nick);}catch(e){}};
$('vibBtn').onclick=function(){vibOn=vibOn?0:1;store.set('vib',vibOn);toggles();buzz(80);};
$('musicBtn').onclick=function(){musicOn=musicOn?0:1;store.set('music',musicOn);toggles();};
$('sndBtn').onclick=function(){soundOn=soundOn?0:1;store.set('sound',soundOn);toggles();};
$('howBtn').onclick=function(){Object.keys(TIPS).forEach(function(k){store.set('tip_'+k,0);});toast('Tutorial will show again');};
$('privacyBtn').onclick=function(){AndroidAds.showPrivacy();};
[].forEach.call(document.querySelectorAll('.back'),function(b){b.onclick=menu;});

var lastT=0;
function loop(now){var dt=Math.min(.033,(now-lastT)/1000)||0;lastT=now;update(dt);render();requestAnimationFrame(loop);}
var vibOn=store.get('vib',1),musicOn=store.get('music',1);
menu();dailyReward();checkNet();requestAnimationFrame(loop);
