// Parametric dress form. All coordinates are in metres; cloth length is
// distributed between front pleats and the fall behind the left shoulder.
const {sin,cos,PI} = Math;
function build(T, spec, fabric, form) {
  const model = new T.Group();
  const length = Math.min(9,Math.max(3,parseFloat(spec.length)||5.5));
  const extra = length-5.5;
  const silk = /silk|satin/i.test(spec.fabric);
  const material = (color,roughness=.8,metalness=0) =>
    new T.MeshStandardMaterial({color,roughness,metalness,side:T.DoubleSide});
  const clay = material(0x3d4044,.43,.18);
  const gold = material(Jury.swatchColour(spec.border)||"#d8a34e",.34,.42);
  const body = material(Jury.swatchColour(spec.body)||"#922532",silk ? .34:.72);
  const pallu = material(Jury.swatchColour(spec.pallu)||"#762539",silk ? .32:.65);
  // Tiled warp and weft, with a spaced diamond buti.
  const tile = document.createElement("canvas");
  tile.width=tile.height=128;
  const ctx=tile.getContext("2d");
  ctx.fillStyle="#fcf7ee"; ctx.fillRect(0,0,128,128);
  ctx.fillStyle="#00000020";
  for(let i=0;i<128;i+=4) {
    ctx.fillRect(i,0,1,128); ctx.fillRect(0,i,128,1);
  }
  ctx.strokeStyle="#976b49"; ctx.lineWidth=4;
  ctx.beginPath(); ctx.moveTo(64,52); ctx.lineTo(73,64); ctx.lineTo(64,76); ctx.lineTo(55,64); ctx.closePath(); ctx.stroke();
  const map=new T.CanvasTexture(tile);
  map.wrapS=map.wrapT=T.RepeatWrapping;
  map.colorSpace=T.SRGBColorSpace;
  body.map=pallu.map=map;
  body.bumpMap=pallu.bumpMap=map;
  body.bumpScale=pallu.bumpScale=.0006;
  const thread=tile.cloneNode();
  const loom=thread.getContext("2d");
  loom.fillStyle="#fffbea"; loom.fillRect(0,0,128,128);
  for(let i=0;i<128;i+=3) {
    loom.fillStyle=i%2?"#e2d6b7":"#cdbd9f";
    loom.fillRect(i,0,1,128);
    loom.fillStyle="#99754e33";
    loom.fillRect(0,i,128,1);
  }
  const zari=new T.CanvasTexture(thread);
  zari.wrapS=zari.wrapT=T.RepeatWrapping;
  zari.colorSpace=T.SRGBColorSpace;
  gold.map=zari;
  gold.bumpMap=zari;
  gold.bumpScale=.0009;
  gold.roughness=.41;
  gold.metalness=.35;
  function add(geometry,mat) {
    const mesh=new T.Mesh(geometry,mat);
    model.add(mesh);
    return mesh;
  }
  // Continuous indexed surfaces with shared normals, not image billboards.
  function sheet(mat,point,n=80,m=50,repeat=6) {
    const pos=[],uv=[],indices=[];
    for(let j=0;j<=m;j++) for(let i=0;i<=n;i++) {
      const u=i/n,v=j/m,k=j*(n+1)+i;
      pos.push(...point(u,v)); uv.push(u*repeat,v*12);
      if(i<n && j<m) indices.push(k,k+1,k+n+1,k+1,k+n+2,k+n+1);
    }
    const g=new T.BufferGeometry();
    g.setAttribute("position",new T.Float32BufferAttribute(pos,3));
    g.setAttribute("uv",new T.Float32BufferAttribute(uv,2));
    g.setIndex(indices); g.computeVertexNormals();
    add(g,mat);
  }
  function ribbon(point,mat) {
    sheet(mat,point,96,108);
    for (const start of [0,.066,.922,.947]) {
      const width=start===0||start===.947 ? .053:.012;
      sheet(gold,(u,v)=>point(start+width*u,v,.003),8,108);
    }
  }
  if (fabric) {
    ribbon((u,v,d=0)=>[(u-.5)*.79,1.58-v*(1.38+extra*.06),.044*sin(27*u+v)+d],body);
    return model;
  }
  function loft(rows,mat,x=0,angle=0) {
    const curve=new T.CatmullRomCurve3(rows.map(([y,w,d])=>new T.Vector3(w,y,d)));
    sheet(mat,(u,v)=>{
      const r=curve.getPoint(v), a=2*PI*u;
      return [x+r.x*sin(a)+angle*v,r.y,r.z*cos(a)];
    },72,48,10);
  }
  const bytes = value => Uint8Array.from(atob(value),c=>c.charCodeAt(0)).buffer;
  const anatomy = new T.BufferGeometry();
  const coords = Float32Array.from(new Int16Array(bytes(form.positions)),n=>n/10000);
  anatomy.setAttribute("position",new T.BufferAttribute(coords,3));
  anatomy.setIndex(new T.BufferAttribute(new Uint16Array(bytes(form.triangles)),1));
  anatomy.computeVertexNormals();
  add(anatomy,clay);
  // The featureless face of the display form is continuous around the jaw.
  const mask = new T.CatmullRomCurve3([
    [.006,1.505,.008],[.034,1.517,.048],[.052,1.55,.072],
    [.071,1.61,.09],[.078,1.68,.1],[.067,1.725,.083],[.04,1.754,.062],[.002,1.77,.005]
  ].map(row=>new T.Vector3(...row)));
  sheet(clay,(u,v)=>{
    const r=mask.getPoint(v), a=u*PI*2;
    return [r.x*sin(a),r.y,r.z*cos(a)+.046*(1-v)**2+.009];
  });
  loft([[1.43,.075,.067],[1.50,.048,.046],[1.56,.047,.05]],clay);
  const blouse=[[.86,.18,.14],[1.07,.139,.111],[1.19,.156,.123],[1.32,.193,.156],[1.42,.196,.119],[1.46,.16,.102],[1.49,.065,.078]];
  loft(blouse,body);
  // Clearance envelope sampled once per millimetre, shared by the trim and pleats.
  const outline=new T.CatmullRomCurve3(blouse.map(([y,w,d])=>new T.Vector3(w,y,d)));
  const profile=[];
  for(let i=0;i<=1600;i++) {
    const r=outline.getPoint(i/1600);
    profile[Math.round(r.y*1000)]=r;
  }
  for (const side of [-1,1]) {
    loft([[1.46,.009,.02],[1.43,.063,.074],[1.36,.07,.081],[1.235,.069,.074]],body,side*.164,side*.071);
    loft([[1.25,.07,.075],[1.226,.069,.075]],gold,side*.23,side*.007);
  }
  function skirt(u,v,d=0) {
    const a=(u-.5)*2*PI;
    const hip=.035*(1-Math.exp(-v*16))*Math.exp(-((v-.20)**2)/.059);
    const pleat=Math.exp(-a*a*4)*(.023+.006*extra)*(1+cos(35*a+v));
    const fold=(.014*sin(18*a+v)+.009*cos(27*a-v)+pleat)*(.16+.84*v);
    const r=.149+hip+.147*v+fold+d;
    return [r*sin(a),1.095-1.06*v+.018*sin(a+.2)*(1-v)+.009*v*sin(9*a),r*.795*cos(a)];
  }
  sheet(body,skirt,432,65,19);
  // Sawtooth temple edging follows each pleat instead of floating above it.
  sheet(gold,(u,v)=>{
    const tooth=1-Math.abs(2*((u*36)%1)-1);
    return skirt(u,.911-v*.048*tooth,.002);
  },432,4);

  for(const [start,w] of [[.004,.011],[.021,.004],[.912,.007],[.927,.004],[.938,.035],[.981,.005],[.993,.007]]) {
    sheet(gold,(u,v)=>skirt(u,start+w*v,.002),432,6);
  }
  // Gather from the opposite hip, round the shoulder, then unfold down the back.
  const path=new T.CatmullRomCurve3([
    [-.175,.91,.077],[-.123,1.025,.151],[.015,1.185,.148],
    [.111,1.34,.16],[.154,1.463,.082],[.159,1.485,0],
    [.165,1.45,-.112],[.163,1.21,-.15],[.158,.94,-.17],
    [.164,Math.max(.13,.663-extra*.43),-.207]
  ].map(([x,y,z])=>new T.Vector3(x,y,z)));
  const widths=[.048,.126,.179,.139,.083,.081,.091,.121,.15,.18];
  function drape(u,v,d=0) {
    const p=path.getPoint(v), t=path.getTangent(v);
    const i=Math.min(8,Math.floor(v*9)), w=T.MathUtils.lerp(widths[i],widths[i+1],9*v-i);
    const front=Math.max(0,Math.min(1,(.46-v)*7));
    const across=(u-.5)*2, offset=across*w;
    const wave=(.009*sin(31*u+v*3)+.004*sin(56*u-v))*(.36+.64*Math.abs(t.y));
    const x=p.x+offset*(1-.26*front), y=p.y-offset*front*.64-wave*t.z;
    let z=p.z+wave*t.y-front*.024*across*across;
    const r=profile[Math.round(y*1000)];
    if(r && v<.45) {
      const chest=r.z*Math.sqrt(Math.max(0,1-(x/r.x)**2));
      const waist=.166*Math.sqrt(Math.max(0,1-(x/.206)**2))*T.MathUtils.smoothstep(1.17-y,0,.105);
      const clearance=Math.max(chest,waist)+.013+wave;
      const delta=z-clearance;
      z=clearance+.5*(delta+Math.sqrt(delta*delta+.000045));
    }
    return [x,y-d*t.z,z+d*t.y];
  }
  ribbon(drape,pallu);
  for(const v of [.906,.917,.93,.956,.981]) sheet(gold,(u,t)=>drape(u,v+t*(v===.93 ? .016 : .004),.003),80,4);
  for(let i=0;i<31;i++) {
    const u=(i+.5)/31, end=drape(u,1);
    const fringe=add(new T.CylinderGeometry(.002,.0035,.039+.008*sin(i),6),i%4? pallu:gold);
    fringe.position.set(end[0],end[1]-.018,end[2]);
    fringe.rotation.z=.13*sin(i*3);
  }
  return model;
}

