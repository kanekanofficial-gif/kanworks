(() => {
  "use strict";
  const layer=document.querySelector("#submit-transition");
  const svg=layer?.querySelector(".transition-symbol");
  const shape=layer?.querySelector(".drop-shape");
  const check=layer?.querySelector(".drop-check");
  if(!layer||!svg||!shape||!check)return;
  const N=40,TAU=Math.PI*2,R=96;
  let points=[],phase="idle",raf=0,last=0,elapsed=0,morphAt=0,startPoints=[],callback=null;
  const checkPoly=[[-52,6],[-14,42],[58,-40],[70,-27],[-14,58],[-63,17]];
  function sample(poly,count){
    const lengths=[0];let total=0;
    poly.forEach((p,i)=>{const q=poly[(i+1)%poly.length];total+=Math.hypot(q[0]-p[0],q[1]-p[1]);lengths.push(total);});
    return Array.from({length:count},(_,i)=>{const d=i/count*total;let k=0;while(k<poly.length-1&&lengths[k+1]<d)k++;const a=poly[k],b=poly[(k+1)%poly.length],f=(d-lengths[k])/(lengths[k+1]-lengths[k]||1);return{x:a[0]+(b[0]-a[0])*f,y:a[1]+(b[1]-a[1])*f};});
  }
  const target=sample(checkPoly,N);
  function path(P){let s="M"+P[0].x.toFixed(2)+" "+P[0].y.toFixed(2);for(let i=0;i<N;i++){const a=P[(i-1+N)%N],b=P[i],c=P[(i+1)%N],d=P[(i+2)%N];s+="C"+(b.x+(c.x-a.x)/6).toFixed(2)+" "+(b.y+(c.y-a.y)/6).toFixed(2)+" "+(c.x-(d.x-b.x)/6).toFixed(2)+" "+(c.y-(d.y-b.y)/6).toFixed(2)+" "+c.x.toFixed(2)+" "+c.y.toFixed(2);}return s+"Z";}
  function reset(){
    points=Array.from({length:N},(_,i)=>{const a=i/N*TAU,d=((a+Math.PI*1.5+Math.PI*3)%TAU)-Math.PI;const r=R*(1+.10*Math.exp(-d*d/(2*.42*.42)));return{x:Math.cos(a)*r,y:Math.sin(a)*r,vx:0,vy:0,a,r};});
    shape.setAttribute("d",path(points));shape.style.opacity="1";shape.style.clipPath="";shape.style.filter="";check.style.opacity="0";check.style.strokeDashoffset="180";
  }
  function tick(now){
    const dt=Math.min((now-last)/16.667,2.5),seconds=(now-last)/1000;last=now;elapsed+=seconds;
    if(phase==="blob"){
      points.forEach(p=>{
        const q=.045+.012*Math.sin(elapsed*2.2),r=p.r*(1+q*(.6*Math.sin(3*p.a+elapsed*4.6)+.4*Math.sin(5*p.a-elapsed*3.4)));
        const tx=Math.cos(p.a)*r,ty=Math.sin(p.a)*r;
        p.vx+=(tx-p.x)*.16*dt;p.vy+=(ty-p.y)*.16*dt;
        p.vx*=Math.pow(.84,dt);p.vy*=Math.pow(.84,dt);p.x+=p.vx*dt;p.y+=p.vy*dt;
      });
      points.forEach((p,i)=>{const a=points[(i+N-1)%N],b=points[(i+1)%N];p.x+=( (a.x+b.x)/2-p.x)*.10*dt;p.y+=((a.y+b.y)/2-p.y)*.10*dt;});
      shape.setAttribute("d",path(points));
    } else if(phase==="morph"){
      const p=Math.min((now-morphAt)/1180,1);
      points.forEach((v,i)=>{const delay=i/N*260,k=Math.max(0,Math.min(1,(now-morphAt-delay)/850)),e=1-Math.pow(1-k,3);v.x=startPoints[i].x+(target[i].x-startPoints[i].x)*e;v.y=startPoints[i].y+(target[i].y-startPoints[i].y)*e;});
      shape.setAttribute("d",path(points));
      if(p>=1){phase="wipe";const animation=shape.animate([{clipPath:"inset(0 0 0 0)"},{clipPath:"inset(0 0 0 100%)"}],{duration:620,easing:"cubic-bezier(.22,1,.36,1)",fill:"forwards"});animation.onfinish=()=>{shape.style.opacity="0";check.style.opacity="1";check.style.strokeDasharray="180";check.style.strokeDashoffset="180";if(check.animate)check.animate([{strokeDashoffset:180},{strokeDashoffset:0}],{duration:440,easing:"cubic-bezier(.22,1,.36,1)",fill:"forwards"}).onfinish=complete;else{check.style.strokeDashoffset="0";complete();}};}
    }
    if(phase==="blob"||phase==="morph")raf=requestAnimationFrame(tick);
  }
  function complete(){phase="done";layer.classList.add("is-success");if(typeof callback==="function"){const fn=callback;callback=null;fn();}}
  function start(){cancelAnimationFrame(raf);callback=null;reset();phase="blob";layer.classList.remove("is-success");layer.classList.add("is-active");elapsed=0;last=performance.now();raf=requestAnimationFrame(tick);}
  function success(onComplete){if(phase==="idle"||phase==="done")start();callback=typeof onComplete==="function"?onComplete:null;startPoints=points.map(p=>({x:p.x,y:p.y}));phase="morph";morphAt=last=performance.now();cancelAnimationFrame(raf);raf=requestAnimationFrame(tick);}
  function fail(){cancelAnimationFrame(raf);phase="idle";callback=null;layer.classList.remove("is-active","is-success");shape.style.clipPath="";shape.style.opacity="1";check.style.opacity="0";}
  window.KanworksDrop={start,success,fail};
  reset();
})();