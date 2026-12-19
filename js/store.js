/* Shared marketplace storage when served by server.mjs, with a static demo fallback. */

const Store = (() => {
  const KEY = "loombloom.jury.v1";
  const SESSION_KEY = "loombloom.jury.browser.v1";
  const uid = (p) => p + Math.random().toString(36).slice(2, 9);
  const daysAgo = (n) => Date.now() - n * 86400000;
  const catalogueTypes = ["saree", "fabric"];
  const inCatalogue = (listing) => catalogueTypes.includes(listing.garment);
  const storyChapters = ["origin", "technique", "evolution"];

  function demoStories() {
    return [
      { id: "story_ilkal", weaverId: "w_sharada", listingId: "l_ilkal", topic: "saree", title: "How our Ilkal saree took shape", lang: "en", demo: true, createdAt: 1,
        origin: "I first learned to weave from my mother. She showed me how to read the border pattern before I worked on the body of a saree.",
        technique: "For this saree, the cotton body and gold-coloured border are the two details I want you to notice. Look at the edge where they meet.",
        evolution: "We keep the border as the starting point and try different body colours. The red saree is one version, and the black and red one shows how the same workshop can explore a different look." },
      { id: "story_ikat", weaverId: "w_pochampally", listingId: "l_ikat", topic: "saree", title: "Planning an ikat pattern", lang: "en", demo: true, createdAt: 0,
        origin: "This saree began with a colour idea: black, blue and indigo. We wanted the pattern to show the transition between them.",
        technique: "For an ikat pattern, sections of yarn are tied to resist dye before weaving. The pattern takes shape as the dyed yarns line up on the loom.",
        evolution: "Changing the spacing and colour sequence gives us a different rhythm in the finished cloth while keeping the same basic dyeing and weaving process." }
    ];
  }

  const SEED_WEAVERS = [
    { id: "w_sharada", brand: "Sharada Handlooms", lang: "kn", place: "Ilkal, Karnataka" },
    { id: "w_bagru", brand: "Neel Bagru Collective", lang: "hi", place: "Bagru, Rajasthan" },
    { id: "w_shantipur", brand: "Shantipur Tant Ghar", lang: "bn", place: "Shantipur, West Bengal" },
    { id: "w_pochampally", brand: "Pochampally Ikat Sangha", lang: "te", place: "Pochampally, Telangana" },
    { id: "w_gadwal", brand: "Gadwal Weavers Circle", lang: "te", place: "Gadwal, Telangana" },
    { id: "w_kanchi", brand: "Kanchi Pattu Weavers", lang: "ta", place: "Kanchipuram, Tamil Nadu" },
    { id: "w_chanderi", brand: "Chanderi Kaarigar", lang: "hi", place: "Chanderi, Madhya Pradesh" },
    { id: "w_ponduru", brand: "Ponduru Khadi Sangham", lang: "te", place: "Ponduru, Andhra Pradesh" },
    { id: "w_kalam", brand: "Kalahasti Kalamkari House", lang: "te", place: "Srikalahasti, Andhra Pradesh" },
    { id: "w_mangalagiri", brand: "Mangalagiri Loom Co-op", lang: "te", place: "Mangalagiri, Andhra Pradesh" },
    { id: "w_bhagalpur", brand: "Bhagalpur Tussar Works", lang: "hi", place: "Bhagalpur, Bihar" }
  ];

  // [id, weaver, garment, fabric, colours, styles, occasion, price, minQty, trialQty, leadDays, capacity, image, transcript, stats(views s/f/l, samples, trials), age]
  const SEED_LISTINGS = [
    ["l_cotton_yardage", "w_sharada", "fabric", "cotton", ["indigo", "cream"], ["stripes"], "daily", 420, 1, 1, 7, 30, { kind: "svg" },
      "Indigo and cream striped handwoven cotton, sold by the metre.", [0, 0, 0, 0, 0], 2],
    ["l_ilkal", "w_sharada", "saree", "cotton", ["red", "gold"], ["ilkal", "zari"], "festive", 2450, 10, 3, 12, 30, { kind: "photo", src: "collection.jpg", crop: 0 },
      "ಇದು ನಮ್ಮ ಇಳಕಲ್ ಹತ್ತಿ ಸೀರೆ. ಕೆಂಪು ಬಣ್ಣ, ಚಿನ್ನದ ಜರಿ ಅಂಚು. ನನ್ನ ಅಮ್ಮನಿಂದ ಕಲಿತ ನೇಯ್ಗೆ. ಒಂದು ಸೀರೆ 2450 ರೂಪಾಯಿ. ತಿಂಗಳಿಗೆ 30 ಸೀರೆ ಮಾಡಬಹುದು. 12 ದಿನದಲ್ಲಿ ಕಳುಹಿಸುತ್ತೇನೆ.", [64, 41, 22, 9, 3], 14],
    ["l_ilkal2", "w_sharada", "saree", "cotton", ["black", "red"], ["ilkal", "temple"], "festive", 2600, 10, 3, 14, 24, { kind: "svg" },
      "ಕಪ್ಪು ಮತ್ತು ಕೆಂಪು ಇಳಕಲ್ ಸೀರೆ, ಗೋಪುರ ಅಂಚು. 2600 ರೂಪಾಯಿ.", [22, 13, 4, 3, 0], 4],
    ["l_bagru", "w_bagru", "kurta", "cotton", ["indigo", "cream"], ["blockprint", "floral"], "daily", 1690, 20, 5, 10, 80, { kind: "photo", src: "collection.jpg", crop: 1 },
      "यह हमारा नील बगरू ब्लॉक प्रिंट सूती कुर्ता है। हाथ से छपाई, प्राकृतिक नील। 1690 रुपये। महीने में 80 कुर्ते। 10 दिन में तैयार।", [88, 52, 30, 14, 6], 20],
    ["l_shantipur", "w_shantipur", "dupatta", "cotton", ["pink", "mustard"], ["stripes", "tassels"], "daily", 1150, 15, 3, 8, 60, { kind: "photo", src: "collection.jpg", crop: 2 },
      "এটা আমাদের শান্তিপুরের সুতি ওড়না। গোলাপি আর সরষে রঙের ডোরা, ঝালর সহ। ১১৫০ টাকা। ৮ দিনে তৈরি।", [51, 30, 12, 6, 2], 9],
    ["l_ikat", "w_pochampally", "saree", "silk", ["black", "blue", "indigo"], ["ikat"], "party", 6200, 5, 2, 21, 12, { kind: "svg" },
      "ఇది మా పోచంపల్లి ఇక్కత్ పట్టు చీర. నలుపు నీలం రంగులు. 6200 రూపాయలు. 21 రోజుల్లో సిద్ధం.", [70, 38, 19, 7, 2], 30],
    ["l_checks", "w_gadwal", "saree", "cotton", ["blue", "black", "gold"], ["checks", "zari"], "daily", 2350, 10, 3, 14, 40, { kind: "svg" },
      "నీలం నలుపు గడుల నూలు చీర, జరీ అంచు. 2350 రూపాయలు. నెలకు 40 చీరలు. 14 రోజులు.", [33, 26, 9, 4, 1], 6],
    ["l_gadwal_checks_small", "w_gadwal", "saree", "cotton", ["blue", "cream"], ["checks"], "daily", 2400, 2, 1, 10, 6, { kind: "svg" },
      "", [0, 0, 0, 0, 0], 43],
    ["l_gadwal_blue_slow", "w_gadwal", "saree", "cotton", ["blue", "maroon"], ["stripes"], "festive", 2450, 10, 2, 28, 20, { kind: "svg" },
      "", [0, 0, 0, 0, 0], 34],
    ["l_gadwal_blue_premium", "w_gadwal", "saree", "cotton", ["blue", "gold"], ["temple"], "festive", 2900, 10, 2, 18, 16, { kind: "svg" },
      "", [0, 0, 0, 0, 0], 27],
    ["l_kanchi", "w_kanchi", "saree", "silk", ["green", "gold"], ["kanjeevaram", "temple", "zari"], "wedding", 14500, 3, 1, 30, 6, { kind: "svg" },
      "இது எங்கள் காஞ்சிபுரம் பட்டுப் புடவை. பச்சை நிறம், தங்க ஜரிகை கோயில் பார்டர். 14500 ரூபாய். 30 நாட்கள்.", [95, 60, 41, 11, 4], 40],
    ["l_jamdani", "w_shantipur", "saree", "muslin", ["white", "grey"], ["jamdani", "buta"], "festive", 4800, 6, 2, 20, 10, { kind: "svg" },
      "সাদা মসলিন জামদানি শাড়ি, ধূসর বুটি। ৪৮০০ টাকা। ২০ দিন।", [29, 18, 6, 2, 1], 12],
    ["l_chanderi", "w_chanderi", "dupatta", "silkcotton", ["peach", "gold"], ["buta", "zari"], "festive", 1850, 10, 3, 12, 50, { kind: "svg" },
      "चंदेरी सिल्क-कॉटन दुपट्टा, पीच रंग, ज़री बूटे। 1850 रुपये। 12 दिन।", [40, 22, 11, 5, 2], 16],
    ["l_khadi", "w_ponduru", "kurta", "khadi", ["cream", "brown"], ["plain"], "daily", 1450, 25, 5, 9, 70, { kind: "svg" },
      "పొందూరు ఖాదీ కుర్తా, క్రీమ్ రంగు. 1450 రూపాయలు. 9 రోజులు.", [26, 15, 7, 3, 1], 10],
    ["l_kalam", "w_kalam", "stole", "cotton", ["mustard", "black"], ["kalamkari", "tassels"], "daily", 950, 20, 5, 7, 120, { kind: "svg" },
      "శ్రీకాళహస్తి కలంకారి నూలు స్టోల్. ఆవ, నలుపు రంగులు. 950 రూపాయలు. 7 రోజులు.", [18, 9, 3, 1, 0], 3],
    ["l_mangalagiri", "w_mangalagiri", "saree", "cotton", ["yellow", "green"], ["zari", "plain"], "festive", 1950, 12, 3, 10, 45, { kind: "svg" },
      "మంగళగిరి నూలు చీర, పసుపు ఆకుపచ్చ, జరీ అంచు. 1950 రూపాయలు. 10 రోజులు.", [37, 21, 10, 4, 1], 18],
    ["l_tussar", "w_bhagalpur", "saree", "tussar", ["beige", "maroon"], ["stripes"], "festive", 3900, 8, 2, 15, 20, { kind: "svg" },
      "भागलपुरी टसर साड़ी, बेज रंग, मैरून धारियाँ। 3900 रुपये। 15 दिन।", [44, 25, 8, 3, 1], 22]
  ];

  function seed() {
    const weavers = {};
    for (const w of SEED_WEAVERS) weavers[w.id] = { ...w, createdAt: daysAgo(120), boostCredits: 2, seeded: true };
    const listings = SEED_LISTINGS.map(([id, wid, garment, fabric, colours, styles, occasion, price, minQty, trialQty, leadDays, capacity, image, transcript, st, age]) => {
      const w = weavers[wid];
      const l = { id, weaverId: wid, brand: w.brand, garment, fabric, colours, styles, occasion, price, minQty, trialQty, leadDays, capacity, image, transcript, transcriptLang: w.lang, published: true, boosted: id === "l_checks", createdAt: daysAgo(age), stats: { views: { search: st[0], feed: st[1], link: st[2] }, samples: st[3], trials: st[4] } };
      l.title = AI.draft(l, "en").name;
      return l;
    });
    const buyers = {
      b_kaveri: { id: "b_kaveri", name: "Kaveri Boutique", type: "shop", gstin: "", prefLang: "en", saved: [{ id: "s1", text: "handloom cotton saree with zari border under ₹3000", createdAt: daysAgo(6) }] }
    };
    const messages = [
      { id: uid("m"), listingId: "l_ilkal", weaverId: "w_sharada", buyerId: "b_kaveri", buyerName: "Kaveri Boutique", buyerLang: "en", type: "sample", qty: 3, note: "Love the border. Can we see 3 pieces before Sankranti stock?", status: "new", at: daysAgo(1) },
      { id: uid("m"), listingId: "l_ilkal", weaverId: "w_sharada", buyerId: "b_kaveri", buyerName: "Kaveri Boutique", buyerLang: "en", type: "alter", changes: ["ch_border", "ch_blouse"], qty: 20, note: "A wider gold border would sell better here.", status: "new", at: daysAgo(2) },
      { id: uid("m"), listingId: "l_ilkal", weaverId: "w_sharada", buyerId: "b_demo_other", buyerName: "Meera Textiles, Hubballi", buyerLang: "kn", type: "trial", qty: 3, amount: 7350, note: "", status: "paid", at: daysAgo(5) }
    ];
    return { v: 1, session: null, uiLang: "en", weavers, buyers, listings, messages, stories: demoStories() };
  }

  const { options, validSpec, hasContact } = JuryRules;

  async function recordRequest(listing, role, type, input = {}) {
    if (!listing?.published || !inCatalogue(listing)) return null;
    if (!(role === "customer" ? ["custom", "standard", "sample", "trial"] : role === "boutique" ? ["sample", "wholesale"] : []).includes(type)) return null;
    if (type === "custom" && !validSpec(listing, input.spec)) return null;
    if (type === "standard" && (!(listing.price > 0) || listing.stock === 0)) return null;
    if (hasContact(input.note) || Object.values(input.requirements || {}).some(hasContact) ||
        (input.pins && !JuryRules.validPins(input.pins))) return null;
    const quantity = input.requirements?.quantity ?? (type === "standard" ? 1 : undefined);
    if (type === "standard" && (!Number.isSafeInteger(quantity) || quantity < 1 || quantity > 100 ||
        (Number.isInteger(listing.stock) && quantity > listing.stock))) return null;
    if (role === "customer" && ["trial", "sample"].includes(type) &&
        (!Number.isSafeInteger(quantity) || quantity < 1 || quantity > 100 ||
          (type === "trial" && (!Number.isSafeInteger(listing.price) || listing.price < 1 ||
            (Number.isInteger(listing.stock) && quantity > listing.stock))))) return null;
    const request = {
      id: "req_"+crypto.randomUUID(), listingId: listing.id, weaverId: listing.weaverId,
      buyerId: role, accountId:state.session?.id, buyerName:state.session?.name,
      type, at: Date.now(), status: type === "standard" ? "accepted" : "requested",
      thread: [], note: String(input.note || "").slice(0, 600),
      spec: type === "custom" ? { version: 1, zones: { ...input.spec }, preview: "garment-v1", ...(input.pins?.length ? { pins: input.pins } : {}) } : null,
      requirements: input.requirements || null
    };
    if (type === "standard") request.quote = { version: 1, amount: listing.price * quantity, days: listing.leadDays || null };
    if (type === "trial") {
      request.status = "accepted";
      request.quote = { version: 1, amount: listing.price * quantity, days: listing.leadDays || null };
    }
    if (shared) {
      if (!await writeChange({messages:[request]})) return null;
      state.messages.unshift(request);
      return request;
    }
    state.messages.unshift(request);
    if (save()) return request;
    state.messages.shift();
    return null;
  }

  async function updateRequest(id, role, action, input = {}) {
    const index = state.messages.findIndex((item) => item.id === id && Array.isArray(item.thread));
    const prior = state.messages[index];
    if (!prior || (role !== "weaver" && role !== prior.buyerId) || hasContact(input.text)) return false;
    const request = structuredClone(prior);
    const pending = ["requested", "clarifying", "quoted"].includes(request.status);
    const seeded = state.weavers[prior.weaverId]?.seeded;
    if (action==="sampleQuote" && seeded && prior.status==="requested") {
      const item=state.listings.find(l=>l.id===prior.listingId);
      request.quote={amount:item.price*(Number(prior.requirements?.quantity)||1),days:item.leadDays||7,version:1};
      request.status="quoted";
    } else if (action==="sampleDispatch" && seeded && prior.status==="paid") {
      request.status="dispatched";
    } else if (action === "message" && input.text?.trim()) {
      request.thread.push({ role, text: input.text.trim().slice(0, 600), at: Date.now() });
    } else if (role === "weaver" && action === "quote" && pending &&
        Number.isSafeInteger(input.amount) && input.amount > 0 && Number.isSafeInteger(input.days) && input.days > 0) {
      request.quote = { version: (request.quote?.version || 0) + 1, amount: input.amount, days: input.days };
      request.status = "quoted";
    } else if (role === "weaver" && action === "clarify" && pending && input.text?.trim()) {
      request.thread.push({ role, text: input.text.trim().slice(0, 600), at: Date.now() });
      request.status = "clarifying";
    } else if (role === "weaver" && action === "reject" && pending) {
      request.status = "declined";
    } else if (role === prior.buyerId && action === "accept" && prior.status === "quoted" && prior.quote?.version === input.version) {
      request.status = "accepted";
    } else if (role === prior.buyerId && action === "pay" && prior.status === "accepted" && prior.quote?.amount > 0) {
      if (input.amount !== undefined && (input.amount !== prior.quote.amount || input.version !== prior.quote.version)) return false;
      if (input.method) request.paymentMethod = input.method;
      request.status = "paid";
    } else if (role === "weaver" && action === "dispatch" && prior.status === "paid") {
      request.status = "dispatched";
    } else if (role === prior.buyerId && action === "receive" && prior.status === "dispatched") {
      request.status = "completed";
    } else if (role === prior.buyerId && action === "review" && prior.status === "completed" && !prior.review &&
        Number.isSafeInteger(input.rating) && input.rating >= 1 && input.rating <= 5) {
      request.review = { rating: input.rating, text: String(input.text || "").slice(0, 600) };
    } else {
      return false;
    }
    if (shared) {
      if (!await writeChange({messages:[request]})) return false;
      state.messages[state.messages.findIndex(item => item.id === id)] = request;
      return true;
    }
    state.messages[index] = request;
    if (save()) return true;
    state.messages[index] = prior;
    return false;
  }

  let state;
  let revision = null;
  let databaseMode = false;
  const shared = typeof location !== "undefined" && /^https?:$/.test(location.protocol);
  let checking = false, saving = false;
  // Only send the changed order or listing. The server merges it with its
  // authoritative snapshot and checks ownership, price and revision.
  let viewPending;
  function dependencies(snapshot, change) {
    const order = change.messages?.[0];
    const prior = order && snapshot.messages.find(m => m.id === order.id);
    const product = order && snapshot.listings.find(l => l.id === order.listingId);
    // Server timestamps and view counts can change independently of checkout.
    return JSON.stringify([
      prior && {...prior, at:undefined},
      product && {...product, stats:undefined, createdAt:undefined},
      change.listings?.some(l => snapshot.listings.some(old => old.id === l.id))
    ]);
  }

  async function writeChange(change, viewOnly = false) {
    if (!viewOnly && viewPending) await viewPending;
    if (!databaseMode || !state.session || saving) return false;
    saving = true;
    const accountId = state.session.id;
    const before = dependencies(state,change);
    try {
      for (let attempt=0;attempt<3;attempt++) {
        const data = {v:1,weavers:{[accountId]:state.weavers[accountId]},buyers:{},stories:[],listings:[],messages:[],...change};
        const response = await fetch("/api/marketplace", {method:"PUT",headers:{"Content-Type":"application/json"},
          body:JSON.stringify({accountId,revision,data}),keepalive:viewOnly});
        const result = await response.json();
        if (response.status === 409 && result.user?.id === accountId && result.data) {
          const safe = (change.messages || change.listings) && before === dependencies(result.data,change);
          applySnapshot(result);
          if (!safe) return false;
          if (viewOnly) {
            const item = state.listings.find(l => l.id === change.listings[0].id);
            if (!item) return false;
            change.listings[0].stats.views.link = (item.stats.views.link || 0)+1;
          }
          continue;
        }
        if (!response.ok) return false;
        revision = result.revision;
        return true;
      }
      return false;
    } catch { return false; }
    finally { saving = false; }
  }
  async function checkUpdates() {
    if (!shared || saving || checking || document.hidden) return;
    checking = true;
    try {
      const response = await fetch("/api/marketplace?revision=1", {cache:"no-store",signal:AbortSignal.timeout(10000)});
      if (!response.ok) throw new Error("Shared database unavailable");
      const latest = await response.json();
      if ((latest.user?.id || null) !== (state.session?.id || null)) return location.reload();
      if (latest.revision > revision || !databaseMode) {
        const full = await fetch("/api/marketplace", {cache:"no-store", signal:AbortSignal.timeout(15000)});
        if (!full.ok) throw new Error("Shared database unavailable");
        const snapshot = await full.json();
        if (!saving && snapshot.data && snapshot.revision > revision) {
          applySnapshot(snapshot);
          window.dispatchEvent(new Event("loombloom:updated"));
        }
      }
    } catch {
      window.dispatchEvent(new Event("loombloom:disconnected"));
    } finally { checking = false; }
  }

  // The existing Store API returns immediately, so database mode uses blocking
  // requests to the local server. Web deployments should migrate callers to async.
  function databaseRequest(method, payload) {
    if (typeof XMLHttpRequest === "undefined" || !/^https?:$/.test(location.protocol)) return null;
    try {
      const request = new XMLHttpRequest();
      request.open(method, "/api/marketplace", false);
      if (payload) request.setRequestHeader("Content-Type", "application/json");
      request.send(payload ? JSON.stringify(payload) : null);
      return { status: request.status, ...JSON.parse(request.responseText) };
    } catch {
      return null;
    }
  }

  function applySnapshot(snapshot) {
    databaseMode = true;
    revision = snapshot.revision;
    if (snapshot.data) {
      const { uiLang } = state;
      state = { ...snapshot.data, session:snapshot.user || null, uiLang };
    }
  }

  function refresh() {
    if (databaseMode) void checkUpdates();
  }

  function load() {
    let preferences;
    try {
      const raw = shared ? null : localStorage.getItem(KEY);
      state = raw ? JSON.parse(raw) : seed();
      preferences = JSON.parse(localStorage.getItem(SESSION_KEY));
    } catch {
      state = seed();
    }
    if (!state || state.v !== 1) state = seed();
    if (!Array.isArray(state.stories)) state.stories = demoStories();
    if (!state.listings.some((listing) => listing.id === "l_cotton_yardage") && state.weavers.w_sharada?.seeded) {
      state.listings.push(seed().listings.find((listing) => listing.id === "l_cotton_yardage"));
    }
    addSarees(state);
    databaseMode = false;
    const snapshot = databaseRequest("GET");
    if (snapshot?.status === 200) {
      if (preferences) Object.assign(state, { session: preferences.session, uiLang: preferences.uiLang });
      applySnapshot(snapshot);
      if (revision === 0 && !save()) refresh();
      else savePreferences();
    }
    return state;
  }

  function savePreferences() {
    try {
      const { session, uiLang } = state;
      localStorage.setItem(SESSION_KEY, JSON.stringify({ uiLang, database: true }));
    } catch { /* The database remains available if browser storage is disabled. */ }
  }

  function save() {
    if (databaseMode) {
      const { session, uiLang, ...data } = state;
      const result = databaseRequest("PUT", { revision, data, accountId:session?.id });
      if (result?.status === 200) {
        revision = result.revision;
        savePreferences();
        return true;
      }
      window.dispatchEvent(new CustomEvent("loombloom:save-error", { detail: result?.status }));
      return false;
    }
    if (shared) {
      window.dispatchEvent(new CustomEvent("loombloom:save-error"));
      return false;
    }
    try { localStorage.setItem(KEY, JSON.stringify(state)); return true; }
    catch { return false; } // storage full or blocked: the demo keeps working in memory
  }
  function reset() { if (!databaseMode) { state = seed(); addSarees(state); save(); } }

  load();
  if (shared) {
    setInterval(checkUpdates, 15000);
    window.addEventListener("focus", checkUpdates);
    document.addEventListener("visibilitychange", checkUpdates);
  }

  return {
    get state() { return state; },
    save, writeChange, reset, uid, refresh, options, recordRequest, updateRequest, hasContact,
    get databaseMode() { return databaseMode; },

    /* session & language */
    setLang(code) { state.uiLang = code; if (databaseMode) savePreferences(); else save(); },
    session() { return state.session; },
    signOut() { state.session = null; if (databaseMode) savePreferences(); else save(); },

    /* buyers */
    loginBuyer({ name, type, gstin, prefLang }) {
      let b = Object.values(state.buyers).find((x) => x.name.toLowerCase() === name.trim().toLowerCase());
      const previous = b && { ...b };
      const session = state.session;
      if (!b) { b = { id: uid("b_"), name: name.trim(), type, gstin, prefLang, saved: [] }; state.buyers[b.id] = b; }
      Object.assign(b, { type, gstin: gstin || b.gstin, prefLang });
      state.session = { role: "buyer", id: b.id };
      if (save()) return b;
      if (previous) state.buyers[b.id] = previous; else delete state.buyers[b.id];
      state.session = session;
      return null;
    },
    buyer(id = state.session && state.session.id) { return state.buyers[id]; },
    saveRequest(text) {
      const b = this.buyer();
      if (b.saved.some((s) => s.text === text)) return true;
      b.saved.unshift({ id: uid("s"), text, createdAt: Date.now() });
      if (save()) return true;
      b.saved.shift();
      return false;
    },
    removeRequest(id) {
      const b = this.buyer();
      const previous = b.saved;
      b.saved = previous.filter((s) => s.id !== id);
      if (save()) return true;
      b.saved = previous;
      return false;
    },

    /* weavers */
    loginWeaver({ brand, lang }) {
      let w = Object.values(state.weavers).find((x) => x.brand.toLowerCase() === brand.trim().toLowerCase());
      const previous = w && { ...w };
      const session = state.session;
      if (!w) { w = { id: uid("w_"), brand: brand.trim(), lang, createdAt: Date.now(), boostCredits: 2 }; state.weavers[w.id] = w; }
      w.lang = lang;
      state.session = { role: "weaver", id: w.id };
      if (save()) return w;
      if (previous) state.weavers[w.id] = previous; else delete state.weavers[w.id];
      state.session = session;
      return null;
    },
    weaver(id = state.session && state.session.id) { return state.weavers[id]; },

    /* listings */
    catalogueTypes, inCatalogue, storyChapters,
    published() { return state.listings.filter((l) => l.published && inCatalogue(l)); },
    listing(id) { return state.listings.find((l) => l.id === id); },
    byWeaver(wid) { return state.listings.filter((l) => l.weaverId === wid && inCatalogue(l)).sort((a, b) => b.createdAt - a.createdAt); },
    async publish(l) {
      if (!inCatalogue(l)) return false;
      if (shared) {
        if (!await writeChange({listings:[l]})) return false;
        state.listings.unshift(l);
        return true;
      }
      const existing = state.listings.findIndex((x) => x.id === l.id);
      const previous = state.listings[existing];
      if (existing >= 0) state.listings[existing] = l; else state.listings.unshift(l);
      if (save()) return true;
      if (existing >= 0) state.listings[existing] = previous; else state.listings.shift();
      return false;
    },

    stories(wid) {
      return state.stories.filter((story) => state.weavers[story.weaverId] && (!wid || story.weaverId === wid))
        .sort((a, b) => b.createdAt - a.createdAt);
    },
    publishStory(input) {
      const session = state.session;
      if (session?.role !== "weaver" || !state.weavers[session.id] || !catalogueTypes.includes(input.topic)) return false;
      const previous = input.id ? state.stories.find((story) => story.id === input.id && story.weaverId === session.id && !story.demo) : null;
      if (input.id && !previous) return false;
      const listing = this.listing(input.listingId);
      if (input.listingId && (!listing?.published || listing.weaverId !== session.id || listing.garment !== input.topic)) return false;
      const story = {
        id: previous?.id || uid("story_"), weaverId: session.id, topic: input.topic,
        listingId: listing?.id || "", lang: state.weavers[session.id].lang, createdAt: previous?.createdAt || Date.now(),
        image: input.image || ""
      };
      for (const name of ["title", ...storyChapters]) {
        const limit = name === "title" ? 90 : 700;
        const value = String(input[name] || "").trim();
        if (!value || value.length > limit) return false;
        story[name] = value;
      }
      const priorStories = state.stories;
      state.stories = [...priorStories.filter((item) => item.id !== story.id), story];
      if (save()) return true;
      state.stories = priorStories;
      return false;
    },
    view(id, source) {
      if (shared && (!state.session || source!=="link")) return;
      const l = this.listing(id);
      if (!l) return;
      const key = source === "link" ? "link" : source === "feed" ? "feed" : "search";
      const views = (l.stats.views[key] || 0) + 1;
      if (shared) {
        const item = {id,stats:{views:{link:views}}};
        viewPending = writeChange({listings:[item]},true).then(ok => {
          if (ok) this.listing(id).stats.views.link = item.stats.views.link;
        }).finally(() => { viewPending = null; });
        return;
      }
      l.stats.views[key] = views;
      save();
    },
    boost(id) {
      const l = this.listing(id);
      const w = state.weavers[l.weaverId];
      if (l.boosted || w.boostCredits <= 0) return false;
      l.boosted = true; w.boostCredits -= 1;
      if (save()) return true;
      l.boosted = false; w.boostCredits += 1;
      return false;
    },

    /* messages: contact | sample | trial | alter | idea */
    send(msg) {
      const l = this.listing(msg.listingId);
      const b = this.buyer();
      const m = { id: uid("m"), weaverId: l.weaverId, buyerId: b.id, buyerName: b.name, buyerLang: b.prefLang, status: msg.type === "trial" ? "paid" : "new", at: Date.now(), ...msg };
      state.messages.unshift(m);
      if (m.type === "sample") l.stats.samples += 1;
      if (m.type === "trial") l.stats.trials += 1;
      if (save()) return m;
      state.messages.shift();
      if (m.type === "sample") l.stats.samples -= 1;
      if (m.type === "trial") l.stats.trials -= 1;
      return null;
    },
    inbox(wid) { return state.messages.filter((m) => m.weaverId === wid).sort((a, b) => b.at - a.at); },
    outbox(bid) { return state.messages.filter((m) => m.buyerId === bid).sort((a, b) => b.at - a.at); },
    setStatus(id, status, reply) {
      const m = state.messages.find((x) => x.id === id);
      if (!m) return false;
      const previous = { ...m };
      m.status = status;
      if (reply) m.reply = reply;
      if (save()) return true;
      Object.assign(m, previous);
      if (!Object.hasOwn(previous, "reply")) delete m.reply;
      return false;
    },

    /* reputation built from real activity, not from a portfolio */
    trust(wid) {
      const ls = state.listings.filter((l) => l.weaverId === wid && l.published);
      const ms = state.messages.filter((m) => m.weaverId === wid);
      const accepted = ms.filter((m) => m.status === "accepted").length;
      const paid = ls.reduce((s, l) => s + (l.stats.trials || 0), 0);
      const card = ls.length ? ls.reduce((s, l) => s + AI.completeness(l).pct, 0) / ls.length : 0;
      const score = Math.min(100, Math.round(15 + Math.min(ls.length, 3) * 8 + Math.min(accepted, 4) * 6 + Math.min(paid, 6) * 6 + card * 0.12));
      return { score, isNew: ls.length < 2 && paid === 0, paid, accepted };
    }
  };
})();
