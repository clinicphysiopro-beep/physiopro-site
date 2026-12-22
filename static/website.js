// ─── Attribution config ──────────────────────────────────────────────────────
// Meta Pixel and Microsoft Clarity are intentionally NOT loaded here.
// aviso-cookies.html §3 ("What We Do Not Use") states in writing that this
// site does not use Facebook Pixel or session-recording/heatmap tools
// (Clarity). Do not reintroduce either without first (a) a Leonardo/counsel
// decision on the pending cookie-consent/CMP question and (b) updating
// aviso-cookies.html to accurately disclose it. See
// vault/PHYSIOPRO_VAULT/WEBSITE/LIVE_WEBSITE_GROWTH_IMPLEMENTATION_PLAN.md
// Batch 2 ("Tracking cleanup gate") and FULL_LIVE_WEBSITE_AUDIT_2026-08-26.md.
//
// GA4 event names fired anywhere in this file follow the canonical funnel
// taxonomy documented in FUNNEL_TAXONOMY.md (repo root). Add a new event or
// change an existing one there and here together — that file is the source
// of truth for what each event means and what parameters it may carry.

// Leave empty to use same-origin Pages Functions at /api/*.
const PHYSIOPRO_API_URL = "";
// ─────────────────────────────────────────────────────────────────────────────

// ─── i18n: dynamic form/status strings (shared by /en and /es pages) ────────
// This file is loaded by both English and Spanish pages. LANG is derived
// from the page's own <html lang="..">, so English pages keep rendering
// English by default (LANG falls back to "en" for any value other than
// "es"). Only the small set of dynamic runtime strings below need a
// translation — static page copy lives in each page's own HTML.
const I18N = {
    en: {
        turnstileLoadFailed: 'Verification could not load. Please refresh the page or <a href="' + "%WHATSAPP_URL%" + '" target="_blank" rel="noopener noreferrer" style="color:var(--orange);">contact us through WhatsApp</a>.',
        turnstileNotConfigured: "Verification is not configured yet for this environment.",
        leadSuccess: "Done. We’re sending you to WhatsApp to coordinate your first session.",
        verifyBeforeSubmit: "Please complete the verification before submitting.",
        preparingWhatsapp: "Preparing WhatsApp...",
        leadGenericError: "We couldn't validate the form. Please try again.",
        askSuccess: "Thank you. Leonardo will review your question and respond as soon as possible.",
        askGenericError: "We couldn't validate your question. Please try again.",
    },
    es: {
        turnstileLoadFailed: 'La verificación no pudo cargar. Por favor recarga la página o <a href="' + "%WHATSAPP_URL%" + '" target="_blank" rel="noopener noreferrer" style="color:var(--orange);">contáctanos por WhatsApp</a>.',
        turnstileNotConfigured: "La verificación aún no está configurada para este entorno.",
        leadSuccess: "Listo. Te estamos enviando a WhatsApp para coordinar tu primera sesión.",
        verifyBeforeSubmit: "Por favor completa la verificación antes de enviar.",
        preparingWhatsapp: "Preparando WhatsApp...",
        leadGenericError: "No pudimos validar el formulario. Por favor intenta de nuevo.",
        askSuccess: "Gracias. Leonardo revisará tu pregunta y responderá lo antes posible.",
        askGenericError: "No pudimos validar tu pregunta. Por favor intenta de nuevo.",
    },
};
const LANG = document.documentElement.lang === "es" ? "es" : "en";
// ─────────────────────────────────────────────────────────────────────────────

const topbar = document.querySelector("[data-topbar]");
const fab = document.querySelector(".sticky-whatsapp");
const navToggle = document.querySelector("[data-nav-toggle]");
const navMenu = document.querySelector(".nav");
const heroEl = document.querySelector(".hero");
const leadForm = document.querySelector("[data-lead-form]");
const leadStatus = document.querySelector("[data-lead-status]");
const leadSubmitButton = document.querySelector("[data-lead-submit]");
const askForm = document.getElementById("ask-form");
const askStatus = document.querySelector("[data-ask-status]");
const askSubmitButton = document.querySelector("[data-ask-submit]");
const heroScrollCue = document.querySelector(".hero-scroll-cue");
const WHATSAPP_NUMBER = "526634875859";
const DEFAULT_WHATSAPP_URL = `https://wa.me/${WHATSAPP_NUMBER}`;

// ─── UTM capture ─────────────────────────────────────────────────────────────
const UTM_KEYS = ["utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term"];
const SESSION_UTM_KEY = "physiopro_utms";
const SESSION_LP_KEY  = "physiopro_landing_page";

const captureAndStoreUtms = () => {
    const params = new URLSearchParams(window.location.search);
    const utms = {};
    UTM_KEYS.forEach(k => { if (params.get(k)) utms[k] = params.get(k); });
    if (Object.keys(utms).length > 0) {
        try {
            sessionStorage.setItem(SESSION_UTM_KEY, JSON.stringify(utms));
            sessionStorage.setItem(SESSION_LP_KEY, window.location.pathname);
        } catch (_) {}
    }
};

const getStoredUtms = () => {
    try {
        const raw = sessionStorage.getItem(SESSION_UTM_KEY);
        const lp  = sessionStorage.getItem(SESSION_LP_KEY);
        return { utms: raw ? JSON.parse(raw) : {}, landing_page: lp || "" };
    } catch (_) {
        return { utms: {}, landing_page: "" };
    }
};

