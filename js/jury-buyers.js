(() => {
  const { $, main, body, esc, label, rupees, title, notice, image, media, region, number, formValues, open, post, draftAgent } = Jury;
  const statuses = { requested: "Awaiting weaver", clarifying: "Clarification requested", quoted: "Quote ready", declined: "Declined", accepted: "Awaiting checkout", paid: "Order confirmed · simulated payment", dispatched: "Dispatched · simulation", completed: "Completed" };
  const types = { custom: "Customization", standard: "Standard order", sample: "Sample request", trial: "Paid trial", wholesale: "Wholesale quote" };
  const fields = { garment: "Item", region: "Region", fabric: "Fabric", colour: "Colour", quantity: "Quantity", minBudget: "Min ₹ per unit", budget: "Max ₹ per unit", deadline: "Needed by" };
  const normalize = (text) => String(text || "").trim().toLowerCase();
  let customerFilters = {};
  let query = "";
  let queryFilters = {};
  let photoColours = [];
  const collectionBatchSize = 6;
  let stopCollectionPaging = () => {};
  const languageNames = { en: "English", kn: "Kannada", te: "Telugu" };
  let buyerLanguage = localStorage.getItem("loombloom.buyer-language") || "en";
  let saved = [];
  try { saved = JSON.parse(localStorage.getItem("loombloom.saved-requests."+(Store.session()?.id || "guest")) || "[]"); } catch {}
  let boutiqueBrief = "";
  let boutiqueFilters = {};
  let boutiqueMatches;
  let shortlist = new Set();
  try { shortlist = new Set(JSON.parse(localStorage.getItem("loombloom.shortlist."+(Store.session()?.id || "guest")) || "[]")); } catch {}

  function shopControls(selected) {
    const listings = Store.published();
    const choices = {
      fabric: listings.map(l => l.fabric),
      colour: listings.flatMap(l => l.colours || []),
      budget: listings.map(l => l.price).filter(n => Number.isFinite(n) && n > 0)
    };
    const display = (key, value) => key === "budget" ? rupees(value) :
      label(key === "fabric" ? LEX.fabric[value]?.en || value : value);
    return controls(selected, ["garment"]) + Object.entries(choices).map(([key, values]) => {
      const options = [...new Set(values.filter(Boolean))].sort((a,b) => key === "budget" ?
        a - b : display(key,a).localeCompare(display(key,b)));
      if (!options.some(value => String(value) === String(customerFilters[key]))) delete customerFilters[key];
      return `<label>${fields[key]}<select aria-label="${fields[key]}" name="${key}">
        <option value="">${key === "budget" ? "Any price" : "Any " + key}</option>
        ${options.map(value => `<option value="${esc(value)}" ${String(selected[key]) === String(value) ? "selected" : ""}>${esc(display(key,value))}</option>`).join("")}
      </select></label>`;
    }).join("");
  }

  function sourcingControls(selected) {
    const listings = Store.published();
    const dropdown = (key, caption, empty, options, current) =>
      `<label>${caption}<select name="${key}" aria-label="${caption}"><option value="">${empty}</option>
        ${options.map(([value,text]) => `<option value="${esc(value)}" ${String(current) === String(value) ? "selected" : ""}>${esc(text)}</option>`).join("")}
      </select></label>`;
    const choices = (key, values) => {
      const options = [...new Set(values.filter(Boolean))].map(value =>
        [value,label(key === "fabric" ? LEX.fabric[value]?.en || value : value)])
        .sort((a,b) => a[1].localeCompare(b[1]));
      const match = options.find(pair => pair.some(v => normalize(v) === normalize(selected[key] || "")));
      return dropdown(key,fields[key],"Any " + key,options,match?.[0]);
    };
    const prices = listings.map(l => l.price).filter(n => Number.isFinite(n) && n > 0);
    const ranges = [];
    let low = 1;
    for (const high of [1000,2000,3000,5000,7500,10000,15000,25000,50000,10000000]) {
      if (prices.some(n => n >= low && n <= high)) {
        ranges.push([low + ":" + high, low === 1 ? "Up to " + rupees(high) :
          high === 10000000 ? rupees(low) + "+" : rupees(low) + " – " + rupees(high)]);
      }
      low = high + 1;
    }
    // Preserve an exact maximum extracted from a brief instead of rounding it up.
    const range = selected.budget ? (selected.minBudget || 1) + ":" + selected.budget : "";
    if (range && !ranges.some(([v]) => v === range)) ranges.push([range,"Up to " + rupees(selected.budget)]);
    const quantities = [...new Set([1,2,3,4,5,10,15,20,25,30,50,75,100,150,200,500,1000,Number(selected.quantity)])]
      .filter(n => Number.isSafeInteger(n) && n > 0 && n <= 10000000).sort((a,b) => a-b);
    return choices("fabric",listings.map(l => l.fabric)) +
      choices("colour",listings.flatMap(l => l.colours || [])) +
      dropdown("quantity","Quantity","Any quantity",[...quantities.map(n => [n,n]),["other","Other quantity"]],selected.quantity) +
      '<label hidden>Exact quantity<input disabled required type="number" min="1" max="10000000" name="exactQuantity"></label>' +
      controls(selected,["deadline"]) + dropdown("budget","Cost per unit (₹)","Any price",ranges,range);
  }

  function controls(filters, keys) {
    return keys.map((key) => {
      const value = filters[key] ?? "";
      if (key === "garment") return `<label>${fields[key]}<select aria-label="${fields[key]}" name="${key}"><option value="">Any item</option>
        ${Store.catalogueTypes.map((kind) => `<option value="${kind}" ${value === kind ? "selected" : ""}>${label(kind)}</option>`).join("")}</select></label>`;
      return `<label>${fields[key]}<input name="${key}" value="${esc(value)}" ${key === "deadline"
        ? 'type="date"' : ["quantity", "budget"].includes(key) ? 'type="number" min="1" max="10000000"' : 'maxlength="100"'}></label>`;
    }).join("");
  }

  function readFilters(form) {
    const filters = formValues(form);
    if (filters.quantity === "other") filters.quantity = filters.exactQuantity;
    delete filters.exactQuantity;
    if (filters.budget?.includes(":")) {
      const [low,high] = filters.budget.split(":");
      if (low !== "1") filters.minBudget = Number(low);
      filters.budget = high;
    }
    for (const key of ["budget", "quantity"]) if (Object.hasOwn(filters, key)) filters[key] = number(filters[key]);
    for (const key of ["region", "colour", "fabric"]) if (Object.hasOwn(filters, key)) filters[key] = filters[key].trim();
    return filters;
  }

  function customerDifferences(l, f) {
    const differences = [];
    if (f.garment && l.garment !== f.garment) differences.push("Different item");
    if (f.region && !normalize(region(l)).includes(normalize(f.region))) differences.push(region(l) ? "Different region" : "Region unknown");
    if (f.fabric && ![l.fabric, LEX.fabric[l.fabric]?.en].some((value) => normalize(value) === normalize(f.fabric))) differences.push(l.fabric ? "Different fabric" : "Fabric unknown");
    if (f.colour && !l.colours?.some((colour) => normalize(colour) === normalize(f.colour))) differences.push("Different colour");
    if (f.budget && (l.price == null || l.price > f.budget)) differences.push(l.price == null ? "Price unknown" : "Over budget");
    if (f.styles?.some((style) => !l.styles?.includes(style))) differences.push("Different weave or pattern");
    return differences;
  }

  function translatedTitle(l) {
    if (buyerLanguage === "en") return "";
    return l.translations?.[languageNames[buyerLanguage]] || AI.draft(l, buyerLanguage).name;
  }

  function productCard(l, differences, role) {
    return `<article class="product"><button class="card-image" data-product="${esc(l.id)}" aria-label="View ${esc(l.title)}">${image(l)}</button>
      <div class="product-copy"><p class="eyebrow">${esc(region(l) || "Region unknown")}</p>
        <h3><button class="text-button" data-product="${esc(l.id)}">${esc(l.title)}</button></h3>
        ${role === "customer" && buyerLanguage !== "en" ? `<p lang="${esc(buyerLanguage)}">${esc(translatedTitle(l))}</p>` : ""}
        <p>${esc(l.brand)} · ${esc(label(l.fabric))}</p><div class="product-price"><strong>${esc(rupees(l.price))}</strong>
        ${role === "customer" && Object.keys(Store.options(l)).length ? '<span class="tag">Customizable</span>' : ""}
        ${role === "boutique" ? `<span>${esc(l.capacity ?? "Unknown")} batch capacity</span>` : ""}</div>
        ${differences.length ? `<p class="differences">${esc(differences.join(" · "))}</p>` : ""}</div></article>`;
  }

  function bindProducts(root, role) {
    for (const button of root.querySelectorAll("[data-product]")) button.onclick = () => {
      const listing = Store.published().find((item) => item.id === button.dataset.product);
      if (listing && role === "customer") {
        Store.view(listing.id, location.hash.includes("foryou") ? "feed" : "search");
        showProduct(listing);
      } else if (listing) showPortfolio(listing);
      else notice("This listing is unavailable.");
    };
  }

  function tabs(role, active, items) {
    return `<nav class="tabs" aria-label="${label(role)} sections">${Object.entries(items).map(([key, text]) =>
      `<a href="#${role}/${key}" ${key === active ? 'aria-current="page"' : ""}>${text}</a>`).join("")}</nav>`;
  }

  function storyClip(story) {
    const name = "textile-" + story.listingId;
    const version = story.hdMotion ? "?v=wan-hd" : "";
    return `<video class="textile-clip" controls muted playsinline preload="metadata"
      poster="${name}.jpg" src="${name}.webm${version}" aria-label="Illustrated saree drape: ${esc(story.title)}"></video>`;
  }

  function featuredStories() {
    const published = new Set(Store.published().map((listing) => listing.id));
    const stories = TextileStories.filter((entry) => published.has(entry.listingId));
    if (!stories.length) return;
    main.insertAdjacentHTML("beforeend", `<section class="textile-stories" aria-labelledby="textile-heading">
      <h2 id="textile-heading">Stories behind the weave</h2>
      <p>See how six sarees drape and move. These animated previews are not product footage.</p>
      <div class="product-grid">${stories.map((entry) => `<article class="product textile-card">
        ${storyClip(entry)}
        <div class="product-copy">
          <p class="eyebrow">${esc(entry.region)} · ${entry.hdMotion ? "8-sec HD preview" : "8-sec preview"}</p>
          <h3><button class="text-button" type="button" data-textile-story="${esc(entry.listingId)}">${esc(entry.title)}</button></h3>
        </div>
      </article>`).join("")}</div></section>`);
    for (const button of main.querySelectorAll("[data-textile-story]")) {
      button.onclick = () => {
        for (const clip of main.querySelectorAll(".textile-clip")) clip.pause();
        openTextileStory(stories.find((entry) => entry.listingId === button.dataset.textileStory));
      };
    }
  }

  function openTextileStory(entry, fromProduct = false) {
    open(`<article class="textile-reader stack">
      <div><p class="eyebrow">${esc(entry.region)}</p><h2>${esc(entry.title)}</h2></div>
      ${entry.paragraphs.map((paragraph) => `<p>${esc(paragraph)}</p>`).join("")}
      <p class="media-note">Source: <a href="https://en.wikipedia.org/wiki/${encodeURIComponent(entry.article)}"
        target="_blank" rel="noopener noreferrer">${esc(entry.source)} — Wikipedia</a></p>
      <div class="actions"><button type="button" id="shop-textile">${fromProduct ? "Back to product" : "Buy this saree"}</button></div>
    </article>`);
    $("#shop-textile").onclick = () => {
      const listing = Store.published().find((item) => item.id === entry.listingId);
      if (!listing) return notice("This listing is no longer available.");
      if (!fromProduct) Store.view(listing.id, "feed");
      showProduct(listing);
    };
  }

  function customer(tab = "shop", sharedId) {
    const listing = tab === "shared" && Store.published().find((item) => item.id === sharedId);
    main.innerHTML = title("Customer Shop", "Find your next weave", "Shop sarees and dress materials from the people who made them.")
      + tabs("customer", tab, { shop: "Collection", foryou: "For You", orders: "Requests &amp; orders" });
    if (tab === "orders") return renderRequests("customer");
    if (tab === "shared") {
      if (!listing) {
        main.insertAdjacentHTML("beforeend", '<p class="empty">This shared listing is unavailable.</p>');
        return;
      }
      if (!sessionStorage.getItem("loombloom.shared." + listing.id)) {
        Store.view(listing.id, "link");
        sessionStorage.setItem("loombloom.shared." + listing.id, "1");
      }
      main.insertAdjacentHTML("beforeend", `<h2>${esc(listing.title)}</h2><button data-product="${esc(listing.id)}">Open listing</button>`);
      bindProducts(main, "customer");
      return showProduct(listing);
    }
    if (tab === "foryou") return forYou();
    Jury.onLeave(() => {
      stopCollectionPaging();
      window.removeEventListener("focus",refreshStories);
      clearInterval(storyTimer);
    });
    featuredStories();
    const sampleStory = Store.stories(Store.listing("l_ilkal")?.weaverId).find(item => item.listingId === "l_ilkal");
    main.insertAdjacentHTML("beforeend", `<section class="artisan-feed"><h2>From the loom</h2>
      <div class="product-grid"><article><h3>${esc(Store.listing("l_ilkal")?.brand)}</h3>
      <video controls playsinline preload="none" poster="collection-l_ilkal.jpg" src="textile-l_ilkal.webm"></video>
      <p>Ilkal · illustrated sample story</p>
      ${sampleStory ? `<details><summary>${esc(sampleStory.title)}</summary>
        ${Store.storyChapters.map(key => `<p>${esc(sampleStory[key])}</p>`).join("")}</details>` : ""}
      </article></div></section>`);
    const feed = $(".artisan-feed .product-grid");
    let lastFeed = "", loadingStories = false;
    async function refreshStories() {
      if (loadingStories || document.hidden || !feed.isConnected) return;
      loadingStories = true;
      try {
        const response = await fetch("/api/stories");
        if (!response.ok) return;
        const {items} = await response.json();
        const key = JSON.stringify(items);
        if (lastFeed === key || !feed.isConnected) return;
        lastFeed = key;
        feed.querySelectorAll("[data-clip]").forEach(node => node.remove());
        feed.insertAdjacentHTML("afterbegin",items.map(item => `<article data-clip><h3>${esc(item.brand)}</h3>
          <video aria-label="${esc(item.brand)} video story" controls playsinline preload="metadata" src="/api/stories/${esc(item.clip)}"></video></article>`).join(""));
      } catch { /* Preserve the last loaded stories while offline. */ }
      finally { loadingStories = false; }
    }
    const storyTimer = setInterval(refreshStories, 30000);
    window.addEventListener("focus",refreshStories);
    refreshStories();
    main.insertAdjacentHTML("beforeend", `<form id="query-form" class="panel stack">
      <label>Search the collection<input name="query" value="${esc(query)}" maxlength="160" placeholder="Try cotton sarees from Karnataka"></label>
      <div class="actions"><button>Search</button><button type="button" class="quiet" id="save-search">Save request</button></div>
      <div class="form-grid"><label>Search by photo<input id="buyer-photo" type="file" accept="image/jpeg,image/png,image/webp"></label>
      <label>Listing language<select id="buyer-language">${Object.entries(languageNames).map(([code, name]) =>
        `<option value="${code}" ${code === buyerLanguage ? "selected" : ""}>${name}</option>`).join("")}</select></label></div>
      <p id="photo-match" role="status">${photoColours.length ? "Matching photo colours: " + esc(photoColours.join(", ")) : ""}</p>
    </form>`);
    const sort = document.createElement("select");
    sort.id = "collection-sort";
    sort.add(new Option("Material texture", "texture"));
    sort.add(new Option("Cost · low to high", "cost"));
    sort.selectedIndex = -1;
    const sortLabel = document.createElement("label");
    sortLabel.append("Sort by", sort);
    $("#query-form .form-grid").append(sortLabel);
    sort.onchange = () => customerResults(true);
    const queryForm = $("#query-form");
    queryForm.elements.query.oninput = event => {
      query = event.target.value.trim();
      queryFilters = query ? localBrief(query) : {};
      customerResults();
    };
    queryForm.onsubmit = (event) => {
      event.preventDefault();
      query = queryForm.elements.query.value.trim();
      queryFilters = localBrief(query);
      customerResults(true);
    };
    $("#save-search").onclick = () => {
      const text = queryForm.elements.query.value.trim();
      if (!text || Store.hasContact(text)) return notice("Enter a product search without contact details.");
      saved = [...new Set([text, ...saved])].slice(0, 20);
      localStorage.setItem("loombloom.saved-requests."+(Store.session()?.id || "guest"), JSON.stringify(saved));
      notice("Saved to For You.");
    };
    $("#buyer-language").onchange = (event) => {
      buyerLanguage = event.target.value;
      localStorage.setItem("loombloom.buyer-language", buyerLanguage);
      customerResults();
    };
    $("#buyer-photo").onchange = async (event) => {
      const input = event.currentTarget;
      const file = input.files[0];
      photoColours = [];
      if (!file) {
        $("#photo-match").textContent = "";
        return customerResults();
      }
      const objectURL = URL.createObjectURL(file);
      try {
        if (!/^image\/(jpeg|png|webp)$/.test(file.type) || file.size > 5000000) throw new Error();
        const photo = new Image();
        photo.src = objectURL;
        await photo.decode();
        if (!input.isConnected || input.files[0] !== file) return;
        photoColours = AI.paletteFromImage(photo).map((colour) => typeof colour === "string" ? colour : colour.key).filter(Boolean);
        $("#photo-match").textContent = photoColours.length ? "Matching photo colours: " + photoColours.join(", ") : "No distinct colours found.";
      } catch {
        if (!input.isConnected || input.files[0] !== file) return;
        $("#photo-match").textContent = "Unable to read this photo.";
        return customerResults();
      } finally { URL.revokeObjectURL(objectURL); }
      customerResults(true);
    };
    const openFilters = !matchMedia("(max-width: 560px)").matches;
    main.insertAdjacentHTML("beforeend", `<details class="shop-filters" ${openFilters ? "open" : ""}><summary id="filter-summary">Filter the collection</summary><form id="shop-filters" class="panel filter-panel">
      <div class="form-grid filters">${shopControls(customerFilters)}</div>
      <div class="actions"><button>Find weaves</button><button id="style" class="quiet" type="button">Help me choose</button><button id="clear-shop" class="quiet" type="button">Clear filters</button></div>
    </form></details><div id="shop-results"></div>`);
    $("#shop-filters").onsubmit = (event) => {
      event.preventDefault();
      customerFilters = readFilters(event.currentTarget);
      if (!openFilters) $(".shop-filters").open = false;
      customerResults(true);
    };
    $("#style").onclick = stylist;
    $("#clear-shop").onclick = () => {
      customerFilters = {}; query = ""; queryFilters = {}; photoColours = [];
      for (const field of $("#shop-filters").querySelectorAll("input, select")) field.value = "";
      queryForm.elements.query.value = "";
      sort.selectedIndex = -1;
      $("#buyer-photo").value = "";
      $("#photo-match").textContent = "";
      customerResults(true);
    };
    customerResults();
  }

  function customerResults(reveal = false) {
    stopCollectionPaging();
    const material = query && queryFilters.fabric;
    const mode = $("#collection-sort")?.value;
    // Mixed cotton is a broad proxy, never a fibre identification.
    const score = l => textureScores[l.id]?.[l.fabric === "silkcotton" ? "mixed" : l.fabric] ?? -1;
    const results = Store.published().filter(l =>
      (!material || material === l.fabric) && (!customerFilters.fabric || !customerDifferences(l,{fabric:customerFilters.fabric}).length)
    ).map((l) => {
      const differences = customerDifferences(l, customerFilters);
      if (query) {
        const direct = [l.title, l.brand, l.weaverId === "w_sharadha" ? "Sharada Handlooms" : "", region(l), LEX.fabric[l.fabric]?.en]
          .some((value) => normalize(value).includes(normalize(query)));
        const semantic = direct ? { region: queryFilters.region, budget: queryFilters.budget } : queryFilters;
        const mismatch = customerDifferences(l, semantic);
        if (!direct && !["garment", "colour", "region", "fabric", "budget"].some((key) => queryFilters[key]) && !queryFilters.styles?.length) mismatch.push("Different search terms");
        differences.push(...mismatch);
      }
      return { l, differences: [...new Set(differences)], photoFit: photoColours.filter((colour) => l.colours?.includes(colour)).length };
    }).sort((a, b) => {
      if (mode === "cost") return (a.l.price ?? Infinity) - (b.l.price ?? Infinity);
      if (mode === "texture") return label(a.l.fabric).localeCompare(label(b.l.fabric)) || score(b.l) - score(a.l);
      return b.photoFit - a.photoFit;
    });
    const exact = results.filter((item) => !item.differences.length);
    const alternatives = results.filter((item) => item.differences.length).sort((a, b) => a.differences.length - b.differences.length);
    const root = $("#shop-results");
    const active = Object.values(customerFilters).filter(Boolean).length;
    $("#filter-summary").textContent = active ? `Filter the collection · ${active} active` : "Filter the collection";
    const cards = (list) => list.map(({ l, differences }) => productCard(l, differences, "customer")).join("");
    const paged = exact.length > collectionBatchSize;
    root.innerHTML = `<section class="results"><h2 tabindex="-1">${query || active ? "Exact matches" : photoColours.length ? "Photo colour matches first" : "The collection"}</h2>
      <p class="collection-count" role="status"></p>
      ${exact.length ? `<div class="product-grid exact-products">${cards(exact.slice(0, collectionBatchSize))}</div>` : '<p class="empty">No item matches. Try changing your search or filters.</p>'}
      ${paged ? '<div class="collection-pager"><button class="quiet" type="button">Load more weaves</button><span class="collection-loading" role="status" hidden>Loading more weaves…</span></div>' : ""}
      ${alternatives.length ? `<details class="collection-alternatives"><summary>Show alternatives</summary><div class="product-grid">${cards(alternatives.slice(0, 4))}</div></details>` : ""}</section>`;
    bindProducts(root, "customer");
    const count = $(".collection-count", root);
    let shown = Math.min(exact.length, collectionBatchSize);
    const updateCount = () => { count.textContent = exact.length ? `Showing ${shown} of ${exact.length} weaves` : ""; };
    updateCount();
    if (paged) pageCollection();
    if (reveal) {
      const heading = $("h2", root);
      heading.focus({ preventScroll: true });
      heading.scrollIntoView({ block: "start" });
    }

    function pageCollection() {
      const pager = $(".collection-pager", root);
      const grid = $(".exact-products", root);
      const button = $("button", pager);
      const status = $(".collection-loading", pager);
      let frame;
      const observer = "IntersectionObserver" in window ? new IntersectionObserver((entries) => {
        if (entries.some((entry) => entry.isIntersecting)) loadMore();
      }, { rootMargin: "0px 0px 112px 0px" }) : null;
      function loadMore() {
        if (frame != null || shown === exact.length) return;
        observer?.unobserve(pager);
        button.hidden = true;
        status.hidden = false;
        frame = requestAnimationFrame(() => {
          frame = requestAnimationFrame(() => {
            frame = null;
            const batch = exact.slice(shown, shown + collectionBatchSize);
            grid.insertAdjacentHTML("beforeend", cards(batch));
            shown += batch.length;
            bindProducts(grid, "customer");
            updateCount();
            status.hidden = true;
            pager.hidden = shown === exact.length;
            button.hidden = false;
            if (!pager.hidden) observer?.observe(pager);
          });
        });
      }
      button.onclick = loadMore;
      observer?.observe(pager);
      stopCollectionPaging = () => {
        observer?.disconnect();
        if (frame != null) cancelAnimationFrame(frame);
      };
    }
  }

  function forYou() {
    const listings = Store.published().filter((item) => saved.some((text) => {
      if ([item.title, item.brand].some((value) => normalize(value).includes(normalize(text)))) return true;
      const filter = localBrief(text);
      return (["garment", "colour", "region", "fabric", "budget"].some((key) => filter[key]) || filter.styles.length) &&
        customerDifferences(item, filter).length === 0;
    }));
    main.insertAdjacentHTML("beforeend", `<section class="panel"><h2>Saved requests</h2>
      ${saved.length ? saved.map((text, index) => `<div class="actions"><button class="quiet" data-search="${index}">${esc(text)}</button><button class="quiet" data-remove="${index}" aria-label="Remove ${esc(text)}">Remove</button></div>`).join("") : "<p>Save a search from the collection to revisit it here.</p>"}
    </section><section class="results"><h2>Matches for your requests</h2>${listings.length ?
      `<div class="product-grid">${listings.map((item) => productCard(item, [], "customer")).join("")}</div>` : "<p>No saved-request matches yet.</p>"}</section>`);
    bindProducts(main, "customer");
    for (const node of main.querySelectorAll("[data-search]")) node.onclick = () => {
      query = saved[Number(node.dataset.search)];
      queryFilters = localBrief(query);
      photoColours = [];
      customerFilters = {};
      location.hash = "#customer/shop";
    };
    for (const node of main.querySelectorAll("[data-remove]")) node.onclick = () => {
      saved.splice(Number(node.dataset.remove), 1);
      localStorage.setItem("loombloom.saved-requests."+(Store.session()?.id || "guest"), JSON.stringify(saved));
      customer("foryou");
    };
  }

  function stylist() {
    open(`<h2>Find a style you like</h2><form id="style-form" class="stack">
      <label>Occasion<select name="occasion" required><option value="">Choose occasion</option><option value="daily">Everyday</option><option value="festive">Festive</option><option value="wedding">Wedding</option><option value="party">Party</option></select></label>
      <label>Preferred colour<input name="colour" required maxlength="35" placeholder="e.g. blue"></label>
      <label class="check"><input type="checkbox" name="agent"> Ask Lyzr for a palette from the matching catalogue colours</label>
      <button>Suggest options</button></form><div id="style-results" aria-live="polite"></div>`);
    $("#style-form").onsubmit = async (event) => {
      event.preventDefault();
      const values = formValues(event.currentTarget);
      const root = $("#style-results");
      const candidates = Store.published().filter((item) => !customerDifferences(item, { ...customerFilters, colour: values.colour }).length)
        .sort((a, b) => Number(b.occasion === values.occasion) - Number(a.occasion === values.occasion)).slice(0, 3);
      root.innerHTML = candidates.length ? `<p>Matching your colour and active filters. Occasion matches appear first.</p>
        <ul>${candidates.map((item) => `<li><button class="text-button" data-product="${esc(item.id)}">${esc(item.title)}</button> · ${item.occasion === values.occasion ? "Occasion match" : "Colour match"}</li>`).join("")}</ul><p id="palette-source">Demo · catalogue rules</p>`
        : "<p>No listing fits that colour and your active filters.</p>";
      bindProducts(root, "customer");
      if (!values.agent || !candidates.length) return;
      const palettes = [...new Set(candidates.flatMap((item) => item.colours))];
      const response = await draftAgent("style", JSON.stringify({ occasion: values.occasion, colours: palettes }));
      if (!root.isConnected) return;
      const palette = normalize(response.fields?.palette).split(",").map((value) => value.trim()).filter(Boolean);
      if (response.mode === "live" && palette.length && palette.every((value) => palettes.includes(value))) {
        $("#palette-source").textContent = ["Live Lyzr palette", palette.join(", "), response.fields.rationale].filter(Boolean).join(" · ");
      } else {
        $("#palette-source").textContent = "Demo · " + (response.reason || "Lyzr palette did not match the catalogue");
      }
    };
  }

  function story(l, textile) {
    const entry = Store.stories(l.weaverId).find((item) => item.listingId === l.id);
    const video = JuryRules.isUploadedVideo(l.storyVideo) ? l.storyVideo :
      l.id === "l_ilkal" ? "textile-l_ilkal.webm" : "";
    if (!l.story && !entry && !video && !textile) return "";
    return `<details class="story"><summary class="story-trigger">${video ? "Watch the weaver’s story" : "Read the weaver’s story"}</summary>
      ${l.story ? `<p class="eyebrow">${esc(l.brand)}${l.illustratedStory ? " · Illustrated design story" : ""}</p><p>${esc(l.story)}</p>` : entry ? `<h3>${esc(entry.title)}</h3>${entry.demo ? "<p class='media-note'>Sample artisan story</p>" : ""}
        ${Store.storyChapters.map((key) => `<p>${esc(entry[key])}</p>`).join("")}` : ""}
      ${video ? `<video controls playsinline preload="none" aria-label="Weaver’s story video" src="${esc(video)}"></video>` : ""}
      ${textile ? '<div class="actions"><button type="button" class="quiet" id="read-textile-story">Read the textile story</button></div>' : ""}
      </details>`;
  }

  function units(l, n) {
    return l.garment === "fabric" ? (n === 1 ? "metre" : "metres") : (n === 1 ? "piece" : "pieces");
  }

  function showProduct(l) {
    const limit = Math.min(100, l.stock ?? 100);
    const canBuy = Store.session()?.role === "customer" && l.price > 0 && limit > 0;
    const textile = TextileStories.find((entry) => entry.listingId === l.id);
    const translations = Object.entries(l.translations || {}).filter(([, text]) => text);
    const shared = new URL("/#/c/" + encodeURIComponent(l.id), location.href);
    open(`<div class="detail-grid">${media(l)}<div class="stack">
      <div><p class="eyebrow">${esc(region(l) || "Region unknown")}</p><h2>${esc(l.title)}</h2><p>${esc(l.brand)} · ${esc(label(l.fabric))}</p></div>
      ${buyerLanguage !== "en" ? `<p lang="${esc(buyerLanguage)}">${esc(translatedTitle(l))}</p>` : ""}
      <strong class="detail-price">${esc(rupees(l.price))} per ${units(l,1)}</strong>
      ${canBuy ? `<div class="stack"><label for="order-qty">Quantity (${units(l,2)})</label>
        <div class="order-count"><button type="button" class="quiet" id="qty-less" aria-label="Decrease quantity">−</button>
        <input type="number" inputmode="numeric" id="order-qty" min="1" max="${limit}" value="1" required>
        <button type="button" class="quiet" id="qty-more" aria-label="Increase quantity">+</button>
        <strong id="order-total" aria-live="polite"></strong></div></div>` : ""}
      <p>Stock ${esc(l.stock ?? "unknown")} · ${l.leadDays ? esc(l.leadDays) + " days lead time" : "Lead time unknown"}</p>${story(l, textile)}
      ${translations.length ? `<details><summary>Listing translations</summary>${translations.map(([key, value]) => `<p><strong>${esc(key)}</strong> ${esc(value)}</p>`).join("")}</details>` : ""}
      <div class="actions">${l.price > 0 && l.stock !== 0 ? '<button id="standard">Order one</button>' : ""}
        <button id="customer-sample" class="quiet">Request sample</button>
        ${l.price > 0 && l.stock !== 0 ? '<button id="customer-trial" class="quiet">Request paid trial</button>' : ""}
        ${Object.keys(Store.options(l)).length ? '<button id="customize" class="quiet">Customize</button>' : ""}
        <button id="mirror" class="quiet">Virtual fitting room</button><a href="${esc(shared.href)}">Shared listing link</a></div></div></div>`);
    if (Store.session()?.role!=="customer") {
      for (const id of ["standard","customer-sample","customer-trial","customize"]) $("#"+id)?.remove();
      if (!Store.session()) {
        $("#mirror").insertAdjacentHTML("beforebegin",'<button id="order-login">Sign in to order</button>');
        $("#order-login").onclick=()=>{ Jury.modal.close(); Jury.accountPanel("customer",false,l.id); };
      }
    }
    if (textile) $("#read-textile-story").onclick = () => openTextileStory(textile, true);
    if (canBuy) {
      const qty = $("#order-qty"), buy = $("#standard"), less = $("#qty-less"), more = $("#qty-more");
      function recalc() {
        const n = qty.valueAsNumber;
        less.disabled = !(n > 1);
        more.disabled = !(n < limit);
        buy.disabled = !qty.validity.valid;
        $("#order-total").textContent = buy.disabled ? "Enter 1 to "+limit : "Total "+rupees(l.price*n);
        buy.textContent = n === 1 && l.garment !== "fabric" ? "Order one" : "Order now";
      }
      less.onclick = () => { qty.stepDown(); recalc(); };
      more.onclick = () => { qty.stepUp(); recalc(); };
      qty.oninput = recalc;
      recalc();
      buy.onclick = async () => {
        if (!qty.reportValidity() || buy.disabled) return;
        buy.disabled = qty.disabled = less.disabled = more.disabled = true;
        buy.textContent = "Preparing order…";
        const request = await Store.recordRequest(Store.listing(l.id), "customer", "standard",
          {requirements:{quantity:qty.valueAsNumber}});
        if (!buy.isConnected || !Jury.modal.open) return;
        if (request) return openRequest(request.id,"customer");
        qty.disabled = false;
        recalc();
        notice("Could not save this order. Check availability and try again.");
      };
    }
    if ($("#customize")) $("#customize").onclick = () => showCustom(l);
    if ($("#customer-sample")) $("#customer-sample").onclick = () => quantityRequest(l, "sample");
    if ($("#customer-trial")) $("#customer-trial").onclick = () => quantityRequest(l, "trial");
    $("#mirror").onclick = () => mirror(l);
  }

  function quantityRequest(l, type) {
    const trial = type === "trial";
    const limit = trial && Number.isInteger(l.stock) ? Math.min(l.stock, 100) : 100;
    open(`<h2>${trial ? "Request paid trial" : "Request sample"}</h2><p>${esc(l.title)}</p>
      <form id="quantity-request" class="stack"><label>Quantity<input name="quantity" type="number" min="1" max="${limit}" value="1" required></label>
      <label>Note for the weaver<textarea name="note" maxlength="600" rows="2"></textarea></label>
      ${trial ? '<p id="trial-total"></p><p>Demo trial. No money will be collected.</p>' : ""}
      <button>${trial ? "Review trial order" : "Send sample request"}</button></form>`);
    const form = $("#quantity-request");
    const total = () => { if (trial) $("#trial-total").textContent = "Demo total " + rupees(l.price * Number(form.elements.quantity.value)); };
    form.oninput = total;
    total();
    form.onsubmit = async (event) => {
      event.preventDefault();
      const data = formValues(form);
      const request = await Store.recordRequest(Store.listing(l.id), "customer", type, { note: data.note, requirements: { quantity: number(data.quantity) } });
      if (request) openRequest(request.id, "customer");
      else notice("Could not send. Check quantity, availability, and contact details.");
    };
  }

  function markedPhoto(l, pins) {
    return `<div class="marked-photo">${image(l)}${pins.map((pin, index) =>
      `<span class="photo-pin" style="left:${pin.x * 100}%;top:${pin.y * 100}%">${index + 1}</span>`).join("")}</div>`;
  }

  function bindAnnotation(form, l, pins) {
    const container = $("#annotation", form);
    if (!container) return;
    function renderPins() {
      container.innerHTML = markedPhoto(l, pins) + `<ol>${pins.map((pin, index) =>
        `<li><label>Pin ${index + 1} note<input data-pin="${index}" maxlength="160" required value="${esc(pin.note)}"></label>
          <button type="button" data-unpin="${index}" class="quiet">Remove pin ${index + 1}</button></li>`).join("")}</ol>`;
      $(".marked-photo", container).onclick = (event) => {
        const rect = event.currentTarget.getBoundingClientRect();
        add((event.clientX - rect.left) / rect.width, (event.clientY - rect.top) / rect.height);
      };
      for (const input of container.querySelectorAll("[data-pin]")) input.oninput = () => { pins[Number(input.dataset.pin)].note = input.value; };
      for (const button of container.querySelectorAll("[data-unpin]")) button.onclick = () => {
        pins.splice(Number(button.dataset.unpin), 1);
        renderPins();
        $("#add-pin", form).focus();
      };
    }
    function add(x, y) {
      if (pins.length >= 8) return notice("Use up to eight pins.");
      pins.push({ x, y, note: "" });
      renderPins();
      $(`[data-pin="${pins.length - 1}"]`, container).focus();
    }
    $("#add-pin", form).onclick = () => add(0.5, 0.5);
    renderPins();
  }

  function zoneColour(value, fallback) {
    return Jury.swatchColour(value) || fallback;
  }

  function garment(spec = {}, turn = 0, kind = "saree") {
    return `<garment-view class="garment-stage" kind="${esc(kind)}" data-spec="${esc(JSON.stringify(spec))}" angle="${Number(turn)}" aria-label="Rotatable 3D garment">Loading 3D preview…</garment-view>`;
  }

  function showCustom(l, initial = {}) {
    const options = Store.options(l);
    if (!Object.keys(options).length) return notice("The weaver has not opened customization for this item.");
    const pins = initial.pins || [];
    open(`<h2>Customize your weave</h2><div class="detail-grid">
      <div><div id="garment">${garment(initial,0,l.garment)}</div><label>Rotate garment<input id="rotation" type="range" min="-180" max="180" value="0"></label>
      <div class="actions drape-views" role="group" aria-label="Preview detail">
        <button type="button" class="quiet" data-focus="" aria-pressed="true">Full view</button>
        <button type="button" class="quiet" data-focus="shoulder" aria-pressed="false">${l.garment==="fabric"?"Top":"Shoulder"}</button>
        <button type="button" class="quiet" data-focus="hem" aria-pressed="false">Border</button>
      </div>
      <p class="muted">${l.garment === "fabric" ? "Illustrative fabric preview." : "Drag to turn the 3D model. Length changes the pleats and pallu drop. Fit and colours are approximate."} Fabric, weave and length preferences are sent to the weaver.</p></div>
      <form id="spec-form" class="stack"><h3>${esc(l.title)}</h3>
        ${Object.entries(options).map(([name, values]) => `<label>${esc(label(name))}<select name="${esc(name)}">${values.map((value) =>
          `<option ${initial[name] === value ? "selected" : ""}>${esc(value)}</option>`).join("")}</select></label>
          ${["body", "border", "pallu"].includes(name) ? `<div class="swatches" role="group" aria-label="${esc(label(name))} swatches">${values.map((value) =>
            `<button type="button" class="quiet swatch" data-zone="${name}" data-value="${esc(value)}" style="--swatch:${zoneColour(value, "#888")}">${esc(label(value))}</button>`).join("")}</div>` : ""}`).join("")}
        <label>Note for the weaver (optional)<textarea id="spec-note" maxlength="600" rows="2">${esc(initial.note)}</textarea></label>
        ${l.image && l.image.kind !== "svg" ? '<details><summary>Annotate product photo</summary><p>Tap the photo to place a pin and add a note.</p><button type="button" class="quiet" id="add-pin">Add center pin</button><div id="annotation"></div></details>' : ""}
        <button>Send customization request</button><button type="button" class="quiet" id="spec-mirror">Virtual fitting room</button>
      </form></div>`);
    const form = $("#spec-form");
    const swatches = [...form.querySelectorAll(".swatch")];
    const readSpec = () => Object.fromEntries(Object.keys(options).map((key) => [key, form.elements.namedItem(key).value]));
    const preview = () => {
      $("#garment garment-view").dataset.spec = JSON.stringify(readSpec());
      for (const button of swatches) button.setAttribute("aria-pressed", form.elements.namedItem(button.dataset.zone).value === button.dataset.value);
    };
    for (const button of swatches) button.onclick = () => {
      form.elements.namedItem(button.dataset.zone).value = button.dataset.value;
      preview();
    };
    form.onchange = preview;
    $("#rotation").oninput = event => $("#garment garment-view").setAttribute("angle",event.target.value);
    const views = body.querySelectorAll(".drape-views button");
    for (const button of views) button.onclick = () => {
      $("#garment garment-view").setAttribute("focus",button.dataset.focus);
      for (const item of views) item.setAttribute("aria-pressed",String(item===button));
    };
    bindAnnotation(form, l, pins);
    $("#spec-mirror").onclick = () => mirror(l, { ...readSpec(), note: $("#spec-note").value, pins });
    form.onsubmit = async (event) => {
      event.preventDefault();
      if (!JuryRules.validPins(pins)) return notice("Add a short note to every pin without contact details, or remove unused pins.");
      if (JuryRules.hasContact($("#spec-note").value)) return notice("Remove contact details from your note before sending.");
      const send = form.querySelector("button:not([type])");
      send.disabled = true;
      const request = await Store.recordRequest(Store.listing(l.id), "customer", "custom", {
        spec: readSpec(), note: $("#spec-note").value, pins
      });
      if (request) openRequest(request.id, "customer");
      else {
        send.disabled = false;
        notice("Request not saved. Check your connection and sign-in, then retry.");
      }
    };
    preview();
  }

  function mirror(l, spec) {
    Fitting.open(l, () => spec ? showCustom(l, spec) : showProduct(l), Boolean(spec), showProduct);
  }

  function localBrief(value) {
    const text = value.replace(/\b(one|two|three|four|five|six)\s+(days?|weeks?)\b/gi, (_, word, unit) =>
      ["one", "two", "three", "four", "five", "six"].indexOf(word.toLowerCase()) + 1 + " " + unit);
    const parsed = AI.understand(text);
    const namedFabric = Object.entries(LEX.fabric).find(([, fabric]) =>
      fabric.en.includes(" ") && normalize(text).includes(fabric.en));
    const places = Store.published().map(region).filter(Boolean).flatMap((place) => [place, ...place.split(",").map((part) => part.trim())]);
    const match = places.sort((a, b) => b.length - a.length).find((place) => normalize(text).includes(normalize(place)));
    const explicitRegion = value.match(/\b(?:from|region:)\s+([\p{L}][\p{L}\s-]{1,70}?)(?=\s+(?:under|up to|for|in \d|in three|in two|in one|by|with)\b|[,.]|$)/iu)?.[1]?.trim();
    const explicitDate = text.match(/\b\d{4}-\d{2}-\d{2}\b/)?.[0];
    const date = parsed.deadline;
    const pad = (value) => String(value).padStart(2, "0");
    const deadline = explicitDate || (date && !isNaN(date) ? [date.getFullYear(), pad(date.getMonth() + 1), pad(date.getDate())].join("-") : "");
    const explicitQuantity = text.match(/^\s*(\d+)\b/)?.[1];
    const explicitBudget = text.match(/(?:under|below|up to|max(?:imum)?)\s*₹?\s*([\d,]+)/i)?.[1];
    return {
      garment: /dress materials?/i.test(text) ? "fabric" : parsed.garment, region: match || explicitRegion || "",
      fabric: /\b(?:silk[- ]?cotton|cotton[- ]?silk)\b/i.test(text) ? "silkcotton" :
        namedFabric?.[0] || parsed.fabric, colour: parsed.colours[0], styles: parsed.styles,
      quantity: explicitQuantity ? Number(explicitQuantity) : parsed.quantity,
      budget: explicitBudget ? Number(explicitBudget.replaceAll(",", "")) : parsed.budget, deadline
    };
  }

  function boutique(tab = "sourcing") {
    main.innerHTML = title("Boutique Desk", "Source directly from weavers", "Specify a batch, review past work, and request samples or wholesale terms.")
      + tabs("boutique", tab, { sourcing: "Sourcing", shortlist: "Shortlist", requests: "Requests" });
    if (tab === "requests") return renderRequests("boutique");
    if (tab === "shortlist") {
      const selected = Store.published().filter((item) => shortlist.has(item.id));
      main.insertAdjacentHTML("beforeend", selected.length ? `<section class="results"><h2>Shortlisted weavers</h2><div class="product-grid">${selected.map((item) => productCard(item, [], "boutique")).join("")}</div></section>` : '<p class="empty">Open a portfolio to shortlist it.</p>');
      bindProducts(main, "boutique");
      return;
    }
    main.insertAdjacentHTML("beforeend", `<section class="panel sourcing-panel">
      <form id="brief" class="stack"><label>Sourcing brief<textarea name="brief" required maxlength="1000" rows="2" placeholder="10 blue cotton sarees under ₹2,500 each, in three weeks.">${esc(boutiqueBrief)}</textarea></label>
        <div class="actions"><button type="submit">Extract requirements</button><button type="button" class="quiet" id="brief-example">Use example</button></div>
        <label class="check"><input type="checkbox" name="agent"> Allow Lyzr to process this sourcing brief</label>
        <p id="brief-status" role="status"></p></form>
      <form id="sourcing-form" class="stack"><h2>Confirm requirements</h2>
        <div class="form-grid filters" id="requirements">${sourcingControls(boutiqueFilters)}</div>
        <button>Find eligible weavers</button>
      </form></section><div id="sourcing-results" aria-live="polite"></div>`);
    $("#requirements").onchange = ({target}) => {
      if (target.name !== "quantity") return;
      const exact = $("#sourcing-form").elements.exactQuantity;
      exact.disabled = exact.parentElement.hidden = target.value !== "other";
      if (!exact.disabled) exact.focus();
    };
    $("#brief-example").onclick = () => {
      $("#brief").elements.brief.value = "10 blue cotton sarees under ₹2,500 each, in three weeks.";
      $("#brief").requestSubmit();
    };
    $("#brief").onsubmit = async (event) => {
      event.preventDefault();
      const form = event.currentTarget;
      const value = form.elements.brief.value.trim();
      if (!value) return;
      boutiqueBrief = value;
      const local = localBrief(value);
      $("#requirements").innerHTML = sourcingControls(local);
      $("#brief-status").textContent = "Demo · local extraction. Confirm every constraint before searching.";
      if (!form.elements.agent.checked) return;
      const original = JSON.stringify(readFilters($("#sourcing-form")));
      $("#brief-status").textContent = "Checking the brief with Lyzr…";
      const response = await draftAgent("sourcing", value);
      if (!form.isConnected || form.elements.brief.value.trim() !== value || JSON.stringify(readFilters($("#sourcing-form"))) !== original) return;
      if (response.mode === "live") {
        const merged = Object.fromEntries(Object.keys(fields).map((key) => [key, local[key] || response.fields[key]]));
        $("#requirements").innerHTML = sourcingControls(merged);
        $("#brief-status").textContent = "Live Lyzr · confirm each extracted requirement.";
      } else $("#brief-status").textContent = "Demo · " + response.reason + ". Confirm each requirement.";
    };
    $("#sourcing-form").onsubmit = async (event) => {
      event.preventDefault();
      const form = event.currentTarget;
      const root = $("#sourcing-results");
      const submit = $("button", form);
      const input = readFilters(form);
      boutiqueFilters = input;
      submit.disabled = true;
      root.innerHTML = '<p class="empty">Checking availability, budget and delivery…</p>';
      try {
        const results = await post("/api/sourcing", input);
        if (!root.isConnected) return;
        boutiqueMatches = results;
        sourcingResults();
        root.scrollIntoView({ block: "start" });
      } catch {
        if (!root.isConnected) return;
        boutiqueMatches = undefined;
        root.innerHTML = '<p class="empty">Server matching is unavailable. The demo portfolio below is a seeded example.</p>';
        const sample = Store.published().find((item) => item.id === "l_checks");
        if (sample) {
          root.insertAdjacentHTML("beforeend", `<div class="product-grid">${productCard(sample, ["Eligibility unverified"], "boutique")}</div>`);
          bindProducts(root, "boutique");
        }
      } finally { submit.disabled = false; }
    };
    if (boutiqueMatches) sourcingResults();
  }

  function sourcingResults() {
    const root = $("#sourcing-results");
    const cards = (results) => results.map(({ id, differences }) => {
      const l = Store.listing(id);
      return l?.published ? productCard(l, differences, "boutique") : "";
    }).join("");
    const eligible = cards(boutiqueMatches.exact);
    const alternatives = cards(boutiqueMatches.alternatives);
    root.innerHTML = `<section class="results"><h2>Eligible listings</h2>${eligible ? `<div class="product-grid">${eligible}</div>` : '<p class="empty">No listing meets every confirmed requirement.</p>'}
      ${alternatives ? `<h2>Alternatives</h2><div class="product-grid">${alternatives}</div>` : ""}</section>`;
    bindProducts(root, "boutique");
  }

  function showPortfolio(l) {
    const past = Store.published().filter((item) => item.weaverId === l.weaverId && item.id !== l.id);
    const reviews = Store.state.messages.filter((r) => r.weaverId === l.weaverId && r.status === "completed" && r.review && Array.isArray(r.thread));
    open(`<p class="eyebrow">${esc(region(l) || "Region unknown")}</p><h2>${esc(l.brand)}</h2>
      <div class="detail-grid">${media(l)}<div class="stack"><h3>${esc(l.title)}</h3>
        <dl class="facts"><div><dt>Unit price</dt><dd>${esc(rupees(l.price))}</dd></div><div><dt>Fabric</dt><dd>${esc(label(l.fabric))}</dd></div>
          <div><dt>Batch capacity</dt><dd>${esc(l.capacity ?? "Unknown")}</dd></div><div><dt>Minimum order</dt><dd>${esc(l.minQty ?? "Unknown")}</dd></div><div><dt>Lead time</dt><dd>${l.leadDays ? esc(l.leadDays) + " days" : "Unknown"}</dd></div></dl>
        ${story(l)}
        <button class="quiet" id="shortlist">${shortlist.has(l.id) ? "Remove from shortlist" : "Shortlist portfolio"}</button>
        <form id="source-request" class="stack"><label>Note for the weaver (optional)<textarea name="note" maxlength="600" rows="2"></textarea></label>
        <div class="actions"><button name="kind" value="sample">Request sample</button><button name="kind" value="wholesale" class="quiet">Request wholesale quote</button></div></form>
      </div></div>
      <h3>Past work</h3>${past.length ? `<div class="product-grid">${past.map((work) => productCard(work, [], "boutique")).join("")}</div>` : '<p class="muted">The portfolio currently contains this listing.</p>'}
      <h3>Completed demo order reviews</h3>${reviews.length ? `<ul>${reviews.map(({ review }) => `<li>${esc(review.rating)} / 5 · ${esc(review.text)}</li>`).join("")}</ul>` : '<p class="muted">No completed demo order reviews yet.</p>'}`);
    $("#shortlist").onclick = () => {
      if (shortlist.has(l.id)) shortlist.delete(l.id); else shortlist.add(l.id);
      try { localStorage.setItem("loombloom.shortlist."+(Store.session()?.id || "guest"), JSON.stringify([...shortlist])); }
      catch { notice("Shortlist is available until this page closes."); }
      $("#shortlist").textContent = shortlist.has(l.id) ? "Remove from shortlist" : "Shortlist portfolio";
    };
    $("#source-request").onsubmit = async (event) => {
      event.preventDefault();
      const input = formValues(event.currentTarget);
      const request = await Store.recordRequest(Store.listing(l.id), "boutique", event.submitter?.value, {
        note: input.note, requirements: { ...boutiqueFilters }
      });
      if (request) openRequest(request.id, "boutique"); else notice("Could not send the request.");
    };
    bindProducts(body, "boutique");
  }

  function relevant(role) {
    return Store.state.messages.filter((r) => Array.isArray(r.thread) && (role === "weaver" || r.buyerId === role));
  }

  function renderRequests(role) {
    const requests = relevant(role);
    main.insertAdjacentHTML("beforeend", `<section id="request-list" class="results"><h2>${role === "weaver" ? "Weaver inbox" : "Requests and orders"}</h2>
      ${requests.length ? `<div class="request-list">${requests.map((r) => `<article class="panel request-row">
        <div><p class="eyebrow">${esc(types[r.type])}</p><h3>${esc(Store.listing(r.listingId)?.title || "Listing")}</h3>${r.type === "standard" ? `<p>${r.requirements?.quantity || 1} ${units(Store.listing(r.listingId),r.requirements?.quantity || 1)} · ${rupees(r.quote.amount)}</p>` : ""}</div>
        <span class="tag">${esc(statuses[r.status])}</span><button class="quiet" data-request="${esc(r.id)}">Open request</button>
      </article>`).join("")}</div>` : '<p class="empty">No requests yet. New requests appear here after they are sent.</p>'}</section>`);
    for (const button of main.querySelectorAll("[data-request]")) button.onclick = () => openRequest(button.dataset.request, role);
  }

  function openRequest(id, role) {
    const r = relevant(role).find((item) => item.id === id);
    if (!r) return notice("This request is unavailable.");
    const l = Store.listing(r.listingId);
    const pending = ["requested", "clarifying", "quoted"].includes(r.status);
    const summary = Object.entries(r.requirements || {}).filter(([, value]) => value);
    const count = r.requirements?.quantity || 1;
    const orderLine = r.type === "standard" ? count+" "+units(l,count)+" × "+rupees(r.quote.amount/count) : "";
    const buyer = role !== "weaver";
    const sampleSeller = Store.weaver(r.weaverId)?.seeded;
    const action = (id, text) => `<button class="quiet" data-update="${id}">${text}</button>`;
    open(`<p class="eyebrow">${esc(types[r.type])}</p><h2>${esc(l?.title || "Request")}</h2>
      <p><span class="tag">${esc(statuses[r.status])}</span> <span class="muted">${esc(l?.brand)} · ${esc(r.buyerName)}</span></p>
      <section class="panel stack" role="status"><strong>${["paid","dispatched","completed"].includes(r.status) ? "Order confirmed" : r.status==="accepted" ? "Review your order" : "Request recorded"} · LB-${esc(r.id.slice(4,14).toUpperCase())}</strong>
      <p>${esc(new Date(r.at).toLocaleString("en-IN"))} · ${sampleSeller ? "Sample seller" : "Independent weaver"}</p>
      <p>Walkthrough only. No money is collected and no parcel will be sent.</p></section>
      ${orderLine ? `<p>${esc(orderLine)}</p>` : ""}
      ${r.paymentMethod ? `<p class="quote-line">Simulated payment successful · ${esc(r.paymentMethod)} · ${esc(rupees(r.quote.amount))}</p>` : ""}
      ${r.note ? `<p>${esc(r.note)}</p>` : ""}
      ${r.spec ? `<div class="detail-grid small-preview">${garment(r.spec.zones, 0, l?.garment)}
        <div><h3>Customization specification v${esc(r.spec.version)}</h3><p class="muted">Illustrative garment · ${esc(r.spec.preview)}</p>
        <dl class="facts">${Object.entries(r.spec.zones).map(([key, value]) => `<div><dt>${esc(label(key))}</dt><dd>${esc(value)}</dd></div>`).join("")}</dl></div></div>` : ""}
      ${l && r.spec?.pins?.length ? `<section class="request-annotation"><h3>Annotated product photo</h3>${markedPhoto(l, r.spec.pins)}
        <ol>${r.spec.pins.map((pin) => `<li>${esc(pin.note)}</li>`).join("")}</ol></section>` : ""}
      ${summary.length && !orderLine ? `<dl class="facts">${summary.map(([key, value]) => `<div><dt>${esc(fields[key] || key)}</dt><dd>${esc(key === "garment" ? label(value) : value)}</dd></div>`).join("")}</dl>` : ""}
      ${r.quote ? `<p class="quote-line"><strong>${esc(rupees(r.quote.amount))}</strong> · ${r.quote.days ? esc(r.quote.days) + " days" : "ETA unknown"} · Quote v${esc(r.quote.version)}</p>` : ""}
      ${!buyer && pending ? `<form class="stack" id="quote-form"><h3>Reply with a quote</h3><div class="form-grid">
        <label>Total (₹)<input type="number" name="amount" required min="1" max="10000000"></label>
        <label>ETA (days)<input type="number" name="days" required min="1" max="365"></label></div>
        <div class="actions"><button>Send quote</button>${action("reject", "Decline")}</div></form>` : ""}
      <div class="actions">
        ${buyer && sampleSeller && r.status==="requested" ? action("sampleQuote","Simulate seller quote") : ""}
        ${buyer && sampleSeller && r.status==="paid" ? action("sampleDispatch","Simulate seller dispatch") : ""}
        ${buyer && r.status === "quoted" ? action("accept", "Accept quote") : ""}
        ${buyer && r.status === "accepted" ? action("pay", "Continue to payment") : ""}
        ${!buyer && r.status === "paid" ? action("dispatch", "Mark demo dispatch") : ""}
        ${buyer && r.status === "dispatched" ? action("receive", "Confirm receipt") : ""}
      </div>
      ${buyer && r.status === "completed" && !r.review ? `<form id="review-form" class="stack"><h3>Review your completed order</h3>
        <label>Stars<input type="number" name="rating" min="1" max="5" required></label><label>Review<textarea name="text" maxlength="600" rows="2"></textarea></label><button>Save review</button></form>` : ""}
      <section class="thread"><h3>Request conversation</h3><p class="muted">Private order conversation. Keep contact details out of messages.</p>
        ${r.thread.length ? `<ul>${r.thread.map(({ role, text }) => `<li><strong>${esc(label(role))}</strong> ${esc(text)}</li>`).join("")}</ul>` : "<p>No messages yet.</p>"}
        <form id="chat-form" class="stack"><label>Message<textarea name="text" required maxlength="600" rows="2"></textarea></label>
          <div class="actions"><button type="submit" name="mode" value="message">Send message</button>
          ${!buyer && pending ? '<button type="submit" name="mode" value="clarify" class="quiet">Ask for clarification</button>' : ""}
          <button type="button" id="rehearse" class="quiet">Internet call rehearsal</button></div></form>
        <div id="call-status" role="status"></div>
      </section>`);
    const update = async (kind, input = {}) => {
      const marker = body.querySelector("h2");
      if (marker.dataset.saving) return;
      marker.dataset.saving = "true";
      notice("Saving…");
      const saved = await Store.updateRequest(id, role, kind, input);
      if (!marker.isConnected || !Jury.modal.open) {
        if (saved) window.dispatchEvent(new Event("loombloom:updated"));
        return;
      }
      delete marker.dataset.saving;
      if (!saved) return notice("The request changed or could not be saved. Reopen it and try again.");
      const currentList = $("#request-list");
      if (currentList) {
        currentList.remove();
        renderRequests(role);
      }
      openRequest(id, role);
    };
    for (const button of body.querySelectorAll("[data-update]")) button.onclick = (event) => {
      event.preventDefault();
      if (button.dataset.update !== "pay") return update(button.dataset.update, { version: r.quote?.version });
      const popup = document.createElement("dialog");
      popup.className = "payment-sheet";
      popup.setAttribute("aria-labelledby","payment-title");
      popup.innerHTML = `<form class="stack">
        <p class="eyebrow">LoomBloom · Demo checkout</p>
        <h2 id="payment-title">Pay ${esc(rupees(r.quote.amount))}</h2>
        <div><strong>${esc(l.title)}</strong><p>${esc(l.brand)} · LB-${esc(id.slice(4,14).toUpperCase())}</p></div>
        <strong>${esc(orderLine)}</strong>
        <label>Payment method<select name="method"><option>Demo UPI</option><option>Demo card · 4242</option></select></label>
        <p class="media-note">Simulation only. No money will leave your account.</p>
        <button type="submit">Simulate payment · ${esc(rupees(r.quote.amount))}</button>
        <button type="button" class="quiet">Cancel</button>
      </form>`;
      body.append(popup);
      popup.onclose = () => popup.remove();
      popup.querySelector('[type="button"]').onclick = () => popup.close();
      popup.querySelector("form").onsubmit = e => {
        e.preventDefault();
        const method = e.currentTarget.elements.method.value;
        popup.close();
        update("pay",{version:r.quote.version,amount:r.quote.amount,method});
      };
      popup.showModal();
    };
    if ($("#quote-form")) $("#quote-form").onsubmit = (event) => {
      event.preventDefault();
      const values = formValues(event.currentTarget);
      update("quote", { amount: number(values.amount), days: number(values.days) });
    };
    if ($("#review-form")) $("#review-form").onsubmit = (event) => {
      event.preventDefault();
      const values = formValues(event.currentTarget);
      update("review", { rating: number(values.rating), text: values.text });
    };
    $("#chat-form").onsubmit = (event) => {
      event.preventDefault();
      update(event.submitter?.value || "message", formValues(event.currentTarget));
    };
    $("#rehearse").onclick = () => {
      $("#call-status").innerHTML = '<div class="panel rehearsal"><strong>Call rehearsal · no participant connected</strong><p>A live call would use your internet connection within this request.</p><button class="quiet" id="end-rehearsal">End rehearsal</button></div>';
      $("#end-rehearsal").onclick = () => { $("#call-status").textContent = "Rehearsal ended."; };
    };
  }

  window.addEventListener("loombloom:refresh-shop", () => {
    const form = $("#shop-filters");
    if (!form) return;
    form.querySelector(".filters").innerHTML = shopControls(formValues(form));
    customerResults();
  });
  Jury.renderers.customer = customer;
  Jury.renderers.boutique = boutique;
  Jury.renderRequests = renderRequests;
})();
