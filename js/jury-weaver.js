(() => {
  const { $, main, esc, label, rupees, title, notice, number, media, sampleVideo, formValues, draftAgent } = Jury;
  const languages = {
    en: {
      name: "English", locale: "en-IN", start: "Start in English",
      instructions: ["Describe the item by speaking or typing. Add a photo and a short product video.", "Check the listing facts and fill any missing details you know. Choose whether buyers can request changes.", "Review the listing and its media. Approve the listing when you are ready to publish.", "Your listing is visible in the shop. Download or share your promotion kit."],
      sample: "Red cotton saree from Ilkal, Karnataka. ₹2,200 per saree. Minimum 10, 14 days. The contrasting border frames the red."
    },
    kn: {
      name: "ಕನ್ನಡ", locale: "kn-IN", start: "ಕನ್ನಡದಲ್ಲಿ ಪ್ರಾರಂಭಿಸಿ",
      instructions: ["ನಿಮ್ಮ ಉತ್ಪನ್ನದ ಬಗ್ಗೆ ಮಾತಾಡಿ ಅಥವಾ ಟೈಪ್ ಮಾಡಿ. ಒಂದು ಫೋಟೋ ಮತ್ತು ಚಿಕ್ಕ ವೀಡಿಯೊ ಸೇರಿಸಿ.", "ಉತ್ಪನ್ನದ ಮಾಹಿತಿಯನ್ನು ಪರಿಶೀಲಿಸಿ. ಗೊತ್ತಿರುವ ವಿವರಗಳನ್ನು ಸೇರಿಸಿ. ಗ್ರಾಹಕರು ಬದಲಾವಣೆ ಕೇಳಬಹುದೇ ಎಂದು ಆಯ್ಕೆ ಮಾಡಿ.", "ಉತ್ಪನ್ನದ ಮಾಹಿತಿ, ಫೋಟೋ ಮತ್ತು ವೀಡಿಯೊ ಪರಿಶೀಲಿಸಿ. ಸಿದ್ಧವಾದಾಗ ಪ್ರಕಟಿಸಿ.", "ನಿಮ್ಮ ಉತ್ಪನ್ನ ಈಗ ಅಂಗಡಿಯಲ್ಲಿ ಕಾಣುತ್ತದೆ. ಪ್ರಚಾರದ ಸಾಮಗ್ರಿಗಳನ್ನು ಡೌನ್‌ಲೋಡ್ ಮಾಡಿ ಅಥವಾ ಹಂಚಿಕೊಳ್ಳಿ."],
      sample: "ಇದು ಕೆಂಪು ಹತ್ತಿ ಸೀರೆ. ಕರ್ನಾಟಕದ ಇಳಕಲ್. ಬೆಲೆ 2200 ರೂಪಾಯಿ. ಕನಿಷ್ಠ 10. 14 ದಿನಗಳು. ಕೆಂಪು ಬಣ್ಣಕ್ಕೆ ಹೊಂದುವ ಅಂಚು ಇದೆ."
    },
    te: {
      name: "తెలుగు", locale: "te-IN", start: "తెలుగులో ప్రారంభించండి",
      instructions: ["మీ వస్తువు గురించి మాట్లాడండి లేదా టైప్ చేయండి. ఒక ఫోటో, చిన్న వీడియో జోడించండి.", "వివరాలు పరిశీలించి మీకు తెలిసిన సమాచారం జోడించండి. కొనుగోలుదారులు మార్పులు అడగవచ్చో ఎంచుకోండి.", "వివరాలు, ఫోటో, వీడియో చూడండి. సిద్ధమైన తర్వాత ప్రచురించండి.", "మీ వస్తువు ఇప్పుడు దుకాణంలో కనిపిస్తుంది. ప్రచార సామగ్రిని డౌన్‌లోడ్ చేయండి లేదా పంచుకోండి."],
      sample: "ఇది ఎరుపు నూలు చీర. కర్ణాటకలోని ఇలకల్. 2200 రూపాయలు. కనీసం 10. 14 రోజులు. చీరకు బంగారు అంచు ఉంది."
    }
  };
  const zones = ["body", "border", "pallu", "fabric", "weave", "length"];
  const facts = {
    fabric: "Fabric", colour: "Colour", region: "Craft region", price: "Unit price (₹)",
    stock: "Retail stock", minQty: "Wholesale minimum", capacity: "Batch capacity", leadDays: "Lead time (days)"
  };
  const numericFacts = ["price", "stock", "minQty", "capacity", "leadDays"];
  let draft = { step: -1, lang: "en", transcript: "", muted: false };
  let recognition;
  let activeSpeech;
  let statusText = "";

  function t(key, values = {}) {
    const locale = draft.lang === "kn" ? 0 : draft.lang === "te" ? 1 : -1;
    return (WeaverCopy[key]?.[locale] || key).replace(/\{(\w+)\}/g, (_, name) => values[name] ?? "");
  }

  function voiceStatus(message) {
    statusText = message;
    const status = $("#voice-status");
    if (status) status.textContent = message;
  }

  function speak(text, control) {
    if (recognition || (!text && (draft.step < 0 || draft.muted))) return;
    const synth = window.speechSynthesis;
    const language = languages[draft.lang];
    if (control && !$("#voice-status")) {
      const status = document.createElement("p");
      status.id = "voice-status";
      status.setAttribute("role","status");
      control.after(status);
    }
    if (!synth) return voiceStatus(t("Read-aloud is unavailable. Step instructions are shown above."));
    const voice = synth.getVoices().find((entry) =>
      entry.lang.toLowerCase().split(/[-_]/)[0] === draft.lang && (draft.lang === "en" || entry.localService));
    if (!voice) return voiceStatus(t("This device has no matching voice available. Read the step instructions above."));
    synth.cancel();
    for (const other of main.querySelectorAll('.studio-read[aria-pressed="true"]')) {
      other.setAttribute("aria-pressed","false");
      other.replaceChildren(icon("sound"),t("Read aloud"));
    }
    const sentences = (text || language.instructions[draft.step]).split(/(?<=[.!?।])\s+/);
    const finish = () => {
      if (!control) return;
      control.setAttribute("aria-pressed","false");
      control.replaceChildren(icon("sound"),t("Read aloud"));
    };
    const next = () => {
      const utterance = activeSpeech = new SpeechSynthesisUtterance(sentences.shift());
      utterance.lang = language.locale;
      utterance.voice = voice;
      utterance.onend = () => {
        if (activeSpeech !== utterance) return;
        if (sentences.length && !recognition && (!control || control.isConnected)) next();
        else finish();
      };
      utterance.onerror = (event) => {
        if (activeSpeech !== utterance) return;
        finish();
        if (!["canceled", "interrupted"].includes(event.error)) voiceStatus(t("Read-aloud failed. The step instructions are shown above."));
      };
      synth.speak(utterance);
    };
    if (control) {
      control.setAttribute("aria-pressed","true");
      control.replaceChildren(icon("stop"),t("Stop reading"));
    }
    voiceStatus("");
    next();
  }

  function stopRecognition() {
    if (!recognition) return;
    recognition.onend = recognition.onerror = recognition.onresult = null;
    recognition.abort();
    recognition = null;
  }

  function dictate() {
    if (recognition) {
      recognition.stop();
      return;
    }
    const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!Recognition) return voiceStatus(t("Speech recognition is unavailable. Type or use the sample transcript."));
    main.querySelector('.studio-read[aria-pressed="true"]')?.click();
    window.speechSynthesis?.cancel();
    recognition = new Recognition();
    recognition.lang = languages[draft.lang].locale;
    const transcript = $("#transcript");
    const original = transcript.value.trim();
    const button = $("#dictate");
    recognition.onresult = (event) => {
      transcript.value = [original, event.results[0][0].transcript].filter(Boolean).join(" ");
      transcript.dispatchEvent(new Event("input"));
    };
    const listening = t("Listening in {language}…", { language: languages[draft.lang].name });
    recognition.onerror = () => voiceStatus(t("Microphone permission or speech recognition failed. Type or use the sample transcript."));
    recognition.onend = () => {
      recognition = null;
      button.replaceChildren(icon("mic"), t("Record description"));
      if (statusText === listening) voiceStatus(t("Recording ended. You can edit the transcript."));
    };
    try {
      recognition.start();
      button.replaceChildren(icon("stop"), t("Stop recording"));
      voiceStatus(listening);
    } catch {
      stopRecognition();
      voiceStatus(t("Could not start the microphone. Type or use the sample transcript."));
    }
  }

  function chooseLanguage() {
    main.insertAdjacentHTML("beforeend", `<section class="panel studio"><h2>${t("Choose your speaking language")}</h2>
      <div class="language-picks">${Object.entries(languages).map(([code, item]) => `<button data-language="${code}" lang="${code}">${item.start}</button>`).join("")}</div>
      <p class="muted">${t("Read-aloud uses a matching device voice when available. You can also type.")}</p></section>`);
    for (const button of main.querySelectorAll("[data-language]")) button.onclick = () => {
      draft.lang = button.dataset.language;
      draft.step = 0;
      render("new", true);
    };
  }

  async function readFile(file, image) {
    if (!file) return;
    if (image ? !/^image\/(jpeg|png|webp)$/.test(file.type) : !/^video\/(mp4|webm|quicktime|ogg)$/.test(file.type)) {
      throw new Error(image ? "Choose a JPG, PNG or WebP photo." : "Choose an MP4, WebM, MOV or Ogg product video.");
    }
    if (file.size > (image ? 2 : Store.databaseMode ? 12 : 1.2) * 1024 * 1024) {
      throw new Error(image ? "Choose a photo under 2 MB." : "The clip is too large. Try a shorter clip or use the demo media.");
    }
    const data = await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
    if (image) {
      const photo = new Image();
      photo.src = data;
      try { await photo.decode(); }
      catch { throw new Error(t("Unable to open this photo. Choose a valid JPG, PNG or WebP image.")); }
    } else {
      const video = document.createElement("video");
      video.preload = "metadata";
      const playable = await new Promise((resolve) => {
        const timeout = setTimeout(() => resolve(false), 4000);
        const done = (success) => { clearTimeout(timeout); resolve(success); };
        video.onloadedmetadata = () => done(video.videoWidth > 0);
        video.onerror = () => done(false);
        video.src = data;
      });
      video.removeAttribute("src");
      video.load();
      if (!playable) throw new Error(t("This browser could not play that clip. Try MP4 or WebM."));
    }
    return data;
  }

  function localFields(text) {
    const result = AI.understandMaker(text);
    const knownPlaces = [...new Set(Object.values(Store.state.weavers).map((weaver) => weaver.place).filter(Boolean))];
    const region = knownPlaces.find((name) => text.toLowerCase().includes(name.toLowerCase())) ||
        (/ಇಳಕಲ್|ఇలకల్/.test(text) ? "Ilkal, Karnataka" : text.includes("గద్వాల్") ? "Gadwal, Telangana" : "");
    const garment = Store.catalogueTypes.includes(result.garment) ? result.garment : "";
    const colour = result.colours[0] || "";
    const normalized = AI.normalise(text);
    const stock = normalized.match(/(?:retail stock|in stock|stock)\s*[:=]?\s*(\d+)/i)?.[1];
    const capacity = normalized.match(/(?:batch capacity|per batch)\s*[:=]?\s*(\d+)/i)?.[1];
    const story = text.split(/[.!?।]/).map((line) => line.trim()).find((line) =>
      /^(?:I learned|I started|I chose|My mother|My father|We learned|ನಾನು ಕಲಿತ|నా అమ్మ)/i.test(line));
    const fields = {
      ...result, garment, colour, region,
      price: /₹|\b(?:rupees|rs\b|price|inr)\b|ರೂಪಾಯಿ|రూపాయ/i.test(normalized) ? result.price : null,
      stock: stock === undefined ? null : Number(stock),
      capacity: capacity === undefined ? null : Number(capacity),
      minQty: /\b(?:minimum|min\b|at least|moq)\b|ಕನಿಷ್ಠ|కనీసం/i.test(normalized) ? result.minQty : null,
      story: story?.slice(0, 700) || ""
    };
    const example = listingExamples().find(item => item.text === text.trim());
    if (example) Object.assign(fields, example.facts);
    fields.title = fields.garment ? localizedTitle(fields, draft.lang) : "";
    for (const [code, name] of [["en", "english"], ["kn", "kannada"], ["te", "telugu"]]) {
      fields[name] = fields.garment ? localizedTitle(fields, code) + (fields.price ? " · " + rupees(fields.price) : "") : "";
    }
    return fields;
  }

  function localizedTitle(fields, language) {
    return [
      fields.colour && AI.word("colour", fields.colour, language),
      fields.fabric && AI.word("fabric", fields.fabric, language),
      AI.word("garment", fields.garment, language)
    ].filter(Boolean).join(" ");
  }

  function listingExamples() {
    return [
      {title:t("Ilkal cotton saree"),text:languages[draft.lang].sample,
        facts:{garment:"saree",fabric:"cotton",colour:"red",region:"Ilkal, Karnataka",price:2200,minQty:10,leadDays:14}},
      {title:t("Gadwal silk saree"),text:t("Blue silk saree from Gadwal, Telangana. Gold border. ₹4,800 per saree. Minimum 3. Ready in 21 days."),
        facts:{garment:"saree",fabric:"silk",colour:"blue",region:"Gadwal, Telangana",price:4800,minQty:3,leadDays:21}},
      {title:t("Striped dress material"),text:t("Green cotton dress material with fine stripes. ₹420 per metre. Minimum 5 metres. Ready in 7 days."),
        facts:{garment:"fabric",fabric:"cotton",colour:"green",price:420,minQty:5,leadDays:7}}
    ];
  }

  function productMedia() {
    return `        <div class="form-grid">
          <label>${t("Product photo")}<input type="file" id="photo" accept="image/jpeg,image/png,image/webp"></label>
          <div>
            <button type="button" id="product-video" aria-expanded="false" aria-controls="video-sources">${t("Product video")}</button>
            <div id="video-sources" class="actions" hidden>
              <button type="button" class="quiet" data-source="clip">${t("Choose from files")}</button>
              <button type="button" class="quiet" data-source="camera-clip">${t("Record video")}</button>
            </div>
            <input hidden type="file" id="clip" accept="video/mp4,video/webm,video/quicktime,video/ogg">
            <input hidden type="file" id="camera-clip" accept="video/*" capture="environment">
          </div>
        </div>
        <button type="button" id="sample-media" class="quiet">${t("Attach demo photo and clip")}</button>
        <p id="media-status" role="status">${draft.video ? (draft.video === sampleVideo ? t("Demo media attached.") : t("Product video attached.")) : t("Video is needed for review, not for drafting.")} ${draft.image ? t("Photo attached.") : ""}</p>
        <small>${t("Use fictional or demo-cleared media. Approved listings are visible to everyone.")}</small>
`;
  }

  function bindProductMedia(form) {
    const videoButton = $("#product-video"), sources = $("#video-sources");
    videoButton.onclick = () => {
      sources.hidden = !sources.hidden;
      videoButton.setAttribute("aria-expanded", String(!sources.hidden));
    };
    for (const button of sources.querySelectorAll("[data-source]")) {
      button.onclick = () => {
        const input = form.querySelector("#" + button.dataset.source);
        input.value = "";
        input.click();
        sources.hidden = true;
        videoButton.setAttribute("aria-expanded", "false");
        videoButton.focus();
      };
    }
    let loading = 0;
    const mediaVersions = { photo: 0, clip: 0 };
    $("#sample-media").onclick = () => {
      mediaVersions.clip++;
      if (!draft.image) draft.image = { kind: "photo", src: "collection.jpg", crop: 0 };
      draft.video = sampleVideo;
      $("#media-status").textContent = draft.image.kind === "upload" ? "Your photo and the demo clip are attached." : t("Demo photo and reference clip attached.");
    };
    for (const [selector, isPhoto] of [["#photo", true], ["#clip", false], ["#camera-clip", false]]) {
      $(selector).onchange = async (event) => {
        const file = event.target.files[0];
        if (!file) return;
        const key = isPhoto ? "photo" : "clip";
        const version = ++mediaVersions[key];
        loading++;
        $("#media-status").textContent = t("Checking media…");
        try {
          const data = await readFile(file, isPhoto);
          if (version !== mediaVersions[key] || !form.isConnected) return;
          if (isPhoto) draft.image = { kind: "upload", data };
          else draft.video = data;
          $("#media-status").textContent = t(isPhoto ? "Photo attached." : "Playable product video attached.");
        } catch (error) {
          if (form.isConnected && version === mediaVersions[key]) $("#media-status").textContent = error.message || t("Could not read media.");
        } finally { loading--; }
      };
    }
    return () => loading > 0;
  }

  function describe() {
    main.insertAdjacentHTML("beforeend", `<section class="panel studio"><h2>${t("Describe your weave")}</h2>
      <form id="describe-form" class="stack">
        <div class="actions"><button id="dictate" type="button">${t("Record description")}</button></div>
        <small>${t("Speech recognition uses your browser’s service and may send audio to that provider.")}</small>
        <div class="weave-examples">
          <label>${t("Sample descriptions")}<select id="description-example">
            ${listingExamples().map((item,i)=>`<option value="${i}">${esc(item.title)}</option>`).join("")}
          </select></label>
          <p id="description-example-copy"></p>
          <button id="sample-text" class="quiet" type="button">${t("Use sample transcript")}</button>
        </div>
        <label>${t("Editable transcript")}<textarea id="transcript" required maxlength="1800" rows="4" lang="${draft.lang}">${esc(draft.transcript)}</textarea></label>
        <div id="description-summary" class="weave-summary" aria-live="polite"></div>
        ${productMedia()}
        <label class="check"><input type="checkbox" id="agent-consent" ${draft.consent ? "checked" : ""}> ${t("Allow Lyzr to process this transcript. Use product details only.")}</label>
        <button type="submit">${t("Generate editable draft")}</button>
        <p id="draft-status" role="status"></p>
      </form></section>`);
    const form = $("#describe-form");
    const busy = bindProductMedia(form);
    const transcript = $("#transcript");
    const chooser = $("#description-example");
    const summary = $("#description-summary");
    const updateSummary = () => {
      draft.transcript = transcript.value;
      const text = transcript.value.trim();
      const data = text ? localFields(text) : {};
      const details = [data.title || [data.colour,data.fabric].filter(Boolean).join(" "), data.region, data.price && rupees(data.price),
        data.minQty && t("Wholesale minimum")+": "+data.minQty,
        data.leadDays && t("Lead time (days)")+": "+data.leadDays].filter(Boolean);
      summary.textContent = t("Quick summary")+": "+(details.join(" · ") || t("Mention the item, fabric, colour, price and lead time."));
      $("#draft-status").textContent = "";
    };
    $("#dictate").onclick = dictate;
    transcript.oninput = updateSummary;
    const examples = listingExamples();
    const showExample = () => {
      $("#description-example-copy").textContent = examples[chooser.value].text;
    };
    chooser.onchange = showExample;
    showExample();
    $("#sample-text").onclick = () => {
      const example = examples[chooser.value];
      if (transcript.value.trim() && !examples.some(item=>item.text===transcript.value.trim())) {
        transcript.value = transcript.value.trim()+" "+example.text;
      } else transcript.value = example.text;
      updateSummary();
      transcript.focus();
    };
    updateSummary();
    form.onsubmit = async (event) => {
      event.preventDefault();
      const warn = message => { $("#draft-status").textContent = message; };
      if (busy()) return warn(t("Wait for the media check to finish."));
      stopRecognition();
      draft.transcript = $("#transcript").value.trim();
      if (!draft.transcript) return warn(t("Enter a product description first."));
      if (Store.hasContact(draft.transcript)) return warn(t("Remove contact details from the product description."));
      draft.consent = $("#agent-consent").checked;
      const submit = form.querySelector("[type=submit]");
      submit.disabled = true;
      $("#draft-status").textContent = t("Preparing your draft…");
      const unchanged = draft.previousText === draft.transcript && draft.fields;
      const fallback = unchanged || localFields(draft.transcript);
      draft.previousText = draft.transcript;
      const response = draft.consent && !unchanged
        ? await draftAgent("listing", draft.transcript, draft.lang)
        : { mode: "demo", reason: "Local draft selected" };
      if (!form.isConnected) return;
      draft.fields = response.mode === "live"
        ? { ...response.fields, garment: response.fields.garment || fallback.garment }
        : fallback;
      if (!unchanged) draft.source = response.mode === "live" ? t("Live Lyzr draft") : t("Local draft");
      draft.step = 1;
      render("new", true);
      $("#edit-form").scrollIntoView({block:"start"});
    };
  }

  function edit() {
    const d = draft.fields;
    main.insertAdjacentHTML("beforeend", `<section class="panel studio"><h2>${t("Check your listing")}</h2><p class="muted">${esc(draft.source)}. ${t("Empty facts will be shown as unknown.")}</p>
      <form id="edit-form" class="stack">
        <label>${t("Listing title")}<input name="title" required maxlength="100" value="${esc(d.title)}"></label>
        <div class="form-grid">
          <label>${t("Item")}<select name="garment" required><option value="">${t("Choose an item")}</option>${Store.catalogueTypes.map((kind) => `<option value="${kind}" ${d.garment === kind ? "selected" : ""}>${t(label(kind))}</option>`).join("")}</select></label>
          ${Object.entries(facts).map(([name, text]) => `<label>${t(text)}<input name="${name}" ${numericFacts.includes(name) ? `type="number" min="${name === "stock" ? 0 : 1}" max="10000000"` : 'maxlength="100"'} placeholder="${t("Unknown")}" value="${esc(d[name])}"></label>`).join("")}
        </div>
        <label>${t("Artisan story (optional)")}<textarea rows="3" name="story" maxlength="700" placeholder="${t("Add your own words or leave blank")}">${esc(d.story)}</textarea></label>
        <div class="stack">
          <label>${t("Story video (optional)")}<input type="file" id="story-video" accept="video/mp4,video/webm,video/quicktime,video/ogg"></label>
          <small>${t("Share a short video about how you started your weaving business, or tell the story behind this weave. Shoppers can watch it separately from the product video.")}</small>
          <p id="story-video-status" role="status">${draft.storyVideo ? t("Story video attached.") : ""}</p>
          <div><button type="button" class="quiet" id="remove-story-video" ${draft.storyVideo ? "" : "hidden"}>${t("Remove story video")}</button></div>
        </div>
        <details><summary>${t("Review translations")}</summary><div class="stack">
          <small>${t("Check these drafts against any changes you made to the listing facts.")}</small>
          ${["english", "kannada", "telugu"].map((name, i) => `<label>${t(label(name))}<textarea name="${name}" rows="2" maxlength="700" lang="${["en", "kn", "te"][i]}">${esc(d[name])}</textarea></label>`).join("")}
        </div></details>
        <label class="check"><input type="checkbox" name="allow" ${draft.allow ? "checked" : ""}> ${t("Allow customization")}</label>
        <fieldset id="limits" ${draft.allow ? "" : "hidden"}><legend>${t("Allowed options")}</legend>
          <p class="muted">${t("Separate options with commas. For body, border and pallu, use colour names such as gold, maroon or indigo.")}</p>
          <div class="form-grid">${zones.map((zone) => `<label>${t(label(zone))}<input name="option-${zone}" maxlength="140" value="${esc(draft.options?.[zone]?.join(", "))}"></label>`).join("")}</div>
        </fieldset>
        ${productMedia()}
        <div class="actions"><button type="submit">${t("Review complete draft")}</button><button class="quiet" type="button" id="back">${t("Back to description")}</button></div>
      </form></section>`);
    const form = $("#edit-form");
    const busy = bindProductMedia(form);
    const storyVideoInput = $("#story-video");
    const storyStatus = $("#story-video-status");
    const removeStoryVideo = $("#remove-story-video");
    const reviewButton = form.querySelector('[type="submit"]');
    let videoVersion = 0;
    storyVideoInput.onchange = async () => {
      const file = storyVideoInput.files[0];
      if (!file) return;
      const version = ++videoVersion;
      reviewButton.disabled = true;
      removeStoryVideo.hidden = false;
      storyStatus.textContent = t("Checking story video…");
      try {
        const video = await readFile(file, false);
        if (!form.isConnected || version !== videoVersion) return;
        draft.storyVideo = video;
        storyStatus.textContent = t("Story video attached.");
      } catch (error) {
        if (!form.isConnected || version !== videoVersion) return;
        storyVideoInput.value = "";
        storyStatus.textContent = error.message + (draft.storyVideo ? " " + t("The previous story video is still attached.") : "");
      } finally {
        if (form.isConnected && version === videoVersion) {
          removeStoryVideo.hidden = !draft.storyVideo;
          reviewButton.disabled = false;
        }
      }
    };
    removeStoryVideo.onclick = () => {
      videoVersion++;
      delete draft.storyVideo;
      storyVideoInput.value = "";
      storyStatus.textContent = t("Story video removed.");
      removeStoryVideo.hidden = true;
      reviewButton.disabled = false;
    };
    form.elements.allow.onchange = () => { $("#limits").hidden = !form.elements.allow.checked; };
    const capture = () => {
      const data = formValues(form);
      for (const key of ["title", "garment", ...Object.keys(facts), "story", "english", "kannada", "telugu"]) {
        d[key] = numericFacts.includes(key) ? number(data[key]) : data[key].trim();
      }
      draft.allow = Boolean(data.allow);
      draft.options = Object.fromEntries(zones.map((zone) => [zone, [...new Set(data["option-" + zone].split(",").map((value) => value.trim().toLowerCase()).filter(Boolean))].slice(0, 8)]).filter(([, values]) => values.length));
    };
    $("#back").onclick = () => { capture(); draft.step = 0; render("new", true); };
    form.onsubmit = (event) => {
      event.preventDefault();
      if (reviewButton.disabled) return;
      if (busy() || !draft.video) {
        const status = $("#media-status");
        status.textContent = t(busy() ? "Wait for the media check to finish." : "Attach a playable product video or the demo clip.");
        status.scrollIntoView({block:"center"});
        $("#product-video").focus({preventScroll:true});
        return;
      }
      capture();
      if ([...Object.values(d), ...Object.values(draft.options).flat()].some(Store.hasContact)) return notice(t("Remove contact details before continuing."));
      if (draft.allow && !Object.keys(draft.options).length) return notice(t("Add at least one allowed option."));
      if (draft.allow && ["body", "border", "pallu"].some((zone) => draft.options[zone]?.some((value) => !Jury.swatchColour(value)))) {
        return notice(t("Use colour names such as gold, maroon or indigo for swatch options."));
      }
      draft.step = 2;
      render("new", true);
    };
  }

  function listing() {
    const d = draft.fields;
    const maker = Store.weaver();
    return {
      id: draft.id ||= Store.uid("l_"), weaverId: maker.id, brand: maker.brand,
      title: d.title, garment: d.garment, fabric: d.fabric, colours: d.colour ? [d.colour.toLowerCase()] : [],
      region: d.region, price: d.price, stock: d.stock, minQty: d.minQty, leadDays: d.leadDays, capacity: d.capacity,
      story: d.story, translations: { English: d.english, Kannada: d.kannada, Telugu: d.telugu },
      ...(draft.storyVideo ? { storyVideo: draft.storyVideo } : {}),
      options: draft.allow ? draft.options : {}, image: draft.image, video: draft.video, sample: draft.video === sampleVideo,
      createdAt: Date.now(), published: true, styles: [], stats: { views: {}, samples: 0, trials: 0 }
    };
  }

  function review() {
    const l = listing();
    const d = draft.fields;
    main.insertAdjacentHTML("beforeend", `<section class="panel studio"><h2>${t("Approve your listing")}</h2>
      <div class="detail-grid">${media(l)}<div>
        <h3>${esc(l.title)}</h3><p>${t(label(l.garment))}</p>
        <dl class="facts">${Object.entries(facts).map(([key, name]) => `<div><dt>${esc(t(name))}</dt><dd>${esc(d[key] ?? t("Unknown")) || t("Unknown")}</dd></div>`).join("")}</dl>
        ${d.story ? `<p>${esc(d.story)}</p>` : ""}
        ${l.storyVideo ? `<video class="studio-story-video" controls playsinline preload="none" aria-label="${t("Story video preview")}" src="${esc(l.storyVideo)}"></video>` : ""}
        ${!d.story && !l.storyVideo ? `<p>${t("No artisan story included.")}</p>` : ""}
        <details><summary>${t("Translations")}</summary>${Object.entries(l.translations).map(([key, value]) => `<p><strong>${t(key)}</strong> ${esc(value) || t("Omitted")}</p>`).join("")}</details>
        <p>${draft.allow ? Object.entries(l.options).map(([key, value]) => esc(t(label(key)) + " · " + value.join(", "))).join("<br>") : t("Customization off")}</p>
      </div></div>
      <form id="approval" class="stack">
        <label class="check"><input type="checkbox" required> ${t("I approve these details and the media for the demo marketplace.")}</label>
        <div class="actions"><button type="submit">${t("Approve &amp; publish")}</button><button class="quiet" type="button" id="back">${t("Edit details")}</button></div>
      </form></section>`);
    $("#back").onclick = () => { draft.step = 1; render("new", true); };
    $("#approval").onsubmit = async (event) => {
      event.preventDefault();
      const publishButton = event.currentTarget.querySelector("button");
      publishButton.disabled = true;
      if (!JuryRules.hasProductVideo(l) || !await Store.publish({ ...l, approvedAt: Date.now() })) {
        publishButton.disabled = false;
        return notice(t("Could not publish. Check media and available storage."));
      }
      if (!publishButton.isConnected) return;
      draft.published = l;
      draft.step = 3;
      render("new", true);
    };
  }

  function download(blob, filename) {
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = filename;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 10000);
  }

  async function makePoster(canvas, l, headline = l.title) {
    const picture = await Art.loadDrawable(l);
    if (!picture) return null;
    const ctx = canvas.getContext("2d");
    canvas.width = 1080;
    canvas.height = 1920;
    ctx.scale(2,2);
    const theme = Branding.template(Store.weaver(l.weaverId)?.branding?.template) || Branding.templates.heritage;
    ctx.fillStyle = theme.paper;
    ctx.fillRect(0, 0, 540, 960);
    ctx.fillStyle = theme.primary;
    ctx.fillRect(0, 0, 540, 130);
    ctx.fillStyle = "#fff9eb";
    ctx.font = "26px Georgia, serif";
    ctx.fillText(l.brand, 28, 75, 480);
    // Fit the whole photograph, including the product edges and border.
    const scale = Math.min(484/picture.sw,510/picture.sh);
    const w = picture.sw*scale, h = picture.sh*scale;
    ctx.drawImage(picture.img,picture.sx,picture.sy,picture.sw,picture.sh,270-w/2,405-h/2,w,h);
    ctx.fillStyle = theme.ink;
    ctx.font = "36px Georgia, serif";
    ctx.fillText(headline, 28, 730, 484);
    ctx.font = "21px system-ui";
    ctx.fillText([l.fabric, l.region].filter(Boolean).join(" · "), 28, 785, 484);
    ctx.fillText(l.price == null ? "Ask the weaver for price" : rupees(l.price), 28, 845, 484);
    if (l.image?.kind !== "upload") ctx.fillText("LoomBloom prototype · demo", 28, 920, 484);
    return new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
  }

  function captionFor(l) {
    return [l.title, l.brand, l.region, l.price == null ? t("Ask for price") : rupees(l.price), l.sample ? t("Demo listing") : ""].filter(Boolean).join(" · ");
  }

  function storyboardFor(l) {
    const source = t(l.image ? "Open with the supplied photo or first seconds of the product clip." : "Open with the first seconds of the product clip.");
    return [source, t("Show visible fabric details from the same clip."),
      t("End on the listing title and approved price, or invite the buyer to ask the weaver.")].map((step, index) => (index + 1) + ". " + step).join("\n");
  }

  function published() {
    main.insertAdjacentHTML("beforeend", `<section class="panel studio stack">
      <h2>${t("Published to the marketplace")}</h2>
      <p>${esc(draft.published.title)}</p>
      <a href="#weaver/ads">${t("Open promotion kit")}</a></section>`);
  }

  function ads() {
    const items = Store.byWeaver(Store.session().id).filter(l => l.published);
    main.insertAdjacentHTML("beforeend", `<section class="panel stack"><h2>Ads</h2>
      ${items.length ? `<label>Published product<select id="ad-product">${items.map(l =>
        `<option value="${esc(l.id)}">${esc(l.title)}</option>`).join("")}</select></label>` :
        '<p>Publish a product in Listing Studio to create an ad.</p>'}</section>`);
    if (!items.length) return;
    const select = $("#ad-product");
    if (items.some(l => l.id === draft.published?.id)) select.value = draft.published.id;
    select.onchange = () => {
      main.querySelector(".ad-kit")?.remove();
      const item = items.find(l => l.id === select.value);
      if (item) void kit(item, item.id === draft.published?.id && Boolean(draft.consent));
    };
    select.onchange();
  }

  async function kit(l, useAgent) {
    if (l.weaverId !== Store.session()?.id || !l.published) return;
    const defaultCaption = captionFor(l);
    const defaultStoryboard = storyboardFor(l);
    main.insertAdjacentHTML("beforeend", `<section class="panel studio ad-kit">
      <h3>${t("Promotion kit")}</h3><p class="muted">${t("Share the poster through your device, or download it for Instagram Stories or WhatsApp Status.")}</p>
      <div class="detail-grid"><canvas id="poster" role="img" aria-label="${t("Promotion poster preview")}"></canvas>
        <div class="stack"><label>${t("Caption")}<textarea id="caption" rows="4">${esc(defaultCaption)}</textarea></label>
        <label>${t("Reel storyboard")}<textarea id="storyboard" rows="6">${esc(defaultStoryboard)}</textarea></label>
        <span id="kit-status" role="status">${t("Demo · local promotion kit")}</span>
        <div class="actions"><button id="save-poster" disabled>${t("Download poster")}</button><button class="quiet" id="save-video">${t("Download promotional video")}</button><button class="quiet" id="save-copy">${t("Download caption and storyboard")}</button><button class="quiet" id="share-kit" disabled>${t("Share kit")}</button></div>
          <p id="video-export-status" role="status"></p><a href="#/c/${encodeURIComponent(l.id)}">${t("Open shared listing")}</a></div>
      </div></section>`);
    const canvas = $("#poster");
    const save = $("#save-poster");
    const share = $("#share-kit");
    const caption = $("#caption");
    const storyboard = $("#storyboard");
    const videoButton = $("#save-video");
    const videoStatus = $("#video-export-status");
    videoButton.onclick = async () => {
      videoButton.disabled = true;
      videoStatus.textContent = t("Rendering the promotional video. Keep this tab open.");
      const ad = Art.videoAd(document.createElement("canvas"), l, { name: l.title }, draft.lang,
        Branding.template(Store.weaver(l.weaverId)?.branding?.template));
      try {
        await ad.ready;
        const video = await ad.record();
        if (!video.size) throw new Error();
        download(video, "loombloom-promotion.webm");
        videoStatus.textContent = t("Promotional video downloaded.");
      } catch {
        videoStatus.textContent = t("This browser could not export the video. You can download the storyboard.");
      } finally {
        ad.stop();
        videoButton.disabled = false;
      }
    };
    $("#save-copy").onclick = () => download(new Blob([caption.value, "\n\nStoryboard\n", storyboard.value], { type: "text/plain" }), "loombloom-promotion.txt");
    let blob = await makePoster(canvas, l);
    if (!canvas.isConnected) return;
    if (useAgent) {
      const approved = JSON.stringify({ title: l.title, fabric: l.fabric, region: l.region, price: l.price,
        sample: l.sample, hasPhoto: Boolean(l.image), hasVideo: Boolean(l.video) });
      $("#kit-status").textContent = t("Preparing campaign copy…");
      const response = await draftAgent("campaign", approved, draft.lang);
      if (!canvas.isConnected) return;
      if (response.mode === "live") {
        if (caption.value === defaultCaption && response.fields.caption) caption.value = response.fields.caption;
        if (storyboard.value === defaultStoryboard && response.fields.storyboard) storyboard.value = response.fields.storyboard;
        if (response.fields.headline) blob = await makePoster(canvas, l, response.fields.headline);
        if (canvas.isConnected) $("#kit-status").textContent = t("Live Lyzr · campaign copy");
      } else $("#kit-status").textContent = "Demo · " + response.reason;
    }
    if (!canvas.isConnected) return;
    if (!blob) {
      $("#kit-status").textContent = "Could not load the listing photo. Please reopen Ads.";
      return;
    }
    save.disabled = share.disabled = false;
    save.onclick = () => download(blob, "loombloom-story.png");
    share.onclick = async () => {
      const file = new File([blob], "loombloom-story.png", { type: "image/png" });
      if (!navigator.canShare?.({ files: [file] })) {
        download(blob, file.name);
        return notice("Poster downloaded. Add it to Stories or Status in your app.");
      }
      try { await navigator.share({ files: [file], text: caption.value }); }
      catch (error) {
        if (error.name !== "AbortError") {
          download(blob, file.name);
          notice("Sharing was unavailable. The poster was downloaded.");
        }
      }
    };
  }

  function brand() {
    const maker = Store.weaver();
    const selected = Branding.template(maker.branding?.template);
    main.insertAdjacentHTML("beforeend", `<section class="panel studio"><h2>${t("Your brand")}</h2><p>Publishing as <strong>${esc(maker.brand)}</strong></p>
      <form id="brand-form" class="stack"><label>${t("Brand name")}<input name="brand" required maxlength="80" value="${esc(maker.brand)}"></label>
        <label>${t("Promotion style")}<select name="style">${Object.entries(Branding.templates).map(([id, item]) =>
          `<option value="${id}" ${item === selected ? "selected" : ""}>${esc(item.name)}</option>`).join("")}</select></label>
        <button>${t("Save brand")}</button></form>
      </section>`);
    const form = $("#brand-form");
    form.onsubmit = async (event) => {
      event.preventDefault();
      const values = formValues(form);
      if (!values.brand.trim() || Store.hasContact(values.brand)) return notice("Enter a brand name without contact details.");
      const previous = {...maker};
      Object.assign(maker,{brand:values.brand.trim(), lang:draft.lang,branding:{template:values.style}});
      if (!await Store.writeChange({})) { Object.assign(maker,previous); return notice("Could not save your brand."); }
      render("brand");
      notice("Brand saved.");
    };
  }

  async function videoStory() {
    main.insertAdjacentHTML("beforeend", `<form id="studio-story" class="panel stack">
      <h2>Video story</h2><p>Share a short clip of your craft on the public customer page. Publishing replaces your previous story.</p>
      <label>Choose video · MP4, WebM or MOV up to 4 MB<input required type="file" accept="video/mp4,video/webm,video/quicktime"></label>
      <video hidden playsinline controls></video>
      <div class="actions"><button disabled>Publish story</button><button class="quiet" type="button" hidden>Remove story</button></div>
      <p role="status"></p></form>`);
    const form = $("#studio-story"), input = form.querySelector("input"), video = form.querySelector("video");
    const [publish, remove] = form.querySelectorAll("button"), status = form.querySelector("[role=status]");
    let preview;
    Jury.onLeave(() => {
      main.removeAttribute("lang");
      stopRecognition();
      window.speechSynthesis?.cancel();
      if (preview) URL.revokeObjectURL(preview);
    });
    input.onchange = () => {
      if (preview) URL.revokeObjectURL(preview);
      const file = input.files[0];
      publish.disabled = video.hidden = true;
      status.textContent = "";
      if (!file || file.size > 4000000) { status.textContent = "Choose a clip up to 4 MB."; return; }
      video.onloadedmetadata = () => { publish.disabled = false; };
      video.onerror = () => { status.textContent = "Cannot play this clip. Try MP4 (H.264)."; publish.disabled = true; };
      video.src = preview = URL.createObjectURL(file);
      video.hidden = false;
    };
    async function update(method) {
      publish.disabled = remove.disabled = input.disabled = true;
      try {
        const response = await fetch("/api/stories",{method,body:method==="PUT" ? input.files[0] : undefined});
        if (!response.ok) throw new Error();
        await videoStoryRefresh();
        status.textContent = method==="PUT" ? "Published to the customer shop." : "Story removed.";
      } catch { status.textContent = "Could not update the story. Check your connection and sign-in."; }
      finally { input.disabled = remove.disabled = false; publish.disabled = !input.files.length; }
    }
    form.onsubmit = event => { event.preventDefault(); update("PUT"); };
    remove.onclick = () => update("DELETE");
    async function videoStoryRefresh() {
      const {mine} = await (await fetch("/api/stories")).json();
      if (!form.isConnected || (!input.disabled && input.files.length)) return;
      input.value = "";
      video.onloadedmetadata = video.onerror = null;
      video.hidden = remove.hidden = !mine;
      if (mine) video.src = "/api/stories/"+mine;
      else video.removeAttribute("src");
    }
    await videoStoryRefresh().catch(() => { status.textContent = "Could not load your current story."; });
  }

  function results() {
    const records = Store.state.messages.filter((request) => Array.isArray(request.thread));
    main.insertAdjacentHTML("beforeend", `<section class="panel studio"><h2>${t("Listing results")}</h2>
      ${Store.byWeaver(Store.session().id).filter((item) => records.some((request) => request.listingId === item.id) || item.approvedAt).map((item) => {
        const requests = records.filter((request) => request.listingId === item.id);
        const count = (kind) => requests.filter((request) => request.type === kind).length;
        return `<article class="result-entry"><h3>${esc(item.title)}</h3><dl class="facts">
          <div><dt>${t("Sample requests")}</dt><dd>${count("sample")}</dd></div><div><dt>${t("Paid trials")}</dt><dd>${count("trial")}</dd></div>
          <div><dt>${t("Customization requests")}</dt><dd>${count("custom")}</dd></div>
          <div><dt>${t("Replies and quotes")}</dt><dd>${requests.filter((request) =>
            (request.quote && !["standard", "trial"].includes(request.type)) || request.thread.some((entry) => entry.role === "weaver")).length}</dd></div>
          <div><dt>${t("Shared-link views")}</dt><dd>${item.stats?.views?.link || 0}</dd></div></dl></article>`;
      }).join("") || "<p>Publish a listing or receive a request to see results.</p>"}</section>`);
  }

  const paths = {
    mic:"M9 5a3 3 0 0 1 6 0v7a3 3 0 0 1-6 0z M5 11a7 7 0 0 0 14 0 M12 18v4 M9 22h6",
    stop:"M5 5h14v14H5z", video:"M2 5h13v14H2z M15 10l7-4v12l-7-4z",
    record:"M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0 M16 12a4 4 0 1 1-8 0 4 4 0 1 1 8 0",
    files:"M2 6V4h7l3 3h10v13H2z M2 10h20",
    photo:"M2 3h20v18H2z M2 17l6-6 5 5 4-4 5 5 M17 7a1 1 0 1 0 0 2 1 1 0 1 0 0-2",
    sound:"M3 9h4l5-5v16l-5-5H3z M16 8q4 4 0 8 M19 5q7 7 0 14",
    mute:"M3 9h4l5-5v16l-5-5H3z M16 9l6 6 M22 9l-6 6",
    text:"M5 3h14v18H5z M8 8h8 M8 12h8 M8 16h5",
    download:"M12 2v13 M6 9l6 6 6-6 M3 16v5h18v-5",
    back:"M20 12H4l7-7 M4 12l7 7", next:"M4 12h16l-7-7 M20 12l-7 7",
    share:"M12 15V2l-5 5 M12 2l5 5 M5 11H3v10h18V11h-2"
  };
  function icon(name) {
    const svg = document.createElementNS("http://www.w3.org/2000/svg","svg");
    svg.setAttribute("viewBox","0 0 24 24");
    svg.setAttribute("aria-hidden","true");
    svg.classList.add("studio-icon");
    const path = document.createElementNS(svg.namespaceURI,"path");
    path.setAttribute("d",paths[name]);
    svg.append(path);
    return svg;
  }

  function render(tab = "new", narrate = false) {
    renderStudio(tab,narrate);
    const icons = {dictate:"mic", replay:"sound", mute:draft.muted?"sound":"mute",
      "product-video":"video", "sample-text":"text", "sample-media":"photo",
      "share-kit":"share", back:"back", "save-video":"download", "save-copy":"download", "save-poster":"download"};
    for (const button of main.querySelectorAll("button")) {
      const name = icons[button.id] || (button.dataset.source === "clip" ? "files" :
        button.dataset.source === "camera-clip" ? "record" : button.matches('[type="submit"]') ? "next" : null);
      if (name) button.prepend(icon(name));
    }
    for (const input of main.querySelectorAll('label input[type="file"]')) {
      input.closest("label").prepend(icon(input.id === "photo" ? "photo" : "video"));
    }
    // Read instructions on demand, without speaking typed values or interrupting dictation.
    for (const section of main.querySelectorAll(".studio, .step-guide, #studio-story, section.panel.stack:not(.studio)")) {
      const read = document.createElement("button");
      read.type = "button";
      read.className = "quiet studio-read";
      read.setAttribute("aria-pressed","false");
      read.append(icon("sound"),t("Read aloud"));
      read.onclick = () => {
        if (read.getAttribute("aria-pressed") === "true") {
          window.speechSynthesis?.cancel();
          activeSpeech = null;
          read.replaceChildren(icon("sound"),t("Read aloud"));
          read.setAttribute("aria-pressed","false");
          return;
        }
        const text = [...section.querySelectorAll("h2,h3,p,small,legend,label,li,button")]
          .filter(el => el !== read && el.getClientRects().length && !el.closest('[role="status"]') && !el.closest("li li"))
          .map(el => [...el.childNodes].filter(n => n.nodeType === 3).map(n => n.textContent.trim()).join(" "))
          .filter(Boolean).join(". ");
        if (text) speak(text,read);
      };
      section.prepend(read);
    }
  }

  function renderStudio(tab = "new", narrate = false) {
    activeSpeech = null;
    window.speechSynthesis?.cancel();
    const active = ["inbox", "brand", "results", "story", "ads"].includes(tab) ? tab : "new";
    main.lang = draft.lang;
    Jury.onLeave(() => { main.removeAttribute("lang"); stopRecognition(); window.speechSynthesis?.cancel(); });
    main.innerHTML = title(t("Weaver Studio"), t("Bring your weave to market"),
      t("Publish as {brand} and manage your own requests.", { brand: esc(Store.weaver().brand) }))
      + `<nav class="tabs" aria-label="${t("Weaver Studio")}">${Object.entries({ new: "Listing Studio", brand: "Brand", ads: "Ads", story: "Video story", inbox: "Requests", results: "Results" }).map(([key, text]) =>
        `<a href="#weaver/${key}" ${key === active ? 'aria-current="page"' : ""}>${t(text)}</a>`).join("")}</nav>`;
    if (active === "inbox") return Jury.renderRequests("weaver");
    if (active === "ads") return ads();
    if (active === "story") return videoStory();
    if (active === "brand") return brand();
    if (active === "results") return results();
    if (draft.step < 0) return chooseLanguage();
    const lang = languages[draft.lang];
    main.insertAdjacentHTML("beforeend", `<section class="step-guide" aria-label="${t("Listing progress")}">
        <ol>${["Describe", "Edit", "Review", "Publish"].map((step, index) => `<li ${index === draft.step ? 'aria-current="step"' : ""}>${t(step)}</li>`).join("")}</ol>
        <p lang="${draft.lang}">${lang.instructions[draft.step]}</p>
        <div class="actions"><button class="quiet" id="replay">${t("Replay")}</button><button class="quiet" id="mute">${draft.muted ? t("Unmute") : t("Mute")}</button><button class="quiet" id="change-language">${draft.step === 3 ? t("New listing") : t("Change language")}</button></div>
        <p id="voice-status" class="muted" role="status"></p>
      </section>`);
    $("#replay").onclick = () => { draft.muted = false; $("#mute").replaceChildren(icon("mute"), t("Mute")); speak(); };
    $("#mute").onclick = () => {
      draft.muted = !draft.muted;
      $("#mute").replaceChildren(icon(draft.muted ? "sound" : "mute"), draft.muted ? t("Unmute") : t("Mute"));
      if (draft.muted) {
        main.querySelector('.studio-read[aria-pressed="true"]')?.click();
        activeSpeech = null;
        window.speechSynthesis?.cancel();
      } else speak();
    };
    $("#change-language").onclick = () => {
      stopRecognition();
      window.speechSynthesis?.cancel();
      draft = draft.step === 3 ? { step: -1, lang: "en", transcript: "", muted: false } : { ...draft, step: -1, muted: false };
      render("new");
    };
    [describe, edit, review, published][draft.step]();
    if (narrate || draft.step >= 0) speak();
  }

  Jury.renderers.weaver = render;
})();