const apiUrl = (path) => `${PHYSIOPRO_API_URL || window.location.origin}${path}`;

const escapeHtml = (value) =>
    String(value)
        .replaceAll("&", "&amp;")
        .replaceAll("<", "&lt;")
        .replaceAll(">", "&gt;")
        .replaceAll('"', "&quot;")
        .replaceAll("'", "&#39;");

let securityConfigPromise;
const getSecurityConfig = async () => {
    if (!securityConfigPromise) {
        securityConfigPromise = fetch(apiUrl("/api/config"), {
            method: "GET",
            headers: { Accept: "application/json" },
        })
            .then(async (response) => {
                if (!response.ok) throw new Error("config_unavailable");
                return response.json();
            })
            .catch(() => ({
                ok: false,
                turnstileSiteKey: "",
                canonicalOrigin: window.location.origin,
                assistantMessageMaxLength: 320,
            }));
    }
    return securityConfigPromise;
};

const postJson = async (path, payload) => {
    const response = await fetch(apiUrl(path), {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            Accept: "application/json",
        },
        body: JSON.stringify(payload),
    });
    const body = await response.json().catch(() => ({}));
    if (!response.ok) {
        const error = new Error(body.message || body.error || "request_failed");
        error.status = response.status;
        error.body = body;
        throw error;
    }
    return body;
};

const turnstileWidgets = new Map();

const waitForTurnstile = () =>
    new Promise((resolve, reject) => {
        let attempts = 0;
        const poll = () => {
            if (window.turnstile && typeof window.turnstile.render === "function") {
                resolve(window.turnstile);
                return;
            }
            attempts += 1;
            if (attempts > 80) {
                reject(new Error("turnstile_unavailable"));
                return;
            }
            window.setTimeout(poll, 150);
        };
        poll();
    });

const reportTurnstileFailure = (name, error) => {
    // Deliberately explicit, not silent: a swallowed Turnstile init failure
    // is exactly what let the homepage lead form go unusable with zero
    // signal (2026-07-23 incident). This must always be visible in the
    // console even though there is no backend log sink for client JS errors.
    console.error("[turnstile_init_failed]", {
        target: name,
        message: error && error.message ? error.message : String(error),
        stack: error && error.stack ? error.stack : null,
        page_path: window.location.pathname,
        timestamp: new Date().toISOString(),
    });

    const container = document.querySelector(`[data-turnstile-container="${name}"]`);
    if (container) {
        container.innerHTML =
            '<p class="lead-capture__privacy" role="alert">' +
            I18N[LANG].turnstileLoadFailed.replace("%WHATSAPP_URL%", DEFAULT_WHATSAPP_URL) +
            "</p>";
    }
};

const registerTurnstile = async (name) => {
    const container = document.querySelector(`[data-turnstile-container="${name}"]`);
    if (!container) return null;

    const config = await getSecurityConfig();
    if (!config.turnstileSiteKey) {
        container.innerHTML = '<p class="lead-capture__privacy">' + I18N[LANG].turnstileNotConfigured + "</p>";
        return null;
    }

    const turnstile = await waitForTurnstile();
    const widgetState = { token: "", widgetId: null };
    widgetState.widgetId = turnstile.render(container, {
        sitekey: config.turnstileSiteKey,
        theme: "dark",
        callback: (token) => {
            widgetState.token = token;
        },
        "expired-callback": () => {
            widgetState.token = "";
        },
        // Cloudflare passes a diagnostic error code here (e.g. "110200",
        // "300030") explaining why the *live challenge* failed after the
        // widget rendered successfully — a distinct failure mode from
        // registration failure (handled by reportTurnstileFailure above).
        // 2026-07-24 investigation found this silently discarded the code
        // and logged nothing, so a widget that rendered fine but never
        // produced a token left zero diagnostic trail.
        "error-callback": (errorCode) => {
            widgetState.token = "";
            console.error("[turnstile_widget_error]", {
                target: name,
                error_code: errorCode !== undefined ? String(errorCode) : "unknown",
                page_path: window.location.pathname,
                timestamp: new Date().toISOString(),
            });
        },
    });

    turnstileWidgets.set(name, widgetState);
    return widgetState;
};

const getTurnstileToken = (name) => {
    const widget = turnstileWidgets.get(name);
    return widget ? widget.token : "";
};

const resetTurnstile = (name) => {
    const widget = turnstileWidgets.get(name);
    if (!widget || widget.widgetId === null || !window.turnstile) return;
    widget.token = "";
    window.turnstile.reset(widget.widgetId);
};
// ─────────────────────────────────────────────────────────────────────────────

const revealEls = Array.from(document.querySelectorAll(".reveal:not(.in)"));
const processTrack = document.getElementById("process-track");
const scrollSpineFill = processTrack ? processTrack.querySelector(".scroll-spine-fill") : null;
const trustStrip = document.querySelector("[data-trust-strip]");
let processTrackDone = false;
let trustStripDone = false;

const updateTopbar = () => {
    if (!topbar) return;
    topbar.classList.toggle("is-scrolled", window.scrollY > 24);
    if (heroEl) heroEl.classList.toggle("has-scrolled", window.scrollY > 42);
};

const updateParallax = () => {
    if (!heroEl || window.scrollY > window.innerHeight * 1.4) return;
    heroEl.style.setProperty("--parallax-y", `${window.scrollY * -0.10}px`);
};

