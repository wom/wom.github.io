(() => {
  "use strict";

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

  const MAX_CLUMP_NODES = 26;
  const MAX_RADIUS = 165;
  const CARD_EAT_RADIUS = 68;
  const CORE_BASE_DIAMETER = 168;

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

  function updateLayerSize(layer) {
    if (!layer) return;
    const width = Math.max(
      document.documentElement.scrollWidth,
      window.innerWidth
    );
    const height = Math.max(
      document.documentElement.scrollHeight,
      window.innerHeight
    );
    layer.style.width = `${width}px`;
    layer.style.height = `${height}px`;
    if (state) {
      state.docWidth = width;
      state.docHeight = height;
    }
  }

  function collectTargets(layer, hud, pupToggle) {
    const shell = document.querySelector(".page-shell") || document.body;
    const nodes = Array.from(shell.querySelectorAll(TARGET_SELECTORS));
    const seen = new Set();
    const targets = [];

    for (const el of nodes) {
      if (seen.has(el)) continue;
      seen.add(el);

      if (pupToggle && (el === pupToggle || pupToggle.contains(el))) continue;
      if (layer && layer.contains(el)) continue;
      if (hud && hud.contains(el)) continue;

      const rect = el.getBoundingClientRect();
      if (rect.width < 4 || rect.height < 4) continue;

      const left = rect.left + window.scrollX;
      const top = rect.top + window.scrollY;
      const area = rect.width * rect.height;

      targets.push({
        el,
        left,
        top,
        right: left + rect.width,
        bottom: top + rect.height,
        cx: left + rect.width / 2,
        cy: top + rect.height / 2,
        w: rect.width,
        h: rect.height,
        area,
        size: Math.sqrt(area),
        isCard: el.classList.contains("project-card"),
        eaten: false,
      });
    }

    // Link each card to its nested targets for fast completion checks
    for (const t of targets) {
      if (!t.isCard) continue;
      t.children = targets.filter(
        (other) => other !== t && t.el.contains(other.el)
      );
    }

    return targets;
  }

  function stripIds(root) {
    if (root.hasAttribute && root.hasAttribute("id")) {
      root.removeAttribute("id");
    }
    const withIds = root.querySelectorAll("[id]");
    for (const node of withIds) {
      node.removeAttribute("id");
    }
  }

  function copyEssentialStyles(srcEl, destEl) {
    const cs = window.getComputedStyle(srcEl);
    for (const prop of COPY_PROPS) {
      destEl.style[prop] = cs[prop];
    }
    // Preserve custom properties and layout widths so multi-line clones stay cleanly wrapped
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
      destEl.style.width = `${Math.round(srcEl.getBoundingClientRect().width)}px`;
    }
  }

  function stickToClump(target, hitAngle) {
    if (!state) return;

    const clone = target.el.cloneNode(true);
    stripIds(clone);
    clone.classList.remove("katamari-eaten");
    const hiddenDescendants = clone.querySelectorAll(".katamari-eaten");
    for (const node of hiddenDescendants) {
      node.classList.remove("katamari-eaten");
    }
    copyEssentialStyles(target.el, clone);
    clone.style.margin = "0";
    clone.style.pointerEvents = "none";
    clone.style.animation = "none";
    clone.style.boxShadow = "none";
    clone.style.transition = "none";

    const maxDim = Math.max(target.w, target.h, 1);
    const scale = Math.min(1, 130 / maxDim);

    const localAngle = hitAngle - state.angle;
    const attachRadius = state.radius * (0.72 + Math.random() * 0.2);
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

    state.clumpEl.appendChild(wrapper);
    while (state.clumpEl.children.length > MAX_CLUMP_NODES) {
      state.clumpEl.removeChild(state.clumpEl.firstElementChild);
    }
  }

  function updateHud() {
    if (!state) return;
    const cm = ((state.radius * 2) / 10).toFixed(1);
    state.hudSizeEl.textContent = `${cm} cm`;
    state.hudCountEl.textContent = `${state.eatenCount} / ${state.totalTargets}`;
    if (state.eatenCount >= state.totalTargets && state.totalTargets > 0) {
      state.hudStatusEl.textContent = `All rolled up! · ${state.pup.name} is pleased`;
      state.hudStatusEl.classList.add("is-complete");
    }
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

  function checkCollisions() {
    if (!state) return;
    const { x, y, radius } = state;
    const hitRadius = radius * 0.92;
    const hitRadiusSq = hitRadius * hitRadius;
    let ateAny = false;

    for (const target of state.targets) {
      if (target.eaten) continue;

      const closestX = Math.max(target.left, Math.min(x, target.right));
      const closestY = Math.max(target.top, Math.min(y, target.bottom));
      const dx = x - closestX;
      const dy = y - closestY;
      if (dx * dx + dy * dy > hitRadiusSq) continue;

      const childrenRemaining = target.isCard
        ? target.children.some((c) => !c.eaten)
        : false;
      const edible = target.isCard
        ? radius >= CARD_EAT_RADIUS || !childrenRemaining
        : target.size <= radius * 2.55;

      if (!edible) {
        continue;
      }

      const hitAngle = Math.atan2(target.cy - y, target.cx - x);
      target.eaten = true;
      target.el.classList.add("katamari-eaten");
      state.hiddenOriginals.push(target.el);
      state.eatenCount += 1;

      if (target.isCard && Array.isArray(target.children)) {
        for (const child of target.children) {
          if (!child.eaten) {
            child.eaten = true;
            state.eatenCount += 1;
          }
        }
      }

      state.radius = Math.min(
        MAX_RADIUS,
        Math.sqrt(radius * radius + Math.max(85, target.area * 0.11))
      );
      stickToClump(target, hitAngle);
      ateAny = true;
    }

    if (ateAny) {
      updateHud();
    }
  }

  function step(now) {
    if (!state) return;
    const dt = Math.min(0.05, Math.max(0.001, (now - state.lastTime) / 1000));
    state.lastTime = now;

    // Determine steering vector
    let dirX = 0;
    let dirY = 0;
    const maxSpeed = 300 + (state.radius - 42) * 0.45;
    const accel = 1050;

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
      const targetX = state.pointerClientX + window.scrollX;
      const targetY = state.pointerClientY + window.scrollY;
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

    // Weighty rolling damping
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

    // Document bounds with soft bounce
    const minX = state.radius;
    const maxX = Math.max(minX, state.docWidth - state.radius);
    const minY = state.radius;
    const maxY = Math.max(minY, state.docHeight - state.radius);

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

    // Gently scroll viewport when rolling near top/bottom edges
    const viewY = state.y - window.scrollY;
    const edgeMargin = 80;
    if (viewY > window.innerHeight - edgeMargin && state.vy > 10) {
      window.scrollBy(0, Math.min(state.vy * dt * 0.9, 14));
    } else if (viewY < edgeMargin && state.vy < -10) {
      window.scrollBy(0, Math.max(state.vy * dt * 0.9, -14));
    }

    // Visible rotation proportional to travel distance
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

    checkCollisions();
    renderBall();

    state.rafId = window.requestAnimationFrame(step);
  }

  function start(options = {}) {
    if (state) return;

    const pup = options.pup || {
      name: "Leo",
      src: "assets/leo.jpg",
      alt: "Leo",
    };
    const originEl = options.originEl || document.getElementById("pup-main-img");
    const pupToggle = document.getElementById("pup-toggle");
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

    // Build overlay layer
    const layer = document.createElement("div");
    layer.id = "katamari-layer";
    layer.setAttribute("aria-hidden", "true");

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

    // Build HUD pill
    const hud = document.createElement("div");
    hud.id = "katamari-hud";
    hud.setAttribute("role", "status");
    hud.setAttribute("aria-live", "polite");

    const hudStatusEl = document.createElement("span");
    hudStatusEl.className = "katamari-hud-status";
    hudStatusEl.textContent = pup.name;

    const hudSep1 = document.createElement("span");
    hudSep1.className = "katamari-hud-sep";
    hudSep1.setAttribute("aria-hidden", "true");
    hudSep1.textContent = "·";

    const hudSizeEl = document.createElement("span");
    hudSizeEl.className = "katamari-hud-stat";

    const hudSep2 = document.createElement("span");
    hudSep2.className = "katamari-hud-sep";
    hudSep2.setAttribute("aria-hidden", "true");
    hudSep2.textContent = "·";

    const hudCountEl = document.createElement("span");
    hudCountEl.className = "katamari-hud-stat";

    const hudHint = document.createElement("span");
    hudHint.className = "katamari-hud-hint";
    hudHint.textContent = "mouse / WASD";

    const resetBtn = document.createElement("button");
    resetBtn.type = "button";
    resetBtn.className = "katamari-reset-btn";
    resetBtn.textContent = "Reset (Esc)";
    resetBtn.addEventListener("click", stop);

    hud.append(
      hudStatusEl,
      hudSep1,
      hudSizeEl,
      hudSep2,
      hudCountEl,
      hudHint,
      resetBtn
    );

    const targets = collectTargets(layer, hud, pupToggle);
    const hiddenOriginals = [];
    if (pupToggle) {
      pupToggle.classList.add("katamari-eaten");
      hiddenOriginals.push(pupToggle);
    }

    document.body.append(layer, hud);

    state = {
      pup,
      onStop,
      layer,
      hud,
      ballEl,
      clumpEl,
      coreEl,
      hudStatusEl,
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
      docWidth: document.documentElement.scrollWidth,
      docHeight: document.documentElement.scrollHeight,
      mode: "pointer",
      pointerActive: false,
      pointerClientX: rect.left + rect.width / 2,
      pointerClientY: rect.top + rect.height / 2,
      keys: new Set(),
      lastTime: performance.now(),
      rafId: 0,
      listeners: [],
    };

    updateLayerSize(layer);
    updateHud();
    renderBall();

    const addListener = (target, type, fn, opts) => {
      target.addEventListener(type, fn, opts);
      state.listeners.push([target, type, fn, opts]);
    };

    const onPointerMove = (e) => {
      if (!state) return;
      const moveDist = Math.hypot(
        e.clientX - state.pointerClientX,
        e.clientY - state.pointerClientY
      );
      state.pointerClientX = e.clientX;
      state.pointerClientY = e.clientY;
      state.pointerActive = true;
      if (state.mode === "keyboard" && moveDist > 8) {
        state.mode = "pointer";
      }
    };

    const onTouch = (e) => {
      if (!state || !e.touches || e.touches.length === 0) return;
      if (state.hud.contains(e.target)) return;
      const touch = e.touches[0];
      state.pointerClientX = touch.clientX;
      state.pointerClientY = touch.clientY;
      state.pointerActive = true;
      state.mode = "pointer";
    };

    const onKeyDown = (e) => {
      if (!state) return;
      if (e.key === "Escape") {
        stop();
        return;
      }
      if (
        e.code === "ArrowUp" ||
        e.code === "ArrowDown" ||
        e.code === "ArrowLeft" ||
        e.code === "ArrowRight"
      ) {
        e.preventDefault();
        state.keys.add(e.code);
        state.mode = "keyboard";
        return;
      }
      if (
        e.code === "KeyW" ||
        e.code === "KeyA" ||
        e.code === "KeyS" ||
        e.code === "KeyD"
      ) {
        state.keys.add(e.code);
        state.mode = "keyboard";
      }
    };

    const onKeyUp = (e) => {
      if (!state) return;
      state.keys.delete(e.code);
    };

    const onResize = () => {
      if (!state) return;
      updateLayerSize(state.layer);
    };

    addListener(window, "pointermove", onPointerMove, { passive: true });
    addListener(window, "touchstart", onTouch, { passive: true });
    addListener(window, "touchmove", onTouch, { passive: true });
    addListener(window, "keydown", onKeyDown);
    addListener(window, "keyup", onKeyUp);
    addListener(window, "resize", onResize, { passive: true });

    state.rafId = window.requestAnimationFrame(step);
  }

  function stop() {
    if (!state) return;
    const active = state;
    state = null;

    if (active.rafId) {
      window.cancelAnimationFrame(active.rafId);
    }

    for (const [target, type, fn, opts] of active.listeners) {
      target.removeEventListener(type, fn, opts);
    }

    for (const el of active.hiddenOriginals) {
      el.classList.remove("katamari-eaten");
    }

    if (active.layer.parentNode) {
      active.layer.parentNode.removeChild(active.layer);
    }
    if (active.hud.parentNode) {
      active.hud.parentNode.removeChild(active.hud);
    }

    if (active.onStop) {
      active.onStop();
    }
  }

  window.WomKatamari = { start, stop, isActive };
})();
