(() => {
  "use strict";

  /* ------------------------------------------------------------------------ */
  /* Config                                                                   */
  /* ------------------------------------------------------------------------ */

  const TARGET_SELECTORS = [
    ".tag-chip",
    ".count-item",
    ".icon-badge",
    ".card-link",
    ".filter-pill",
    ".sync-badge",
    ".brand-handle",
    ".brand-location",
    ".theme-toggle",
    ".pup-caption",
    ".card-title",
    ".card-meta",
    ".btn-primary",
    ".hero-stats",
    "#hero-heading",
    "#projects-heading",
    ".card-description",
    ".hero-bio",
    ".site-footer a",
    ".site-footer span",
    ".project-card",
  ].join(",");

  const MOVEMENT_KEYS = new Set([
    "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "KeyW", "KeyA", "KeyS", "KeyD",
  ]);
  const MAX_CLUMP_NODES = 26;
  const MAX_RADIUS = 165;
  const CARD_EAT_RADIUS = 68;
  const CORE_BASE_DIAMETER = 168;
  const FINALE_RATIO = 0.94;
  const FINALE_REMAINING_MAX = 2;
  const SVG_NS = "http://www.w3.org/2000/svg";

  const VERDICTS = [
    (judge) => `Adequate. ${judge} expects larger next time.`,
    () => "Not bad. A bit lumpy, perhaps, but it will shine.",
    (judge) => `Passable work. ${judge} is mildly impressed.`,
    (judge) => `A fine clump. ${judge} approves.`,
  ];

  const COPY_PROPS = [
    "color",
    "backgroundColor",
    "borderTopWidth",
    "borderRightWidth",
    "borderBottomWidth",
    "borderLeftWidth",
    "borderTopStyle",
    "borderRightStyle",
    "borderBottomStyle",
    "borderLeftStyle",
    "borderTopColor",
    "borderRightColor",
    "borderBottomColor",
    "borderLeftColor",
    "borderRadius",
    "fontFamily",
    "fontSize",
    "fontWeight",
    "lineHeight",
    "paddingTop",
    "paddingRight",
    "paddingBottom",
    "paddingLeft",
    "letterSpacing",
    "whiteSpace",
  ];

  let state = null;

  function isActive() {
    return state !== null;
  }

  /* ------------------------------------------------------------------------ */
  /* Targets                                                                  */
  /* ------------------------------------------------------------------------ */

  function measureTarget(target, scrollX, scrollY) {
    const rect = target.el.getBoundingClientRect();
    target.left = rect.left + scrollX;
    target.top = rect.top + scrollY;
    target.right = target.left + rect.width;
    target.bottom = target.top + rect.height;
    target.cx = target.left + rect.width / 2;
    target.cy = target.top + rect.height / 2;
    target.w = rect.width;
    target.h = rect.height;
    target.area = rect.width * rect.height;
    target.size = Math.sqrt(target.area);
  }

  function collectTargets(shell) {
    const cards = new Map();
    const targets = [];
    const { scrollX, scrollY } = window;
    for (const el of shell.querySelectorAll(TARGET_SELECTORS)) {
      const isCard = el.classList.contains("project-card");
      const target = { el, isCard, eaten: false };
      measureTarget(target, scrollX, scrollY);
      if (target.w < 4 || target.h < 4) continue;

      if (isCard) {
        target.children = [];
        cards.set(el, target);
      } else {
        cards.get(el.closest(".project-card"))?.children.push(target);
      }
      targets.push(target);
    }
    return targets;
  }

  function refreshGeometry() {
    if (!state || state.phase !== "playing") return;
    const { scrollX, scrollY } = window;
    const { clientWidth, clientHeight } = document.documentElement;
    state.docWidth = clientWidth;
    state.docHeight = Math.max(document.body.offsetHeight, clientHeight);
    for (const target of state.targets) {
      if (!target.eaten) measureTarget(target, scrollX, scrollY);
    }
    state.layer.style.width = `${state.docWidth}px`;
    state.layer.style.height = `${state.docHeight}px`;
    wake();
  }

  /* ------------------------------------------------------------------------ */
  /* Cloning & Clump                                                          */
  /* ------------------------------------------------------------------------ */

  function stripIds(root) {
    if (root.hasAttribute && root.hasAttribute("id")) {
      root.removeAttribute("id");
    }
    const withIds = root.querySelectorAll("[id]");
    for (const node of withIds) {
      node.removeAttribute("id");
    }
  }

  function copyEssentialStyles(target, destEl) {
    const srcEl = target.el;
    const cs = window.getComputedStyle(srcEl);
    for (const prop of COPY_PROPS) {
      destEl.style[prop] = cs[prop];
    }
    if (srcEl.classList.contains("project-card")) {
      const accent = cs.getPropertyValue("--card-accent").trim();
      const tint = cs.getPropertyValue("--card-tint").trim();
      if (accent) destEl.style.setProperty("--card-accent", accent);
      if (tint) destEl.style.setProperty("--card-tint", tint);
    }
    if (
      srcEl.classList.contains("project-card") ||
      srcEl.classList.contains("card-description") ||
      srcEl.classList.contains("hero-bio")
    ) {
      destEl.style.width = `${Math.round(target.w)}px`;
    }
  }

  function createPickup(target, hitAngle) {

    const clone = target.el.cloneNode(true);
    stripIds(clone);
    clone.classList.remove("katamari-eaten");
    const hiddenDescendants = clone.querySelectorAll(".katamari-eaten");
    for (const node of hiddenDescendants) {
      node.classList.remove("katamari-eaten");
    }
    copyEssentialStyles(target, clone);
    clone.style.margin = "0";
    clone.style.pointerEvents = "none";
    clone.style.animation = "none";
    clone.style.boxShadow = "none";
    clone.style.transition = "none";

    const maxDim = Math.max(target.w, target.h, 1);
    const scale = Math.min(1, 130 / maxDim);

    const localAngle = hitAngle - state.angle;
    const attachRadius = state.radius * (0.65 + Math.random() * 0.28);
    const ox = Math.cos(localAngle) * attachRadius;
    const oy = Math.sin(localAngle) * attachRadius;
    const tilt = (Math.random() - 0.5) * 0.9 + localAngle * 0.25;

    const wrapper = document.createElement("div");
    wrapper.className = "katamari-stuck";
    wrapper.style.transform = `translate3d(${ox.toFixed(1)}px, ${oy.toFixed(
      1
    )}px, 0) translate(-50%, -50%) rotate(${tilt.toFixed(3)}rad) scale(${scale.toFixed(
      3
    )})`;
    wrapper.appendChild(clone);

    return wrapper;
  }

  /* ------------------------------------------------------------------------ */
  /* HUD & Rendering                                                          */
  /* ------------------------------------------------------------------------ */

  function makeEl(tag, className, text) {
    const el = document.createElement(tag);
    if (className) el.className = className;
    if (text !== undefined) el.textContent = text;
    return el;
  }

  function makeSep() {
    const sep = makeEl("span", "katamari-hud-sep", "·");
    sep.setAttribute("aria-hidden", "true");
    return sep;
  }

  function updateHud() {
    if (!state) return;
    const cm = ((state.radius * 2) / 10).toFixed(1);
    state.hudSizeEl.textContent = `${cm} cm`;
    state.hudCountEl.textContent = `${state.eatenCount} / ${state.totalTargets}`;
  }

  function createStarSvg() {
    const svg = document.createElementNS(SVG_NS, "svg");
    svg.setAttribute("viewBox", "0 0 120 72");
    svg.setAttribute("class", "katamari-star-svg");
    svg.setAttribute("aria-hidden", "true");

    const addPath = (d, cls) => {
      const p = document.createElementNS(SVG_NS, "path");
      p.setAttribute("d", d);
      p.setAttribute("class", cls);
      svg.appendChild(p);
    };

    // Main 4-point star
    addPath(
      "M60 6 L66 28 L88 34 L66 40 L60 62 L54 40 L32 34 L54 28 Z",
      "star-main"
    );
    // Small twinkling accent stars
    addPath(
      "M22 18 L24 24 L30 26 L24 28 L22 34 L20 28 L14 26 L20 24 Z",
      "star-spark star-spark-1"
    );
    addPath(
      "M98 14 L100 20 L106 22 L100 24 L98 30 L96 24 L90 22 L96 20 Z",
      "star-spark star-spark-2"
    );
    addPath(
      "M92 48 L93.5 52.5 L98 54 L93.5 55.5 L92 60 L90.5 55.5 L86 54 L90.5 52.5 Z",
      "star-spark star-spark-3"
    );

    return svg;
  }

  function showFinaleCard(finalCm, elapsedSec) {
    if (!state || state.phase !== "finale") return;

    const judge = state.otherPup;
    const verdictFn = VERDICTS[Math.floor(Math.random() * VERDICTS.length)];
    const verdict = verdictFn(judge.name);

    const overlay = makeEl("dialog");
    overlay.id = "katamari-finale";
    overlay.setAttribute("aria-labelledby", "katamari-verdict-title");
    overlay.setAttribute("aria-describedby", "katamari-verdict-text");

    const starWrap = makeEl("div", "katamari-star-wrap");
    starWrap.append(
      createStarSvg(),
      makeEl("p", "katamari-star-label", "a new star in the sky")
    );

    const card = makeEl("div", "katamari-verdict-card");

    const judgeImg = makeEl("img", "katamari-judge-img");
    judgeImg.src = judge.src;
    judgeImg.alt = judge.alt || judge.name;
    judgeImg.width = 64;
    judgeImg.height = 64;
    judgeImg.draggable = false;

    const title = makeEl("h2", "katamari-verdict-title", `${judge.name}'s verdict`);
    title.id = "katamari-verdict-title";

    const verdictEl = makeEl("p", "katamari-verdict-text", verdict);
    verdictEl.id = "katamari-verdict-text";
    const statsEl = makeEl(
      "p",
      "katamari-verdict-stats",
      `${finalCm} cm · ${state.totalTargets} items · ${elapsedSec}s`
    );

    const actions = makeEl("div", "katamari-verdict-actions");

    const resetBtn = makeEl("button", "katamari-reset-btn", "Reset (Esc)");
    resetBtn.type = "button";
    resetBtn.addEventListener("click", stop);
    actions.appendChild(resetBtn);

    if (state.onRollAgain) {
      const againBtn = makeEl(
        "button",
        "katamari-secondary-btn",
        `Roll as ${judge.name}`
      );
      againBtn.type = "button";
      againBtn.addEventListener("click", () => {
        const again = state.onRollAgain;
        stop();
        again();
      });
      actions.appendChild(againBtn);
    }

    const note = makeEl("span", "katamari-verdict-note", "hi mom <3");

    card.append(judgeImg, title, verdictEl, statsEl, actions, note);
    overlay.append(starWrap, card);
    document.body.appendChild(overlay);

    state.finaleEl = overlay;
    resetBtn.autofocus = true;
    overlay.addEventListener("cancel", (e) => {
      e.preventDefault();
      stop();
    });
    overlay.addEventListener("close", stop);
    overlay.showModal();
  }

  function triggerFinale() {
    if (!state || state.phase !== "playing") return;
    state.phase = "finale";

    if (state.rafId) {
      window.cancelAnimationFrame(state.rafId);
      state.rafId = 0;
    }

    // Auto-scoop any final straggler elements
    for (const target of state.targets) {
      if (!target.eaten) {
        target.eaten = true;
        target.el.classList.add("katamari-eaten");
        state.hiddenOriginals.push(target.el);
      }
    }
    state.eatenCount = state.totalTargets;
    updateHud();

    const elapsedSec = ((performance.now() - state.startedAt) / 1000).toFixed(1);
    const finalCm = ((state.radius * 2) / 10).toFixed(1);

    state.hud.style.display = "none";

    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      state.ballEl.hidden = true;
      showFinaleCard(finalCm, elapsedSec);
      return;
    }

    // Launch ball up into the sky to become a star
    const skyX = window.scrollX + window.innerWidth / 2;
    const skyY = window.scrollY + Math.max(100, window.innerHeight * 0.22);
    const spinAngle = state.angle + 12;
    const coreScale = (state.radius * 2) / CORE_BASE_DIAMETER;

    state.ballEl.classList.add("is-launching");
    void state.ballEl.offsetWidth;
    state.ballEl.style.transform = `translate3d(${skyX.toFixed(1)}px, ${skyY.toFixed(
      1
    )}px, 0) scale(0.06)`;
    state.ballEl.style.opacity = "0";
    state.clumpEl.style.transform = `rotate(${spinAngle.toFixed(3)}rad)`;
    state.coreEl.style.transform = `translate(-50%, -50%) rotate(${spinAngle.toFixed(
      3
    )}rad) scale(${coreScale.toFixed(3)})`;

    state.finaleTimer = window.setTimeout(() => showFinaleCard(finalCm, elapsedSec), 720);
  }

  function renderBall() {
    if (!state) return;
    const { x, y, radius, angle } = state;
    const coreScale = (radius * 2) / CORE_BASE_DIAMETER;
    state.ballEl.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(
      1
    )}px, 0)`;
    state.clumpEl.style.transform = `rotate(${angle.toFixed(3)}rad)`;
    state.coreEl.style.transform = `translate(-50%, -50%) rotate(${angle.toFixed(
      3
    )}rad) scale(${coreScale.toFixed(3)})`;
  }

  /* ------------------------------------------------------------------------ */
  /* Physics & Collisions                                                     */
  /* ------------------------------------------------------------------------ */

  function checkCollisions() {
    if (!state) return;
    const { x, y } = state;
    const pickedUp = [];

    for (const target of state.targets) {
      if (target.eaten) continue;

      const hitRadius = state.radius * 0.92;
      const closestX = Math.max(target.left, Math.min(x, target.right));
      const closestY = Math.max(target.top, Math.min(y, target.bottom));
      const dx = x - closestX;
      const dy = y - closestY;
      if (dx * dx + dy * dy > hitRadius * hitRadius) continue;

      const childrenRemaining = target.isCard
        ? target.children.some((c) => !c.eaten)
        : false;
      const edible = target.isCard
        ? state.radius >= CARD_EAT_RADIUS || !childrenRemaining
        : target.size <= state.radius * 2.55;

      if (!edible) continue;

      const hitAngle = Math.atan2(target.cy - y, target.cx - x);
      target.eaten = true;
      state.eatenCount += 1;

      if (target.isCard) {
        for (const child of target.children) {
          if (!child.eaten) {
            child.eaten = true;
            state.eatenCount += 1;
          }
        }
      }

      state.radius = Math.min(
        MAX_RADIUS,
        Math.sqrt(state.radius * state.radius + Math.max(85, target.area * 0.11))
      );
      pickedUp.push({ target, clone: createPickup(target, hitAngle) });
    }

    if (pickedUp.length) {
      for (const { target } of pickedUp) {
        target.el.classList.add("katamari-eaten");
        state.hiddenOriginals.push(target.el);
      }
      state.clumpEl.append(...pickedUp.map(({ clone }) => clone).slice(-MAX_CLUMP_NODES));
      while (state.clumpEl.children.length > MAX_CLUMP_NODES) {
        state.clumpEl.firstElementChild.remove();
      }

      updateHud();
      const remaining = state.totalTargets - state.eatenCount;
      if (
        state.phase === "playing" &&
        state.totalTargets > 0 &&
        (remaining === 0 ||
          (remaining <= FINALE_REMAINING_MAX &&
            state.eatenCount / state.totalTargets >= FINALE_RATIO))
      ) {
        triggerFinale();
      }
    }
    return pickedUp.length > 0;
  }

  function wake() {
    if (!state || state.phase !== "playing" || state.rafId) return;
    state.lastTime = performance.now();
    state.rafId = window.requestAnimationFrame(step);
  }

  function step(now) {
    if (!state || state.phase !== "playing") return;
    state.rafId = 0;
    const dt = Math.min(0.05, Math.max(0.001, (now - state.lastTime) / 1000));
    state.lastTime = now;

    let dirX = 0;
    let dirY = 0;
    const maxSpeed = 300 + (state.radius - 42) * 0.45;
    const accel = 1050;
    const minX = Math.min(state.radius * 0.85, state.docWidth / 2);
    const maxX = state.docWidth - minX;
    const minY = Math.min(state.radius * 0.85, state.docHeight / 2);
    const maxY = state.docHeight - minY;

    if (state.mode === "keyboard") {
      if (state.keys.has("ArrowLeft") || state.keys.has("KeyA")) dirX -= 1;
      if (state.keys.has("ArrowRight") || state.keys.has("KeyD")) dirX += 1;
      if (state.keys.has("ArrowUp") || state.keys.has("KeyW")) dirY -= 1;
      if (state.keys.has("ArrowDown") || state.keys.has("KeyS")) dirY += 1;

      const len = Math.hypot(dirX, dirY);
      if (len > 0) {
        dirX /= len;
        dirY /= len;
        state.vx += dirX * accel * dt;
        state.vy += dirY * accel * dt;
      }
    } else if (state.pointerActive) {
      const targetX = Math.max(minX, Math.min(maxX, state.pointerClientX + window.scrollX));
      const targetY = Math.max(minY, Math.min(maxY, state.pointerClientY + window.scrollY));
      const dx = targetX - state.x;
      const dy = targetY - state.y;
      const dist = Math.hypot(dx, dy);
      if (dist > 12) {
        const pull = Math.min(1, dist / 140);
        dirX = dx / dist;
        dirY = dy / dist;
        state.vx += dirX * accel * pull * dt;
        state.vy += dirY * accel * pull * dt;
      }
    }

    const damping = Math.exp(-4.8 * dt);
    state.vx *= damping;
    state.vy *= damping;

    const speed = Math.hypot(state.vx, state.vy);
    if (speed > maxSpeed) {
      const scale = maxSpeed / speed;
      state.vx *= scale;
      state.vy *= scale;
    }

    const prevX = state.x;
    const prevY = state.y;
    state.x += state.vx * dt;
    state.y += state.vy * dt;

    if (state.x < minX) {
      state.x = minX;
      state.vx = Math.abs(state.vx) * 0.35;
    } else if (state.x > maxX) {
      state.x = maxX;
      state.vx = -Math.abs(state.vx) * 0.35;
    }

    if (state.y < minY) {
      state.y = minY;
      state.vy = Math.abs(state.vy) * 0.35;
    } else if (state.y > maxY) {
      state.y = maxY;
      state.vy = -Math.abs(state.vy) * 0.35;
    }

    const viewY = state.y - window.scrollY;
    const edgeMargin = 80;
    if (viewY > window.innerHeight - edgeMargin && state.vy > 10) {
      window.scrollBy(0, Math.min(state.vy * dt * 0.9, 14));
    } else if (viewY < edgeMargin && state.vy < -10) {
      window.scrollBy(0, Math.max(state.vy * dt * 0.9, -14));
    }

    const movedX = state.x - prevX;
    const movedY = state.y - prevY;
    const ds = Math.hypot(movedX, movedY);
    if (ds > 0.05) {
      const sign =
        Math.abs(movedX) >= Math.abs(movedY)
          ? movedX >= 0
            ? 1
            : -1
          : movedY >= 0
            ? 1
            : -1;
      state.angle += sign * (ds / Math.max(state.radius, 24));
    }

    const ateAny = checkCollisions();
    if (state.phase !== "playing") return;
    if (ds > 0 || ateAny) renderBall();

    if (ateAny || dirX || dirY || Math.hypot(state.vx, state.vy) > 3) {
      state.rafId = window.requestAnimationFrame(step);
    } else {
      state.vx = 0;
      state.vy = 0;
    }
  }

  /* ------------------------------------------------------------------------ */
  /* Lifecycle                                                                */
  /* ------------------------------------------------------------------------ */

  function start(options = {}) {
    if (state) return;

    const pup = options.pup || {
      name: "Leo",
      src: "assets/leo.webp",
      alt: "Leo",
    };
    const otherPup =
      options.otherPup ||
      (pup.name === "Leo"
        ? {
            name: "Donut",
            src: "assets/donut.webp",
            alt: "Donut, a Ruby Cavalier King Charles Spaniel",
          }
        : {
            name: "Leo",
            src: "assets/leo.webp",
            alt: "Leo, a Blenheim Cavalier King Charles Spaniel",
          });
    const onRollAgain =
      typeof options.onRollAgain === "function" ? options.onRollAgain : null;
    const originEl = options.originEl || document.getElementById("pup-main-img");
    const shell = document.querySelector(".page-shell");
    const pupToggle = document.getElementById("pup-toggle");
    const focused = document.activeElement;
    const onStop = typeof options.onStop === "function" ? options.onStop : null;

    const rect = originEl
      ? originEl.getBoundingClientRect()
      : {
          left: window.innerWidth / 2 - 42,
          top: window.innerHeight / 2 - 42,
          width: 84,
          height: 84,
        };

    const startX = rect.left + window.scrollX + rect.width / 2;
    const startY = rect.top + window.scrollY + rect.height / 2;
    const startRadius = Math.max(36, rect.width / 2);

    const layer = document.createElement("div");
    layer.id = "katamari-layer";
    layer.inert = true;

    const ballEl = document.createElement("div");
    ballEl.id = "katamari-ball";

    const clumpEl = document.createElement("div");
    clumpEl.id = "katamari-clump";

    const coreEl = document.createElement("div");
    coreEl.id = "katamari-core";

    const coreImg = document.createElement("img");
    coreImg.src = pup.src;
    coreImg.alt = "";
    coreImg.draggable = false;
    coreEl.appendChild(coreImg);

    ballEl.append(clumpEl, coreEl);
    layer.appendChild(ballEl);

    const hud = document.createElement("div");
    hud.id = "katamari-hud";
    const hudStats = makeEl("div", "katamari-hud-stats");
    hudStats.setAttribute("role", "status");

    const hudStatusEl = makeEl("span", "katamari-hud-status", pup.name);
    const hudSizeEl = makeEl("span", "katamari-hud-stat");
    const hudCountEl = makeEl("span", "katamari-hud-stat");
    const hudHint = makeEl("span", "katamari-hud-hint", "Mouse, touch, arrows or WASD");

    const resetBtn = makeEl("button", "katamari-reset-btn", "Reset (Esc)");
    resetBtn.type = "button";
    resetBtn.addEventListener("click", stop);

    hudStats.append(hudStatusEl, makeSep(), hudSizeEl, makeSep(), hudCountEl);
    hud.append(hudStats, hudHint, resetBtn);

    const targets = collectTargets(shell);
    const hiddenOriginals = [];
    if (pupToggle) {
      pupToggle.classList.add("katamari-eaten");
      hiddenOriginals.push(pupToggle);
    }

    const controller = new AbortController();
    const observer = new ResizeObserver(refreshGeometry);
    shell.inert = true;
    document.documentElement.classList.add("is-katamari-active");
    document.body.append(layer, hud);

    state = {
      pup,
      otherPup,
      onRollAgain,
      onStop,
      phase: "playing",
      startedAt: performance.now(),
      finaleEl: null,
      finaleTimer: null,
      layer,
      hud,
      ballEl,
      clumpEl,
      coreEl,
      shell,
      focused,
      hudSizeEl,
      hudCountEl,
      targets,
      totalTargets: targets.length,
      eatenCount: 0,
      hiddenOriginals,
      x: startX,
      y: startY,
      vx: 0,
      vy: 0,
      radius: startRadius,
      angle: 0,
      docWidth: 0,
      docHeight: 0,
      mode: "pointer",
      pointerActive: false,
      pointerClientX: rect.left + rect.width / 2,
      pointerClientY: rect.top + rect.height / 2,
      keys: new Set(),
      lastTime: performance.now(),
      rafId: 0,
      controller,
      observer,
    };

    refreshGeometry();
    updateHud();
    renderBall();
    observer.observe(shell);
    resetBtn.focus({ preventScroll: true });
    const { signal } = controller;

    const setPointer = (e) => {
      if (state.phase !== "playing" || hud.contains(e.target)) return;
      if (e.pointerType === "touch" && !e.isPrimary) return;
      const moveDist = Math.hypot(e.clientX - state.pointerClientX, e.clientY - state.pointerClientY);
      if (state.mode === "keyboard" && e.type === "pointermove" && moveDist <= 8) return;
      state.pointerClientX = e.clientX;
      state.pointerClientY = e.clientY;
      state.pointerActive = true;
      state.mode = "pointer";
      wake();
    };

    const onKeyDown = (e) => {
      if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === "Escape") {
        e.preventDefault();
        stop();
        return;
      }
      if (state.phase !== "playing" || !MOVEMENT_KEYS.has(e.code)) return;
      e.preventDefault();
      state.keys.add(e.code);
      state.mode = "keyboard";
      wake();
    };

    window.addEventListener("pointerdown", setPointer, { signal, passive: true });
    window.addEventListener("pointermove", setPointer, { signal, passive: true });
    window.addEventListener("keydown", onKeyDown, { signal });
    window.addEventListener("keyup", (e) => state.keys.delete(e.code), { signal });
    window.addEventListener("blur", () => state.keys.clear(), { signal });
    window.addEventListener("resize", refreshGeometry, { signal, passive: true });
    window.addEventListener("scroll", wake, { signal, passive: true });
    document.fonts.ready.then(() => {
      if (!signal.aborted) refreshGeometry();
    });
  }

  function stop() {
    if (!state) return;
    const active = state;
    state = null;

    if (active.rafId) {
      window.cancelAnimationFrame(active.rafId);
    }

    if (active.finaleTimer) {
      window.clearTimeout(active.finaleTimer);
    }

    active.controller.abort();
    active.observer.disconnect();
    document.documentElement.classList.remove("is-katamari-active");

    for (const el of active.hiddenOriginals) {
      el.classList.remove("katamari-eaten");
    }

    active.finaleEl?.remove();
    active.layer.remove();
    active.hud.remove();
    active.shell.inert = false;

    const returnFocus = active.focused?.closest(".page-shell")
      ? active.focused
      : document.getElementById("pup-toggle");
    returnFocus?.focus({ preventScroll: true });
    active.onStop?.();
  }

  window.WomKatamari = { start, stop, isActive };
})();