// Scroll-spine (Batch 2): fill percentage for the 6-step process section's
// left-edge thread, scoped to #process-track only. 0 when the track's top
// edge is at the bottom of the viewport, 1 once its bottom edge has scrolled
// past the top of the viewport. Uses transform: scaleY() only (no
// layout-triggering properties) and is hidden on mobile via CSS.
const updateScrollSpine = () => {
    if (!processTrack || !scrollSpineFill) return;
    const rect = processTrack.getBoundingClientRect();
    const vh = window.innerHeight || document.documentElement.clientHeight;
    const total = rect.height + vh;
    const progress = total > 0 ? (vh - rect.top) / total : 0;
    const clamped = Math.min(1, Math.max(0, progress));
    scrollSpineFill.style.transform = `scaleY(${clamped})`;
};

const updateFab = () => {
    if (!fab) return;
    const hero = document.getElementById("hero");
    const lead = document.getElementById("lead-capture");
    const pastHero = window.scrollY > (hero ? hero.offsetHeight * 0.62 : 600);
    const nearLead = lead && lead.getBoundingClientRect().top < window.innerHeight * 0.9;
    fab.classList.toggle("is-visible", pastHero && !nearLead);
};

const setLeadStatus = (message, type) => {
    if (!leadStatus) return;
    leadStatus.hidden = false;
    leadStatus.textContent = message;
    leadStatus.classList.remove("lead-capture__status--success", "lead-capture__status--error");
    if (type) leadStatus.classList.add(`lead-capture__status--${type}`);
};

const setAskStatus = (message, type) => {
    if (!askStatus) return;
    askStatus.hidden = false;
    askStatus.textContent = message;
    askStatus.classList.remove("lead-capture__status--success", "lead-capture__status--error");
    if (type) askStatus.classList.add(`lead-capture__status--${type}`);
};

const setSubmitting = (form, button, label) => {
    if (form) form.classList.add("is-submitting");
    if (button) {
        button.disabled = true;
        if (label) button.dataset.originalLabel = button.textContent;
        if (label) button.textContent = label;
    }
};

const clearSubmitting = (form, button) => {
    if (form) form.classList.remove("is-submitting");
    if (button) {
        button.disabled = false;
        if (button.dataset.originalLabel) {
            button.textContent = button.dataset.originalLabel;
        }
    }
};

const setupLeadCapture = () => {
    if (!leadForm) return;

    leadForm.addEventListener("submit", async (event) => {
        event.preventDefault();
        if (!leadForm.reportValidity()) return;

        const formData = new FormData(leadForm);
        const honeypot = String(formData.get("honeypot") || "").trim();
        if (honeypot) {
            setLeadStatus(I18N[LANG].leadSuccess, "success");
            return;
        }

        const name = String(formData.get("full_name") || "").trim();
        const phone = String(formData.get("phone") || "").trim();
        const goal = String(formData.get("goal") || "").trim();
        const consent = Boolean(formData.get("consent"));
        const turnstileToken = getTurnstileToken("lead");

        if (!name || !phone || !goal || !consent) return;
        if (!turnstileToken) {
            setLeadStatus(I18N[LANG].verifyBeforeSubmit, "error");
            return;
        }

        setSubmitting(leadForm, leadSubmitButton, I18N[LANG].preparingWhatsapp);

        if (typeof gtag === "function") {
            // lead_form_attempt: client-side submit intent, fires before the
            // server confirms. Distinct from lead_submit (the real
            // conversion, fired only on confirmed success below) so a gap
            // between the two counts is a technical-failure signal, not a
            // UX one. No form field values (goal is a user-selected health
            // category) are ever sent to GA4 — see FUNNEL_TAXONOMY.md.
            gtag("event", "lead_form_attempt", { event_category: "lead" });
        }

        const { utms, landing_page } = getStoredUtms();

        try {
            const result = await postJson("/api/lead", {
                full_name: name,
                phone: phone,
                goal: goal,
                consent: consent,
                turnstileToken,
                page_path: window.location.pathname,
                source: utms.utm_source || "website",
                utm_source: utms.utm_source || null,
                utm_medium: utms.utm_medium || null,
                utm_campaign: utms.utm_campaign || null,
                utm_content: utms.utm_content || null,
                utm_term: utms.utm_term || null,
                landing_page: landing_page || null,
            });

            leadForm.classList.add("is-submitted");
            setLeadStatus(result.message || I18N[LANG].leadSuccess, "success");

            if (typeof gtag === "function") {
                // lead_submit: the canonical, real conversion event for this
                // form (confirmed queued to CRM). utm_source/medium/campaign
                // are marketing-attribution fields already visible in the
                // URL that brought the visitor here, not patient data — the
                // "goal" field (a health-category selection) is
                // deliberately excluded, same as lead_form_attempt above.
                gtag("event", "lead_submit", {
                    event_category: "lead",
                    source: utms.utm_source || "website",
                    utm_medium: utms.utm_medium || null,
                    utm_campaign: utms.utm_campaign || null,
                });
            }

            setTimeout(() => {
                window.open(result.whatsappUrl, "_blank", "noopener,noreferrer");
            }, 700);
        } catch (error) {
            setLeadStatus(
                (error.body && error.body.message) || I18N[LANG].leadGenericError,
                "error"
            );
            resetTurnstile("lead");
        } finally {
            clearSubmitting(leadForm, leadSubmitButton);
        }
    });
};

