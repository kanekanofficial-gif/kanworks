import * as THREE from "https://cdn.jsdelivr.net/npm/three@0.158.0/build/three.module.js";
import { RoomEnvironment } from "https://cdn.jsdelivr.net/npm/three@0.158.0/examples/jsm/environments/RoomEnvironment.js";

(() => {
  const host = document.querySelector(".liquid-k-mount");
  if (!host || !("WebGLRenderingContext" in window)) return;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  let renderer, frame = 0, observer, disposed = false;
  try {
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 1000);
    camera.position.set(0, 0, 310);
    renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: "high-performance" });
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.7));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.18;
    renderer.setClearColor(0x000000, 0);
    renderer.domElement.className = "liquid-k-canvas";
    renderer.domElement.setAttribute("aria-hidden", "true");
    host.appendChild(renderer.domElement);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const environment = new RoomEnvironment();
    scene.environment = pmrem.fromScene(environment, 0.04).texture;
    environment.dispose();
    pmrem.dispose();

    const shape = new THREE.Shape();
    // Пропорции знака из предоставленного референса: узкая стойка и чёткие диагонали.
    shape.moveTo(-48, -74);
    shape.lineTo(-22, -74);
    shape.lineTo(-22, -13);
    shape.lineTo(35, -74);
    shape.lineTo(58, -74);
    shape.lineTo(2, -8);
    shape.lineTo(60, 74);
    shape.lineTo(35, 74);
    shape.lineTo(-22, 13);
    shape.lineTo(-22, 74);
    shape.lineTo(-48, 74);
    shape.closePath();
    let geometry = new THREE.ExtrudeGeometry(shape, {
      depth: 20, bevelEnabled: true, bevelSegments: 8,
      steps: 2, bevelSize: 4.5, bevelThickness: 4.5, curveSegments: 12
    }).toNonIndexed();

    // Делим треугольники, чтобы деформация поверхности была плавной, а не ломала крупные грани.
    function subdivide(source) {
      const pos = source.getAttribute("position");
      const uv = source.getAttribute("uv");
      const outP = [], outU = [];
      const midpoint = (a, b) => ({
        p: [(pos.getX(a)+pos.getX(b))/2,(pos.getY(a)+pos.getY(b))/2,(pos.getZ(a)+pos.getZ(b))/2],
        u: [(uv.getX(a)+uv.getX(b))/2,(uv.getY(a)+uv.getY(b))/2]
      });
      for (let i=0;i<pos.count;i+=3) {
        const a={p:[pos.getX(i),pos.getY(i),pos.getZ(i)],u:[uv.getX(i),uv.getY(i)]};
        const b={p:[pos.getX(i+1),pos.getY(i+1),pos.getZ(i+1)],u:[uv.getX(i+1),uv.getY(i+1)]};
        const c={p:[pos.getX(i+2),pos.getY(i+2),pos.getZ(i+2)],u:[uv.getX(i+2),uv.getY(i+2)]};
        const ab=midpoint(i,i+1), bc=midpoint(i+1,i+2), ca=midpoint(i+2,i);
        for (const tri of [[a,ab,ca],[ab,b,bc],[ca,bc,c],[ab,bc,ca]]) for(const v of tri){outP.push(...v.p);outU.push(...v.u);}
      }
      const g=new THREE.BufferGeometry();
      g.setAttribute("position",new THREE.Float32BufferAttribute(outP,3));
      g.setAttribute("uv",new THREE.Float32BufferAttribute(outU,2));
      g.computeVertexNormals();
      return g;
    }
    geometry = subdivide(subdivide(geometry));
    geometry.computeVertexNormals();

    const uniforms = {
      uTime: { value: 0 },
      uPointer: { value: new THREE.Vector3(0,0,0) },
      uPointerOn: { value: 0 },
      uDrops: { value: [new THREE.Vector3(-52,42,0),new THREE.Vector3(50,12,0),new THREE.Vector3(-12,-48,0)] }
    };
    const material = new THREE.MeshPhysicalMaterial({
      color: 0xd7d7d2, metalness: 1, roughness: 0.105,
      clearcoat: 1, clearcoatRoughness: 0.06,
      envMapIntensity: 2.15
    });
    material.onBeforeCompile = shader => {
      shader.uniforms.uTime = uniforms.uTime;
      shader.uniforms.uPointer = uniforms.uPointer;
      shader.uniforms.uPointerOn = uniforms.uPointerOn;
      shader.vertexShader = shader.vertexShader.replace("#include <common>", `#include <common>
        uniform float uTime; uniform vec3 uPointer; uniform float uPointerOn;
        float kwWave(vec3 p){
          return sin(p.x*0.075+uTime*1.25)*0.8
            + sin(p.y*0.061-uTime*0.92)*0.55
            + sin((p.x+p.y)*0.038+uTime*0.72)*0.45;
        }`);
      shader.vertexShader = shader.vertexShader.replace("#include <begin_vertex>", `#include <begin_vertex>
        float wave = kwWave(position);
        float d = distance(position.xy, uPointer.xy);
        float cursor = exp(-d*d/1450.0) * uPointerOn;
        transformed += objectNormal * (wave*1.35 + cursor*7.0);
        transformed.z += cursor*2.2;`);
    };
    const logo = new THREE.Mesh(geometry, material);
    logo.rotation.x = -0.035;
    scene.add(logo);

    const rim = new THREE.PointLight(0xffffff, 95, 420);
    rim.position.set(-120, 130, 150); scene.add(rim);
    const edge = new THREE.PointLight(0x9a9a9a, 55, 350);
    edge.position.set(125, -80, 95); scene.add(edge);
    const front = new THREE.DirectionalLight(0xffffff, 2.2);
    front.position.set(0, 0, 220); scene.add(front);

    const dropMaterial = new THREE.MeshPhysicalMaterial({color:0xe4e4df,metalness:1,roughness:.085,clearcoat:1,clearcoatRoughness:.04,envMapIntensity:2});
    const dropGeometry = new THREE.SphereGeometry(1,24,18);
    const drops = [];
    const dripAnchors = [
      {x:-29,y:28,size:3.0,speed:.52,phase:0.2},
      {x:42,y:7,size:2.5,speed:.68,phase:1.9},
      {x:5,y:-31,size:2.8,speed:.58,phase:3.7}
    ];
    dripAnchors.forEach((a)=>{
      const mesh=new THREE.Mesh(dropGeometry,dropMaterial);
      mesh.scale.set(a.size,a.size*1.35,a.size);
      mesh.position.set(a.x,a.y,13);
      scene.add(mesh);
      drops.push({mesh,anchor:a,vy:0,travel:0});
    });
    const rippleMaterial = new THREE.MeshBasicMaterial({color:0xe7e7e2,transparent:true,opacity:0,side:THREE.DoubleSide,depthWrite:false});
    const ripples = [0,1].map((i)=>{
      const mesh=new THREE.Mesh(new THREE.RingGeometry(2.2,2.8,48),rippleMaterial.clone());
      mesh.position.set(4,-83,8.5+i*.1);
      mesh.scale.setScalar(.2);
      scene.add(mesh);
      return {mesh,age:i===0?0:0.55};
    });

    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    const plane = new THREE.Plane(new THREE.Vector3(0,0,1),0);
    const hit = new THREE.Vector3();
    let pointerActive=false, px=0, py=0;
    const onPointer = event => {
      const rect=renderer.domElement.getBoundingClientRect();
      pointer.x=((event.clientX-rect.left)/rect.width)*2-1;
      pointer.y=-((event.clientY-rect.top)/rect.height)*2+1;
      raycaster.setFromCamera(pointer,camera);
      if(raycaster.ray.intersectPlane(plane,hit)){px=hit.x;py=hit.y;pointerActive=true;}
    };
    const onLeave=()=>{pointerActive=false;};
    renderer.domElement.addEventListener("pointermove",onPointer,{passive:true});
    renderer.domElement.addEventListener("pointerleave",onLeave);

    function resize(){
      if(disposed)return;
      const w=Math.max(1,host.clientWidth),h=Math.max(1,host.clientHeight);
      renderer.setSize(w,h,false);
      camera.aspect=w/h; camera.updateProjectionMatrix();
      const scale=Math.min(w/250,h/280,0.82);
      logo.scale.setScalar(scale);
      logo.position.y=0;
    }
    observer=new ResizeObserver(resize); observer.observe(host); resize();

    const clock=new THREE.Clock();
    const render=()=>{
      if(disposed)return;
      const t=clock.getElapsedTime();
      uniforms.uTime.value=t;
      uniforms.uPointer.value.set(px,py,0);
      uniforms.uPointerOn.value += (((pointerActive&&!reduced)?1:0)-uniforms.uPointerOn.value)*.08;
      logo.rotation.y=reduced?-.08:Math.sin(t*.36)*.075+(pointerActive?px*.0008:0);
      logo.rotation.z=reduced?0:Math.sin(t*.23)*.018;
      logo.position.x=reduced?0:Math.sin(t*.31)*2.2;
      if(!reduced){
        drops.forEach(d=>{
          d.vy+=.012*d.anchor.speed;
          d.travel+=d.vy;
          d.mesh.position.x=d.anchor.x+Math.sin(t*.8+d.anchor.phase)*1.4;
          d.mesh.position.y=d.anchor.y-d.travel;
          d.mesh.scale.set(d.anchor.size*(1+Math.min(d.vy*.08,.12)),d.anchor.size*(1.2+Math.min(d.vy*.34,.8)),d.anchor.size);
          if(d.travel>76){d.travel=0;d.vy=0;}
        });
        ripples.forEach((r,i)=>{
          r.age+=.012;
          if(r.age>1.15)r.age=0;
          const p=r.age/1.15;
          r.mesh.scale.setScalar(.2+p*4.2);
          r.mesh.material.opacity=(1-p)*.24;
        });
      } else {
        drops.forEach(d=>d.mesh.position.set(d.anchor.x,d.anchor.y,13));
      }
      renderer.render(scene,camera);
      host.classList.add("is-ready");
      if(!reduced)frame=requestAnimationFrame(render);
    };
    render();
    if(reduced) return;
    document.addEventListener("visibilitychange",()=>{
      if(document.hidden){cancelAnimationFrame(frame);}
      else if(!disposed){clock.start();render();}
    });
    window.addEventListener("pagehide",()=>{
      disposed=true;cancelAnimationFrame(frame);observer?.disconnect();
      renderer.domElement.removeEventListener("pointermove",onPointer);
      renderer.domElement.removeEventListener("pointerleave",onLeave);
      geometry.dispose();dropGeometry.dispose();ripples.forEach(r=>{r.mesh.geometry.dispose();r.mesh.material.dispose();});material.dispose();dropMaterial.dispose();renderer.dispose();
    },{once:true});
  } catch(error) {
    console.warn("KANWORKS liquid K fallback:",error);
    if(renderer){renderer.dispose();renderer.domElement.remove();}
    host.classList.remove("is-ready");
    host.classList.add("is-fallback");
  }
})();
