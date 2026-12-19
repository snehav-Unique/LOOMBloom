/* Camera, pose checks and measurement notes stay in the browser. */
const Fitting = (() => {
  const remoteVision = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.22-rc.20250304";
  const remoteModel = "https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task";
  const measures = { height: ["Height", 90, 250], bust: ["Bust", 45, 220], waist: ["Waist", 40, 240], hip: ["Hip", 45, 240] };
  let poseTask;
  let visionRuntime;

  async function createDetector(mode) {
    visionRuntime ??= (async () => {
      const local = await fetch("/vision/pose_landmarker_lite.task",{method:"HEAD"}).then(r => r.ok &&
        !r.headers.get("Content-Type")?.includes("text/html")).catch(() => false);
      const vision = local ? location.origin + "/vision" : remoteVision;
      const model = local ? vision+"/pose_landmarker_lite.task" : remoteModel;
      const { FilesetResolver, PoseLandmarker } = await import(vision + "/vision_bundle.mjs");
      const files = await FilesetResolver.forVisionTasks(vision + "/wasm");
      return { files, PoseLandmarker, model };
    })().catch((error) => { visionRuntime = null; throw error; });
    const { files, PoseLandmarker, model } = await visionRuntime;
    return PoseLandmarker.createFromOptions(files, {
      baseOptions: { modelAssetPath: model, delegate: "CPU" },
      runningMode: mode, numPoses: 2, outputSegmentationMasks: mode === "IMAGE"
    });
  }

  function detector() {
    poseTask ??= createDetector("IMAGE").catch((error) => { poseTask = null; throw error; });
    return poseTask;
  }

  function analyze(detector, image) {
    const result = detector.detect(image);
    const points = result.landmarks[0];
    const mask = result.segmentationMasks?.[0];
    try {
      if (result.landmarks.length !== 1 || !mask || ![0, 11, 12, 23, 24, 27, 28, 31, 32].every((id) =>
        points[id].visibility >= 0.58 && points[id].x > 0.01 && points[id].x < 0.99 &&
        points[id].y > 0.01 && points[id].y < 0.99)) return null;
      const { width, height } = mask;
      const alpha = mask.getAsFloat32Array();
      let top = height;
      let bottom = -1;
      for (let y = 0; y < height; y++) {
        let row = 0;
        for (let x = 0; x < width; x++) if (alpha[y * width + x] > 0.65) row++;
        if (row >= Math.max(3, width * 0.012)) { top = Math.min(top, y); bottom = y; }
      }
      const span = (bottom - top) / height * image.naturalHeight;
      if (top < 2 || bottom >= height - 2 || span < image.naturalHeight * 0.42) return null;
      const shoulderX = (points[11].x - points[12].x) * image.naturalWidth;
      const shoulderY = (points[11].y - points[12].y) * image.naturalHeight;
      if (Math.abs(shoulderX) < span * 0.1 ||
          Math.abs(points[11].z - points[12].z) > 0.18) return null;
      const shoulderLevel = (points[11].y + points[12].y) / 2;
      return {
        shoulder: Math.hypot(shoulderX, shoulderY) / span,
        drop: (bottom / height - shoulderLevel) * image.naturalHeight / span
      };
    } finally {
      for (const item of result.segmentationMasks || []) item.close();
    }
  }

  function frame(source, width, height) {
    const canvas = document.createElement("canvas");
    const scale = Math.min(1, 1152 / Math.max(width, height));
    canvas.width = Math.max(1, Math.round(width * scale));
    canvas.height = Math.max(1, Math.round(height * scale));
    const context = canvas.getContext("2d");
    context.fillStyle = "#fff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(source, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/jpeg", 0.88);
  }

  function openFitting(listing, back, customized, viewProduct) {
    const { $, esc, modal, body, open, draftAgent } = Jury;
    const saree = listing.garment === "saree";
    const hasSample = listing.id === "l_ilkal";
    let active = true;
    let stream;
    let liveTask;
    let liveFrame;
    let cameraVersion = 0;
    let render;
    let photo;
    let photoVersion = 0;
    let shoulder;
    let usable = false;
    let processing;
    const stop = () => {
      cameraVersion++;
      cancelAnimationFrame(liveFrame);
      liveTask?.close();
      liveTask = null;
      stream?.getTracks().forEach((track) => track.stop());
      stream = null;
    };
    open(`<section class="fitting stack">
      <div><p class="eyebrow">${esc(listing.title)}</p><h2>Virtual fitting room</h2>
      <p>${saree ? "Show your shoulders for a half-body drape. Tilt down to follow your hips and legs. For a rendered photo, use a full-length shot." :
        "See this fabric as a stitched kurta. Show your shoulders to try it on live. You are ordering unstitched fabric, not the finished outfit."}</p>
      ${customized ? '<p class="media-note">The preview uses the base listing, not your custom changes.</p>' : ""}</div>
      ${saree ? `<div class="fitting-inputs actions">
        <label>Choose full-length photo<input id="fitting-upload" type="file" accept="image/jpeg,image/png,image/webp"></label>
        ` : '<div class="fitting-inputs actions">'}
        <button type="button" id="fitting-camera-on">Start live mirror</button>
        ${hasSample ? '<button type="button" class="quiet" id="fitting-sample">See sample try-on</button>' : ""}
      </div>
      <p id="fitting-status" role="status">${saree ? "No photo selected." : "Illustrative cut · no measurements needed."}</p>
      ${saree ? "" : '<div id="kurta-preview" aria-label="Stitched kurta preview"></div>'}
      <div id="fitting-camera-panel" hidden>
        <div class="fitting-live-stage"><video id="fitting-camera" muted autoplay playsinline></video><canvas id="fitting-drape" aria-hidden="true"></canvas></div>
        <p id="mirror-hint"></p>
        <label>Mirror fit<select id="mirror-fit"><option value="auto">Auto tracking</option><option value="upper">Manual · upper body</option><option value="lower">Manual · lower body</option></select></label>
        <div class="form-grid" id="mirror-adjust">
          <label>Size<input type="range" id="mirror-size" min="45" max="175" value="100"></label>
          <label>Up / down<input type="range" id="mirror-y" min="-60" max="60" value="0"></label>
          <label>Left / right<input type="range" id="mirror-x" min="-50" max="50" value="0"></label>
        </div>
        <p class="media-note">Live drape illustration · pattern and fit are approximate · camera stays on this device</p>
        <div class="actions">${saree ? '<button type="button" class="quiet" id="fitting-capture" disabled>Take photo for a rendered preview</button>' : ""}
        <button type="button" class="quiet" id="fitting-camera-off">Turn camera off</button></div>
      </div>
      ${saree ? `<section id="mirror-picks" class="stack" aria-label="Mirror suggestions"></section>
      <div class="fitting-photos" id="fitting-photos" data-view="original" hidden>
        <div class="fitting-compare" id="fitting-compare" role="group" aria-label="Compare photos" hidden>
          <button type="button" class="quiet" id="fitting-view-original" aria-pressed="true">Original</button>
          <button type="button" class="quiet" id="fitting-view-result" aria-pressed="false">Try-on</button>
        </div>
        <figure id="fitting-original-box" hidden><img id="fitting-original" alt="Original full-length photo"><figcaption>Original photo</figcaption></figure>
        <figure id="fitting-result-box" hidden><img id="fitting-result" alt="Saree try-on preview"><figcaption id="fitting-caption"></figcaption></figure>
      </div>
      <div class="fitting-generate stack" id="fitting-generate" hidden>
        <label class="fitting-consent"><input id="fitting-consent" type="checkbox">
        <span id="fitting-processing">Checking where the try-on will run…</span></label>
        <div class="actions"><button type="button" id="fitting-run" disabled>Generate try-on</button></div>
      </div>` : ""}
      ${saree ? '<div id="fitting-ad" class="stack" hidden><div class="actions"><button type="button" class="quiet" id="fitting-save-ad">Save as ad video</button><a id="fitting-ad-link" hidden download>Download saved MP4</a><button type="button" class="quiet" id="fitting-draft-ad" hidden>Draft ad copy with Lyzr</button></div><p id="fitting-ad-status" role="status"></p><p id="fitting-ad-copy" role="status"></p></div>' : ""}
      ${saree ? `<form id="fitting-measures" class="panel stack">
        <div><h3>Measurements in cm</h3><p>Enter your height to scale the photo estimate. Use a tape for bust, waist and hip; a front photo cannot measure around your body.</p></div>
        <div class="form-grid">${Object.entries(measures).map(([key, [label, min, max]]) =>
          `<label>${label}<input name="${key}" type="number" min="${min}" max="${max}" step="0.1" inputmode="decimal"></label>`).join("")}</div>
        <p id="fitting-estimate" role="status"></p>
        <div class="actions"><button class="quiet">Get fit guidance</button></div>
        <p class="media-note">Lyzr receives which measurements you have, not your photo or values.</p>
        <div id="fitting-advice" role="status"></div>
      </form>
      <p class="media-note">Visual drape only. Confirm the saree length, blouse sizing and alteration needs with the weaver before ordering.</p>` : ""}
      <div class="actions"><button type="button" class="quiet" id="fitting-back">${customized ? "Back to customization" : "Back to product"}</button></div>
    </section>`, () => { active = false; stop(); render?.abort(); photo = null; });
    const find = (selector) => $(selector, body);
    find("#fitting-back").onclick = back;
    const preview = find("#kurta-preview");
    const status = find("#fitting-status");
    const video = find("#fitting-camera");
    const liveCanvas = find("#fitting-drape");
    let draw;
    const cameraPanel = find("#fitting-camera-panel");
    const start = find("#fitting-camera-on");
    const capture = find("#fitting-capture");
    function cameraOff() {
      stop();
      liveCanvas.getContext("2d").clearRect(0, 0, liveCanvas.width, liveCanvas.height);
      video.srcObject = null;
      cameraPanel.hidden = true;
      if (preview) preview.hidden = false;
      if (capture) capture.disabled = true;
      start.disabled = false;
    }
    start.onclick = async () => {
      if (!LiveDrape.supports(listing)) {
        status.textContent = "This listing has no live drape asset yet. You can still use photo try-on.";
        return;
      }
      if (!navigator.mediaDevices?.getUserMedia) {
        status.textContent = "Live mirror needs a camera-enabled browser on HTTPS or localhost. Check camera access and try again.";
        return;
      }
      start.disabled = true;
      const version = ++cameraVersion;
      status.textContent = "Requesting camera permission…";
      try {
        const camera = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: "user", width: { ideal: 720 }, height: { ideal: 960 } }, audio: false
        });
        if (!active || !modal.open || version !== cameraVersion) return camera.getTracks().forEach((track) => track.stop());
        stream = camera;
        video.srcObject = camera;
        cameraPanel.hidden = false;
        if (preview) preview.hidden = true;
        status.textContent = "Loading live body tracking…";
        await video.play();
        if (!active || version !== cameraVersion) return;
        cameraPanel.scrollIntoView({block:"start"});
        const fit = find("#mirror-fit"), size = find("#mirror-size"), y = find("#mirror-y"), x = find("#mirror-x");
        let task, failed = false;
        createDetector("VIDEO").then(detector => {
          if (!active || version !== cameraVersion) return detector.close();
          liveTask = task = detector;
        }).catch(() => { failed = true; });
        draw ??= LiveDrape.mesh(liveCanvas, listing);
        let lastFrame = -1;
        let lastAt = -100;
        function track(now) {
          if (!active || version !== cameraVersion) return;
          if (video.readyState >= 2 && video.currentTime !== lastFrame && now - lastAt >= 45) {
            lastAt = now;
            lastFrame = video.currentTime;
            let points;
            if (task && fit.value === "auto") {
              try {
                const poses = task.detectForVideo(video, now).landmarks;
                if (poses.length === 1) points = poses[0];
              } catch { failed = true; task = null; }
            }
            const locked = draw(points,fit.value,size.value/100,y.value/100,-x.value/100);
            find("#mirror-adjust").hidden = fit.value === "auto";
            const next = locked ? "Live mirror is tracking your movement." :
              fit.value !== "auto" ? "Manual fit · adjust size and position." :
              failed ? "Tracking unavailable. Choose a manual fit below." :
              task ? "Step back or tilt down to show both shoulders and your chest." : "Loading body tracking�";
            const hint = find("#mirror-hint");
            if (hint.textContent !== next) hint.textContent = next;
            if (status.textContent !== next) status.textContent = next;
          }
          liveFrame = requestAnimationFrame(track);
        }
        liveFrame = requestAnimationFrame(track);
      } catch {
        if (!active || version !== cameraVersion) return;
        cameraOff();
        status.textContent = !saree ? "Camera unavailable. Allow camera access and try again." : "Camera unavailable. You can upload a full-length photo instead.";
      }
    };
    video.onresize = video.onloadeddata = () => {
      if (capture) capture.disabled = !stream;
      liveCanvas.width = video.videoWidth;
      liveCanvas.height = video.videoHeight;
      video.parentElement.style.setProperty("--camera-aspect", video.videoWidth / video.videoHeight);
    };
    find("#fitting-camera-off").onclick = () => { cameraOff(); status.textContent = "Camera off."; };
    if (!saree) {
      LiveDrape.kurta(listing).then(layer => {
        if (!active) return;
        const canvas = document.createElement("canvas");
        canvas.width=400; canvas.height=590;
        canvas.setAttribute("role","img");
        canvas.setAttribute("aria-label",listing.title+" as a kurta");
        canvas.getContext("2d").drawImage(layer,-168,-205);
        preview.append(canvas);
      });
      return;
    }
    const form = find("#fitting-measures");
    const estimate = find("#fitting-estimate");
    const advice = find("#fitting-advice");
    const height = form.elements.height;
    function showEstimate() {
      estimate.textContent = shoulder && height.value && height.validity.valid
        ? `Photo estimates: shoulder span ${Math.round(shoulder.shoulder * Number(height.value))} cm; shoulder to floor ${Math.round(shoulder.drop * Number(height.value))} cm. Check with a tape before tailoring.`
        : shoulder ? "Full-body pose detected. Enter your height to estimate shoulder span." : "";
    }
    const adviceButton = $("button", form);
    let adviceVersion = 0;
    form.oninput = () => { adviceVersion++; showEstimate(); advice.textContent = ""; };
    form.onsubmit = async (event) => {
      event.preventDefault();
      const flags = Object.fromEntries(Object.keys(measures).map((key) =>
        ["have" + key[0].toUpperCase() + key.slice(1), Boolean(form.elements[key].value)]));
      const missing = ["bust", "waist", "hip"].filter((key) => !form.elements[key].value);
      adviceButton.disabled = true;
      const version = adviceVersion;
      advice.textContent = "Preparing fit guidance…";
      const response = await draftAgent("fit", JSON.stringify({ garment: listing.garment, ...flags, hasSizeChart: false }));
      if (!active) return;
      adviceButton.disabled = false;
      if (version !== adviceVersion) return;
      advice.textContent = response.mode === "live"
        ? ["Lyzr guidance:", response.fields.checklist, response.fields.nextStep].filter(Boolean).join(" ")
        : "Local fit guidance: " + (missing.length ? "Measure " + missing.join(", ") + " with a tape. " : "Keep your tape measurements for the weaver. ") +
          "Ask the weaver for blouse sizing and the finished fabric length; no size chart is attached.";
    };


    const picks = find("#mirror-picks");
    function suggest(current) {
      const others = Store.published().filter(l => l.garment === "saree" && l.id !== current.id &&
        LiveDrape.supports(l) && l.stock !== 0 && l.price > 0);
      const choices = [];
      function choose(reason, matches) {
        const item = others.filter(l => !choices.some(c => c.item.id === l.id) && matches(l))
          .sort((a,b) => Math.abs(a.price-current.price) - Math.abs(b.price-current.price))[0];
        if (item) choices.push({item,reason});
      }
      if (current.id !== listing.id) choose("Original selection", l => l.id === listing.id);
      choose("Same colour, different fabric", l => l.colours?.[0] === current.colours?.[0] && l.fabric !== current.fabric);
      choose("Same fabric, new colour", l => l.fabric === current.fabric && l.colours?.[0] !== current.colours?.[0]);
      choose("Lower price", l => l.price < current.price);
      picks.innerHTML = `<div aria-live="polite"><p class="eyebrow">Mirror selection</p>
        <strong>${esc(current.title)} · ${Jury.rupees(current.price)}</strong></div>
        ${Jury.texture(current)}
        ${current !== listing ? '<button type="button" class="quiet" id="pick-product">View this saree</button><p class="media-note">Switches affect the live mirror only. Open the saree to use photo try-on.</p>' : ""}
        <h3>Try another weave</h3><div class="weave-picks">${choices.map(({item,reason},i) =>
          `<button type="button" class="quiet" data-pick="${i}">${Jury.image(item)}<small>${reason}</small>${esc(item.title)}<br>${Jury.rupees(item.price)}</button>`).join("")}</div>`;
      if (current !== listing) find("#pick-product").onclick = () => viewProduct(current);
      picks.querySelectorAll("[data-pick]").forEach(button => button.onclick = () => {
        const next = choices[Number(button.dataset.pick)].item;
        draw = LiveDrape.mesh(liveCanvas, next);
        suggest(next);
      });
    }
    suggest(listing);
    const consent = find("#fitting-consent");
    const processingLabel = find("#fitting-processing");
    const run = find("#fitting-run");
    const generate = find("#fitting-generate");
    const photos = find("#fitting-photos");
    const compare = find("#fitting-compare");
    const originalTab = find("#fitting-view-original");
    const resultTab = find("#fitting-view-result");
    const original = find("#fitting-original");
    const result = find("#fitting-result");
    const originalBox = find("#fitting-original-box");
    const resultBox = find("#fitting-result-box");
    const caption = find("#fitting-caption");
    const ad = find("#fitting-ad");
    const adStatus = find("#fitting-ad-status");
    const adLink = find("#fitting-ad-link");
    const saveAd = find("#fitting-save-ad");
    const draftAd = find("#fitting-draft-ad");
    const copy = find("#fitting-ad-copy");
    draftAd.onclick = async () => {
      draftAd.disabled = true;
      copy.textContent = "Drafting ad copy…";
      const response = await draftAgent("fitad", JSON.stringify({
        garment: listing.garment, fabric: listing.fabric, colours: listing.colours
      }));
      if (!active) return;
      draftAd.disabled = false;
      copy.textContent = response.mode === "live" && /AI try-on/i.test(response.fields.caption || "")
        ? [response.fields.headline, response.fields.caption].filter(Boolean).join(" — ")
        : "See the saree drape in this AI try-on preview. Not product footage.";
    };
    const adStorageKey = "loombloom.fitting-ad." + Store.session()?.id + "." + listing.id;
    const validAdUrl = (url) => /^\/api\/fitting\/ad\/[0-9a-f-]{36}$/.test(url || "");
    let lastAd;
    try { lastAd = localStorage.getItem(adStorageKey); } catch {}
    function showAdControls(hasResult = false) {
      const saved = validAdUrl(lastAd);
      ad.hidden = !hasResult && !saved;
      saveAd.hidden = !hasResult;
      adLink.hidden = !saved;
      draftAd.hidden = !saved;
      if (saved) adLink.href = lastAd;
    }
    showAdControls();
    saveAd.onclick = async () => {
      const version = photoVersion;
      saveAd.disabled = true;
      adStatus.textContent = "Saving a private portrait MP4…";
      try {
        await result.decode();
        if (!active || version !== photoVersion) return;
        const fittedPhoto = frame(result, result.naturalWidth, result.naturalHeight);
        const response = await fetch("/api/fitting/ad", {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ listingId: listing.id, photo: fittedPhoto })
        });
        const output = await response.json();
        if (!active || version !== photoVersion) return;
        if (!response.ok || !validAdUrl(output.url)) {
          throw new Error(output.error || "Could not save the ad.");
        }
        lastAd = output.url;
        try { localStorage.setItem(adStorageKey, lastAd); } catch {}
        showAdControls(true);
        adStatus.textContent = "Saved privately to this LoomBloom database.";
      } catch (error) {
        if (active && version === photoVersion) { saveAd.disabled = false; adStatus.textContent = error.message; }
      }
    };
    function viewPhoto(view) {
      photos.dataset.view = view;
      originalTab.setAttribute("aria-pressed", String(view === "original"));
      resultTab.setAttribute("aria-pressed", String(view === "result"));
    }
    originalTab.onclick = () => viewPhoto("original");
    resultTab.onclick = () => viewPhoto("result");
    function showResult() {
      resultBox.hidden = false;
      compare.hidden = false;
      viewPhoto("result");
      if (matchMedia("(max-width: 560px)").matches) {
        resultTab.focus({ preventScroll: true });
        compare.scrollIntoView({ block: "start" });
      }
    }
    function updateRun() { run.disabled = !(photo && usable && processing && consent.checked && !render); }
    fetch("/api/fitting", { signal: AbortSignal.timeout(8000) })
      .then((response) => response.ok ? response.json() : null).then((config) => {
        if (!active) return;
        if (config?.processing === "local" || config?.processing === "hosted") processing = config.processing;
        processingLabel.textContent = processing === "local"
          ? "Use this photo on the LoomBloom server. It will not be uploaded to a hosted model or saved."
          : processing === "hosted"
            ? "Send this photo to the FASHN try-on service hosted by Hugging Face. It may retain temporary files; LoomBloom does not save your photo."
            : "The try-on server is not available.";
        updateRun();
      }).catch(() => {
        if (active) processingLabel.textContent = "The try-on server is not available.";
      });
    function resetPhoto() {
      photoVersion++;
      render?.abort();
      render = null;
      photo = null;
      shoulder = null;
      usable = false;
      consent.checked = false;
      result.removeAttribute("src");
      original.removeAttribute("src");
      resultBox.hidden = true;
      compare.hidden = true;
      viewPhoto("original");
      originalBox.hidden = true;
      photos.hidden = true;
      generate.hidden = true;
      showAdControls();
      saveAd.disabled = false;
      saveAd.textContent = "Save as ad video";
      adStatus.textContent = "";
      showEstimate();
      updateRun();
    }
    async function selectPhoto(data) {
      resetPhoto();
      const version = photoVersion;
      photo = data;
      original.src = data;
      originalBox.hidden = false;
      photos.hidden = false;
      status.textContent = "Checking for a full-body pose on this device…";
      try {
        const [task] = await Promise.all([detector(), original.decode()]);
        if (!active || version !== photoVersion) return;
        shoulder = analyze(task, original);
        usable = Boolean(shoulder);
        status.textContent = usable ? "Full-body photo ready." :
          "Could not see one full body facing forward. Retake with your head, shoulders and feet in frame.";
      } catch {
        if (!active || version !== photoVersion) return;
        usable = true;
        status.textContent = "Local pose check is unavailable. Check that your head and feet are visible before submitting.";
      }
      generate.hidden = !usable;
      showEstimate();
      updateRun();
    }
    find("#fitting-upload").onchange = async (event) => {
      const file = event.currentTarget.files[0];
      if (!file) return;
      cameraOff();
      resetPhoto();
      const version = photoVersion;
      if (!/^image\/(jpeg|png|webp)$/.test(file.type) || file.size > 12 * 1024 * 1024) {
        status.textContent = "Choose a JPEG, PNG or WebP photo under 12 MB.";
        return;
      }
      const url = URL.createObjectURL(file);
      try {
        const image = new Image();
        image.src = url;
        await image.decode();
        if (!active || version !== photoVersion) return;
        await selectPhoto(frame(image, image.naturalWidth, image.naturalHeight));
      } catch {
        if (active && version === photoVersion) status.textContent = "This photo could not be opened.";
      } finally { URL.revokeObjectURL(url); }
    };
    capture.onclick = () => {
      if (!video.videoWidth || !stream) return;
      const data = frame(video, video.videoWidth, video.videoHeight);
      cameraOff();
      find("#fitting-upload").value = "";
      selectPhoto(data);
    };
    if (hasSample) find("#fitting-sample").onclick = () => {
      cameraOff();
      resetPhoto();
      find("#fitting-upload").value = "";
      original.src = "fitting-demo-person.jpg";
      result.src = "fitting-demo-ilkal.jpg";
      caption.textContent = "Pre-rendered Ilkal sample · not a live fit";
      photos.hidden = originalBox.hidden = false;
      showResult();
      showAdControls(true);
      saveAd.textContent = "Save sample ad video";
      status.textContent = "Synthetic sample. No personal photo was sent.";
    };
    consent.onchange = () => {
      if (!consent.checked && render) {
        render.abort();
        render = null;
        status.textContent = "Stopped waiting for the hosted preview.";
      }
      updateRun();
    };
    run.onclick = async () => {
      if (run.disabled) return;
      const request = new AbortController();
      render = request;
      updateRun();
      status.textContent = processing === "local"
        ? "Rendering on the LoomBloom server. Keep this screen open; it can take a few minutes."
        : "Rendering your saree preview. This can take a minute…";
      resultBox.hidden = true;
      compare.hidden = true;
      viewPhoto("original");
      try {
        const response = await fetch("/api/fitting", {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ listingId: listing.id, photo, sharePhoto: processing === "hosted" }), signal: request.signal
        });
        const output = await response.json();
        if (!active || render !== request) return;
        if (!response.ok || !/^data:image\/(jpeg|png|webp);base64,/.test(output.image || "")) {
          throw new Error(output.error || "Try-on is unavailable.");
        }
        result.src = output.image;
        await result.decode();
        if (!active || render !== request) return;
        caption.textContent = "Generated try-on · drape preview, not exact fit";
        showResult();
        showAdControls(true);
        status.textContent = "Your try-on is ready.";
      } catch (error) {
        if (active && render === request) status.textContent = error.message || "Could not render the try-on.";
      } finally {
        if (render === request) { render = null; updateRun(); }
      }
    };
  }

  return { open: openFitting };
})();