const setupAskForm = () => {
    if (!askForm) return;

    askForm.addEventListener("submit", async (event) => {
        event.preventDefault();
        if (!askForm.reportValidity()) return;

        const formData = new FormData(askForm);
        const honeypot = String(formData.get("honeypot") || "").trim();
        if (honeypot) {
            setAskStatus(I18N[LANG].askSuccess, "success");
            return;
        }

        const name = String(formData.get("full_name") || "").trim();
        const email = String(formData.get("email") || "").trim();
        const phone = String(formData.get("phone") || "").trim();
        const question = String(formData.get("question") || "").trim();
        const consent = Boolean(formData.get("consent"));
        const turnstileToken = getTurnstileToken("ask");

        if (!name || !email || !phone || !question || !consent) return;
        if (!turnstileToken) {
            setAskStatus(I18N[LANG].verifyBeforeSubmit, "error");
            return;
        }

        setSubmitting(askForm, askSubmitButton, I18N[LANG].preparingWhatsapp);

        if (typeof gtag === "function") {
            // ask_leonardo_attempt: client-side submit intent (mirrors
            // lead_form_attempt). The visitor's typed question is never
            // sent to GA4.
            gtag("event", "ask_leonardo_attempt", { event_category: "lead" });
        }

        const { utms, landing_page } = getStoredUtms();

        try {
            const result = await postJson("/api/ask", {
                full_name: name,
                email,
                phone,
                question,
                consent: consent,
                turnstileToken,
                page_path: window.location.pathname,
                source: utms.utm_source || "website",
                utm_source: utms.utm_source || null,
                utm_medium: utms.utm_medium || null,
                utm_campaign: utms.utm_campaign || null,
                utm_content: utms.utm_content || null,
                utm_term: utms.utm_term || null,
                landing_page: landing_page || null,
            });

            setAskStatus(result.message || I18N[LANG].askSuccess, "success");
            askForm.querySelectorAll(".lead-capture__field, .lead-capture__honeypot, .turnstile-wrap, [type=submit], .lead-capture__consent, .ask-response-note").forEach((el) => {
                el.style.display = "none";
            });
            const privacy = askForm.querySelector(".lead-capture__privacy");
            if (privacy) privacy.style.display = "none";
            askForm.classList.add("is-submitted", "is-success");

            if (typeof gtag === "function") {
                // ask_leonardo_submit: the canonical, real conversion event
                // for this form (confirmed queued to CRM) — named to match
                // the site-wide funnel taxonomy in FUNNEL_TAXONOMY.md.
                gtag("event", "ask_leonardo_submit", {
                    event_category: "lead",
                    source: utms.utm_source || "website",
                    utm_medium: utms.utm_medium || null,
                    utm_campaign: utms.utm_campaign || null,
                });
            }

            setTimeout(() => {
                window.open(result.whatsappUrl, "_blank", "noopener,noreferrer");
            }, 800);
        } catch (error) {
            setAskStatus(
                (error.body && error.body.message) || I18N[LANG].askGenericError,
                "error"
            );
            resetTurnstile("ask");
        } finally {
            clearSubmitting(askForm, askSubmitButton);
        }
    });
};

const lightProcess = () => {
    if (!processTrack || processTrackDone) return;
    processTrackDone = true;
    processTrack.classList.add("is-lit");
    processTrack.style.setProperty("--progress", window.innerWidth <= 980 ? "100%" : "100%");
    Array.from(processTrack.querySelectorAll(".pstep")).forEach((step, index) => {
        setTimeout(() => {
            step.classList.add("lit");
        }, 180 + index * 220);
    });
};

const animateCount = (el) => {
    if (!el || el.dataset.counted === "true") return;
    const target = Number(el.dataset.countTo);
    if (!Number.isFinite(target)) return;

    const suffix = el.dataset.countSuffix || "";
    el.dataset.counted = "true";

    // Respect reduced-motion the same way every other homepage animation
    // does (setupFounderVideo, the .reveal/scroll-spine CSS blocks) — jump
    // straight to the final value instead of running the tick loop.
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
        el.textContent = `${target}${suffix}`;
        return;
    }

    const duration = 1200;
    const start = performance.now();

    const tick = (now) => {
        const progress = Math.min((now - start) / duration, 1);
        const eased = 1 - Math.pow(1 - progress, 3);
        el.textContent = `${Math.round(target * eased)}${suffix}`;
        if (progress < 1) {
            requestAnimationFrame(tick);
        } else {
            el.textContent = `${target}${suffix}`;
        }
    };

    requestAnimationFrame(tick);
};

const lightTrustStrip = () => {
    if (!trustStrip || trustStripDone) return;
    const rect = trustStrip.getBoundingClientRect();
    const vh = window.innerHeight || document.documentElement.clientHeight;
    if (rect.top >= vh * 0.94 || rect.bottom <= 0) return;

    trustStripDone = true;
    trustStrip.classList.add("is-visible");
    Array.from(trustStrip.querySelectorAll(".trust-chip")).forEach((chip, index) => {
        setTimeout(() => chip.classList.add("is-live"), index * 110);
    });
    trustStrip.querySelectorAll("[data-count-to]").forEach((el, index) => {
        setTimeout(() => animateCount(el), index * 120);
    });
};

const checkReveals = () => {
    const vh = window.innerHeight || document.documentElement.clientHeight;

    for (let i = revealEls.length - 1; i >= 0; i -= 1) {
        const rect = revealEls[i].getBoundingClientRect();
        if (rect.top < vh * 0.92) {
            revealEls[i].classList.add("in", "is-visible");
            revealEls.splice(i, 1);
        }
    }

    if (processTrack && !processTrackDone) {
        const rect = processTrack.getBoundingClientRect();
        if (rect.top < vh * 0.85 && rect.bottom > 0) {
            lightProcess();
        }
    }

    lightTrustStrip();
};

