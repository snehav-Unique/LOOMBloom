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
    const tracked = mode === "auto" && rows.find(([i]) => visible(points?.[i]) && visible(points[i+1]) &&
      Math.abs(points[i].x-points[i+1].x) > .055);
    const [id, ref, span] = tracked || rows[mode === "lower" ? 1 : 0];
    const center = tracked ? midpoint(points[id],points[id+1]) :
      {x:.5 + shift, y:(mode === "lower" ? .12 : .29) + offset};
    const scale = tracked ? clamp(Math.abs(points[id].x-points[id+1].x)*width/span,
      height/1450, width/190) : Math.min(width/400,height/525)*zoom;
    const result = Array.from({length:33}, (_,i) => tracked && points[i] ? points[i] : {x:0,y:0,z:0,visibility:0});
    let previous = -Infinity;
    for (const [i,y,w] of rows) {
      const a = result[i], b = result[i+1];
      const predicted = center.y + (y-ref)*scale/height;
      if (visible(a) && visible(b) && (a.y+b.y)/2 > previous+.025 &&
          Math.abs((a.y+b.y)/2-predicted) < 190*scale/height) {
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

  function mesh(canvas, listing) {
    const ctx = canvas.getContext("2d");
    const image = new Image();
    if (catalogue.has(listing.id)) image.src = "mirror-" + listing.id + ".png";
    let surface = image;
    if (generated(listing.id) || listing.image?.kind === "upload") {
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
      if (!width || !height || !surface || !image.naturalWidth) {
        pose = null;
        return false;
      }
      const {points,tracked} = fit(landmarks,width,height,mode,zoom,offset,shift,drapeProfiles[listing.id]);
      const pixels = points.map(({ x, y, z, visibility }, i) => ({
        x: pose ? pose[i].x * .48 + x * width * .52 : x * width,
        y: pose ? pose[i].y * .48 + y * height * .52 : y * height,
        z, visibility
      }));
      pose = pixels;
      const shoulders = midpoint(pixels[11], pixels[12]);
      const hips = midpoint(pixels[23], pixels[24]);
      const knees = midpoint(pixels[25], pixels[26]);
      const feet = midpoint(pixels[31], pixels[32]);
      const vertical = (feet.y - shoulders.y) / (1018 - 253);
      const shoulderScale = clamp(Math.abs(pixels[11].x - pixels[12].x) / 205, vertical * .76, vertical * 1.4);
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

  return { mesh, supports: l => catalogue.has(l.id) || generated(l.id) || l.image?.kind === "upload" };
})();
