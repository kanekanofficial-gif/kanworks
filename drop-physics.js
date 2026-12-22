(() => {
  "use strict";
  const layer=document.querySelector("#submit-transition");
  const shape=layer?.querySelector(".drop-shape");
  const check=layer?.querySelector(".drop-check");
  if(!layer||!shape||!check)return;
  const N=40,TAU=Math.PI*2;
  let points=[],startPointsArray=[],target=[],phase="idle",raf=0,last=0,elapsed=0,origin=0,startedAt=0;
  const checkPoly=[[-51,5],[-37,-9],[-14,14],[49,-48],[64,-32],[-14,45]];
  function samplePolygon(poly,count){
    const lengths=[0];let total=0;
    for(let i=0;i<poly.length;i++){const a=poly[i],b=poly[(i+1)%poly.length];total+=Math.hypot(b[0]-a[0],b[1]-a[1]);lengths.push(total);}
    return Array.from({length:count},(_,i)=>{
      const d=i/count*total;let k=0;while(k<poly.length-1&&lengths[k+1]<d)k++;
      const a=poly[k],b=poly[(k+1)%poly.length],f=(d-lengths[k])/(lengths[k+1]-lengths[k]||1);
      return {x:a[0]+(b[0]-a[0])*f,y:a[1]+(b[1]-a[1])*f};
    });
  }
  target=samplePolygon(checkPoly,N);
  function path(P){
    let s="M"+P[0].x.toFixed(2)+" "+P[0].y.toFixed(2);
    for(let i=0;i<N;i++){
      const a=P[(i-1+N)%N],b=P[i],c=P[(i+1)%N],d=P[(i+2)%N];
      s+="C"+(b.x+(c.x-a.x)/6).toFixed(2)+" "+(b.y+(c.y-a.y)/6).toFixed(2)+" "+(c.x-(d.x-b.x)/6).toFixed(2)+" "+(c.y-(d.y-b.y)/6).toFixed(2)+" "+c.x.toFixed(2)+" "+c.y.toFixed(2);
    }
    return s+"Z";
  }
  function reset(){
    points=Array.from({length:N},(_,i)=>{const a=i/N*TAU,d=((a+Math.PI*1.5+Math.PI*3)%TAU)-Math.PI;const r=92*(1+.12*Math.exp(-d*d/.32));return{x:Math.cos(a)*r,y:Math.sin(a)*r,vx:0,vy:0,a};});
    shape.setAttribute("d",path(points));shape.style.opacity="1";check.style.opacity="0";
  }
  function tick(now){
    const dt=Math.min((now-last)/16.667,2.5);last=now;elapsed=now-startedAt;
    if(phase==="idle")return;
    if(phase==="blob"){
      points.forEach(p=>{
        const desired=92*(1+.12*Math.exp(-Math.pow((((p.a+Math.PI*1.5+Math.PI*3)%TAU)-Math.PI),2)/.32))*(1+.025*Math.sin(p.a*4+elapsed*.006));
        const r=Math.hypot(p.x,p.y)||1,tx=Math.cos(p.a)*desired,ty=Math.sin(p.a)*desired;
        p.vx+=(tx-p.x)*.12*dt;p.vy+=(ty-p.y)*.12*dt;p.vx*=.82;p.vy*=.82;p.x+=p.vx*dt;p.y+=p.vy*dt;
      });
      shape.setAttribute("d",path(points));
    } else if(phase==="morph"){
      const p=Math.min((now-origin)/900,1),e=1-Math.pow(1-p,3);
      points.forEach((v,i)=>{v.x=startPointsArray[i].x+(target[i].x-startPointsArray[i].x)*e;v.y=startPointsArray[i].y+(target[i].y-startPointsArray[i].y)*e;});
      shape.setAttribute("d",path(points));
      if(p>=1){phase="wipe";origin=now;shape.style.clipPath="inset(0 0 0 0)";shape.style.transition="clip-path .52s cubic-bezier(.22,1,.36,1)";requestAnimationFrame(()=>shape.style.clipPath="inset(0 0 0 100%)");}
    } else if(phase==="wipe"&&now-origin>580){
      phase="done";layer.classList.add("is-success");check.style.opacity="1";check.style.strokeDasharray="180";check.style.strokeDashoffset="180";if(check.animate)check.animate([{strokeDashoffset:180},{strokeDashoffset:0}],{duration:420,easing:"cubic-bezier(.22,1,.36,1)",fill:"forwards"});else check.style.strokeDashoffset="0";
    }
    if(phase!=="done")raf=requestAnimationFrame(tick);
  }
  function start(){
    cancelAnimationFrame(raf);reset();phase="blob";layer.classList.remove("is-success");layer.classList.add("is-active");origin=last=startedAt=performance.now();elapsed=0;raf=requestAnimationFrame(tick);
  }
  function success(){
    if(phase==="idle")start();
    points.forEach(p=>{p.vx=0;p.vy=0;});
    startPointsArray=points.map(p=>({x:p.x,y:p.y}));
    origin=performance.now();phase="morph";cancelAnimationFrame(raf);last=origin;raf=requestAnimationFrame(tick);
  }
  function fail(){cancelAnimationFrame(raf);phase="idle";layer.classList.remove("is-active","is-success");shape.style.clipPath="";shape.style.transition="";check.style.opacity="0";}
  window.KanworksDrop={start,success,fail};
  reset();
})();