const setupWantList = () => {
    const wantList = document.getElementById("want-list");
    if (!wantList || !window.matchMedia("(hover: none)").matches) return;

    Array.from(wantList.querySelectorAll("li")).forEach((li) => {
        li.addEventListener(
            "touchstart",
            () => {
                Array.from(wantList.children).forEach((child) => child.classList.remove("on"));
                li.classList.add("on");
            },
            { passive: true }
        );
    });
};

// ─── CTA attribution (WhatsApp + phone) ──────────────────────────────────────
// Centralized, page-agnostic click attribution for the two CTA types that
// leave no other analytics trace: static wa.me links and tel: links. This
// is deliberately a single shared listener rather than per-page/per-link
// markup — adding a new WhatsApp or phone link anywhere on the site (any
// page, any language) is automatically attributed with no HTML changes.
//
// Attribution is GA4-click-level only (see FUNNEL_TAXONOMY.md, tier A).
// It does NOT and cannot follow the visitor into the WhatsApp conversation
// or the CRM — the visible WhatsApp message text is never touched by this
// code, and no message content, form-field values, or free/categorical
// user input is ever placed into a GA4 event param. Only structural,
// non-personal signals are sent: which page, which on-page zone, which
// language.
const CTA_LOCATION_RULES = [
    { selector: ".sticky-whatsapp", location: "sticky_fab" },
    { selector: ".topbar, .nav, header", location: "nav" },
    { selector: ".hero, .hero--full", location: "hero" },
    { selector: ".footer, footer", location: "footer" },
    { selector: ".lead-capture, [data-lead-form], #ask-form", location: "form_area" },
];

const classifyCtaLocation = (el) => {
    for (const rule of CTA_LOCATION_RULES) {
        if (el.closest(rule.selector)) return rule.location;
    }
    return "body";
};

const fireCtaEvent = (eventName, el) => {
    if (typeof gtag !== "function") return;
    gtag("event", eventName, {
        event_category: "lead",
        cta_location: classifyCtaLocation(el),
        source_page: window.location.pathname,
        // Note: "language" is a GA4-reserved parameter name and is silently
        // dropped if used here — confirmed via live-hit inspection during
        // implementation. site_language avoids the collision.
        site_language: LANG,
    });
};

// Delegated on `document`, not bound per-element: this is what makes the
// "any wa.me/tel link, anywhere" claim actually true, including links
// rendered after initial page load (e.g. the chat widget's API-driven
// answers, which can contain a wa.me CTA). A querySelectorAll+forEach
// binding at load time would silently miss those.
document.addEventListener("click", (event) => {
    const waLink = event.target.closest('a[href*="wa.me"]');
    if (waLink) {
        fireCtaEvent("whatsapp_click", waLink);
        return;
    }
    const telLink = event.target.closest('a[href^="tel:"]');
    if (telLink) fireCtaEvent("phone_click", telLink);
});

// rAF-throttled: this handler previously ran the four calls below directly
// on every scroll event with no throttling guard. Adding the scroll-spine
// fill calculation here (Batch 2) is the trigger for adding that guard —
// it must not become a third, separate, unthrottled scroll listener.
let mainScrollTicking = false;
window.addEventListener(
    "scroll",
    () => {
        if (mainScrollTicking) return;
        mainScrollTicking = true;
        requestAnimationFrame(() => {
            updateTopbar();
            updateFab();
            checkReveals();
            updateParallax();
            updateScrollSpine();
            mainScrollTicking = false;
        });
    },
    { passive: true }
);

window.addEventListener("resize", checkReveals, { passive: true });
window.addEventListener("load", () => {
    updateTopbar();
    updateFab();
    checkReveals();
    updateParallax();
    updateScrollSpine();
});

setTimeout(checkReveals, 400);
setTimeout(updateScrollSpine, 400);

const revealPoll = setInterval(() => {
    checkReveals();
    if (revealEls.length === 0 && processTrackDone) clearInterval(revealPoll);
}, 450);

const setupHamburger = () => {
    if (!navToggle || !navMenu) return;

    const closeNav = () => {
        navMenu.classList.remove("is-open");
        navToggle.classList.remove("is-open");
        navToggle.setAttribute("aria-expanded", "false");
    };

    navToggle.addEventListener("click", () => {
        const opening = !navMenu.classList.contains("is-open");
        navMenu.classList.toggle("is-open", opening);
        navToggle.classList.toggle("is-open", opening);
        navToggle.setAttribute("aria-expanded", String(opening));
    });

    navMenu.querySelectorAll("a").forEach(link => {
        link.addEventListener("click", closeNav);
    });

    document.addEventListener("keydown", e => {
        if (e.key === "Escape") closeNav();
    });
};

