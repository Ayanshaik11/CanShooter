// Level layout and knock-down rules (no drawing here, so it can be tested in Node).
var CW = 1.0, CH = 1.2, GAP = 1.05, TOTAL_LEVELS = 100;
function rng(seed){ return function(){ seed = (seed*16807) % 2147483647; return (seed-1)/2147483646; }; }
function shape(type, size){
  var rows = [];
  if(type==='pyramid') for(var r=0;r<size;r++) rows.push(size-r);
  if(type==='tower')   for(var r=0;r<size;r++) rows.push(1);
  if(type==='wall2')   for(var r=0;r<size;r++) rows.push(2);
  if(type==='wall3')   for(var r=0;r<size;r++) rows.push(3);
  return {rows:rows, width:rows[0]};
}
function makeLevel(n){
  var rand = rng(n*7919+13);
  var groups = n<=3 ? 1 : n<=12 ? 2 : n<=30 ? (n%3===0?3:2) : (n%4===0?2:3);
  var pool;
  if(n===1) pool=[['pyramid',2]];
  else if(n===2) pool=[['pyramid',3]];
  else if(n===3) pool=[['pyramid',4]];
  else if(n<=12) pool=[['pyramid',2],['pyramid',3],['tower',2],['tower',3],['wall2',2]];
  else if(n<=40) pool=[['pyramid',2],['pyramid',3],['tower',3],['wall2',2],['wall2',3],['wall3',2]];
  else pool=[['pyramid',3],['pyramid',3],['tower',3],['wall2',3],['wall3',2],['wall3',3]];
  if(n>12 && groups===2) pool=pool.concat([['pyramid',4]]);
  var shapes=[], width=0;
  for(var g=0;g<groups;g++){
    var p=pool[Math.floor(rand()*pool.length)], s=shape(p[0],p[1]);
    shapes.push(s); width+=s.width*GAP;
  }
  var spare = Math.max(0, 11 - width), gap = groups>1 ? Math.min(2.2, 0.7+spare/groups) : 0;
  var total = width + gap*(groups-1), x = -total/2, cans=[];
  shapes.forEach(function(s,g){
    s.rows.forEach(function(count,r){
      for(var i=0;i<count;i++)
        cans.push({g:g, row:r, x:x+s.width*GAP/2+(i-(count-1)/2)*GAP, y:r*CH, down:false, color:(g+r+n)%5});
    });
    x += s.width*GAP + gap;
  });
  return {
    n:n, cans:cans,
    sway: n<=10 ? 0 : Math.min(0.32, 0.06+(n-10)*0.003),          // hand shake
    move: n<=30 ? 0 : Math.min(Math.max(0,(12-total)/2), 0.3+(n-30)*0.012), // sliding cans
    speed: 0.8 + Math.max(0,n-30)*0.012
  };
}
function touching(a,b){
  if(a.g!==b.g) return false;
  var dx=Math.abs(a.x-b.x), dr=Math.abs(a.row-b.row);
  return (dr===0 && dx<1.2) || (dr===1 && dx<0.8);
}
function canAt(cans,x,y){
  for(var i=0;i<cans.length;i++){ var c=cans[i];
    if(!c.down && Math.abs(x-c.x)<=CW*0.53 && y>=c.y && y<c.y+CH) return c; }
  return null;
}
// Hit can falls, shock travels two cans outward, then anything unsupported falls.
function knock(cans, hit){
  var fallen=[hit]; hit.down=true; var front=[hit];
  for(var hop=0;hop<2;hop++){
    var next=[];
    front.forEach(function(a){ cans.forEach(function(b){
      if(!b.down && touching(a,b)){ b.down=true; next.push(b); fallen.push(b); } }); });
    front=next;
  }
  var changed=true;
  while(changed){ changed=false;
    cans.forEach(function(c){
      if(c.down || c.row===0) return;
      var lost=cans.some(function(s){ return s.g===c.g && s.row===c.row-1 && Math.abs(s.x-c.x)<0.8 && s.down; });
      if(lost){ c.down=true; fallen.push(c); changed=true; }
    });
  }
  return fallen;
}
if(typeof module!=='undefined') module.exports={makeLevel:makeLevel,knock:knock,canAt:canAt,CW:CW,CH:CH,TOTAL_LEVELS:TOTAL_LEVELS};
