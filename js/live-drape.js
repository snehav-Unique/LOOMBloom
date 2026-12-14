/* Warp one continuous, transparent saree illustration over an upright camera pose. */
const LiveDrape = (() => {
  const catalogue = new Set([
    "l_ilkal", "l_ilkal2", "l_ikat", "l_checks", "l_gadwal_checks_small", "l_gadwal_blue_slow",
    "l_gadwal_blue_premium", "l_kanchi", "l_jamdani", "l_mangalagiri", "l_tussar"
  ]);
  const required = [0, 7, 8, 11, 12, 23, 24, 25, 26, 27, 28, 31, 32];
  const bands = [0, 253, 355, 440, 545, 645, 750, 835, 925, 1018, 1086];
  const columns = [0, 181, 270, 362, 454, 543, 724];
  const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
  const midpoint = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, z: (a.z + b.z) / 2 });

  function upright(points, width, height) {
    if (!points || !required.every((i) => {
      const p = points[i];
      return p?.visibility >= .62 && p.x > .018 && p.x < .982 && p.y > .018 && p.y < .982;
    })) return false;
    const shoulders = midpoint(points[11], points[12]);
    const hips = midpoint(points[23], points[24]);
    const knees = midpoint(points[25], points[26]);
    const feet = midpoint(points[31], points[32]);
    const body = feet.y - shoulders.y;
    const neck = shoulders.y - points[0].y;
    const torso = hips.y - shoulders.y;
    const span = Math.abs(points[11].x - points[12].x);
    return body > .38 && body < .84 && neck > .055 * body && points[0].y - .87 * neck > .025 &&
      torso > body * .29 && torso < body * .53 &&
      knees.y - hips.y > .13 * body && feet.y - knees.y > .20 * body &&
      span * width > .14 * body * height &&
      Math.abs(points[11].y - points[12].y) * height < span * width * .32 &&
      Math.abs(shoulders.z - hips.z) * width < torso * height * .78;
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
    let pose;

    return (points) => {
      const { width, height } = canvas;
      ctx.clearRect(0, 0, width, height);
      if (!upright(points, width, height) || !image.naturalWidth) {
        pose = null;
        return false;
      }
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
            triangle(ctx, image, corners.map(([r, c]) => sourceGrid[r][c]),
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
      return true;
    };
  }

  return { mesh, supports: (id) => catalogue.has(id) };
})();