const setupFounderVideo = () => {
    const shell = document.querySelector("[data-founder-video]");
    if (!shell) return;

    const video = shell.querySelector("[data-founder-video-el]");
    const muteButton = shell.querySelector("[data-founder-video-mute]");
    if (!video) return;

    // Reduced-motion: never autoplay. The poster frame is the whole experience,
    // and the mute toggle is hidden since there is nothing playing to unmute.
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (reduceMotion.matches) {
        shell.classList.add("is-static");
        if (muteButton) muteButton.hidden = true;
        return;
    }

    // Autoplay is only permitted while muted; the mute toggle is the user's
    // explicit gesture, so unmuting after that point is allowed.
    video.muted = true;

    const play = () => {
        const attempt = video.play();
        if (attempt && typeof attempt.catch === "function") {
            attempt.catch(() => {
                // Autoplay refused (data saver, low power mode). Poster stays.
                shell.classList.add("is-static");
            });
        }
    };

    if (typeof IntersectionObserver === "function") {
        // Founder section sits above the fold, so a naive "play on intersect"
        // trigger fires the moment the page loads on most viewports — forcing
        // the full 16.8MB file to download even for a visitor who never
        // actually watches it (preload="metadata" only survives until the
        // first .play() call). Require a brief dwell time in view before
        // committing to the fetch; a fast scroll-past never triggers it.
        let dwellTimer = null;
        const DWELL_MS = 400;

        const observer = new IntersectionObserver(
            (entries) => {
                entries.forEach((entry) => {
                    if (entry.isIntersecting) {
                        if (!dwellTimer) {
                            dwellTimer = window.setTimeout(() => {
                                dwellTimer = null;
                                play();
                            }, DWELL_MS);
                        }
                    } else {
                        if (dwellTimer) {
                            window.clearTimeout(dwellTimer);
                            dwellTimer = null;
                        }
                        video.pause();
                    }
                });
            },
            { threshold: 0.35 }
        );
        observer.observe(video);
    } else {
        play();
    }

    if (muteButton) {
        muteButton.addEventListener("click", () => {
            video.muted = !video.muted;
            const isMuted = video.muted;
            shell.classList.toggle("is-unmuted", !isMuted);
            muteButton.setAttribute("aria-pressed", String(!isMuted));
            muteButton.setAttribute(
                "aria-label",
                isMuted ? "Unmute Leonardo's intro" : "Mute Leonardo's intro"
            );
            if (!isMuted) play();
        });
    }
};

const runInit = (name, fn) => {
    // Each homepage init step is isolated: one throwing (e.g. a DOM lookup
    // that doesn't exist on a given page variant) must never prevent the
    // steps after it from running — Turnstile registration in particular
    // must always get a chance to execute regardless of what ran before it.
    try {
        fn();
    } catch (error) {
        console.error("[init_failed]", {
            step: name,
            message: error && error.message ? error.message : String(error),
            stack: error && error.stack ? error.stack : null,
            page_path: window.location.pathname,
            timestamp: new Date().toISOString(),
        });
    }
};

runInit("updateTopbar", updateTopbar);
runInit("updateFab", updateFab);
runInit("checkReveals", checkReveals);
runInit("updateScrollSpine", updateScrollSpine);
runInit("setupWantList", setupWantList);
runInit("setupFounderVideo", setupFounderVideo);
runInit("setupLeadCapture", setupLeadCapture);
runInit("setupAskForm", setupAskForm);
runInit("setupHamburger", setupHamburger);
registerTurnstile("lead").catch((error) => reportTurnstileFailure("lead", error));
registerTurnstile("ask").catch((error) => reportTurnstileFailure("ask", error));

// Attribution init — runs on every page
captureAndStoreUtms();

// ---------- PhysioPro chat widget ----------

const PHYSIO_TOPICS = [
    {
        label: "Pricing",
        keywords: ["price", "cost", "how much", "fee", "charge", "750", "mxn", "expensive", "costo", "precio"],
        answer: "$750 MXN per session. This covers your full clinical assessment and treatment from day one. No separate evaluation fees — you come in and we get to work.",
        ctaLabel: null,
        ctaHref: null
    },
    {
        label: "Conditions treated",
        keywords: ["condition", "treat", "injury", "pain", "knee", "back", "shoulder", "ankle", "sports", "surgery", "post-op", "neck", "hip", "tendon", "elbow", "herniat", "rotator", "acl"],
        answer: "We treat musculoskeletal pain, sports injuries, post-operative recovery, chronic pain, and performance limitations. If it involves movement, we can likely help.",
        ctaLabel: "What We Treat →",
        ctaHref: "./what-we-treat"
    },
    {
        label: "Who is this for?",
        keywords: ["who", "athlete", "active", "runner", "gym", "crossfit", "patient", "recover", "suitable", "for me"],
        answer: "Athletes, active people, post-surgical patients, and anyone dealing with pain that's limiting movement or training. If you want to move better, you're in the right place.",
        ctaLabel: "Who We Help →",
        ctaHref: "./who-we-help"
    },
    {
        label: "First session",
        keywords: ["first", "session", "expect", "initial", "assessment", "evaluation", "happen", "visit", "intake"],
        answer: "Your first session includes a full clinical assessment and treatment — not just evaluation. You leave with a clear diagnosis and a structured treatment plan.",
        ctaLabel: "First Session →",
        ctaHref: "./first-session"
    },
    {
        label: "Location & hours",
        keywords: ["where", "location", "address", "hour", "open", "schedule", "tijuana", "zona rio", "park", "direction", "near"],
        answer: "José María Velasco 2632, Zona Urbana Río Tijuana, 22010 Tijuana, B.C., Mexico. Monday – Friday 7:00 AM – 7:00 PM | Saturday 7:00 AM – 3:00 PM. Appointments required.",
        ctaLabel: "Get Directions →",
        ctaHref: "https://www.google.com/maps/search/Jos%C3%A9+Mar%C3%ADa+Velasco+2632,+Zona+Urbana+R%C3%ADo+Tijuana,+22010+Tijuana,+Baja+California,+Mexico"
    },
    {
        label: "How to book",
        keywords: ["book", "appointment", "schedule", "reserve", "booking", "start", "begin", "how do i"],
        answer: "Message us on WhatsApp — it's the fastest way. Leonardo will confirm your slot directly. Assessment + treatment from session one.",
        ctaLabel: "Book on WhatsApp →",
        ctaHref: "https://wa.me/526634875859?text=Hello%2C%20I%27m%20interested%20in%20booking%20an%20evaluation%20at%20PhysioPro"
    }
];

