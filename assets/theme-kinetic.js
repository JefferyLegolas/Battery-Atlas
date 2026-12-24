/* ============================================================================
   BATTERY ATLAS · UNIFIED KINETIC INTERACTION ENGINE
   Powers: Lime Curtain Preloader, Scroll Progress + Menu Ring, Fullscreen
   Editorial Drawer, Hero Topographic Parallax, Scroll-Velocity Marquee,
   Rolling Split-Char CTAs, Staggered Dynamic Card Reveals, Precision Reticle
   Cursor, Magnetic Buttons, and Scroll-Drawn Footer Waveform Signature.
   ============================================================================ */
(() => {
  "use strict";
  const prefersReduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const isLocal = ["localhost", "127.0.0.1", ""].includes(window.location.hostname);
  const inGitWork = window.location.pathname.includes("/_git_work/");

  // 1. Resolve cross-site links cleanly across local preview & GitHub Pages
  const hubBase = isLocal
    ? (inGitWork ? "../../jefferylegolas.github.io/index.html" : "../jefferylegolas.github.io/index.html")
    : "https://jefferylegolas.github.io/";
  const batLabUrl = isLocal
    ? (inGitWork ? "../../lithium-battery-thesis/index.html" : "../lithium-battery-thesis/index.html")
    : "https://jefferylegolas.github.io/lithium-battery-thesis/";
  const ganLabUrl = isLocal
    ? (inGitWork ? "../../gan-schottky-radiation-detector/index.html" : "../gan-schottky-radiation-detector/index.html")
    : "https://jefferylegolas.github.io/gan-schottky-radiation-detector/";

  document.querySelectorAll("[data-hub-link]").forEach((el) => {
    const k = el.getAttribute("data-hub-link");
    if (k === "hub") el.setAttribute("href", hubBase);
    if (k === "battery") el.setAttribute("href", batLabUrl);
    if (k === "gan") el.setAttribute("href", ganLabUrl);
  });

  // 2. Fast Kinetic Lime Curtain Preloader (skips automatically within same session)
  (function initPreloader() {
    const pre = document.getElementById("atlasPreloader");
    const pctEl = document.getElementById("atlasPrePct");
    const fillEl = document.getElementById("atlasPreFill");
    if (!pre) return;
    if (prefersReduced || sessionStorage.getItem("ts_atlas_intro") === "1") {
      pre.classList.add("is-done");
      return;
    }
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      sessionStorage.setItem("ts_atlas_intro", "1");
      pre.classList.add("is-done");
    };
    pre.addEventListener("click", finish);
    const t0 = performance.now();
    const dur = 500;
    function step(now) {
      if (done) return;
      const p = Math.min(1, (now - t0) / dur);
      const n = Math.round((1 - Math.pow(1 - p, 3)) * 100);
      if (pctEl) pctEl.textContent = `${String(n).padStart(3, "0")}%`;
      if (fillEl) fillEl.style.width = `${n}%`;
      if (p < 1) requestAnimationFrame(step);
      else setTimeout(finish, 80);
    }
    requestAnimationFrame(step);
  })();

  // 3. Rolling Split-Character Hover Engine
  if (!prefersReduced) {
    document.querySelectorAll("[data-split-hover]").forEach((el) => {
      const text = el.textContent.trim();
      if (!text) return;
      const wrap = document.createElement("span");
      wrap.className = "split-wrap";
      Array.from(text).forEach((ch, idx) => {
        const sp = document.createElement("span");
        sp.className = "split-char";
        sp.style.setProperty("--ci", idx);
        sp.setAttribute("data-ch", ch === " " ? "\u00A0" : ch);
        sp.textContent = ch === " " ? "\u00A0" : ch;
        wrap.appendChild(sp);
      });
      el.innerHTML = "";
      el.appendChild(wrap);
    });
  }

  // 4. Fullscreen Dark-Olive Editorial Navigation Drawer
  const menuBtn = document.getElementById("atlasMenuBtn");
  const drawer = document.getElementById("atlasDrawer");
  const drawerItems = document.querySelectorAll(".drawer-item");
  const specCards = document.querySelectorAll(".drawer-spec-card");

  function toggleDrawer(open) {
    if (!drawer || !menuBtn) return;
    document.body.classList.toggle("drawer-open", open);
    drawer.classList.toggle("is-open", open);
    drawer.setAttribute("aria-hidden", String(!open));
    menuBtn.setAttribute("aria-expanded", String(open));
  }
  if (menuBtn && drawer) {
    menuBtn.addEventListener("click", () => toggleDrawer(!drawer.classList.contains("is-open")));
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && drawer.classList.contains("is-open")) toggleDrawer(false);
    });
    drawerItems.forEach((item) => {
      const activate = () => {
        drawerItems.forEach((d) => d.classList.remove("active"));
        item.classList.add("active");
        const target = item.getAttribute("data-spec");
        specCards.forEach((c) => c.classList.toggle("active", c.getAttribute("data-spec-card") === target));
      };
      item.addEventListener("mouseenter", activate);
      item.addEventListener("focus", activate);
      item.addEventListener("click", () => {
        toggleDrawer(false);
        if (item.getAttribute("data-open-compare") === "true") {
          const cmpBtn = document.querySelector("[data-compare]");
          if (cmpBtn) cmpBtn.click();
          else {
            const dlg = document.getElementById("compareDialog");
            if (dlg && typeof dlg.showModal === "function") dlg.showModal();
          }
        }
      });
    });
  }

  // 5. Scroll Telemetry: Top Progress Bar, Square Menu SVG Ring, Footer Waveform Signature
  const scrollBar = document.createElement("div");
  scrollBar.className = "atlas-scroll-bar";
  document.body.appendChild(scrollBar);

  const menuRingFill = document.getElementById("atlasMenuRing");
  const statPct = document.getElementById("atlasScrollPct");
  const footerSigPath = document.getElementById("atlasFooterSig");
  const footerEl = document.querySelector("footer");
  const heroTopo = document.getElementById("atlasHeroTopo");

  const sigLen = footerSigPath ? footerSigPath.getTotalLength() : 0;
  if (footerSigPath) {
    footerSigPath.style.strokeDasharray = sigLen;
    footerSigPath.style.strokeDashoffset = sigLen;
  }

  let lastScrollY = window.scrollY;
  let scrollVelocity = 0;

  function onScroll() {
    const y = window.scrollY;
    scrollVelocity = scrollVelocity * 0.85 + (y - lastScrollY) * 0.15;
    lastScrollY = y;

    const maxS = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
    const pct = Math.min(1, Math.max(0, y / maxS));

    scrollBar.style.width = `${(pct * 100).toFixed(1)}%`;
    if (menuRingFill) menuRingFill.style.strokeDashoffset = `${(148 * (1 - pct)).toFixed(1)}`;
    if (statPct) statPct.textContent = `${String(Math.round(pct * 100)).padStart(2, "0")}%`;

    if (footerEl && footerSigPath) {
      const fr = footerEl.getBoundingClientRect();
      const fprog = Math.min(1, Math.max(0, (window.innerHeight - fr.top) / (fr.height + 110)));
      footerSigPath.style.strokeDashoffset = `${(sigLen * (1 - fprog)).toFixed(1)}`;
    }
  }
  window.addEventListener("scroll", onScroll, { passive: true });
  onScroll();

  // 6. Scroll-Velocity Kinetic Marquee
  const mqTrack = document.getElementById("atlasMarqueeTrack");
  if (mqTrack && !prefersReduced) {
    let mqX = 0;
    let paused = false;
    mqTrack.parentElement.addEventListener("mouseenter", () => { paused = true; });
    mqTrack.parentElement.addEventListener("mouseleave", () => { paused = false; });
    function tickMq() {
      const seqW = mqTrack.firstElementChild ? mqTrack.firstElementChild.offsetWidth : 900;
      const spd = (paused ? 0.25 : 0.85) + Math.min(4.2, Math.abs(scrollVelocity) * 0.26);
      mqX -= spd;
      if (Math.abs(mqX) >= seqW) mqX += seqW;
      const skew = Math.max(-4.5, Math.min(4.5, -scrollVelocity * 0.12));
      mqTrack.style.transform = `translate3d(${mqX.toFixed(1)}px, 0, 0) skewX(${skew.toFixed(2)}deg)`;
      scrollVelocity *= 0.92;
      requestAnimationFrame(tickMq);
    }
    requestAnimationFrame(tickMq);
  }

  // 7. Wipe-Bar Eyebrows + Dynamic Staggered Card Reveals (handles live filter re-renders!)
  const revealObs = new IntersectionObserver(
    (entries) => {
      entries.forEach((en) => {
        if (en.isIntersecting) {
          en.target.classList.add("in-view");
          revealObs.unobserve(en.target);
        }
      });
    },
    { threshold: 0.02, rootMargin: "90px 0px 90px 0px" }
  );

  function bindReveals(scope = document) {
    if (prefersReduced) return;
    scope.querySelectorAll(".eyebrow").forEach((el) => {
      if (!el.classList.contains("in-view")) revealObs.observe(el);
    });
    const cards = Array.from(scope.querySelectorAll(".battery-result"));
    cards.forEach((card, idx) => {
      card.setAttribute("data-cursor", "INSPECT ↗");
      if (!card.classList.contains("in-view")) {
        card.classList.add("kinetic-card");
        card.style.transitionDelay = `${Math.min(idx % 6, 5) * 45}ms`;
        if (card.getBoundingClientRect().top < window.innerHeight + 90) {
          requestAnimationFrame(() => card.classList.add("in-view"));
        } else {
          revealObs.observe(card);
        }
      }
    });
  }

  bindReveals(document);
  const resultGrid = document.getElementById("resultGrid");
  if (resultGrid) {
    new MutationObserver(() => bindReveals(resultGrid)).observe(resultGrid, { childList: true });
  }
  window.addEventListener("scroll", () => {
    const vh = window.innerHeight + 90;
    document.querySelectorAll(".kinetic-card:not(.in-view), .eyebrow:not(.in-view)").forEach((el) => {
      if (el.getBoundingClientRect().top < vh) {
        el.classList.add("in-view");
        revealObs.unobserve(el);
      }
    });
  }, { passive: true });

  // 8. Desktop Precision Reticle Cursor, Magnetic Pull & Hero Topographic Parallax
  if (window.matchMedia("(hover: hover) and (pointer: fine)").matches && !prefersReduced) {
    const dot = document.createElement("div");
    dot.className = "atlas-cursor-dot";
    const ring = document.createElement("div");
    ring.className = "atlas-cursor-ring";
    const lbl = document.createElement("span");
    ring.appendChild(lbl);
    document.body.append(dot, ring);

    let mx = -100, my = -100, rx = -100, ry = -100;
    const hideCursorBadge = () => {
      lbl.textContent = "";
      ring.classList.remove("has-label");
    };
    const hideCursorAll = () => {
      hideCursorBadge();
      dot.style.opacity = "0";
      ring.style.opacity = "0";
    };

    window.addEventListener("mousemove", (e) => {
      if (document.querySelector("dialog[open]")) {
        hideCursorAll();
        return;
      }
      dot.style.opacity = "1";
      ring.style.opacity = "1";
      mx = e.clientX; my = e.clientY;
      dot.style.transform = `translate3d(${mx - 3.5}px, ${my - 3.5}px, 0)`;

      if (heroTopo && window.scrollY < window.innerHeight) {
        const px = ((mx / window.innerWidth) - 0.5) * -16;
        const py = ((my / window.innerHeight) - 0.5) * -10;
        heroTopo.style.transform = `translate3d(${px.toFixed(1)}px, ${py.toFixed(1)}px, 0)`;
      }

      const overDark = e.target.closest(".workbench, .explore-banner, .atlas-marquee, .atlas-drawer, footer, .conclusion");
      dot.classList.toggle("on-dark", Boolean(overDark));
      ring.classList.toggle("on-dark", Boolean(overDark));

      const host = e.target.closest("[data-cursor]");
      if (host) {
        lbl.textContent = host.getAttribute("data-cursor");
        ring.classList.add("has-label");
      } else {
        hideCursorBadge();
      }
    });

    window.addEventListener("scroll", hideCursorBadge, { passive: true });
    document.addEventListener("click", () => {
      hideCursorBadge();
      setTimeout(() => {
        if (document.querySelector("dialog[open]")) hideCursorAll();
      }, 20);
    });
    document.addEventListener("mouseleave", hideCursorAll);

    (function loopRing() {
      rx += (mx - rx) * 0.22;
      ry += (my - ry) * 0.22;
      if (ring.classList.contains("has-label")) {
        ring.style.transform = `translate3d(${(rx + 14).toFixed(1)}px, ${(ry + 14).toFixed(1)}px, 0)`;
      } else {
        const rw = ring.offsetWidth / 2;
        const rh = ring.offsetHeight / 2;
        ring.style.transform = `translate3d(${(rx - rw).toFixed(1)}px, ${(ry - rh).toFixed(1)}px, 0)`;
      }
      requestAnimationFrame(loopRing);
    })();

    document.querySelectorAll(".magnetic, .hub-back-pill, .explore-banner-cta, .menu-square").forEach((btn) => {
      btn.addEventListener("mousemove", (e) => {
        const r = btn.getBoundingClientRect();
        const dx = ((e.clientX - r.left) / r.width - 0.5) * 8;
        const dy = ((e.clientY - r.top) / r.height - 0.5) * 6;
        btn.style.transform = `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0)`;
      });
      btn.addEventListener("mouseleave", () => { btn.style.transform = ""; });
    });
  }
})();
