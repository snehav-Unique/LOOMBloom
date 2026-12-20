// Parametric dress form. All coordinates are in metres; cloth length is
// distributed between front pleats and the fall behind the left shoulder.
const {sin,cos,PI} = Math;
function build(T, spec, fabric) {
  const model = new T.Group();
  const length = Math.min(9,Math.max(3,parseFloat(spec.length)||5.5));
  const extra = length-5.5;
  const silk = /silk|satin/i.test(spec.fabric);
  const material = (color,roughness=.8,metalness=0) =>
    new T.MeshStandardMaterial({color,roughness,metalness,side:T.DoubleSide});
  const clay = material(0xb99a82);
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
    sheet(mat,point);
    for (const start of [0,.066,.922,.947]) {
      const width=start===0||start===.947 ? .053:.012;
      sheet(gold,(u,v)=>point(start+width*u,v,.002),6,64);
    }
  }
  if (fabric) {
    ribbon((u,v,d=0)=>[(u-.5)*.79,1.58-v*(1.38+extra*.06),.044*sin(27*u+v)+d],body);
    return model;
  }
  function oval(x,y,z,a,b,c,mat=clay,angle=0) {
    const part=add(new T.SphereGeometry(1,40,30),mat);
    part.scale.set(a,b,c); part.position.set(x,y,z); part.rotation.z=angle;
  }
  function loft(rows,mat,x=0,angle=0) {
    const curve=new T.CatmullRomCurve3(rows.map(([y,w,d])=>new T.Vector3(w,y,d)));
    sheet(mat,(u,v)=>{
      const r=curve.getPoint(v), a=2*PI*u;
      return [x+r.x*sin(a)+angle*v,r.y,r.z*cos(a)];
    },72,48,10);
  }
  loft([[1.43,.078,.074],[1.54,.058,.062],[1.64,.063,.066]],clay);
  loft([[1.55,.012,.044],[1.58,.061,.084],[1.66,.092,.101],[1.74,.087,.095],[1.79,.055,.067],[1.808,.001,.001]],clay);
  loft([[.86,.18,.14],[1.07,.139,.111],[1.19,.156,.123],[1.32,.193,.156],[1.42,.196,.119],[1.46,.16,.093],[1.49,.061,.064]],body);
  for (const side of [-1,1]) {
    oval(side*.11,.046,.035,.066,.045,.119);
    loft([[1.41,.053,.065],[1.25,.048,.056],[1.12,.041,.047],[1.03,.043,.047],[.88,.029,.031]],clay,side*.187,side*.109);
    oval(side*.303,.815,.002,.033,.10,.047,clay,side*.09);
    loft([[1.46,.009,.02],[1.43,.063,.074],[1.36,.07,.081],[1.235,.061,.065]],body,side*.164,side*.071);
    loft([[1.25,.063,.067],[1.226,.062,.067]],gold,side*.23,side*.007);
  }
  function skirt(u,v,d=0) {
    const a=(u-.5)*2*PI;
    const hip=.035*(1-Math.exp(-v*16))*Math.exp(-((v-.20)**2)/.059);
    const pleat=Math.exp(-a*a*4)*(.023+.006*extra)*(1+cos(35*a+v));
    const fold=(.014*sin(18*a+v)+.009*cos(27*a-v)+pleat)*(.16+.84*v);
    const r=.149+hip+.147*v+fold+d;
    return [r*sin(a),1.095-1.035*v+.018*sin(a+.2)*(1-v)+.009*v*sin(9*a),r*.795*cos(a)];
  }
  sheet(body,skirt,216,65,19);
  for(const [start,w] of [[.004,.011],[.021,.004],[.878,.003],[.894,.006],[.91,.009],[.929,.055],[.993,.007]]) {
    sheet(gold,(u,v)=>skirt(u,start+w*v,.002),216,6);
  }
  // Gather from the opposite hip, round the shoulder, then unfold down the back.
  const path=new T.CatmullRomCurve3([
    [-.175,.91,.077],[-.123,1.025,.168],[.015,1.185,.179],
    [.111,1.34,.162],[.154,1.463,.082],[.159,1.485,0],
    [.165,1.45,-.112],[.163,1.21,-.164],[.158,.94,-.196],
    [.164,Math.max(.13,.663-extra*.43),-.255]
  ].map(([x,y,z])=>new T.Vector3(x,y,z)));
  const widths=[.048,.126,.179,.139,.083,.081,.091,.121,.15,.18];
  function drape(u,v,d=0) {
    const p=path.getPoint(v), t=path.getTangent(v);
    const i=Math.min(8,Math.floor(v*9)), w=T.MathUtils.lerp(widths[i],widths[i+1],9*v-i);
    const front=Math.max(0,Math.min(1,(.46-v)*7));
    const across=(u-.5)*2, offset=across*w;
    const wave=(.011*sin(31*u+v*3)+.005*sin(56*u-v))*(.36+.64*Math.abs(t.y))+d;
    return [p.x+offset*(1-.26*front),p.y-offset*front*.64-wave*t.z,
      p.z+wave*t.y-front*.037*across*across];
  }
  ribbon(drape,pallu);
  for(const v of [.906,.93,.981]) sheet(gold,(u,t)=>drape(u,v+t*(v===.93?.038:.009),.003),80,4);
  return model;
}

function dispose(model) {
  const materials=new Set();
  model?.traverse(obj=>{obj.geometry?.dispose(); if(obj.material) materials.add(obj.material);});
  for(const mat of materials) { mat.map?.dispose(); mat.dispose(); }
}

class GarmentView extends HTMLElement {
  static observedAttributes=["angle","data-spec"];
  async connectedCallback() {
    try {
      const T=await import("./three-core.js");
      if (!this.isConnected) return;
      this.T=T;
      const renderer=this.renderer=new T.WebGLRenderer({alpha:true,antialias:true});
      renderer.setPixelRatio(Math.min(devicePixelRatio,2));
      const canvas=renderer.domElement;
      this.replaceChildren(canvas);
      const scene=this.scene=new T.Scene();
      scene.add(new T.HemisphereLight(0xfff7ee,0x92796c,1.65));
      for(const [x,y,z,intensity] of [[3,5,4,2.1],[-3,2,-3,2.3],[-3,1,2,.65]]) {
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
    if(name==="angle") this.paint(); else this.refresh();
  }
  refresh() {
    if(this.model) { this.scene.remove(this.model); dispose(this.model); }
    this.model=build(this.T,JSON.parse(this.dataset.spec),this.getAttribute("kind")==="fabric");
    this.scene.add(this.model);
    this.paint();
  }
  paint() {
    if(!this.model || !this.clientHeight) return;
    this.camera.aspect=this.clientWidth/this.clientHeight;
    this.camera.position.z=Math.max(3.75,1.55/this.camera.aspect);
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