const CHAT_ASK_HREF = "./ask-leonardo";

const setupChatWidget = () => {
    const host = document.createElement("div");
    host.id = "physio-chat";
    host.className = "pchat";
    host.innerHTML = [
        '<div class="pchat-panel" id="pchat-panel" role="region" aria-label="PhysioPro Assistant" hidden>',
            '<div class="pchat-header">',
                '<span class="pchat-title">PhysioPro Assistant</span>',
                '<button class="pchat-close" id="pchat-close" aria-label="Close chat">×</button>',
            '</div>',
            '<div class="pchat-messages" id="pchat-messages"></div>',
            '<div class="pchat-topics" id="pchat-topics"></div>',
            '<p class="pchat-status" id="pchat-status" hidden></p>',
            '<div class="pchat-input-row">',
                '<input type="text" class="pchat-input" id="pchat-input" placeholder="Type a question…" autocomplete="off" aria-label="Your question">',
                '<button class="pchat-send" id="pchat-send" aria-label="Send">→</button>',
            '</div>',
        '</div>',
        '<button class="pchat-bubble" id="pchat-bubble" aria-label="Open chat assistant" aria-expanded="false" aria-controls="pchat-panel">',
            '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>',
        '</button>'
    ].join("");
    document.body.appendChild(host);

    const panel    = document.getElementById("pchat-panel");
    const bubble   = document.getElementById("pchat-bubble");
    const closeBtn = document.getElementById("pchat-close");
    const msgs     = document.getElementById("pchat-messages");
    const topicsEl = document.getElementById("pchat-topics");
    const statusEl = document.getElementById("pchat-status");
    const input    = document.getElementById("pchat-input");
    const sendBtn  = document.getElementById("pchat-send");
    let isOpen = false;
    let initialized = false;

    const addMsg = (html, cls) => {
        const div = document.createElement("div");
        div.className = "pchat-msg " + cls;
        div.innerHTML = html;
        msgs.appendChild(div);
        msgs.scrollTop = msgs.scrollHeight;
    };

    const buildAnswerHtml = (topic) => {
        let html = "<p>" + topic.answer + "</p>";
        if (topic.ctaHref) {
            const external = topic.ctaHref.startsWith("http");
            html += '<a class="pchat-cta" href="' + topic.ctaHref + '"'
                + (external ? ' target="_blank" rel="noopener noreferrer"' : "") + ">"
                + topic.ctaLabel + "</a>";
        }
        html += '<span class="pchat-escalate">Still have questions? <a href="' + CHAT_ASK_HREF + '">Ask Leonardo personally →</a></span>';
        return html;
    };

    const buildApiAnswerHtml = (payload) => {
        let html = "<p>" + escapeHtml(payload.answer) + "</p>";
        if (payload.ctaHref && payload.ctaLabel) {
            const external = payload.ctaHref.startsWith("http");
            html += '<a class="pchat-cta" href="' + payload.ctaHref + '"'
                + (external ? ' target="_blank" rel="noopener noreferrer"' : "") + ">"
                + escapeHtml(payload.ctaLabel) + "</a>";
        }
        html += '<span class="pchat-escalate">This assistant is limited to public PhysioPro website questions. <a href="' + CHAT_ASK_HREF + '">Ask Leonardo personally →</a></span>';
        return html;
    };

    const setChatStatus = (message, type) => {
        if (!statusEl) return;
        statusEl.hidden = !message;
        statusEl.textContent = message || "";
        statusEl.classList.toggle("pchat-status--error", type === "error");
    };

    const showTopics = () => {
        topicsEl.innerHTML = "";
        PHYSIO_TOPICS.forEach((t) => {
            const btn = document.createElement("button");
            btn.className = "pchat-topic";
            btn.textContent = t.label;
            btn.addEventListener("click", () => {
                topicsEl.innerHTML = "";
                addMsg(t.label, "pchat-msg--user");
                if (input && typeof input.focus === "function") {
                    input.focus();
                } else if (closeBtn && typeof closeBtn.focus === "function") {
                    closeBtn.focus();
                }
                void handleMessage(t.label);
            });
            topicsEl.appendChild(btn);
        });
    };

    const handleMessage = async (text) => {
        const trimmed = text.trim();
        if (!trimmed) return;

        setChatStatus("", null);
        input.disabled = true;
        sendBtn.disabled = true;

        try {
            const result = await postJson("/api/assistant", {
                message: trimmed,
                page_path: window.location.pathname,
            });
            topicsEl.innerHTML = "";
            addMsg(buildApiAnswerHtml(result), "pchat-msg--answer");
            showTopics();
        } catch (error) {
            setChatStatus(
                (error.body && error.body.message) || "The assistant is temporarily unavailable.",
                "error"
            );
            addMsg(
                "<p>I can’t answer that right now.</p><a class=\"pchat-cta\" href=\"" + CHAT_ASK_HREF + "\">Ask Leonardo →</a>",
                "pchat-msg--answer"
            );
        } finally {
            input.disabled = false;
            sendBtn.disabled = false;
        }

        if (typeof gtag === "function") {
            // Pre-existing bug fixed in this pass: this previously sent the
            // first 60 chars of the visitor's own typed chat message to GA4
            // as event_label — raw user free text, potentially describing
            // an injury/condition. Removed; only the fact that a message
            // was sent is now recorded, no content.
            gtag("event", "chat_message", { event_category: "chat" });
        }
    };

    const handleSend = () => {
        const text = input.value.trim();
        if (!text) return;
        input.value = "";
        addMsg(escapeHtml(text), "pchat-msg--user");
        void handleMessage(text);
    };

    const openChat = () => {
        isOpen = true;
        panel.hidden = false;
        bubble.setAttribute("aria-expanded", "true");
        if (!initialized) {
            initialized = true;
            addMsg("Hi — I can help with public PhysioPro website questions before you book.", "pchat-msg--bot");
            showTopics();
        }
        if (typeof gtag === "function") {
            gtag("event", "chat_open", { event_category: "chat" });
        }
        // Non-modal chat: focus close button on open (avoids unsolicited phone keyboard/viewport collapse)
        if (closeBtn && typeof closeBtn.focus === "function") {
            closeBtn.focus();
        }
    };

    const closeChat = () => {
        const wasOpen = isOpen;
        isOpen = false;
        panel.hidden = true;
        bubble.setAttribute("aria-expanded", "false");
        if (wasOpen && bubble && typeof bubble.focus === "function") {
            bubble.focus();
        }
    };

    bubble.addEventListener("click", () => (isOpen ? closeChat() : openChat()));
    closeBtn.addEventListener("click", closeChat);
    sendBtn.addEventListener("click", handleSend);
    input.addEventListener("keydown", (e) => { if (e.key === "Enter") handleSend(); });
    document.addEventListener("keydown", (e) => { if (e.key === "Escape" && isOpen) closeChat(); });
};

