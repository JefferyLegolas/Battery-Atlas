/* ==========================================================================
   BATTERY ATLAS · MOTION-PACK.JS — Editorial Motorsport Kinetic Engine
   Zero dependencies | Single unified 60fps rAF physics loop
   Coexists with assets/theme-kinetic.js, index.html inline Atlas engine,
   and assets/explore/app.js across BOTH index.html and explore.html.
   ========================================================================== */
(() => {
  "use strict";

  if (window.__ATLAS_KM_INIT__) return;
  window.__ATLAS_KM_INIT__ = true;

  const docEl = document.documentElement;
  const prefersReduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const isFinePointer = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
  const isExplorePage = document.body.classList.contains("explore-page");

  const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
  const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
  const lerp = (a, b, t) => a + (b - a) * t;
  const eps = (a, b, e = 0.002) => Math.abs(a - b) < e;

  /* ------------------------------------------------------------------------
     State registries (all continuous physics run in one 60fps rAF loop)
     ------------------------------------------------------------------------ */
  const kineticTexts = [];
  const curtainItems = [];
  const parallaxItems = [];
  const watermarkItems = [];
  const tiltItems = [];
  const magneticItems = [];
  const dividerItems = [];
  const countupItems = [];
  const activeCounters = new Set();
  const staggerContainers = [];
  const clipRevealItems = [];

  let navIndicatorState = null;
  let lapRailState = null;
  let hoverPreviewState = null;
  let heroGridState = null;

  let themeSections = [];
  let topbarEl = null;
  let drawerEl = null;

  // Global scroll velocity state
  let lastScrollY = window.scrollY;
  let targetScrollVel = 0;
  let smoothScrollVel = 0;
  let lastWrittenScrollVel = null;
  let scrollActivityUntil = 0;

  // Preloader gate (#atlasPreloader on index.html; immediate on explore.html)
  let introReleased = false;
  const pendingIntroCallbacks = [];

  function runAfterIntro(fn) {
    if (introReleased) fn();
    else pendingIntroCallbacks.push(fn);
  }

  function releaseIntro() {
    if (introReleased) return;
    introReleased = true;
    while (pendingIntroCallbacks.length) {
      const cb = pendingIntroCallbacks.shift();
      try { cb(); } catch (_) {}
    }
  }

  function watchPreloader() {
    const pre = document.getElementById("atlasPreloader");
    if (prefersReduced || !pre || pre.classList.contains("is-done")) {
      releaseIntro();
      return;
    }
    const done = () => {
      obs.disconnect();
      clearTimeout(fallbackTimer);
      setTimeout(releaseIntro, 75);
    };
    const obs = new MutationObserver(() => {
      if (pre.classList.contains("is-done")) done();
    });
    obs.observe(pre, { attributes: true, attributeFilter: ["class"] });
    const fallbackTimer = setTimeout(releaseIntro, 920);
  }

  function queryUnique(primarySelector, fallbackSelector, filterFn) {
    const seen = new Set();
    const out = [];
    const add = (el) => {
      if (!el || seen.has(el)) return;
      if (filterFn && !filterFn(el)) return;
      seen.add(el);
      out.push(el);
    };
    if (primarySelector) document.querySelectorAll(primarySelector).forEach(add);
    if (fallbackSelector) document.querySelectorAll(fallbackSelector).forEach(add);
    return out;
  }

  /* ------------------------------------------------------------------------
     DIALOG SAFETY GUARD: Hide reticle + hover preview + lap rail whenever any
     native <dialog> opens (detail, material, mechanism, share, compare)
     ------------------------------------------------------------------------ */
  function isAnyDialogOpen() {
    return Boolean(document.querySelector("dialog[open]"));
  }

  function syncDialogGuard() {
    const open = isAnyDialogOpen();
    document.body.classList.toggle("km-dialog-open", open);
    if (open) {
      if (hoverPreviewState && hoverPreviewState.visible) {
        hoverPreviewState.visible = false;
        hoverPreviewState.box.classList.remove("is-visible");
      }
      document.querySelectorAll(".atlas-cursor-dot, .atlas-cursor-ring").forEach((el) => {
        el.style.opacity = "0";
        el.classList.remove("has-label");
      });
    }
  }

  function initDialogGuard() {
    const dialogs = Array.from(document.querySelectorAll("dialog"));
    if (!dialogs.length) return;

    const obs = new MutationObserver(syncDialogGuard);
    dialogs.forEach((dlg) => {
      obs.observe(dlg, { attributes: true, attributeFilter: ["open"] });
      dlg.addEventListener("close", syncDialogGuard);
      dlg.addEventListener("cancel", syncDialogGuard);
    });
    syncDialogGuard();
  }

  /* ------------------------------------------------------------------------
     MODULE 1: Masked Kinetic Split-Word Headlines + Blink-Safe .km-punct-pair
     ------------------------------------------------------------------------ */
  const CJK_TEST_RE = /[\u3000-\u303F\u3400-\u4DBF\u4E00-\u9FFF\uF900-\uFAFF\uFF00-\uFFEF]/;
  const CJK_SEG_RE =
    /[（《「【“‘]?[\u3400-\u4DBF\u4E00-\u9FFF\uF900-\uFAFF]{1,2}[，。、：；！？）》」】”’·—…]?|[^\s\u3000-\u303F\u3400-\u4DBF\u4E00-\u9FFF\uF900-\uFAFF\uFF00-\uFFEF]+[，。、：；！？）》」】”’]?|[\u3000-\u303F\uFF00-\uFFEF]|./g;
  const PUNCT_ONLY_RE = /^[，。、：；！？）》」】”’,.!?;:]+$/;

  let isSplittingHeading = false;

  function tokenizeSegment(segment) {
    if (!segment) return [];
    if (!CJK_TEST_RE.test(segment)) return [segment];
    return segment.match(CJK_SEG_RE) || [segment];
  }

  function unwrapExistingMasks(root) {
    root.querySelectorAll(".km-punct-pair").forEach((pair) => {
      const prevEl =
        pair.previousSibling && pair.previousSibling.nodeType === Node.ELEMENT_NODE
          ? pair.previousSibling
          : null;
      const cloneEl = pair.querySelector(":scope > [data-km-pair-clone='1']");
      if (cloneEl && prevEl && prevEl.tagName === cloneEl.tagName) {
        prevEl.style.removeProperty("padding-right");
        while (cloneEl.firstChild) prevEl.appendChild(cloneEl.firstChild);
        cloneEl.remove();
      }
      while (pair.firstChild) pair.parentNode.insertBefore(pair.firstChild, pair);
      pair.remove();
    });

    root.querySelectorAll(".km-word-mask").forEach((mask) => {
      mask.replaceWith(document.createTextNode(mask.textContent || ""));
    });
    root.normalize();
  }

  function pairOrphanPunctuation(root) {
    const masks = Array.from(root.querySelectorAll(".km-word-mask"));
    for (let i = 0; i < masks.length; i++) {
      const punctMask = masks[i];
      if (!punctMask.parentNode || punctMask.closest(".km-punct-pair")) continue;
      if (!PUNCT_ONLY_RE.test(punctMask.textContent || "")) continue;

      let prev = punctMask.previousSibling;
      while (prev && prev.nodeType === Node.TEXT_NODE && prev.nodeValue === "") {
        prev = prev.previousSibling;
      }
      if (!prev || prev.nodeType !== Node.ELEMENT_NODE) continue;

      const pair = document.createElement("span");
      pair.className = "km-punct-pair";
      pair.style.whiteSpace = "nowrap";

      if (prev.classList.contains("km-word-mask")) {
        punctMask.parentNode.insertBefore(pair, prev);
        pair.appendChild(prev);
        pair.appendChild(punctMask);
        continue;
      }

      const innerMasks = prev.querySelectorAll(".km-word-mask");
      if (!innerMasks.length) continue;

      if (innerMasks.length === 1) {
        punctMask.parentNode.insertBefore(pair, prev);
        pair.appendChild(prev);
        pair.appendChild(punctMask);
      } else {
        const lastMask = innerMasks[innerMasks.length - 1];
        const styledClone = prev.cloneNode(false);
        styledClone.removeAttribute("id");
        styledClone.setAttribute("data-km-pair-clone", "1");
        prev.style.paddingRight = "0";
        styledClone.style.paddingLeft = "0";
        styledClone.appendChild(lastMask);

        punctMask.parentNode.insertBefore(pair, punctMask);
        pair.appendChild(styledClone);
        pair.appendChild(punctMask);
      }
    }
  }

  function splitKineticHeading(el) {
    if (!el || el.hasAttribute("data-split-hover") || el.closest("[data-split-hover]")) return;
    if (!(el.textContent || "").trim()) return;

    isSplittingHeading = true;
    try {
      if (el.querySelector(".km-word-mask")) {
        unwrapExistingMasks(el);
      }

      let wordIndex = 0;

      function walk(node) {
        const children = Array.from(node.childNodes);
        for (let i = 0; i < children.length; i++) {
          const child = children[i];
          if (child.nodeType === Node.TEXT_NODE) {
            const raw = child.nodeValue;
            if (!raw || !raw.trim()) continue;

            const parts = raw.split(/(\s+)/);
            const frag = document.createDocumentFragment();

            for (let p = 0; p < parts.length; p++) {
              const part = parts[p];
              if (!part) continue;
              if (/^\s+$/.test(part)) {
                frag.appendChild(document.createTextNode(" "));
                continue;
              }
              const tokens = tokenizeSegment(part);
              for (let t = 0; t < tokens.length; t++) {
                const tok = tokens[t];
                const mask = document.createElement("span");
                mask.className = "km-word-mask";
                mask.style.setProperty("--wi", String(wordIndex));

                const word = document.createElement("span");
                word.className = "km-word";
                word.style.setProperty("--wi", String(wordIndex));
                word.textContent = tok;

                mask.appendChild(word);
                frag.appendChild(mask);
                wordIndex += 1;
              }
            }
            child.replaceWith(frag);
          } else if (child.nodeType === Node.ELEMENT_NODE) {
            if (child.classList.contains("km-word-mask")) continue;
            walk(child);
          }
        }
      }

      walk(el);
      pairOrphanPunctuation(el);
      el.classList.add("km-split-ready");
    } finally {
      isSplittingHeading = false;
    }
  }

  let kineticIO = null;

  function initKineticText() {
    const targets = queryUnique(
      "[data-kinetic-text]",
      "main .intro h1, main .workbench h2, main .results-section h2, #experimentTitle, .evidence h3",
      (el) => !el.hasAttribute("data-split-hover") && !el.closest("dialog, .atlas-drawer, .atlas-preloader")
    );

    if (prefersReduced) {
      targets.forEach((el) => el.classList.add("km-in"));
      return;
    }

    kineticIO = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            const el = entry.target;
            const inHero = Boolean(el.closest(".intro"));
            const reveal = () => {
              el.classList.add("km-in");
              if (kineticIO) kineticIO.unobserve(el);
            };
            if (inHero && !introReleased) runAfterIntro(reveal);
            else reveal();
          }
        });
      },
      { threshold: 0.04, rootMargin: "40px 0px -20px 0px" }
    );

    targets.forEach((el) => {
      if (el.dataset.kmTextInit === "1") return;
      el.dataset.kmTextInit = "1";
      kineticTexts.push(el);
      splitKineticHeading(el);
      kineticIO.observe(el);
    });

    // Explore page: replay masked split-word reveal smoothly whenever user switches experiment!
    const expTitle = document.getElementById("experimentTitle");
    if (expTitle) {
      const expTitleObs = new MutationObserver(() => {
        if (isSplittingHeading) return;
        if (expTitle.querySelector(".km-word-mask")) return;
        expTitle.classList.remove("km-in", "km-split-ready");
        splitKineticHeading(expTitle);
        requestAnimationFrame(() => {
          requestAnimationFrame(() => expTitle.classList.add("km-in"));
        });
      });
      expTitleObs.observe(expTitle, { childList: true, characterData: true });
    }
  }

  /* ------------------------------------------------------------------------
     MODULE 2: Angled Clip-Path Curtain Reveals + 3px Racing-Lime Lead Sweep
     ------------------------------------------------------------------------ */
  let curtainIO = null;

  function bindCurtainNode(el, immediateReveal = false) {
    if (!el || el.dataset.kmCurtainInit === "1") return;
    el.dataset.kmCurtainInit = "1";
    if (!el.hasAttribute("data-curtain")) el.setAttribute("data-curtain", "up");
    el.classList.add("km-curtain");

    if (prefersReduced || immediateReveal) {
      el.classList.add("km-curtain-in");
      el.style.setProperty("--reveal-p", "1");
      return;
    }

    el.style.setProperty("--reveal-p", "0");
    const item = {
      el,
      inHero: Boolean(el.closest(".intro")),
      curP: 0,
      tgtP: 0,
      lastWritten: 0,
      triggered: false,
    };
    curtainItems.push(item);

    const r = el.getBoundingClientRect();
    if (r.top < window.innerHeight + 60 && r.bottom > -20) {
      const activate = () => {
        if (item.triggered) return;
        item.triggered = true;
        el.classList.add("km-curtain-in", "km-in");
      };
      if (item.inHero && !introReleased) runAfterIntro(activate);
      else requestAnimationFrame(activate);
    } else if (curtainIO) {
      curtainIO.observe(el);
    }
  }

  function initCurtains() {
    if (!prefersReduced) {
      curtainIO = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            if (!entry.isIntersecting) return;
            const item = curtainItems.find((c) => c.el === entry.target);
            if (!item || item.triggered) return;
            const activate = () => {
              if (item.triggered) return;
              item.triggered = true;
              item.el.classList.add("km-curtain-in", "km-in");
              if (curtainIO) curtainIO.unobserve(item.el);
            };
            if (item.inHero && !introReleased) runAfterIntro(activate);
            else activate();
          });
        },
        { threshold: 0.02, rootMargin: "90px 0px 40px 0px" }
      );
    }

    const nodes = queryUnique(
      "[data-curtain]",
      ".explore-banner, .workbench, .slot, .lab, .evidence, .conclusion"
    );
    nodes.forEach((el) => bindCurtainNode(el, false));
  }

  /* ------------------------------------------------------------------------
     MODULE 3 & 4: Damped Scroll Velocity Skew, Hero Parallax & Watermarks
     ------------------------------------------------------------------------ */
  function initParallaxAndWatermarks() {
    docEl.style.setProperty("--scroll-vel", "0");
    if (prefersReduced) return;

    queryUnique(
      "[data-vel-skew]",
      ".explore-banner, .slot, .evidence > div"
    ).forEach((el) => {
      if (!el.hasAttribute("data-vel-skew")) el.setAttribute("data-vel-skew", "");
    });

    const pNodes = queryUnique("[data-parallax]", "#atlasHeroTopo");
    pNodes.forEach((el) => {
      if (el.dataset.kmParallaxInit === "1") return;
      el.dataset.kmParallaxInit = "1";
      let speed = parseFloat(el.getAttribute("data-parallax"));
      if (Number.isNaN(speed)) speed = el.id === "atlasHeroTopo" ? 26 : -14;
      el.style.setProperty("--py", "0px");
      parallaxItems.push({
        el,
        speed,
        curPy: 0,
        tgtPy: 0,
        lastWritten: 0,
      });
    });

    const wNodes = queryUnique(".km-watermark-text, [data-parallax-x]");
    wNodes.forEach((el, idx) => {
      if (el.dataset.kmWatermarkInit === "1") return;
      el.dataset.kmWatermarkInit = "1";
      let range = parseFloat(el.getAttribute("data-parallax-x"));
      if (Number.isNaN(range)) range = idx % 2 === 0 ? -150 : 150;
      const host = el.closest("section, aside, footer, .km-watermark-layer") || el.parentElement;
      el.style.setProperty("--wx", "0px");
      watermarkItems.push({
        el,
        host,
        range,
        curWx: 0,
        tgtWx: 0,
        lastWritten: 0,
      });
    });
  }

  /* ------------------------------------------------------------------------
     MODULE 5: Spring 3D Tilt + Razor-Thin Hairline + Scoped Grid Spotlight
     Supports dynamic re-binding for #resultGrid & #experiments!
     ------------------------------------------------------------------------ */
  function pruneDetached(arr) {
    for (let i = arr.length - 1; i >= 0; i--) {
      if (!arr[i].el || !arr[i].el.isConnected) arr.splice(i, 1);
    }
  }

  function bindTiltNode(el, defaultMax = 4.4) {
    if (!isFinePointer || prefersReduced || !el || el.dataset.kmTiltInit === "1") return;
    el.dataset.kmTiltInit = "1";
    el.classList.add("km-tilt");
    const maxAngle = parseFloat(el.getAttribute("data-tilt-max")) || defaultMax;

    el.style.setProperty("--rx", "0deg");
    el.style.setProperty("--ry", "0deg");
    el.style.setProperty("--mx", "50%");
    el.style.setProperty("--my", "50%");

    const item = {
      el,
      maxAngle,
      hovering: false,
      active: false,
      curRx: 0,
      curRy: 0,
      tgtRx: 0,
      tgtRy: 0,
      curMx: 50,
      curMy: 50,
      tgtMx: 50,
      tgtMy: 50,
    };
    tiltItems.push(item);

    el.addEventListener("pointerenter", () => {
      if (isAnyDialogOpen()) return;
      item.hovering = true;
      item.active = true;
      el.classList.add("km-tilting");
    });

    el.addEventListener("pointermove", (e) => {
      if (isAnyDialogOpen()) return;
      const r = el.getBoundingClientRect();
      if (r.width <= 0 || r.height <= 0) return;
      const nx = clamp01((e.clientX - r.left) / r.width);
      const ny = clamp01((e.clientY - r.top) / r.height);
      const dampen = e.target && e.target.closest("button, a, input, select") ? 0.45 : 1;

      item.tgtRy = (nx - 0.5) * 2 * item.maxAngle * dampen;
      item.tgtRx = (0.5 - ny) * 2 * item.maxAngle * dampen;
      item.tgtMx = nx * 100;
      item.tgtMy = ny * 100;
      item.active = true;
    });

    el.addEventListener("pointerleave", () => {
      item.hovering = false;
      item.tgtRx = 0;
      item.tgtRy = 0;
    });
  }

  function initTiltAndGridFocus() {
    if (!isFinePointer || prefersReduced) return;

    queryUnique(
      "[data-grid-focus]",
      "#resultGrid, .slots, nav#experiments, .evidence"
    ).forEach((grid) => {
      if (!grid.hasAttribute("data-grid-focus")) grid.setAttribute("data-grid-focus", "");
    });

    queryUnique(
      "[data-tilt]",
      ".slot, .explore-banner, .evidence > div"
    ).forEach((el) => {
      const defMax = el.classList.contains("explore-banner") || el.closest(".evidence") ? 2.4 : 4.2;
      bindTiltNode(el, defMax);
    });
  }

  /* ------------------------------------------------------------------------
     MODULE 6: Staggered Cascades + Dynamic Filter Choreography (MutationObserver)
     Handles BOTH index.html (#resultGrid 27 cards) AND explore.html (#experiments,
     #choices, #explanation) cleanly on every dynamic re-render!
     ------------------------------------------------------------------------ */
  let staggerIO = null;
  let resultGridRenderCount = 0;

  function enhanceResultCards(isFilterUpdate) {
    const grid = document.getElementById("resultGrid");
    if (!grid) return;

    pruneDetached(tiltItems);
    pruneDetached(curtainItems);
    pruneDetached(magneticItems);

    const cards = Array.from(grid.querySelectorAll(".battery-result"));
    const vh = window.innerHeight + 90;

    cards.forEach((card, idx) => {
      const staggerSlot = Math.min(idx % 6, 5);
      card.style.setProperty("--stagger-i", String(staggerSlot));
      card.setAttribute("data-vel-skew", "");
      card.setAttribute("data-tilt", "");
      card.setAttribute("data-hover-preview", "");
      if (!card.getAttribute("data-cursor")) card.setAttribute("data-cursor", "INSPECT ↗");

      bindTiltNode(card, 4.4);
      bindHoverPreviewHost(card);

      // Magnetic action buttons inside each chemistry card
      card.querySelectorAll(".saved-actions button").forEach((btn) => bindMagneticNode(btn, 4.5));

      if (prefersReduced) {
        card.classList.add("in-view", "km-in", "km-curtain", "km-curtain-in");
        return;
      }

      if (isFilterUpdate) {
        // Snappy filter-switch staggered choreography
        card.dataset.kmCurtainInit = "1";
        card.classList.add("km-curtain", "km-curtain-in", "in-view", "km-in");
        card.style.setProperty("--reveal-p", "1");
        card.classList.remove("km-filter-enter");
        if (idx < 12) {
          void card.offsetWidth;
          card.classList.add("km-filter-enter");
        }
      } else {
        bindCurtainNode(card, false);
        const r = card.getBoundingClientRect();
        if (r.top < vh) {
          requestAnimationFrame(() => card.classList.add("in-view", "km-in", "km-curtain-in"));
        }
      }
    });

    scrollActivityUntil = performance.now() + 700;
  }

  function enhanceExploreDynamicUI(isSwitch) {
    pruneDetached(tiltItems);
    pruneDetached(magneticItems);
    pruneDetached(curtainItems);

    const expNav = document.getElementById("experiments");
    if (expNav) {
      if (!expNav.hasAttribute("data-grid-focus")) expNav.setAttribute("data-grid-focus", "");
      Array.from(expNav.querySelectorAll("button")).forEach((btn, idx) => {
        btn.style.setProperty("--stagger-i", String(idx));
        btn.setAttribute("data-vel-skew", "");
        btn.setAttribute("data-tilt", "");
        btn.setAttribute("data-hover-preview", "");
        btn.setAttribute("data-cursor", `LAB 0${idx + 1}`);
        bindTiltNode(btn, 4.0);
        bindHoverPreviewHost(btn);
        if (!isSwitch) bindCurtainNode(btn, false);
        else {
          btn.classList.add("km-curtain", "km-curtain-in", "km-in");
          btn.style.setProperty("--reveal-p", "1");
        }
      });
    }

    const choicesWrap = document.getElementById("choices");
    if (choicesWrap) {
      Array.from(choicesWrap.querySelectorAll("button")).forEach((btn) => {
        btn.setAttribute("data-magnetic", "5");
        btn.setAttribute("data-cursor", "SELECT");
        bindMagneticNode(btn, 5);
      });
    }

    const explanation = document.getElementById("explanation");
    if (explanation && isSwitch && !prefersReduced) {
      const claims = Array.from(explanation.querySelectorAll(".claim"));
      claims.forEach((claim, idx) => {
        claim.style.setProperty("--stagger-i", String(idx));
        claim.classList.remove("km-filter-enter");
        void claim.offsetWidth;
        claim.classList.add("km-filter-enter");
      });
      const diagram = document.getElementById("diagram");
      if (diagram) {
        diagram.classList.remove("km-filter-enter");
        void diagram.offsetWidth;
        diagram.classList.add("km-filter-enter");
      }
    }
  }

  function initStaggerAndDynamicObservers() {
    const containers = queryUnique(
      "[data-stagger]",
      ".slots, .tabs, .examples, .drawer-link-list"
    );

    if (prefersReduced) {
      containers.forEach((box) => {
        box.classList.add("km-in");
        Array.from(box.children).forEach((child, idx) => {
          child.classList.add("km-stagger-item", "km-in");
          child.style.setProperty("--stagger-i", String(idx));
        });
      });
    } else {
      staggerIO = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            if (!entry.isIntersecting) return;
            const box = entry.target;
            const inHero = Boolean(box.closest(".intro"));
            const trigger = () => {
              box.classList.add("km-in");
              Array.from(box.children).forEach((child) => child.classList.add("km-in"));
              if (staggerIO) staggerIO.unobserve(box);
            };
            if (inHero && !introReleased) runAfterIntro(trigger);
            else trigger();
          });
        },
        { threshold: 0.03, rootMargin: "50px 0px -16px 0px" }
      );

      containers.forEach((box) => {
        if (box.dataset.kmStaggerInit === "1") return;
        box.dataset.kmStaggerInit = "1";
        staggerContainers.push(box);

        Array.from(box.children).forEach((child, idx) => {
          child.classList.add("km-stagger-item");
          child.style.setProperty("--stagger-i", String(idx));
        });

        if (box.classList.contains("drawer-link-list") && drawerEl) {
          const drawerObs = new MutationObserver(() => {
            const open = drawerEl.classList.contains("is-open");
            if (open) {
              box.classList.remove("km-in");
              Array.from(box.children).forEach((child) => child.classList.remove("km-in"));
              requestAnimationFrame(() => {
                requestAnimationFrame(() => {
                  box.classList.add("km-in");
                  Array.from(box.children).forEach((child) => child.classList.add("km-in"));
                });
              });
            } else {
              box.classList.remove("km-in");
              Array.from(box.children).forEach((child) => child.classList.remove("km-in"));
            }
          });
          drawerObs.observe(drawerEl, { attributes: true, attributeFilter: ["class"] });
        } else {
          staggerIO.observe(box);
        }
      });
    }

    // Index page: watch #resultGrid for AtlasReady initial render + every filter/search re-render!
    const resultGrid = document.getElementById("resultGrid");
    if (resultGrid) {
      if (resultGrid.querySelector(".battery-result")) {
        resultGridRenderCount = 1;
        enhanceResultCards(false);
      }
      new MutationObserver(() => {
        if (!resultGrid.querySelector(".battery-result")) return;
        resultGridRenderCount += 1;
        enhanceResultCards(resultGridRenderCount > 1);
      }).observe(resultGrid, { childList: true });
    }

    // Explore page: watch #experiments, #choices, and #explanation
    if (isExplorePage) {
      enhanceExploreDynamicUI(false);
      const expNav = document.getElementById("experiments");
      const explanation = document.getElementById("explanation");
      let exploreQueued = false;
      const onExploreMutate = () => {
        if (exploreQueued) return;
        exploreQueued = true;
        requestAnimationFrame(() => {
          exploreQueued = false;
          enhanceExploreDynamicUI(true);
        });
      };
      if (expNav) new MutationObserver(onExploreMutate).observe(expNav, { childList: true });
      if (explanation) new MutationObserver(onExploreMutate).observe(explanation, { childList: true });
    }
  }

  /* ------------------------------------------------------------------------
     MODULE 7: Harmonic Spring Magnetic Controls (2nd-Order Recoil)
     Synchronously overrides theme-kinetic.js linear .magnetic writes.
     ------------------------------------------------------------------------ */
  function bindMagneticNode(el, customDefaultAmp) {
    if (!isFinePointer || prefersReduced || !el || el.dataset.kmMagInit === "1") return;
    el.dataset.kmMagInit = "1";
    el.classList.add("km-magnetic");

    const isSubtle =
      el.classList.contains("tab") ||
      el.classList.contains("brand") ||
      Boolean(el.closest(".examples, .saved-toolbar, .saved-actions, .choices"));

    const customAmp = parseFloat(el.getAttribute("data-magnetic"));
    const ampX = !Number.isNaN(customAmp)
      ? customAmp
      : customDefaultAmp || (isSubtle ? 5 : 9);
    const ampY = ampX * 0.78;

    const item = {
      el,
      ampX,
      ampY,
      curX: 0,
      curY: 0,
      velX: 0,
      velY: 0,
      tgtX: 0,
      tgtY: 0,
      active: false,
      hasLegacyMagnetic:
        el.classList.contains("magnetic") ||
        el.classList.contains("hub-back-pill") ||
        el.classList.contains("explore-banner-cta") ||
        el.classList.contains("menu-square"),
    };
    magneticItems.push(item);

    const syncTransform = () => {
      el.style.setProperty(
        "transform",
        `translate3d(${item.curX.toFixed(2)}px, ${item.curY.toFixed(2)}px, 0)`,
        "important"
      );
    };

    el.addEventListener("mousemove", (e) => {
      if (isAnyDialogOpen()) return;
      const r = el.getBoundingClientRect();
      if (r.width <= 0 || r.height <= 0) return;
      const nx = (e.clientX - r.left) / r.width - 0.5;
      const ny = (e.clientY - r.top) / r.height - 0.5;
      item.tgtX = clamp(nx * 2, -1, 1) * item.ampX;
      item.tgtY = clamp(ny * 2, -1, 1) * item.ampY;
      item.active = true;
      if (item.hasLegacyMagnetic) syncTransform();
    });

    el.addEventListener("mouseleave", () => {
      item.tgtX = 0;
      item.tgtY = 0;
      item.active = true;
      if (item.hasLegacyMagnetic) syncTransform();
    });
  }

  function initMagneticControls() {
    if (!isFinePointer || prefersReduced) return;

    const nodes = queryUnique(
      "[data-magnetic], .magnetic",
      ".hub-back-pill, .nav-cta-btn, .menu-square, .explore-banner-cta, .brand, .tab, .examples button, .saved-toolbar button, .add-element, #exportJson, #play, #share, #next"
    );
    nodes.forEach((el) => bindMagneticNode(el));
  }

  /* ------------------------------------------------------------------------
     MODULE 8: Motorsport Telemetry Odometer Count-Ups + Reactive Pulses
     Lossless scientific precision: skips ISO dates (2026-09-13 / 2026.09.20)
     and scientific base-10, preserves zero-padding (03), snaps to exact
     originalHTML at t=1, and handles async AtlasReady + dossier metrics!
     ------------------------------------------------------------------------ */
  const SUPERSCRIPT_RE = /^[⁰¹²³⁴⁵⁶⁷⁸⁹⁻⁺]/;
  const DATE_RE = /\d{4}[-./]\d{2}[-./]\d{2}/g;

  function collectDateRanges(text) {
    const ranges = [];
    let m;
    DATE_RE.lastIndex = 0;
    while ((m = DATE_RE.exec(text)) !== null) {
      ranges.push([m.index, m.index + m[0].length]);
    }
    return ranges;
  }

  function inDateRange(start, end, ranges) {
    for (let i = 0; i < ranges.length; i++) {
      if (start >= ranges[i][0] && end <= ranges[i][1]) return true;
    }
    return false;
  }

  function buildCounterModel(el, duration = 780) {
    const originalHTML = el.innerHTML;
    const textNodes = [];

    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, null);
    let node;
    while ((node = walker.nextNode())) {
      const text = node.nodeValue || "";
      const dateRanges = collectDateRanges(text);
      const numRe = /([+-]?)(\d+(?:\.\d+)?)/g;
      const tokens = [];
      let lastIdx = 0;
      let match;
      let hasAnimatable = false;

      while ((match = numRe.exec(text)) !== null) {
        const full = match[0];
        const sign = match[1];
        const digits = match[2];
        const start = match.index;
        const end = start + full.length;

        if (start > lastIdx) {
          tokens.push({ type: "lit", val: text.slice(lastIdx, start) });
        }

        const prevChar = start > 0 ? text[start - 1] : "";
        const afterStr = text.slice(end);
        const isSciBase10 =
          digits === "10" &&
          !sign &&
          (prevChar === "×" || prevChar === "x" || prevChar === "X") &&
          SUPERSCRIPT_RE.test(afterStr);
        const isDatePart = inDateRange(start, end, dateRanges);

        if (isSciBase10 || isDatePart) {
          tokens.push({ type: "lit", val: full });
        } else {
          const target = parseFloat(digits);
          const decimals = digits.includes(".") ? digits.split(".")[1].length : 0;
          const padLen = !digits.includes(".") && digits.length > 1 && digits.startsWith("0")
            ? digits.length
            : 0;
          if (target > 0) {
            tokens.push({ type: "num", sign, target, decimals, padLen });
            hasAnimatable = true;
          } else {
            tokens.push({ type: "lit", val: full });
          }
        }
        lastIdx = end;
      }

      if (lastIdx < text.length) {
        tokens.push({ type: "lit", val: text.slice(lastIdx) });
      }
      if (hasAnimatable) {
        textNodes.push({ node, tokens });
      }
    }

    return textNodes.length
      ? { el, originalHTML, textNodes, started: false, startTime: 0, duration }
      : null;
  }

  function renderCounter(model, progress) {
    const eased = 1 - Math.pow(1 - clamp01(progress), 4);
    for (let i = 0; i < model.textNodes.length; i++) {
      const entry = model.textNodes[i];
      let out = "";
      for (let t = 0; t < entry.tokens.length; t++) {
        const tok = entry.tokens[t];
        if (tok.type === "lit") {
          out += tok.val;
        } else {
          const cur = tok.target * eased;
          let formatted =
            tok.decimals > 0 ? cur.toFixed(tok.decimals) : String(Math.round(cur));
          if (tok.padLen > 0) formatted = formatted.padStart(tok.padLen, "0");
          out += tok.sign + formatted;
        }
      }
      entry.node.nodeValue = out;
    }
  }

  let counterIO = null;

  function triggerCounterModel(model) {
    if (!model || model.started || !model.el.isConnected) return;
    model.started = true;
    model.startTime = performance.now();
    model.el.classList.add("km-counting");
    if (model.onWriteStart) model.onWriteStart();
    renderCounter(model, 0);
    if (model.onWriteEnd) model.onWriteEnd();
    activeCounters.add(model);
    if (counterIO) counterIO.unobserve(model.el);
  }

  function triggerFlip(el) {
    if (!el || prefersReduced) return;
    el.classList.remove("km-step-flip");
    void el.offsetWidth;
    el.classList.add("km-step-flip");
  }

  function initCountersAndPulses() {
    if (prefersReduced) return;

    counterIO = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          const model = countupItems.find((m) => m.el === entry.target);
          if (!model || model.started) return;
          if (model.inHero && !introReleased) runAfterIntro(() => triggerCounterModel(model));
          else triggerCounterModel(model);
        });
      },
      { threshold: 0.1, rootMargin: "0px 0px -10px 0px" }
    );

    // 1. Static KPI countups (e.g. #systemCount "27", explore topbar "03", hero badge "3 个实验")
    queryUnique("[data-countup]:not([data-countup='async'])").forEach((el) => {
      if (el.dataset.kmCountInit === "1") return;
      el.dataset.kmCountInit = "1";
      const model = buildCounterModel(el, 760);
      if (!model) return;
      model.inHero = Boolean(el.closest(".intro, header, .topbar"));
      countupItems.push(model);
      counterIO.observe(el);
    });

    // 2. Async #matchCount (starts 0 -> AtlasReady sets 27 -> odometer count-up -> flips on filters!)
    const matchCountEl = document.getElementById("matchCount");
    if (matchCountEl) {
      let didInitialMatchCount = false;
      let activeMatchModel = null;
      let lastWrittenMatchText = matchCountEl.textContent;

      const startMatchOdometer = () => {
        if (didInitialMatchCount) return;
        const val = parseInt(matchCountEl.textContent || "0", 10);
        if (!val) return;
        didInitialMatchCount = true;
        const model = buildCounterModel(matchCountEl, 820);
        if (model) {
          activeMatchModel = model;
          model.onWriteEnd = () => { lastWrittenMatchText = matchCountEl.textContent; };
          model.onFinish = () => {
            lastWrittenMatchText = matchCountEl.textContent;
            activeMatchModel = null;
          };
          runAfterIntro(() => triggerCounterModel(model));
        }
      };

      if (parseInt(matchCountEl.textContent || "0", 10) > 0) {
        startMatchOdometer();
      }

      const matchObs = new MutationObserver(() => {
        const curText = matchCountEl.textContent;
        if (curText === lastWrittenMatchText) return;
        if (!didInitialMatchCount) {
          startMatchOdometer();
          return;
        }
        // User filtered while initial count-up was still running -> cancel stale animation immediately!
        if (activeMatchModel) {
          activeCounters.delete(activeMatchModel);
          matchCountEl.classList.remove("km-counting");
          activeMatchModel = null;
        }
        lastWrittenMatchText = curText;
        triggerFlip(matchCountEl);
      });
      matchObs.observe(matchCountEl, { childList: true, characterData: true, subtree: true });
    }

    // 3. Async #coverage summary line (populated by AtlasReady with 27 / 57 / 38 / 201 KPIs)
    const coverageEl = document.getElementById("coverage");
    if (coverageEl) {
      let didCoverage = false;
      const runCoverage = () => {
        if (didCoverage || !(coverageEl.textContent || "").trim()) return;
        didCoverage = true;
        const model = buildCounterModel(coverageEl, 880);
        if (model) {
          runAfterIntro(() => triggerCounterModel(model));
        }
      };
      if ((coverageEl.textContent || "").trim()) runCoverage();
      else {
        const covObs = new MutationObserver(() => {
          if ((coverageEl.textContent || "").trim()) {
            covObs.disconnect();
            runCoverage();
          }
        });
        covObs.observe(coverageEl, { childList: true, characterData: true, subtree: true });
      }
    }

    // 4. Dossier dialog metrics (#detailContent -> .metric-card dd strong: Wh/kg, cycles, etc.)
    const detailContent = document.getElementById("detailContent");
    if (detailContent) {
      new MutationObserver(() => {
        const metricNodes = Array.from(detailContent.querySelectorAll(".metric-card dd strong"));
        metricNodes.slice(0, 8).forEach((strongEl) => {
          if (strongEl.dataset.kmCountInit === "1") return;
          strongEl.dataset.kmCountInit = "1";
          const model = buildCounterModel(strongEl, 760);
          if (model) triggerCounterModel(model);
        });
      }).observe(detailContent, { childList: true });
    }

    // 5. Explore page: flip #experimentNumber on switch & flash #progressValue on change
    const expNum = document.getElementById("experimentNumber");
    if (expNum) {
      let lastExpNum = expNum.textContent;
      new MutationObserver(() => {
        if (expNum.textContent !== lastExpNum) {
          lastExpNum = expNum.textContent;
          triggerFlip(expNum);
        }
      }).observe(expNum, { childList: true, characterData: true, subtree: true });
    }

    const progressInput = document.getElementById("progress");
    const progressOut = document.getElementById("progressValue");
    if (progressInput && progressOut) {
      progressInput.addEventListener("change", () => {
        progressOut.classList.remove("km-calc-flash");
        void progressOut.offsetWidth;
        progressOut.classList.add("km-calc-flash");
      });
    }
  }

  /* ------------------------------------------------------------------------
     MODULE 9: Theme-Inverting Topbar + Sliding Nav Underline + Desktop Lap-Rail
     ------------------------------------------------------------------------ */
  function initNavThemeAndLapRail() {
    topbarEl = document.getElementById("topbar") || document.querySelector(".topbar, body.explore-page > header");
    drawerEl = document.getElementById("atlasDrawer");

    themeSections = Array.from(document.querySelectorAll("[data-section-label]")).map((sec) => {
      const theme = sec.getAttribute("data-nav-theme") || "light";
      const rawLabel = sec.getAttribute("data-section-label") || "";
      const parts = rawLabel.split("/").map((s) => s.trim());
      return {
        el: sec,
        id: sec.id || "top",
        theme,
        code: parts[0] || "01",
        name: parts[1] || rawLabel,
      };
    });

    // Sliding active/hover nav underline inside .atlas-nav-links
    const navLinksWrap = document.querySelector(".atlas-nav-links");
    if (navLinksWrap) {
      let indicator = navLinksWrap.querySelector(".km-nav-indicator");
      if (!indicator) {
        indicator = document.createElement("span");
        indicator.className = "km-nav-indicator";
        indicator.setAttribute("aria-hidden", "true");
        navLinksWrap.appendChild(indicator);
      }

      const links = Array.from(navLinksWrap.querySelectorAll("a"));
      let hoveredLink = null;

      const moveTo = (targetLink, immediate = false) => {
        if (!targetLink || navLinksWrap.offsetWidth === 0) {
          indicator.classList.remove("is-visible");
          return;
        }
        const wrapRect = navLinksWrap.getBoundingClientRect();
        const linkRect = targetLink.getBoundingClientRect();
        const x = linkRect.left - wrapRect.left;
        const w = linkRect.width;

        if (immediate) indicator.classList.add("km-no-trans");
        indicator.style.setProperty("--nav-x", `${x.toFixed(1)}px`);
        indicator.style.setProperty("--nav-w", `${w.toFixed(1)}px`);
        indicator.classList.add("is-visible");
        if (immediate) {
          void indicator.offsetWidth;
          indicator.classList.remove("km-no-trans");
        }
      };

      const reposition = (immediate = false) => {
        const activeLink = hoveredLink || navLinksWrap.querySelector("a.active") || links[0] || null;
        moveTo(activeLink, immediate);
      };

      links.forEach((a) => {
        a.addEventListener("mouseenter", () => {
          hoveredLink = a;
          moveTo(a, false);
        });
        a.addEventListener("focus", () => {
          hoveredLink = a;
          moveTo(a, false);
        });
      });

      navLinksWrap.addEventListener("mouseleave", () => {
        hoveredLink = null;
        reposition(false);
      });

      navIndicatorState = {
        wrap: navLinksWrap,
        indicator,
        links,
        reposition,
        lastActiveHref: null,
      };

      requestAnimationFrame(() => reposition(true));
    }

    // Desktop vertical race-lap section rail (#kmLapRail, visible >=1280px)
    let rail = document.getElementById("kmLapRail");
    if (!rail && themeSections.length) {
      rail = document.createElement("aside");
      rail.id = "kmLapRail";
      rail.className = "km-lap-rail";
      rail.setAttribute("aria-hidden", "true");
      const mainEl = document.querySelector("main");
      if (mainEl) mainEl.appendChild(rail);
      else document.body.appendChild(rail);
    }

    if (rail && themeSections.length) {
      rail.innerHTML = "";
      const track = document.createElement("div");
      track.className = "km-lap-track";
      const fill = document.createElement("div");
      fill.className = "km-lap-fill";
      track.appendChild(fill);
      rail.appendChild(track);

      const ticksWrap = document.createElement("div");
      ticksWrap.className = "km-lap-ticks";

      const tickButtons = themeSections.map((sec, idx) => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "km-lap-tick";
        btn.setAttribute("data-lap-index", String(idx));
        btn.setAttribute("aria-label", `${sec.code} ${sec.name}`);
        btn.setAttribute("tabindex", "-1");
        btn.innerHTML = `<span class="km-lap-label">${sec.name}</span><span class="km-lap-code">${sec.code}</span><i class="km-lap-pip"></i>`;
        btn.addEventListener("click", () => {
          if (idx === 0) {
            window.scrollTo({ top: 0, behavior: prefersReduced ? "auto" : "smooth" });
          } else {
            sec.el.scrollIntoView({
              behavior: prefersReduced ? "auto" : "smooth",
              block: "start",
            });
          }
        });
        ticksWrap.appendChild(btn);
        return btn;
      });

      rail.appendChild(ticksWrap);
      rail.style.setProperty("--lap-prog", "0");

      lapRailState = {
        rail,
        tickButtons,
        lastActiveIdx: -1,
        lastProg: -1,
        lastDark: null,
      };
    }

    syncNavThemeAndRail();
  }

  function syncNavThemeAndRail() {
    if (!themeSections.length) return;
    const vh = window.innerHeight || 900;
    const topbarProbe = topbarEl ? Math.max(32, topbarEl.offsetHeight * 0.55) : 36;
    const midProbe = vh * 0.48;
    const activeProbe = vh * 0.34;

    let topTheme = "light";
    let midTheme = "light";
    let activeIdx = 0;

    // Also include dark sub-zones (e.g. .lab-heading on explore.html) for topbar theme probe
    const darkProbes = Array.from(document.querySelectorAll("[data-nav-theme='dark']"));
    for (let i = 0; i < darkProbes.length; i++) {
      const dr = darkProbes[i].getBoundingClientRect();
      if (dr.top <= topbarProbe && dr.bottom >= topbarProbe) {
        topTheme = "dark";
      }
      if (dr.top <= midProbe && dr.bottom >= midProbe) {
        midTheme = "dark";
      }
    }

    for (let i = 0; i < themeSections.length; i++) {
      const r = themeSections[i].el.getBoundingClientRect();
      if (r.top <= activeProbe) {
        activeIdx = i;
      }
    }

    const maxScroll = Math.max(1, docEl.scrollHeight - vh);
    const pct = clamp01(window.scrollY / maxScroll);
    if (pct > 0.96) activeIdx = themeSections.length - 1;

    if (topbarEl) {
      const drawerOpen = document.body.classList.contains("drawer-open");
      const darkTop = !drawerOpen && topTheme === "dark";
      topbarEl.classList.toggle("km-dark", darkTop);
      document.body.classList.toggle("km-topbar-dark", darkTop);
    }

    if (lapRailState) {
      const drawerOpen = document.body.classList.contains("drawer-open");
      lapRailState.rail.classList.toggle("km-hidden", drawerOpen);

      const isDark = midTheme === "dark";
      if (isDark !== lapRailState.lastDark) {
        lapRailState.lastDark = isDark;
        lapRailState.rail.classList.toggle("km-dark", isDark);
      }

      if (!eps(pct, lapRailState.lastProg, 0.002)) {
        lapRailState.lastProg = pct;
        lapRailState.rail.style.setProperty("--lap-prog", pct.toFixed(4));
      }

      if (activeIdx !== lapRailState.lastActiveIdx) {
        lapRailState.lastActiveIdx = activeIdx;
        lapRailState.tickButtons.forEach((btn, idx) => {
          btn.classList.toggle("is-active", idx === activeIdx);
          btn.classList.toggle("is-passed", idx < activeIdx);
        });
      }
    }

    if (navIndicatorState) {
      const activeSecId = themeSections[activeIdx] ? themeSections[activeIdx].id : "";
      const expectedHref = `#${activeSecId}`;
      const matched = navIndicatorState.links.find(
        (a) => a.getAttribute("href") === expectedHref
      );
      if (matched && expectedHref !== navIndicatorState.lastActiveHref) {
        navIndicatorState.lastActiveHref = expectedHref;
        navIndicatorState.links.forEach((a) => a.classList.toggle("active", a === matched));
        navIndicatorState.reposition(false);
      } else if (!navIndicatorState.lastActiveHref && navIndicatorState.links.length) {
        navIndicatorState.links[0].classList.add("active");
        navIndicatorState.lastActiveHref = navIndicatorState.links[0].getAttribute("href");
        navIndicatorState.reposition(true);
      }
    }
  }

  /* ------------------------------------------------------------------------
     MODULE 10: Scroll-Scrubbed Section Divider Wipes
     ------------------------------------------------------------------------ */
  function initDividers() {
    const divTargets = queryUnique(
      "[data-divider-wipe]",
      "#exploreBanner, #workbenchSection, #resultsSection, #labSection, #evidenceSection"
    );

    divTargets.forEach((sec) => {
      if (sec.dataset.kmDividerInit === "1") return;
      sec.dataset.kmDividerInit = "1";
      if (!sec.hasAttribute("data-divider-wipe")) sec.setAttribute("data-divider-wipe", "");
      let line = sec.querySelector(":scope > .km-divider-line");
      if (!line) {
        line = document.createElement("div");
        line.className = "km-divider-line";
        line.setAttribute("aria-hidden", "true");
        sec.insertBefore(line, sec.firstChild);
      }
      const initP = prefersReduced ? 1 : 0;
      line.style.setProperty("--div-p", String(initP));
      if (!prefersReduced) {
        dividerItems.push({ sec, line, curP: 0, tgtP: 0, lastWritten: 0 });
      }
    });
  }

  /* ------------------------------------------------------------------------
     MODULE 11: Floating Matte-Carbon Hover Telemetry Preview Follower
     Offset strictly clear of .atlas-cursor-ring; hidden whenever dialog[open].
     ------------------------------------------------------------------------ */
  function derivePreviewMeta(el) {
    if (el.classList.contains("battery-result")) {
      const code = (el.querySelector(".catalog-id")?.textContent || "ATLAS").trim();
      const tag = (el.querySelector(".stage-tag")?.textContent || "SYSTEM").trim();
      const name = (el.querySelector("h3")?.textContent || "").trim();
      const profile = (el.querySelector(".profile-count")?.textContent || "").trim();
      return {
        code,
        tag,
        metric: profile ? `${name} · ${profile}` : name || "BATTERY SYSTEM",
      };
    }

    if (el.classList.contains("slot")) {
      const code = (el.querySelector(".slot-number")?.textContent || "SLOT").trim();
      const tag = (el.querySelector(".slot-copy p")?.textContent || "ELECTRODE").trim();
      const title = (el.querySelector("h3")?.textContent || "MATERIAL").trim();
      const chipCount = el.querySelectorAll(".chip").length;
      return {
        code: `SLOT ${code}`,
        tag,
        metric: chipCount ? `${title} · ${chipCount} SELECTED` : `${title} · CLICK TO PICK`,
      };
    }

    if (el.closest("#experiments")) {
      const code = (el.querySelector("small")?.textContent || "EXP").trim();
      const title = (el.querySelector("strong")?.textContent || "EXPERIMENT").trim();
      const active = el.getAttribute("aria-pressed") === "true";
      return {
        code,
        tag: active ? "ACTIVE" : "SWITCH",
        metric: title,
      };
    }

    const code = el.getAttribute("data-preview-code") || "TELEMETRY";
    const tag = el.getAttribute("data-preview-tag") || "ATLAS LAB";
    const metric =
      el.getAttribute("data-preview-metric") ||
      (el.querySelector("h3, strong")?.textContent || "LIVE SPEC").trim().slice(0, 44);
    return { code, tag, metric };
  }

  function computePreviewCoords(clientX, clientY, box) {
    const bw = box.offsetWidth || 236;
    const bh = box.offsetHeight || 82;
    const vw = window.innerWidth;
    const vh = window.innerHeight;

    // Generous clearance above and right of .atlas-cursor-ring.has-label (+14px, +14px..+37px)
    let x = clientX + 34;
    let y = clientY - bh - 30;

    if (x + bw > vw - 14) x = clientX - bw - 28;
    if (y < 76) y = clientY + 54;
    x = clamp(x, 12, Math.max(12, vw - bw - 12));
    y = clamp(y, 74, Math.max(74, vh - bh - 12));

    // Final collision guard against the live .atlas-cursor-ring pill rect
    const ring = document.querySelector(".atlas-cursor-ring");
    if (ring) {
      const rr = ring.getBoundingClientRect();
      const pad = 10;
      const hit =
        rr.width > 0 &&
        rr.height > 0 &&
        x < rr.right + pad &&
        x + bw > rr.left - pad &&
        y < rr.bottom + pad &&
        y + bh > rr.top - pad;
      if (hit) {
        if (rr.top - bh - 16 >= 74) {
          y = rr.top - bh - 16;
        } else if (rr.bottom + 16 + bh <= vh - 12) {
          y = rr.bottom + 16;
        } else if (rr.left - bw - 18 >= 12) {
          x = rr.left - bw - 18;
        } else {
          x = clamp(rr.right + 18, 12, Math.max(12, vw - bw - 12));
        }
      }
    }
    return { x, y };
  }

  function hideHoverPreview() {
    if (!hoverPreviewState || !hoverPreviewState.visible) return;
    hoverPreviewState.visible = false;
    hoverPreviewState.box.classList.remove("is-visible");
  }

  function bindHoverPreviewHost(host) {
    if (!hoverPreviewState || !host || host.dataset.kmPreviewInit === "1") return;
    host.dataset.kmPreviewInit = "1";

    const { box } = hoverPreviewState;

    host.addEventListener("pointerenter", (e) => {
      if (
        window.innerWidth < 1024 ||
        document.body.classList.contains("drawer-open") ||
        isAnyDialogOpen()
      ) {
        hideHoverPreview();
        return;
      }
      const meta = derivePreviewMeta(host);
      hoverPreviewState.codeEl.textContent = meta.code;
      hoverPreviewState.tagEl.textContent = meta.tag;
      hoverPreviewState.metricEl.textContent = meta.metric;

      const pos = computePreviewCoords(e.clientX, e.clientY, box);
      if (!hoverPreviewState.visible) {
        hoverPreviewState.curX = pos.x;
        hoverPreviewState.curY = pos.y;
        box.style.transform = `translate3d(${pos.x.toFixed(1)}px, ${pos.y.toFixed(1)}px, 0)`;
      }
      hoverPreviewState.tgtX = pos.x;
      hoverPreviewState.tgtY = pos.y;
      hoverPreviewState.visible = true;
      box.classList.add("is-visible");
    });

    host.addEventListener("pointermove", (e) => {
      if (isAnyDialogOpen() || document.body.classList.contains("drawer-open")) {
        hideHoverPreview();
        return;
      }
      if (!hoverPreviewState.visible) return;
      const pos = computePreviewCoords(e.clientX, e.clientY, box);
      const dx = pos.x - hoverPreviewState.tgtX;
      hoverPreviewState.tgtX = pos.x;
      hoverPreviewState.tgtY = pos.y;
      hoverPreviewState.tiltDeg = clamp(dx * 0.22, -3.5, 3.5);

      const r = host.getBoundingClientRect();
      if (r.width > 0) {
        hoverPreviewState.barP = clamp01((e.clientX - r.left) / r.width);
      }
      hoverPreviewState.coordsEl.textContent =
        `X:${String(Math.round(e.clientX)).padStart(4, "0")} · Y:${String(Math.round(e.clientY)).padStart(4, "0")}`;
    });

    host.addEventListener("pointerleave", hideHoverPreview);
  }

  function initHoverPreview() {
    if (!isFinePointer || prefersReduced) return;

    let box = document.getElementById("kmHoverPreview");
    if (!box) {
      box = document.createElement("div");
      box.id = "kmHoverPreview";
      box.className = "km-hover-preview";
      box.setAttribute("aria-hidden", "true");
      document.body.appendChild(box);
    }

    box.innerHTML =
      '<div class="km-hp-head"><span class="km-hp-dot"></span><span class="km-hp-code"></span><span class="km-hp-tag"></span></div>' +
      '<div class="km-hp-metric"></div>' +
      '<div class="km-hp-bar"><i class="km-hp-fill"></i></div>' +
      '<div class="km-hp-coords">X:0000 · Y:0000</div>';

    hoverPreviewState = {
      box,
      codeEl: box.querySelector(".km-hp-code"),
      tagEl: box.querySelector(".km-hp-tag"),
      metricEl: box.querySelector(".km-hp-metric"),
      fillEl: box.querySelector(".km-hp-fill"),
      coordsEl: box.querySelector(".km-hp-coords"),
      visible: false,
      curX: -400,
      curY: -400,
      tgtX: -400,
      tgtY: -400,
      barP: 0.5,
      tiltDeg: 0,
    };

    queryUnique(
      "[data-hover-preview]",
      ".slot, .explore-banner, .evidence > div"
    ).forEach(bindHoverPreviewHost);

    window.addEventListener("scroll", hideHoverPreview, { passive: true });
    document.addEventListener("visibilitychange", hideHoverPreview);
    document.addEventListener("click", () => {
      hideHoverPreview();
      setTimeout(syncDialogGuard, 20);
    });
  }

  /* ------------------------------------------------------------------------
     MODULE 12: Hero Drafting Grid Impulse & Inline Footer Clip-Reveal
     ------------------------------------------------------------------------ */
  let clipIO = null;

  function initDraftingGridAndFooterWipe() {
    const hero = document.querySelector("[data-hero-grid]") || document.querySelector(".intro");
    if (hero) {
      if (!hero.hasAttribute("data-hero-grid")) hero.setAttribute("data-hero-grid", "");
      if (isFinePointer && !prefersReduced) {
        hero.style.setProperty("--grid-x", "0px");
        hero.style.setProperty("--grid-y", "0px");
        hero.style.setProperty("--grid-vel", "0");
        heroGridState = {
          el: hero,
          curX: 0,
          curY: 0,
          tgtX: 0,
          tgtY: 0,
          vel: 0,
          lastClientX: 0,
          lastClientY: 0,
          hasPointer: false,
          active: false,
        };

        hero.addEventListener("pointermove", (e) => {
          if (isAnyDialogOpen()) return;
          const r = hero.getBoundingClientRect();
          if (r.width <= 0 || r.height <= 0) return;
          const nx = (e.clientX - r.left) / r.width - 0.5;
          const ny = (e.clientY - r.top) / r.height - 0.5;
          heroGridState.tgtX = nx * -20;
          heroGridState.tgtY = ny * -12;

          if (heroGridState.hasPointer) {
            const speed = Math.hypot(
              e.clientX - heroGridState.lastClientX,
              e.clientY - heroGridState.lastClientY
            );
            heroGridState.vel = clamp(heroGridState.vel + speed * 0.015, 0, 1);
          }
          heroGridState.lastClientX = e.clientX;
          heroGridState.lastClientY = e.clientY;
          heroGridState.hasPointer = true;
          heroGridState.active = true;
        });

        hero.addEventListener("pointerleave", () => {
          heroGridState.tgtX = 0;
          heroGridState.tgtY = 0;
          heroGridState.hasPointer = false;
        });
      }
    }

    queryUnique(
      "[data-dark-grid]",
      "#workbenchSection, #exploreBanner, body.explore-page .lab-heading, body.explore-page .conclusion"
    ).forEach((sec) => {
      if (!sec.hasAttribute("data-dark-grid")) sec.setAttribute("data-dark-grid", "");
    });

    const clipNodes = queryUnique("[data-clip-reveal]");
    if (prefersReduced) {
      clipNodes.forEach((el) => el.classList.add("km-in"));
      return;
    }

    clipIO = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add("km-in");
            if (clipIO) clipIO.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.05 }
    );

    clipNodes.forEach((el) => {
      if (el.dataset.kmClipInit === "1") return;
      el.dataset.kmClipInit = "1";
      clipRevealItems.push(el);
      clipIO.observe(el);
    });
  }

  /* ------------------------------------------------------------------------
     Visibility Sweep Safety Net (zero stuck opacity-0 elements!)
     ------------------------------------------------------------------------ */
  function sweepVisibleReveals() {
    if (!introReleased && !prefersReduced) return;
    const vh = window.innerHeight + 90;

    for (let i = 0; i < kineticTexts.length; i++) {
      const el = kineticTexts[i];
      if (el.classList.contains("km-in")) continue;
      if (el.getBoundingClientRect().top < vh) {
        el.classList.add("km-in");
        if (kineticIO) kineticIO.unobserve(el);
      }
    }

    for (let i = 0; i < curtainItems.length; i++) {
      const it = curtainItems[i];
      if (!it.el.isConnected || it.triggered) continue;
      if (it.el.getBoundingClientRect().top < vh) {
        it.triggered = true;
        it.el.classList.add("km-curtain-in", "in-view", "km-in");
        if (curtainIO) curtainIO.unobserve(it.el);
      }
    }

    document.querySelectorAll(".battery-result:not(.in-view), .eyebrow:not(.in-view)").forEach((el) => {
      if (el.getBoundingClientRect().top < vh) {
        el.classList.add("in-view", "km-in");
      }
    });

    for (let i = 0; i < staggerContainers.length; i++) {
      const box = staggerContainers[i];
      if (box.classList.contains("drawer-link-list") || box.classList.contains("km-in")) continue;
      if (box.getBoundingClientRect().top < vh) {
        box.classList.add("km-in");
        Array.from(box.children).forEach((child) => child.classList.add("km-in"));
        if (staggerIO) staggerIO.unobserve(box);
      }
    }

    for (let i = 0; i < countupItems.length; i++) {
      const model = countupItems[i];
      if (model.started || !model.el.isConnected) continue;
      if (model.el.getBoundingClientRect().top < vh) {
        triggerCounterModel(model);
      }
    }

    for (let i = 0; i < clipRevealItems.length; i++) {
      const el = clipRevealItems[i];
      if (el.classList.contains("km-in")) continue;
      if (el.getBoundingClientRect().top < vh) {
        el.classList.add("km-in");
        if (clipIO) clipIO.unobserve(el);
      }
    }
  }

  /* ------------------------------------------------------------------------
     UNIFIED 60FPS PHYSICS LOOP (Batched DOM Reads -> Batched DOM Writes)
     ------------------------------------------------------------------------ */
  let lastFrameTime = performance.now();

  function tick(now) {
    requestAnimationFrame(tick);
    if (document.hidden) return;

    const dt = clamp((now - lastFrameTime) / 16.6667, 0.25, 2.5);
    lastFrameTime = now;

    const vh = window.innerHeight || 900;
    const scrollY = window.scrollY;
    const scrollDelta = scrollY - lastScrollY;
    lastScrollY = scrollY;

    if (Math.abs(scrollDelta) > 0.1) {
      targetScrollVel = clamp(scrollDelta / 44, -1, 1);
      scrollActivityUntil = now + 900;
    } else {
      targetScrollVel = 0;
    }

    const velRate = 1 - Math.pow(1 - (targetScrollVel === 0 ? 0.12 : 0.22), dt);
    smoothScrollVel = lerp(smoothScrollVel, targetScrollVel, velRate);
    if (Math.abs(smoothScrollVel) < 0.002 && targetScrollVel === 0) {
      smoothScrollVel = 0;
    }

    const scrollActive = now < scrollActivityUntil || Math.abs(smoothScrollVel) > 0.001;

    /* ===== PHASE 1: BATCHED DOM READS ===== */
    if (scrollActive) {
      for (let i = 0; i < parallaxItems.length; i++) {
        const it = parallaxItems[i];
        const r = it.el.getBoundingClientRect();
        if (r.bottom < -120 || r.top > vh + 120) continue;
        const norm = clamp((r.top + r.height * 0.5 - vh * 0.5) / (vh * 0.75), -1, 1);
        it.tgtPy = norm * it.speed;
      }

      for (let i = 0; i < watermarkItems.length; i++) {
        const it = watermarkItems[i];
        if (!it.host) continue;
        const r = it.host.getBoundingClientRect();
        if (r.bottom < -160 || r.top > vh + 160) continue;
        const progress = clamp(
          (vh * 0.5 - (r.top + r.height * 0.5)) / (vh * 0.75 + r.height * 0.5),
          -1,
          1
        );
        it.tgtWx = progress * it.range;
      }

      for (let i = 0; i < curtainItems.length; i++) {
        const it = curtainItems[i];
        if (!it.el.isConnected || it.curP >= 0.999) continue;
        if (it.triggered) {
          it.tgtP = 1;
        } else {
          const r = it.el.getBoundingClientRect();
          if (r.top < vh * 0.98) {
            const p = clamp01((vh * 0.98 - r.top) / (vh * 0.36));
            if (p > it.tgtP) it.tgtP = p;
          }
        }
      }

      for (let i = 0; i < dividerItems.length; i++) {
        const it = dividerItems[i];
        const r = it.sec.getBoundingClientRect();
        if (r.top < vh * 1.05 && r.bottom > -80) {
          it.tgtP = clamp01((vh * 0.95 - r.top) / (vh * 0.65));
        } else if (r.top <= 0) {
          it.tgtP = 1;
        }
      }
    }

    /* ===== PHASE 2: BATCHED DOM WRITES ===== */
    if (lastWrittenScrollVel === null || !eps(smoothScrollVel, lastWrittenScrollVel, 0.0015)) {
      lastWrittenScrollVel = smoothScrollVel;
      docEl.style.setProperty("--scroll-vel", smoothScrollVel.toFixed(4));
    }

    const smoothK = 1 - Math.pow(1 - 0.14, dt);

    for (let i = 0; i < parallaxItems.length; i++) {
      const it = parallaxItems[i];
      it.curPy = eps(it.curPy, it.tgtPy, 0.04) ? it.tgtPy : lerp(it.curPy, it.tgtPy, smoothK);
      if (!eps(it.curPy, it.lastWritten, 0.05)) {
        it.lastWritten = it.curPy;
        it.el.style.setProperty("--py", `${it.curPy.toFixed(2)}px`);
      }
    }

    for (let i = 0; i < watermarkItems.length; i++) {
      const it = watermarkItems[i];
      it.curWx = eps(it.curWx, it.tgtWx, 0.08) ? it.tgtWx : lerp(it.curWx, it.tgtWx, smoothK);
      if (!eps(it.curWx, it.lastWritten, 0.1)) {
        it.lastWritten = it.curWx;
        it.el.style.setProperty("--wx", `${it.curWx.toFixed(1)}px`);
      }
    }

    const curtainK = 1 - Math.pow(1 - 0.16, dt);
    for (let i = 0; i < curtainItems.length; i++) {
      const it = curtainItems[i];
      if (!it.el.isConnected || it.curP >= 1) continue;
      if (it.triggered) it.tgtP = 1;
      it.curP = eps(it.curP, it.tgtP, 0.004) ? it.tgtP : lerp(it.curP, it.tgtP, curtainK);
      if (!eps(it.curP, it.lastWritten, 0.004) || (it.curP === 1 && it.lastWritten !== 1)) {
        it.lastWritten = it.curP;
        it.el.style.setProperty("--reveal-p", it.curP.toFixed(3));
      }
    }

    for (let i = 0; i < dividerItems.length; i++) {
      const it = dividerItems[i];
      it.curP = eps(it.curP, it.tgtP, 0.003) ? it.tgtP : lerp(it.curP, it.tgtP, smoothK);
      if (!eps(it.curP, it.lastWritten, 0.004)) {
        it.lastWritten = it.curP;
        it.line.style.setProperty("--div-p", it.curP.toFixed(3));
      }
    }

    const tiltK = 1 - Math.pow(1 - 0.14, dt);
    for (let i = 0; i < tiltItems.length; i++) {
      const it = tiltItems[i];
      if (!it.active || !it.el.isConnected) continue;

      it.curRx = lerp(it.curRx, it.tgtRx, tiltK);
      it.curRy = lerp(it.curRy, it.tgtRy, tiltK);
      it.curMx = lerp(it.curMx, it.tgtMx, tiltK);
      it.curMy = lerp(it.curMy, it.tgtMy, tiltK);

      if (!it.hovering && Math.abs(it.curRx) < 0.02 && Math.abs(it.curRy) < 0.02) {
        it.curRx = 0;
        it.curRy = 0;
        it.active = false;
        it.el.classList.remove("km-tilting");
      }

      it.el.style.setProperty("--rx", `${it.curRx.toFixed(2)}deg`);
      it.el.style.setProperty("--ry", `${it.curRy.toFixed(2)}deg`);
      it.el.style.setProperty("--mx", `${it.curMx.toFixed(1)}%`);
      it.el.style.setProperty("--my", `${it.curMy.toFixed(1)}%`);
    }

    // 2nd-order harmonic spring magnetic pull
    for (let i = 0; i < magneticItems.length; i++) {
      const it = magneticItems[i];
      if (!it.active || !it.el.isConnected) continue;

      const fx = (it.tgtX - it.curX) * 0.19;
      const fy = (it.tgtY - it.curY) * 0.19;
      it.velX = (it.velX + fx * dt) * Math.pow(0.72, dt);
      it.velY = (it.velY + fy * dt) * Math.pow(0.72, dt);
      it.curX += it.velX * dt;
      it.curY += it.velY * dt;

      const settled =
        it.tgtX === 0 &&
        it.tgtY === 0 &&
        Math.abs(it.curX) < 0.05 &&
        Math.abs(it.curY) < 0.05 &&
        Math.abs(it.velX) < 0.05 &&
        Math.abs(it.velY) < 0.05;

      if (settled) {
        it.curX = 0;
        it.curY = 0;
        it.velX = 0;
        it.velY = 0;
        it.active = false;
        it.el.style.removeProperty("transform");
      } else {
        it.el.style.setProperty(
          "transform",
          `translate3d(${it.curX.toFixed(2)}px, ${it.curY.toFixed(2)}px, 0)`,
          "important"
        );
      }
    }

    // Floating hover telemetry preview follower
    if (hoverPreviewState && hoverPreviewState.visible) {
      if (isAnyDialogOpen()) {
        hideHoverPreview();
      } else {
        const hp = hoverPreviewState;
        const followK = 1 - Math.pow(1 - 0.2, dt);
        hp.curX = lerp(hp.curX, hp.tgtX, followK);
        hp.curY = lerp(hp.curY, hp.tgtY, followK);
        hp.tiltDeg = lerp(hp.tiltDeg, 0, followK);

        hp.box.style.transform = `translate3d(${hp.curX.toFixed(1)}px, ${hp.curY.toFixed(1)}px, 0) rotate(${hp.tiltDeg.toFixed(2)}deg)`;
        hp.fillEl.style.transform = `scaleX(${(0.18 + hp.barP * 0.82).toFixed(3)})`;
      }
    }

    // Hero drafting grid pointer-velocity impulse
    if (heroGridState && heroGridState.active) {
      const hg = heroGridState;
      const gk = 1 - Math.pow(1 - 0.1, dt);
      hg.curX = lerp(hg.curX, hg.tgtX, gk);
      hg.curY = lerp(hg.curY, hg.tgtY, gk);
      hg.vel *= Math.pow(0.9, dt);
      if (hg.vel < 0.005) hg.vel = 0;

      hg.el.style.setProperty("--grid-x", `${hg.curX.toFixed(2)}px`);
      hg.el.style.setProperty("--grid-y", `${hg.curY.toFixed(2)}px`);
      hg.el.style.setProperty("--grid-vel", hg.vel.toFixed(3));

      if (
        !hg.hasPointer &&
        Math.abs(hg.curX) < 0.05 &&
        Math.abs(hg.curY) < 0.05 &&
        hg.vel === 0
      ) {
        hg.curX = 0;
        hg.curY = 0;
        hg.active = false;
        hg.el.style.setProperty("--grid-x", "0px");
        hg.el.style.setProperty("--grid-y", "0px");
        hg.el.style.setProperty("--grid-vel", "0");
      }
    }

    // Active motorsport odometer counters (byte-exact originalHTML snap at t=1)
    if (activeCounters.size > 0) {
      activeCounters.forEach((model) => {
        if (!model.el.isConnected) {
          activeCounters.delete(model);
          return;
        }
        const p = (now - model.startTime) / model.duration;
        if (model.onWriteStart) model.onWriteStart();
        if (p >= 1) {
          model.el.innerHTML = model.originalHTML;
          model.el.classList.remove("km-counting");
          activeCounters.delete(model);
          if (model.onFinish) model.onFinish();
        } else {
          renderCounter(model, p);
        }
        if (model.onWriteEnd) model.onWriteEnd();
      });
    }
  }

  /* ------------------------------------------------------------------------
     Boot & Global Listeners
     ------------------------------------------------------------------------ */
  function onScroll() {
    scrollActivityUntil = performance.now() + 750;
    syncNavThemeAndRail();
    sweepVisibleReveals();
  }

  function onResize() {
    scrollActivityUntil = performance.now() + 500;
    syncNavThemeAndRail();
    if (navIndicatorState) navIndicatorState.reposition(true);
  }

  function boot() {
    docEl.classList.add("km-js-ready");

    initDialogGuard();
    watchPreloader();
    initNavThemeAndLapRail();
    initKineticText();
    initCurtains();
    initParallaxAndWatermarks();
    initTiltAndGridFocus();
    initHoverPreview();
    initStaggerAndDynamicObservers();
    initMagneticControls();
    initCountersAndPulses();
    initDividers();
    initDraftingGridAndFooterWipe();
    runAfterIntro(sweepVisibleReveals);

    if (drawerEl) {
      new MutationObserver(() => {
        syncNavThemeAndRail();
        if (drawerEl.classList.contains("is-open")) hideHoverPreview();
      }).observe(drawerEl, { attributes: true, attributeFilter: ["class"] });
    }

    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onResize, { passive: true });
    window.addEventListener("hashchange", () => setTimeout(onScroll, 80));

    if (!prefersReduced) {
      scrollActivityUntil = performance.now() + 900;
      lastFrameTime = performance.now();
      requestAnimationFrame(tick);
    }
  }

  window.AtlasKineticMotion = {
    version: "2.0",
    refresh: () => {
      onResize();
      onScroll();
    },
    getScrollVel: () => smoothScrollVel,
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot, { once: true });
  } else {
    boot();
  }
})();
