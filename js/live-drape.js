/* Warp one continuous, transparent saree illustration over an upright camera pose. */
const LiveDrape = (() => {
  const catalogue = new Set([
    "l_ilkal", "l_ilkal2", "l_ikat", "l_checks", "l_gadwal_checks_small", "l_gadwal_blue_slow",
    "l_gadwal_blue_premium", "l_kanchi", "l_jamdani", "l_mangalagiri", "l_tussar"
  ]);
  const generated = id => /^saree_([1-9]|[1-6]\d|70)$/.test(id);
  const bands = [0, 253, 355, 440, 545, 645, 750, 835, 925, 1018, 1086];
  const columns = [0, 181, 270, 362, 454, 543, 724];
  const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
  const midpoint = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, z: (a.z + b.z) / 2 });

  // Project missing rows beyond the viewport instead of compressing a full
  // garment into a cropped frame. Coordinates stay in camera space.
  function fit(points, width, height, mode, zoom, offset, shift, profile) {
    const [hipSpan, hipY, kneeY, footY] = profile || [107,545,750,1018];
    const rows = [[11,253,205],[23,hipY,hipSpan],[25,kneeY,96],[31,footY,110]];
    const visible = p => p?.visibility >= .5 && p.x >= 0 && p.x <= 1 && p.y >= 0 && p.y <= 1;
    // Face landmarks can veto a bad pose, but never size or anchor a garment.
    const face = points?.slice(0,11).filter(visible) || [];
    const pair = i => {
      const a = points?.[i], b = points?.[i+1];
      if (!visible(a) || !visible(b)) return false;
      const span = Math.abs(a.x-b.x)*width;
      if (span < width*.055 || Math.abs(a.y-b.y)*height > span*.65) return false;
      if (i !== 11) return true;
      const y = (a.y+b.y)*height/2;
      return height-y > span*.24 && face.every(p => y-p.y*height > span*.14);
    };
    const tracked = mode === "auto" && rows.find(([i]) =>
      (i === 11 || (!face.length && i !== 31)) && pair(i));
    if (mode === "auto" && !tracked) return null;
    const [id, ref, span] = tracked || rows[mode === "lower" ? 1 : 0];
    const center = tracked ? midpoint(points[id],points[id+1]) :
      {x:.5 + shift, y:(mode === "lower" ? .12 : .29) + offset};
    const scale = tracked ? Math.abs(points[id].x-points[id+1].x)*width/span : Math.min(width/400,height/525)*zoom;
    const result = Array.from({length:33}, (_,i) => tracked && points[i] ? points[i] : {x:0,y:0,z:0,visibility:0});
    let previous = -Infinity;
    for (const [i,y,w] of rows) {
      const a = result[i], b = result[i+1];
      const predicted = center.y + (y-ref)*scale/height;
      if (tracked && y >= ref && pair(i) && (a.y+b.y)/2 > previous+.025 &&
          Math.abs((a.y+b.y)/2-predicted) < 110*scale/height) {
        previous = (a.y+b.y)/2;
        continue;
      }
      previous = Math.max(previous+80*scale/height,predicted);
      for (let j=0;j<2;j++) result[i+j] = {x:center.x+(.5-j)*w*scale/width,y:previous,z:0,visibility:0};
    }
    return {points:result, tracked:!!tracked};
  }

  function triangle(ctx, image, source, target) {
    const [a, b, c] = source;
    const [p, q, r] = target;
    const ux = b.x - a.x, uy = b.y - a.y, vx = c.x - a.x, vy = c.y - a.y;
    const d = ux * vy - uy * vx;
    const A = ((q.x - p.x) * vy - (r.x - p.x) * uy) / d;
    const B = ((q.y - p.y) * vy - (r.y - p.y) * uy) / d;
    const C = ((r.x - p.x) * ux - (q.x - p.x) * vx) / d;
    const D = ((r.y - p.y) * ux - (q.y - p.y) * vx) / d;
    ctx.save();
    ctx.beginPath();
    const center = { x: (p.x + q.x + r.x) / 3, y: (p.y + q.y + r.y) / 3 };
    for (const pt of target) {
      const dx = pt.x - center.x, dy = pt.y - center.y;
      const inset = .75 / Math.max(1, Math.hypot(dx, dy));
      ctx.lineTo(pt.x + dx * inset, pt.y + dy * inset);
    }
    ctx.closePath();
    ctx.clip();
    ctx.transform(A, B, C, D, p.x - A * a.x - C * a.y, p.y - B * a.x - D * a.y);
    ctx.drawImage(image, 0, 0, 724, 1086);
    ctx.restore();
  }

  // The flat preview and camera mesh share a single garment in shoulder coordinates.
  async function kurta(listing) {
    const cloth = await Art.loadDrawable(listing);
    const layer = document.createElement("canvas");
    layer.width = 724;
    layer.height = 1086;
    const c = layer.getContext("2d");
    const cut = new Path2D("M326 234 Q369 329 410 234 L483 256 L538 464 L480 479 L459 367 Q456 455 510 763 Q366 790 224 763 Q279 455 277 367 L256 479 L198 464 L253 256 Z");
    c.save();
    c.clip(cut);
    c.fillStyle = "#d8c5a3";
    c.fillRect(190,220,360,580);
    if (cloth && listing.id === "l_cotton_yardage" && listing.image?.kind !== "upload") {
      // The original bolt is photographed diagonally. Sample along the warp
      // so the straight indigo stripes stay straight across the entire cut.
      for (let y=220; y<790; y++) {
        const row = (y-220)%192;
        const v = row < 96 ? row : 191-row;
        c.drawImage(cloth.img,55+v*.49,66+v,246,1,190,y,360,1);
      }
    } else if (cloth) {
      // Mirror alternating tiles so the edges meet without visible seams.
      for (let y=0;y<4;y++) for (let x=0;x<3;x++) {
        c.save();
        c.translate(266+x*132,297+y*160);
        c.scale(x%2?-1:1,y%2?-1:1);
        c.drawImage(cloth.img,cloth.sx+cloth.sw*.34,cloth.sy+cloth.sh*.22,
          cloth.sw*.28,cloth.sh*.45,-66,-80,132,160);
        c.restore();
      }
    }
    const shadow=c.createLinearGradient(220,0,510,0);
    for(const [x,alpha] of [[0,.34],[.15,.03],[.21,.29],[.31,.04],[.52,.13],[.68,0],[.81,.31],[.88,.03],[1,.35]])
      shadow.addColorStop(x,"rgba(30,19,12,"+alpha+")");
    c.fillStyle=shadow;
    c.fillRect(190,220,360,580);
    c.strokeStyle="#34261970"; c.lineWidth=4; c.stroke(cut);
    c.strokeStyle="#efe0ba"; c.lineWidth=9;
    c.stroke(new Path2D("M325 239 Q369 336 411 239 M368 286 L368 366 M220 750 Q366 778 515 750 M195 450 L260 467 M475 467 L541 450"));
    c.fillStyle="#765328";
    for(const y of [303,328,353]) { c.beginPath(); c.arc(368,y,3,0,Math.PI*2); c.fill(); }
    c.restore();
    return layer;
  }

  function mesh(canvas, listing) {
    const ctx = canvas.getContext("2d");
    const image = new Image();
    if (catalogue.has(listing.id)) image.src = "mirror-" + listing.id + ".png";
    let surface = image;
    if (listing.garment === "fabric") {
      surface = null;
      kurta(listing).then(layer => { surface = layer; });
    } else if (generated(listing.id) || listing.image?.kind === "upload") {
      const cloth = new Image();
      image.src = "mirror-l_ilkal.png";
      cloth.src = Art.collectionPreview(listing) || listing.image.data;
      surface = null;
      Promise.all([image.decode(), cloth.decode()]).then(() => {
        // Tile the flat centre of the folded fabric through the existing drape alpha mask.
        const layer = document.createElement("canvas");
        layer.width = 724;
        layer.height = 1086;
        const paint = layer.getContext("2d");
        paint.drawImage(image, 0, 0, 724, 1086);
        paint.globalCompositeOperation = "source-atop";
        for (let y = 0; y < 1086; y += 96) {
          for (let x = 0; x < 724; x += 144) {
            paint.save();
            paint.translate(x + 72, y + 48);
            paint.scale(x % 288 ? -1 : 1, y % 192 ? -1 : 1);
            paint.drawImage(cloth, cloth.width*.28, cloth.height*.15, cloth.width*.30, cloth.height*.30, -72, -48, 144, 96);
            paint.restore();
          }
        }
        paint.globalAlpha = .44;
        paint.globalCompositeOperation = "luminosity";
        paint.drawImage(image, 0, 0, 724, 1086);
        surface = layer;
      }).catch(() => { surface = null; });
    }
    let pose;

    return (landmarks, mode="auto", zoom=1, offset=0, shift=0) => {
      const { width, height } = canvas;
      ctx.clearRect(0, 0, width, height);
      if (!width || !height || !surface || (surface === image && !image.naturalWidth)) {
        pose = null;
        return false;
      }
      const fitted = fit(landmarks,width,height,mode,zoom,offset,shift,drapeProfiles[listing.id]);
      if (!fitted) {
        pose = null;
        return false;
      }
      const {points,tracked} = fitted;
      const pixels = points.map(({ x, y, z, visibility }, i) => ({
        x: pose ? pose[i].x * .25 + x * width * .75 : x * width,
        y: pose ? pose[i].y * .25 + y * height * .75 : y * height,
        z, visibility
      }));
      pose = pixels;
      const shoulders = midpoint(pixels[11], pixels[12]);
      const hips = midpoint(pixels[23], pixels[24]);
      const knees = midpoint(pixels[25], pixels[26]);
      const feet = midpoint(pixels[31], pixels[32]);
      const vertical = (feet.y - shoulders.y) / (1018 - 253);
      const shoulderScale = Math.abs(pixels[11].x - pixels[12].x) / 205;
      const hipScale = clamp(shoulderScale * .75 + Math.abs(pixels[23].x - pixels[24].x) / 107 * .25,
        shoulderScale * .78, shoulderScale * 1.21);
      const tilt = clamp((pixels[11].y - pixels[12].y) / 205, -.17, .17);
      const blend = (a, b, t) => a + (b - a) * t;
      const between = (a, b, t, reference, scale, rowTilt = 0) => ({
        x: blend(a.x, b.x, t), y: blend(a.y, b.y, t), reference, scale, tilt: rowTilt
      });
      // The textile gathers at the waist, follows the hip, then opens toward the hem.
      // Keep the outer pallu loose while the inner folds follow the legs.
      const rows = [
        { x: shoulders.x, y: shoulders.y - 253 * vertical, reference: 368, scale: shoulderScale, tilt },
        { ...shoulders, reference: 368, scale: shoulderScale, tilt },
        between(shoulders, hips, .35, 370, blend(shoulderScale, hipScale, .35) * .94, tilt * .72),
        between(shoulders, hips, .64, 372, hipScale * .86, tilt * .42),
        { ...hips, reference: 373, scale: hipScale, tilt: tilt * .25 },
        between(hips, knees, .49, 372, hipScale * .95),
        { ...knees, reference: 370, scale: hipScale * .90, tilt: 0 },
        between(knees, feet, .32, 368, hipScale * .94),
        between(knees, feet, .65, 365, hipScale * 1.04),
        { ...feet, reference: 363, scale: hipScale * 1.15, tilt: 0 },
        { x: feet.x, y: feet.y + 68 * vertical, reference: 363, scale: hipScale * 1.17, tilt: 0 }
      ];
      const sourceGrid = bands.map((y) => columns.map((x) => ({ x, y })));
      const targetGrid = rows.map((row, i) => columns.map((x) => ({
        x: row.x + (x - row.reference) * row.scale +
          clamp((270 - x) / 180, 0, 1) * clamp(knees.x - hips.x, -24 * vertical, 24 * vertical) *
          clamp((bands[i] - 545) / 380, 0, 1),
        y: row.y + (x - row.reference) * row.tilt -
          Math.min(1, ((x - row.reference) / 125) ** 2) * 17 * vertical *
          clamp((bands[i] - 835) / 183, 0, 1)
      })));
      for (let y = 0; y < rows.length - 1; y++) {
        for (let x = 0; x < columns.length - 1; x++) {
          for (const corners of [[[y, x], [y, x + 1], [y + 1, x]], [[y, x + 1], [y + 1, x + 1], [y + 1, x]]]) {
            triangle(ctx, surface, corners.map(([r, c]) => sourceGrid[r][c]),
              corners.map(([r, c]) => targetGrid[r][c]));
          }
        }
      }

      ctx.save();
      ctx.globalCompositeOperation = "destination-out";
      ctx.strokeStyle = "black";
      ctx.lineCap = "round";
      for (const [shoulderId, elbowId, wristId, fingerId] of [[11, 13, 15, 19], [12, 14, 16, 20]]) {
        const elbow = pixels[elbowId], wrist = pixels[wristId];
        // An arm resting at the side belongs behind the hanging pallu, not through it.
        const crossesTorso = Math.abs(wrist.x - hips.x) < 78 * hipScale;
        if (!crossesTorso || elbow.visibility < .65 || wrist.visibility < .65 ||
          wrist.z > Math.min(pixels[shoulderId].z, hips.z) - .07) continue;
        const finger = pixels[fingerId];
        const hand = finger.visibility >= .6
          ? finger
          : { x: wrist.x + .22 * (wrist.x - elbow.x), y: wrist.y + .22 * (wrist.y - elbow.y) };
        ctx.beginPath();
        ctx.lineWidth = 34 * shoulderScale;
        ctx.moveTo(elbow.x, elbow.y);
        ctx.lineTo(wrist.x, wrist.y);
        ctx.stroke();
        ctx.beginPath();
        ctx.lineWidth = 23 * shoulderScale;
        ctx.moveTo(wrist.x, wrist.y);
        ctx.lineTo(hand.x, hand.y);
        ctx.stroke();
      }
      ctx.restore();
      return tracked;
    };
  }

  return { mesh, kurta, supports: l => l.garment === "fabric" || catalogue.has(l.id) || generated(l.id) || l.image?.kind === "upload" };
})();
