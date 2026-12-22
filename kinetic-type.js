(() => {
  "use strict";
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const targets = document.querySelectorAll(".hero h1, .intro h2, .section-heading h2, .contact h2, .dialog-shell h2");
  if (!targets.length || reduce) return;
  const chars = [];
  const headings = [];
  const morphs = [];
  let mx=0,my=0,lastMove=0,scrollY=window.scrollY,scrollVelocity=0,raf=0,running=false,lastT=0;
  const cfg={radius:155,pull:.13,max:10,tilt:7,spring:.105,damp:.79,couple:.045,parallax:.026,maxParallax:17};
  function wrapTextNodes(node){
    [...node.childNodes].forEach(child=>{
      if(child.nodeType===3){
        const text=child.nodeValue;
        if(!text || !text.trim()){return;}
        const frag=document.createDocumentFragment();
        [...text].forEach(ch=>{
          const span=document.createElement("span");
          span.className="kw-letter";span.textContent=ch;
          if(ch===" ")span.classList.add("kw-space");
          frag.appendChild(span);
        });
        child.replaceWith(frag);
      } else if(child.nodeType===1 && child.tagName!=="BR" && !child.classList.contains("kw-letter")) wrapTextNodes(child);
    });
  }
  targets.forEach(el=>{
    const label=el.textContent.replace(/\s+/g," ").trim();
    el.setAttribute("aria-label",label);
    wrapTextNodes(el);
    const list=[...el.querySelectorAll(".kw-letter")];
    let prev=null;
    list.forEach(span=>{
      const c={el:span,x:0,y:0,vx:0,vy:0,rot:0,vr:0,px:0,py:0,prev,next:null};
      if(prev){prev.next=c;c.prev=prev;} prev=c; chars.push(c);
    });
    headings.push({el,oy:0,vy:0,pageY:0});
  });
  function ring(points){let s="M"+points[0][0].toFixed(2)+" "+points[0][1].toFixed(2);for(let i=0;i<points.length;i++){const p0=points[(i-1+points.length)%points.length],p1=points[i],p2=points[(i+1)%points.length],p3=points[(i+2)%points.length];s+="C"+(p1[0]+(p2[0]-p0[0])/6).toFixed(2)+" "+(p1[1]+(p2[1]-p0[1])/6).toFixed(2)+" "+(p2[0]-(p3[0]-p1[0])/6).toFixed(2)+" "+(p2[1]-(p3[1]-p1[1])/6).toFixed(2)+" "+p2[0].toFixed(2)+" "+p2[1].toFixed(2);}return s+"Z";}
  function oPath(amp,phase){const outer=[],inner=[];for(let i=0;i<32;i++){const a=i/32*Math.PI*2,mo=1+amp*Math.sin(2*a+phase),mi=1+amp*Math.sin(2*a+phase+.9);outer.push([50+40*mo*Math.cos(a),50+40*mo*Math.sin(a)]);inner.push([50+21*mi*Math.cos(a),50+21*mi*Math.sin(a)]);}return ring(outer)+" "+ring(inner);}
  document.querySelectorAll(".kw-o-slot").forEach(el=>{const path=el.querySelector("path");if(!path)return;path.setAttribute("d",oPath(0,0));morphs.push({el,path,amp:0,v:0,phase:0,px:0,py:0});});
  function measure(){
    morphs.forEach(m=>{const r=m.el.getBoundingClientRect();m.px=r.left+scrollX+r.width/2;m.py=r.top+scrollY+r.height/2;});
    chars.forEach(c=>{const r=c.el.getBoundingClientRect();c.px=r.left+scrollX+r.width/2;c.py=r.top+scrollY+r.height/2;});
    headings.forEach(h=>{const r=h.el.getBoundingClientRect();h.pageY=r.top+scrollY+r.height/2;});
  }
  measure();document.fonts?.ready?.then(measure);
  function wake(){if(running)return;running=true;lastT=performance.now();raf=requestAnimationFrame(step);}
  addEventListener("pointermove",e=>{mx=e.clientX;my=e.clientY;lastMove=performance.now();wake();},{passive:true});
  addEventListener("scroll",()=>wake(),{passive:true});
  addEventListener("resize",()=>{measure();wake();},{passive:true});
  function step(now){
    const dt=Math.min((now-lastT)/16.667,2.5);lastT=now;
    const sy=window.scrollY,dv=sy-scrollY;scrollY=sy;scrollVelocity=scrollVelocity*.8+dv*.2;
    const idle=now-lastMove>1100;let active=false;
    headings.forEach(h=>{
      const target=Math.max(-cfg.maxParallax,Math.min(cfg.maxParallax,-(h.pageY-sy-innerHeight*.5)*cfg.parallax));
      h.vy+=(target-h.oy)*.055*dt;h.vy*=.83;h.oy+=h.vy*dt;
      h.el.style.setProperty("--kw-heading-y",h.oy.toFixed(2)+"px");
      if(Math.abs(h.vy)+Math.abs(h.oy)>.015)active=true;
    });
    morphs.forEach(m=>{let force=0;if(!idle){const dx=mx-m.px,dy=my-(m.py-sy),dist=Math.hypot(dx,dy);if(dist<cfg.radius){const f=1-dist/cfg.radius;force=f*f*(3-2*f);}}m.v+=(force*.07-m.amp)*.10*dt;m.v*=.86;m.amp+=m.v*dt;m.phase+=dt*.09;if(Math.abs(m.amp)>.0015||Math.abs(m.v)>.0008){m.path.setAttribute("d",oPath(m.amp,m.phase*3.1));active=true;}});
    chars.forEach(c=>{
      let tx=0,ty=0,tr=0;
      if(!idle){
        const dx=mx-c.px,dy=my-(c.py-sy),dist=Math.hypot(dx,dy);
        if(dist<cfg.radius){const f=(1-dist/cfg.radius)**2*(3-2*(1-dist/cfg.radius));tx=Math.max(-cfg.max,Math.min(cfg.max,dx*cfg.pull*f));ty=Math.max(-cfg.max*.8,Math.min(cfg.max*.8,dy*cfg.pull*f));tr=Math.max(-cfg.tilt,Math.min(cfg.tilt,dx*.035*f));}
      }
      if(c.prev){c.vx+=(c.prev.x-c.x)*cfg.couple*dt;c.vy+=(c.prev.y-c.y)*cfg.couple*dt;}
      if(c.next){c.vx+=(c.next.x-c.x)*cfg.couple*dt;c.vy+=(c.next.y-c.y)*cfg.couple*dt;}
      c.vx+=(tx-c.x)*cfg.spring*dt;c.vy+=(ty-c.y)*cfg.spring*dt;
      c.vx*=Math.pow(cfg.damp,dt);c.vy*=Math.pow(cfg.damp,dt);c.x+=c.vx*dt;c.y+=c.vy*dt;
      c.vr+=(tr-c.rot)*cfg.spring*dt;c.vr*=Math.pow(cfg.damp,dt);c.rot+=c.vr*dt;
      c.el.style.transform=`translate3d(${c.x.toFixed(2)}px,${c.y.toFixed(2)}px,0) rotate(${c.rot.toFixed(2)}deg)`;
      if(Math.abs(c.x)+Math.abs(c.y)+Math.abs(c.vx)+Math.abs(c.vy)+Math.abs(c.rot)>.025)active=true;
    });
    if(active || !idle){raf=requestAnimationFrame(step);}else{running=false;}
  }
})();
