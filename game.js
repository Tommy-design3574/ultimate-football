(() => {
  const canvas = document.getElementById('pitch');
  const ctx = canvas.getContext('2d');
  const homeScoreEl = document.getElementById('homeScore');
  const awayScoreEl = document.getElementById('awayScore');
  const clockEl = document.getElementById('clock');
  const toast = document.getElementById('toast');
  const pauseOverlay = document.getElementById('pauseOverlay');
  const goalOverlay = document.getElementById('goalOverlay');
  const goalText = document.getElementById('goalText');
  const statusEl = document.getElementById('status');

  const W = 960, H = 540;
  canvas.width = W; canvas.height = H;
  const field = {x:38,y:28,w:884,h:484};
  const home = [], away = [];
  let scoreH=0, scoreA=0, elapsed=0, paused=false, ended=false, goalTimer=0;
  let last=performance.now(), move={x:0,y:0}, sprint=false;
  const ball={x:W/2,y:H/2,vx:0,vy:0,r:8,owner:null};
  const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
  const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
  const makePlayer=(team,x,y,n)=>({team,x,y,homeX:x,homeY:y,vx:0,vy:0,r:13,n,hasBall:false});
  // User's team attacks to the right; AI team attacks to the left.
  [[170,270],[260,130],[260,410],[390,210],[390,330]].forEach((p,i)=>home.push(makePlayer('home',...p,i)));
  [[790,270],[700,130],[700,410],[570,210],[570,330]].forEach((p,i)=>away.push(makePlayer('away',...p,i)));
  let active=home[0]; active.hasBall=true; ball.owner=active; ball.x=active.x; ball.y=active.y;

  function drawPitch(){
    ctx.fillStyle='#187447'; ctx.fillRect(0,0,W,H);
    const stripes=12;
    for(let i=0;i<stripes;i++){ctx.fillStyle=i%2?'#1b7b4b':'#208351';ctx.fillRect(field.x+i*field.w/stripes,field.y,field.w/stripes,field.h);}
    ctx.strokeStyle='#d9f6df';ctx.lineWidth=3;ctx.globalAlpha=.78;
    ctx.strokeRect(field.x,field.y,field.w,field.h);
    ctx.beginPath();ctx.moveTo(W/2,field.y);ctx.lineTo(W/2,field.y+field.h);ctx.stroke();
    ctx.beginPath();ctx.arc(W/2,H/2,76,0,Math.PI*2);ctx.stroke();
    ctx.fillStyle='#d9f6df';ctx.beginPath();ctx.arc(W/2,H/2,4,0,Math.PI*2);ctx.fill();
    // Penalty areas and goal boxes
    [field.x,field.x+field.w-150].forEach((x,i)=>{ctx.strokeRect(x,165,150,210);ctx.strokeRect(i?x:x,215,55,110);});
    ctx.fillStyle='#d9f6df';ctx.fillRect(field.x-12,225,12,90);ctx.fillRect(field.x+field.w,225,12,90);
    ctx.globalAlpha=1;
  }
  function drawPlayer(p){
    ctx.save();ctx.translate(p.x,p.y);
    ctx.fillStyle='#07160f55';ctx.beginPath();ctx.ellipse(2,10,15,7,0,0,Math.PI*2);ctx.fill();
    ctx.fillStyle=p.team==='home'?'#278bff':'#f04c58';
    ctx.beginPath();ctx.arc(0,0,p.r,0,Math.PI*2);ctx.fill();
    ctx.lineWidth=p===active?4:2;ctx.strokeStyle=p===active?'#e7ff9a':'#f4fff8';ctx.stroke();
    ctx.fillStyle='#fff';ctx.font='bold 11px sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(String(p.n+1),0,1);
    ctx.restore();
  }
  function drawBall(){
    ctx.save();ctx.fillStyle='#06150d66';ctx.beginPath();ctx.ellipse(ball.x+3,ball.y+7,9,4,0,0,Math.PI*2);ctx.fill();
    ctx.fillStyle='#fff';ctx.beginPath();ctx.arc(ball.x,ball.y,ball.r,0,Math.PI*2);ctx.fill();
    ctx.strokeStyle='#18241d';ctx.lineWidth=1.5;ctx.beginPath();ctx.moveTo(ball.x-5,ball.y-3);ctx.lineTo(ball.x+4,ball.y+4);ctx.moveTo(ball.x+4,ball.y-5);ctx.lineTo(ball.x-4,ball.y+5);ctx.stroke();ctx.restore();
  }
  function render(){ctx.clearRect(0,0,W,H);drawPitch();[...home,...away].forEach(drawPlayer);drawBall();}
  function showToast(message){toast.textContent=message;toast.classList.remove('fade');clearTimeout(showToast.t);showToast.t=setTimeout(()=>toast.classList.add('fade'),1500);}
  function setOwner(p){if(ball.owner)ball.owner.hasBall=false;ball.owner=p;if(p){p.hasBall=true;ball.vx=ball.vy=0;ball.x=p.x;ball.y=p.y;}}
  function nearest(list,point){return list.reduce((best,p)=>dist(p,point)<dist(best,point)?p:best,list[0]);}
  function switchPlayer(){const next=nearest(home.filter(p=>p!==active),ball);active.hasBall=false;active=next;showToast('PLAYER '+(active.n+1));}
  function passBall(){if(paused||ended)return;const mates=home.filter(p=>p!==active);const target=mates.reduce((best,p)=>{const s=(W-p.x)*.5-Math.abs(p.y-active.y);return s>best.s?{p,s}:best;},{p:mates[0],s:-Infinity}).p;setOwner(null);const dx=target.x-ball.x,dy=target.y-ball.y,len=Math.hypot(dx,dy)||1;ball.vx=dx/len*430;ball.vy=dy/len*430;showToast('PASS!');}
  function shootBall(){if(paused||ended)return;if(ball.owner!==active&&dist(active,ball)>28){showToast('GET CLOSER TO THE BALL');return;}setOwner(null);ball.vx=690;ball.vy=(H/2-ball.y)*.65+(Math.random()-.5)*95;showToast('SHOT!');}
  function tackle(){if(paused||ended)return;const foe=nearest(away,active);if(dist(foe,active)<42){if(Math.random()<.72){setOwner(active);showToast('CLEAN TACKLE!');}else showToast('MISSED TACKLE');}else showToast('MOVE CLOSER TO OPPONENT');}
  function goal(team){if(team==='home'){scoreH++;homeScoreEl.textContent=scoreH;goalText.textContent='UNITED SCORES';}else{scoreA++;awayScoreEl.textContent=scoreA;goalText.textContent='RANGERS SCORES';}goalOverlay.classList.remove('hidden');statusEl.textContent='GOAL — KICK OFF';goalTimer=2.1;setOwner(null);ball.x=W/2;ball.y=H/2;ball.vx=ball.vy=0;home.forEach((p,i)=>{p.x=p.homeX;p.y=p.homeY;p.hasBall=false;});away.forEach(p=>{p.x=p.homeX;p.y=p.homeY;p.hasBall=false;});active=home[0];}
  function update(dt){
    if(paused||ended)return;
    elapsed+=dt;clockEl.textContent=String(Math.floor(elapsed/60)).padStart(2,'0')+':'+String(Math.floor(elapsed%60)).padStart(2,'0');
    if(goalTimer>0){goalTimer-=dt;if(goalTimer<=0){goalOverlay.classList.add('hidden');setOwner(active);statusEl.textContent='MATCH IN PROGRESS';}return;}
    const speed=sprint?245:170;
    active.x=clamp(active.x+move.x*speed*dt,field.x+14,field.x+field.w-14);
    active.y=clamp(active.y+move.y*speed*dt,field.y+14,field.y+field.h-14);
    // Keep teammates in useful supporting positions.
    home.forEach(p=>{if(p===active)return;const tx=p.homeX+(ball.x-W/2)*.12,ty=p.homeY+(ball.y-H/2)*.12;p.x+=(tx-p.x)*dt*.55;p.y+=(ty-p.y)*dt*.55;});
    // Simple opposing AI: pressure the ball carrier and move forward when in possession.
    away.forEach((p,i)=>{const target=ball.owner&&ball.owner.team==='away'?{x:p.homeX-100,y:p.homeY}:{x:ball.x+(i%2?18:-18),y:ball.y+(i-2)*11};const dx=target.x-p.x,dy=target.y-p.y,len=Math.hypot(dx,dy)||1;const v=ball.owner&&ball.owner.team==='away'?70:95;p.x+=dx/len*v*dt;p.y+=dy/len*v*dt;p.x=clamp(p.x,field.x+10,field.x+field.w-10);p.y=clamp(p.y,field.y+10,field.y+field.h-10);});
    if(ball.owner){ball.x=ball.owner.x+(ball.owner.team==='home'?13:-13);ball.y=ball.owner.y+5;}else{ball.x+=ball.vx*dt;ball.y+=ball.vy*dt;ball.vx*=Math.pow(.985,dt*60);ball.vy*=Math.pow(.985,dt*60);if(ball.y<field.y+8||ball.y>field.y+field.h-8)ball.vy*=-.72;
      const all=[...home,...away];const catcher=all.find(p=>dist(p,ball)<p.r+ball.r+3);if(catcher&&Math.hypot(ball.vx,ball.vy)<380)setOwner(catcher);
      if(ball.x<field.x-10){if(ball.y>225&&ball.y<315)goal('away');else{ball.x=field.x+5;ball.vx=Math.abs(ball.vx)*.6;}}
      if(ball.x>field.x+field.w+10){if(ball.y>225&&ball.y<315)goal('home');else{ball.x=field.x+field.w-5;ball.vx=-Math.abs(ball.vx)*.6;}}
    }
    // Opponent wins possession if close to a loose ball.
    if(!ball.owner){const opp=away.find(p=>dist(p,ball)<p.r+ball.r+2);if(opp&&Math.hypot(ball.vx,ball.vy)<210)setOwner(opp);}
  }
  function loop(now){const dt=Math.min((now-last)/1000,.04);last=now;update(dt);render();requestAnimationFrame(loop);}requestAnimationFrame(loop);

  const joy=document.getElementById('joystick'),stick=document.getElementById('stick');let joyPointer=null;
  function joyMove(e){const r=joy.getBoundingClientRect(),cx=r.left+r.width/2,cy=r.top+r.height/2;let dx=e.clientX-cx,dy=e.clientY-cy;const max=r.width*.34,len=Math.hypot(dx,dy);if(len>max){dx=dx/len*max;dy=dy/len*max;}move={x:dx/max,y:dy/max};stick.style.transform=`translate(${dx}px,${dy}px)`;}
  joy.addEventListener('pointerdown',e=>{joyPointer=e.pointerId;joy.setPointerCapture(e.pointerId);joyMove(e);});
  joy.addEventListener('pointermove',e=>{if(e.pointerId===joyPointer)joyMove(e);});
  function joyEnd(e){if(e.pointerId!==joyPointer)return;joyPointer=null;move={x:0,y:0};stick.style.transform='translate(0,0)';}
  joy.addEventListener('pointerup',joyEnd);joy.addEventListener('pointercancel',joyEnd);
  const bind=(id,fn)=>document.getElementById(id).addEventListener('pointerdown',e=>{e.preventDefault();fn();});
  bind('passBtn',passBall);bind('shootBtn',shootBall);bind('tackleBtn',tackle);bind('sprintBtn',()=>{sprint=true;});document.getElementById('sprintBtn').addEventListener('pointerup',()=>sprint=false);document.getElementById('sprintBtn').addEventListener('pointercancel',()=>sprint=false);
  bind('pauseBtn',()=>{paused=true;pauseOverlay.classList.remove('hidden');statusEl.textContent='MATCH PAUSED';});
  bind('resumeBtn',()=>{paused=false;pauseOverlay.classList.add('hidden');statusEl.textContent='MATCH IN PROGRESS';});
  bind('restartBtn',()=>{scoreH=scoreA=0;elapsed=0;homeScoreEl.textContent=awayScoreEl.textContent='0';clockEl.textContent='00:00';home.forEach(p=>{p.x=p.homeX;p.y=p.homeY;});away.forEach(p=>{p.x=p.homeX;p.y=p.homeY;});active=home[0];setOwner(active);paused=false;goalOverlay.classList.add('hidden');pauseOverlay.classList.add('hidden');statusEl.textContent='MATCH IN PROGRESS';showToast('NEW MATCH — KICK OFF');});
  canvas.addEventListener('pointerdown',e=>{if(paused||ended)return;const r=canvas.getBoundingClientRect(),x=(e.clientX-r.left)/r.width*W,y=(e.clientY-r.top)/r.height*H;if(dist(active,{x,y})>65)switchPlayer();});
  document.addEventListener('keydown',e=>{if(e.key==='ArrowUp'||e.key==='w')move.y=-1;if(e.key==='ArrowDown'||e.key==='s')move.y=1;if(e.key==='ArrowLeft'||e.key==='a')move.x=-1;if(e.key==='ArrowRight'||e.key==='d')move.x=1;if(e.key===' '){e.preventDefault();shootBall();}if(e.key==='p')paused=!paused;});
  document.addEventListener('keyup',e=>{if(['ArrowUp','ArrowDown','w','s'].includes(e.key))move.y=0;if(['ArrowLeft','ArrowRight','a','d'].includes(e.key))move.x=0;});
  showToast('KICK OFF! MOVE TO PLAY');
})();
