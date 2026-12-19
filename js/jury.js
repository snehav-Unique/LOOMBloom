const Jury = (() => {
  const $ = (selector, root = document) => root.querySelector(selector);
  const main = $("#content");
  const modal = $("#detail");
  const body = $("#detail-body");
  const esc = (value) => String(value ?? "").replace(/[&<>"']/g, (char) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[char]);
  const label = (value) => ({ saree: "Saree", fabric: "Dress material", cotton: "Cotton", silk: "Silk" })[value] ||
    (value ? String(value)[0].toUpperCase() + String(value).slice(1) : "Unknown");
  const rupees = (value) => value == null ? "Price unknown" : "₹" + new Intl.NumberFormat("en-IN").format(value);
  const region = (listing) => listing.region ?? Store.weaver(listing.weaverId)?.place ?? "";
  const number = (value) => value === "" || value == null ? null : Number(value);
  const formValues = (form) => Object.fromEntries(new FormData(form));
  const title = (type, heading, description) => `<header class="page-title"><p class="eyebrow">${esc(type)}</p><h1>${esc(heading)}</h1><p>${esc(description)}</p></header>`;
  let noticeTimer;
  let closeMedia = () => {};
  let leavePage = () => {};
  const renderers = {};
  const sampleVideo = "sample-product.webm";

  function notice(text) {
    const target = modal.open ? $("#dialog-notice") : $("#notice");
    target.textContent = text;
    clearTimeout(noticeTimer);
    noticeTimer = setTimeout(() => { target.textContent = ""; }, 7000);
  }

  function swatchColour(value) {
    const token = Art.hex(String(value || "").trim().toLowerCase());
    if (/^#[0-9a-f]{3,8}$/i.test(token)) return token;
    if (/^[a-z]+$/.test(token) && !["currentcolor", "inherit", "initial", "revert", "transparent", "unset"].includes(token) &&
        CSS.supports("color", token)) return token;
    return null;
  }

  function image(listing) {
    const node = Art.imageEl(listing);
    if (node.tagName === "IMG") {
      node.loading = "lazy";
      if (listing.image?.kind === "upload" && !/^data:image\/(?:jpeg|png|webp);base64,/.test(node.src)) node.removeAttribute("src");
    }
    return node.outerHTML;
  }

  function texture(listing) {
    const fabrics = { cotton:"Cotton · matte, twisted yarn", silk:"Silk · smooth, reflective weave",
      silkcotton:"Silk-cotton · fine ribbed weave", tussar:"Tussar · irregular slub yarn" };
    if (!Object.hasOwn(fabrics, listing.fabric)) return "";
    const src = "texture-" + listing.fabric + ".jpg";
    return `<details class="weave-study"><summary>View HD texture · ${fabrics[listing.fabric]}</summary>
      <p class="media-note">Illustrative fabric sample, not the exact colour or motif. Open for full detail.</p>
      <a href="${src}" target="_blank" rel="noopener"><img loading="lazy" src="${src}" alt="${fabrics[listing.fabric]} — open full resolution"></a></details>`;
  }

  function media(listing) {
    const source = listing.video || (listing.id === "l_ilkal" ? sampleVideo : "");
    const video = source === sampleVideo || /^data:video\/(?:webm|mp4|quicktime|ogg);base64,/.test(source) ? source : null;
    return `<div class="media-stack">
      ${image(listing)}
      ${texture(listing)}
      <p class="media-note">${Art.collectionPreview(listing) ? "Generated textile preview · not a product photo" : listing.image?.kind === "svg" || !listing.image ? "Illustrated demo sample" : listing.image.kind === "photo" ? "Demo reference image" : "Product photo"}</p>
      ${video ? `<video controls playsinline preload="metadata" src="${esc(video)}" aria-label="Product video"></video><p class="media-note">${video === sampleVideo ? "Demo clip made from a reference photo" : "Weaver-supplied product video"}</p>` : ""}
    </div>`;
  }

  async function post(url, input) {
    const response = await fetch(url, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input), signal: AbortSignal.timeout(9000)
    });
    if (!response.ok) throw new Error("Service unavailable");
    return response.json();
  }

  async function draftAgent(task, text, language = "en") {
    try { return await post("/api/agent", { task, text, language }); }
    catch { return { mode: "demo", reason: "Agent service unreachable" }; }
  }

  function open(html, onClose = () => {}) {
    closeMedia();
    closeMedia = onClose;
    $("#dialog-notice").textContent = "";
    body.innerHTML = html;
    if (!modal.open) modal.showModal();
    modal.scrollTop = 0;
    const heading = $("h2", body);
    if (heading) {
      heading.tabIndex = -1;
      heading.focus({ preventScroll: true });
    }
  }

  function landing() {
    main.innerHTML = `<section class="home-hero">
      <div class="home-copy"><p class="eyebrow">Direct from the loom</p>
        <h1><span>Handwoven.</span><br><em>Closer to you.</em></h1>
        <p>Discover sarees and dress materials, meet the people who weave them, and order directly.</p>
        <a class="button" href="#customer">Explore the collection <span aria-hidden="true">↗</span></a>
      </div>
      <figure class="home-photo"><img src="atelier.jpg" alt="Textiles in the LoomBloom demo atelier"><figcaption>From the LoomBloom demo collection</figcaption></figure>
    </section>
    <section class="home-roles"><h2>Find your way in</h2><div class="role-grid">
      <a href="#weaver"><span class="role-icon" aria-hidden="true">◈</span><h3>Weaver Studio</h3><p>Describe your weave, review a listing, and reply to requests.</p><span class="arrow" aria-hidden="true">↗</span></a>
      <a href="#customer"><span class="role-icon" aria-hidden="true">◐</span><h3>Customer Shop</h3><p>Explore by region and ask for a change where the weaver offers one.</p><span class="arrow" aria-hidden="true">↗</span></a>
      <a href="#boutique"><span class="role-icon" aria-hidden="true">▦</span><h3>Boutique Desk</h3><p>Match a brief, review past work, and request a sample or quote.</p><span class="arrow" aria-hidden="true">↗</span></a>
    </div></section>`;
  }

  function accountPanel(role, register = false, returnTo = "") {
    const types = {customer:"Customer",weaver:"Weaver",boutique:"Boutique"};
    if (!Object.hasOwn(types,role)) role="customer";
    main.innerHTML = `<section class="account-panel panel stack">
      <p class="eyebrow">LoomBloom · Private account</p>
      <h1>${register ? "Create your account" : "Welcome back"}</h1>
      <form class="stack" id="account-form">
      ${register ? `<label>Account type<select name="role">${Object.entries(types).map(([key,text])=>`<option value="${key}" ${key===role?"selected":""}>${text}</option>`).join("")}</select></label>
      <label><span id="account-name-label">Display name</span><input name="name" required maxlength="70" autocomplete="nickname"></label>
      <small id="account-name-help"></small>` : ""}
      <label>Username<input name="username" required minlength="3" maxlength="40" autocomplete="username" autocapitalize="none" pattern="[a-zA-Z0-9][a-zA-Z0-9_.\\-]{2,39}"></label>
      <label>Password<input name="password" type="password" required minlength="4" autocomplete="${register?"new":"current"}-password"></label>
      <small>${register ? "Use at least 4 characters. Keep your login safe; there is no password reset yet." : "Use the username and password you registered with."}</small>
      <p id="auth-status" role="alert"></p>
      <button>${register?"Create account":"Sign in"}</button></form>
      <button id="toggle-auth" class="text-button">${register?"Already registered? Sign in":"New here? Create account"}</button>
      <a href="#customer">Browse without signing in</a></section>`;
    if (register) {
      const {role: type, name: display} = $("#account-form").elements;
      const updateName = () => {
        role = type.value;
        const customer = role === "customer";
        $("#account-name-label").textContent = customer ? "Display name" : role === "weaver" ? "Brand name" : "Boutique name";
        $("#account-name-help").textContent = customer ? "Your display name is shared with your order partner." :
          role === "weaver" ? "Your brand name is public." : "Your boutique name is shared with your order partner.";
        display.autocomplete = customer ? "nickname" : "organization";
      };
      type.onchange = updateName;
      updateName();
    }
    $("#toggle-auth").onclick=()=>accountPanel(role,!register,returnTo);
    $("#account-form").onsubmit=async event=>{
      event.preventDefault();
      const form=event.currentTarget;
      const button=$("button",form);
      button.disabled=true;
      try {
        const response=await fetch("/api/auth/"+(register?"register":"login"),{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(formValues(form))});
        const result=await response.json();
        if(!response.ok) throw Error(result.error || "Please try again.");
        const target=result.user.role==="customer" && returnTo ? "c/"+encodeURIComponent(returnTo) : result.user.role;
        location.replace(location.pathname+"#"+target);
        location.reload();
      } catch(error) { $("#auth-status").textContent=error.message; button.disabled=false; }
    };
  }

  function accountNav(user) {
    const nav=$(".top nav");
    nav.innerHTML=user ? `<a href="#${user.role}">${esc(user.name)} · ${label(user.role)}</a>
      <a href="#${user.role}/${user.role==="customer"?"orders":user.role==="weaver"?"inbox":"requests"}">${user.role==="customer"?"My orders":"Requests"}</a>
      <button class="quiet" id="logout">Sign out</button>` :
      '<a href="#customer">Collection</a><a href="#login">Sign in</a><a href="#register">Create account</a>';
    if(user) $("#logout").onclick=async()=>{
      try {
        await post("/api/auth/logout",{});
        localStorage.removeItem("loombloom.jury.browser.v1");
        location.replace(location.pathname);
        location.reload();
      } catch { notice("Could not sign out. Please try again."); }
    };
  }

  function route() {
    if (location.hash === "#content") return;
    leavePage();
    leavePage = () => {};
    if (modal.open) {
      closeMedia();
      closeMedia = () => {};
      modal.close();
    }
    Store.refresh();
    const [area, page] = location.hash.replace(/^#\/?/, "").split("/");
    const role = area === "buyer" || area === "c" ? "customer" : area;
    const user=Store.session();
    accountNav(user);
    if (!user && ["login","register"].includes(area)) return accountPanel(page,area==="register");
    if (!user && (["weaver","boutique"].includes(role) || (role==="customer" && ["orders","foryou"].includes(page))))
      return accountPanel(role,true);
    if (user && role!==user.role && role!=="customer" && role!=="") {
      location.replace("#"+user.role);
      return;
    }
    if (user && role==="customer" && user.role!=="customer" && page==="orders") {
      location.replace("#"+user.role);
      return;
    }
    for (const link of document.querySelectorAll(".top nav a")) {
      if (link.hash === "#" + role) link.setAttribute("aria-current", "page");
      else link.removeAttribute("aria-current");
    }
    (renderers[role] || landing)(area === "c" ? "shared" : page, area === "c" ? page?.split("?")[0] : undefined);
    main.focus({ preventScroll: true });
    scrollTo(0, 0);
  }

  function connection() {
    const status = $("#connection");
    status.hidden = navigator.onLine && Store.databaseMode;
    status.textContent = navigator.onLine
      ? "Shared database unavailable. Changes cannot be saved. Reload to reconnect."
      : "Offline. Server matching and assisted drafting may be unavailable.";
  }

  modal.addEventListener("close", () => {
    if (modal.open) return;
    closeMedia();
    closeMedia = () => {};
    body.replaceChildren();
  });
  window.addEventListener("loombloom:updated", () => {
    connection();
    if (!modal.open && location.hash.replace("#/","#") === "#weaver/results" && Store.session()?.role==="weaver") {
      renderers.weaver("results");
      return;
    }
    if (!modal.open && $("#request-list")) {
      $("#request-list").remove();
      Jury.renderRequests(Store.session().role);
      return;
    }
    if (modal.open || document.activeElement.matches("input, textarea, select") || !$("#shop-results")) {
      notice("Marketplace updated. Reopen this view for the latest details.");
    } else {
      window.dispatchEvent(new Event("loombloom:refresh-shop"));
    }
  });
  window.addEventListener("loombloom:disconnected", () => notice("Cannot reach shared storage. Check your connection."));
  window.addEventListener("pageshow", event => { if (event.persisted) location.reload(); });
  window.addEventListener("hashchange", route);
  window.addEventListener("online", connection);
  window.addEventListener("offline", connection);
  window.addEventListener("loombloom:save-error", () => notice("Could not save. Reopen this page to load the latest state."));
  $(".skip").onclick = (event) => { event.preventDefault(); main.focus(); };
  document.addEventListener("DOMContentLoaded", () => { connection(); route(); });

  return {
    $, main, body, modal, esc, label, rupees, region, number, formValues, title,
    notice, image, media, texture, accountPanel, post, draftAgent, open, renderers, sampleVideo, swatchColour,
    onLeave(handler) { leavePage = handler; }
  };
})();