function dispose(model) {
  const materials=new Set();
  model?.traverse(obj=>{obj.geometry?.dispose(); if(obj.material) materials.add(obj.material);});
  for(const mat of materials) { mat.map?.dispose(); mat.dispose(); }
}

class GarmentView extends HTMLElement {
  static observedAttributes=["angle","data-spec","focus"];
  async connectedCallback() {
    try {
      const [T,form]=await Promise.all([import("./three-core.js"),import("./form-geometry.js")]);
      this.form=form;
      if (!this.isConnected) return;
      this.T=T;
      const renderer=this.renderer=new T.WebGLRenderer({alpha:true,antialias:true});
      renderer.setPixelRatio(Math.min(devicePixelRatio,2));
      const canvas=renderer.domElement;
      this.replaceChildren(canvas);
      const scene=this.scene=new T.Scene();
      scene.add(new T.HemisphereLight(0xfffaf4,0x8e8282,1.18));
      for(const [x,y,z,intensity] of [[3,5,4,2.05],[-3,2,-3,3.1],[-3,1,2,.69],[2,1,-4,1.25]]) {
        const light=new T.DirectionalLight(0xffffff,intensity);
        light.position.set(x,y,z); scene.add(light);
      }
      this.camera=new T.PerspectiveCamera(30,1,.1,12);
      this.camera.position.set(0,1.13,3.75);
      this.camera.lookAt(0,.9,0);
      let start,angle;
      canvas.onpointerdown=e=>{
        canvas.setPointerCapture(e.pointerId);
        start=e.clientX; angle=Number(this.getAttribute("angle"));
      };
      canvas.onpointermove=e=>{
        if(!canvas.hasPointerCapture(e.pointerId)) return;
        const turn=Math.round(((angle+(e.clientX-start)*360/this.clientWidth)%360+540)%360-180);
        this.setAttribute("angle",turn);
        const slider=this.closest("#garment")?.parentElement.querySelector("#rotation");
        if(slider) slider.value=turn;
      };
      this.observer=new ResizeObserver(()=>this.paint());
      this.observer.observe(this);
      this.refresh();
    } catch {
      this.textContent="3D preview unavailable. Enable WebGL or try another browser. Your choices can still be sent.";
    }
  }
  attributeChangedCallback(name,old,value) {
    if(!this.renderer || old===value) return;
    if(name==="data-spec") this.refresh(); else this.paint();
  }
  refresh() {
    if(this.model) { this.scene.remove(this.model); dispose(this.model); }
    this.model=build(this.T,JSON.parse(this.dataset.spec),this.getAttribute("kind")==="fabric",this.form);
    this.scene.add(this.model);
    this.paint();
  }
  paint() {
    if(!this.model || !this.clientHeight) return;
    this.camera.aspect=this.clientWidth/this.clientHeight;
    const focus=this.getAttribute("focus");
    const center=focus==="shoulder"?1.29:focus==="hem" ? .36:.90;
    const distance=focus ? Math.max(1.54,1.44/this.camera.aspect) : Math.max(3.75,1.55/this.camera.aspect);
    this.camera.position.set(0,center+.10,distance);
    this.camera.lookAt(0,center,0);
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(this.clientWidth,this.clientHeight,false);
    this.model.rotation.y=Number(this.getAttribute("angle"))*PI/180;
    this.renderer.render(this.scene,this.camera);
  }
  disconnectedCallback() {
    this.observer?.disconnect();
    dispose(this.model);
    this.renderer?.dispose();
    this.renderer?.forceContextLoss();
    this.renderer=null;
  }
}
customElements.define("garment-view",GarmentView);
