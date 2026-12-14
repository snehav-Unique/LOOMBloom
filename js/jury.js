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

  function media(listing) {
    const source = listing.video || (listing.id === "l_ilkal" ? sampleVideo : "");
    const video = source === sampleVideo || /^data:video\/(?:webm|mp4|quicktime|ogg);base64,/.test(source) ? source : null;
    return `<div class="media-stack">
      ${image(listing)}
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
      ? "Browser-local demo. Boutique server matching requires the local Node server."
      : "Offline. Server matching and assisted drafting may be unavailable.";
  }

  modal.addEventListener("close", () => {
    if (modal.open) return;
    closeMedia();
    closeMedia = () => {};
    body.replaceChildren();
  });
  window.addEventListener("hashchange", route);
  window.addEventListener("online", connection);
  window.addEventListener("offline", connection);
  window.addEventListener("loombloom:save-error", () => notice("Could not save. Reopen this page to load the latest state."));
  $(".skip").onclick = (event) => { event.preventDefault(); main.focus(); };
  document.addEventListener("DOMContentLoaded", () => { connection(); route(); });

  return {
    $, main, body, modal, esc, label, rupees, region, number, formValues, title,
    notice, image, media, post, draftAgent, open, renderers, sampleVideo, swatchColour,
    onLeave(handler) { leavePage = handler; }
  };
})();
