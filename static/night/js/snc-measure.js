/* Exercise Prescription funnel events (EN + ES). First-party and OFF by default.
   Without <meta name="snc-measure-endpoint" content="/path"> nothing leaves the browser: events are only kept in memory
   (window.sncEvents) and announced as a "snc:event" DOM event. No cookies, storage, identifiers or third parties.
   Never includes questionnaire answers, the routing outcome, message text or anything the visitor typed.
   A browser event is not a business outcome: a WhatsApp click does not show that a message was sent. */
(() => {
  try {
    const events = (window.sncEvents = window.sncEvents || []);
    const meta = document.querySelector('meta[name="snc-measure-endpoint"]');
    const raw = meta ? meta.getAttribute("content") || "" : "";
    // Same-origin paths only.
    const endpoint = /^\/(?!\/)[A-Za-z0-9/_-]*$/.test(raw) ? raw : "";
    const optedOut = navigator.globalPrivacyControl === true || navigator.doNotTrack === "1";
    const attribution = window.sncAttribution;
    const utm = attribution ? attribution.fromSearch(window.location.search) : {};
    const form = document.querySelector("[data-snc-funnel]");
    const body = document.body.classList;
    const page = form ? "questionnaire" : body.contains("fn--landing") ? "landing" : "destination";
    const lang = (document.documentElement.lang || "").slice(0, 2);
    const sent = new Set();
    const track = (name, extra, once) => {
      if (once) { if (sent.has(name)) return; sent.add(name); }
      const record = Object.assign({ event: name, page, lang }, utm, extra || {});
      events.push(record);
      document.dispatchEvent(new CustomEvent("snc:event", { detail: record }));
      if (endpoint && !optedOut && navigator.sendBeacon) {
        navigator.sendBeacon(endpoint, new Blob([JSON.stringify(record)], { type: "application/json" }));
      }
    };

    track("ep_page_view", null, true);

    // Engaged visit: 10 seconds with the page visible (counted once per page load), or any funnel action.
    let visibleMs = 0;
    let since = document.visibilityState === "visible" ? Date.now() : null;
    let timer = null;
    const engaged = () => { clearTimeout(timer); track("ep_engaged", null, true); };
    const arm = () => { clearTimeout(timer); if (since !== null && !sent.has("ep_engaged")) timer = setTimeout(engaged, Math.max(0, 10000 - visibleMs)); };
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "visible") { since = Date.now(); arm(); }
      else if (since !== null) { visibleMs += Date.now() - since; since = null; clearTimeout(timer); }
    });
    arm();

    // Capture phase, so the event is recorded before any navigation starts.
    document.addEventListener("click", (event) => {
      const link = event.target && event.target.closest ? event.target.closest("a[href]") : null;
      if (!link) return;
      const href = link.getAttribute("href") || "";
      const cta = link.getAttribute("data-cta") || (link.closest("[data-sticky-cta]") ? "sticky" : "inline");
      if (href.indexOf("https://wa.me/") === 0) { engaged(); track("ep_wa_click", { cta }); }
      else if (href.indexOf("tel:") === 0) { engaged(); track("ep_phone_click", { cta }); }
      else if (link.getAttribute("data-cta") === "questionnaire") { engaged(); track("ep_q_link_click", { cta }); }
    }, true);

    if (form) {
      form.addEventListener("change", () => { engaged(); track("ep_q_start", null, true); });
      const finish = form.querySelector("[data-snc-continue]");
      if (finish) finish.addEventListener("click", () => {
        const all = [...form.querySelectorAll("fieldset")].every((f) => f.querySelector("input:checked"));
        if (all) track("ep_q_complete", null, true);
      }, true);
    }
  } catch (e) { /* measurement must never break the page */ }
})();