const setupDropdowns = () => {
    const items = Array.from(document.querySelectorAll('[data-nav-item]'));
    if (!items.length) return;

    const closeAll = () => {
        items.forEach(item => {
            item.classList.remove('is-open');
            const t = item.querySelector('.nav-trigger');
            if (t) t.setAttribute('aria-expanded', 'false');
        });
    };

    items.forEach(item => {
        const trigger = item.querySelector('.nav-trigger');
        if (!trigger) return;

        trigger.addEventListener('click', () => {
            const isMobile = window.innerWidth <= 980;
            if (!isMobile) {
                // Desktop: toggle is-open for keyboard users (hover handles mouse)
                const opening = !item.classList.contains('is-open');
                closeAll();
                item.classList.toggle('is-open', opening);
                trigger.setAttribute('aria-expanded', String(opening));
            } else {
                // Mobile: accordion toggle
                const opening = !item.classList.contains('is-open');
                closeAll();
                item.classList.toggle('is-open', opening);
                trigger.setAttribute('aria-expanded', String(opening));
            }
        });
    });

    // Escape closes all open dropdowns
    document.addEventListener('keydown', e => {
        if (e.key === 'Escape') closeAll();
    });

    // Click outside closes all
    document.addEventListener('click', e => {
        if (!e.target.closest('[data-nav-item]')) closeAll();
    }, true);
};

const setupActiveNav = () => {
    const currentPath = window.location.pathname.split("/").pop() || "index.html";
    const navLinks = Array.from(document.querySelectorAll(".nav a[href]"));

    navLinks.forEach((link) => {
        const href = link.getAttribute("href");
        if (!href || href.startsWith("http") || href.startsWith("#")) return;
        const normalized = href === "./" ? "index.html" : href.replace("./", "").replace(/\.html$/, "");
        if (normalized === currentPath) {
            link.classList.add("is-current");
            link.setAttribute("aria-current", "page");
            const parentItem = link.closest(".nav-item");
            if (parentItem) parentItem.classList.add("has-current");
        }
    });
};

// ─── Scroll depth tracking ───────────────────────────────────────────────────
const setupScrollDepthTracking = () => {
    if (typeof gtag !== "function") return;
    const thresholds = [25, 50, 75, 90];
    const fired = new Set();

    const checkScrollDepth = () => {
        const scrollTop = window.scrollY || document.documentElement.scrollTop;
        const docHeight = document.documentElement.scrollHeight - window.innerHeight;
        if (docHeight <= 0) return;
        const percentScrolled = Math.round((scrollTop / docHeight) * 100);

        thresholds.forEach((threshold) => {
            if (percentScrolled >= threshold && !fired.has(threshold)) {
                fired.add(threshold);
                gtag("event", "scroll_depth", {
                    event_category: "engagement",
                    event_label: `${threshold}%`,
                    value: threshold,
                });
            }
        });

        if (fired.size === thresholds.length) {
            window.removeEventListener("scroll", onScroll);
        }
    };

    let ticking = false;
    const onScroll = () => {
        if (ticking) return;
        ticking = true;
        window.requestAnimationFrame(() => {
            checkScrollDepth();
            ticking = false;
        });
    };

    window.addEventListener("scroll", onScroll, { passive: true });
};

setupDropdowns();
setupActiveNav();
setupChatWidget();
setupScrollDepthTracking();
