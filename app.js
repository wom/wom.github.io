(() => {
  "use strict";

  /* ------------------------------------------------------------------------ */
  /* Config & Data                                                            */
  /* ------------------------------------------------------------------------ */

  const GITHUB_USER = "wom";
  const GITHUB_PROFILE_URL = `https://github.com/${GITHUB_USER}`;
  const GITHUB_REPOS_URL = `https://api.github.com/users/${GITHUB_USER}/repos?per_page=100&sort=updated`;
  const CACHE_KEY = "wom_gh_repos_v2";
  const CACHE_TTL_MS = 15 * 60 * 1000;
  const THEME_KEY = "wom-theme";
  const systemTheme = window.matchMedia("(prefers-color-scheme: dark)");
  const SVG_NS = "http://www.w3.org/2000/svg";
  const LEO_SOCK_URL = "https://avatars.githubusercontent.com/u/63154?v=4";

  const PUPS = [
    {
      name: "Leo",
      src: "assets/leo.webp",
      alt: "Leo, a Blenheim Cavalier King Charles Spaniel",
    },
    {
      name: "Donut",
      src: "assets/donut.webp",
      alt: "Donut, a Ruby Cavalier King Charles Spaniel",
    },
  ];

  const assetLoads = new Map();

  let triggerHiMom = () => {
    console.log("hi mom <3");
  };
  let pupController = {
    set: () => {},
    sock: () => {},
    launchKatamari: () => {},
  };

  /* ------------------------------------------------------------------------ */
  /* Helpers                                                                  */
  /* ------------------------------------------------------------------------ */

  function safeHttpUrl(value) {
    if (typeof value !== "string" || !value.trim()) return "";
    try {
      const url = new URL(value);
      return url.protocol === "https:" || url.protocol === "http:" ? url.href : "";
    } catch {
      return "";
    }
  }

  function svgEl(tag, attrs = {}) {
    const el = document.createElementNS(SVG_NS, tag);
    for (const [k, v] of Object.entries(attrs)) {
      el.setAttribute(k, String(v));
    }
    return el;
  }

  function loadAsset(src, tag, attribute, attributes = {}) {
    if (!assetLoads.has(src)) {
      assetLoads.set(src, new Promise((resolve, reject) => {
        const element = document.createElement(tag);
        Object.assign(element, attributes);
        element[attribute] = src;
        element.onload = resolve;
        element.onerror = () => {
          assetLoads.delete(src);
          element.remove();
          reject(new Error(`Failed to load ${src}`));
        };
        document.head.append(element);
      }));
    }
    return assetLoads.get(src);
  }

  function loadToybox(script) {
    return Promise.all([
      loadAsset("toybox.css", "link", "href", { rel: "stylesheet" }),
      loadAsset(script, "script", "src"),
    ]);
  }

  function isEditableTarget(el) {
    if (!el) return false;
    const tag = el.tagName ? el.tagName.toLowerCase() : "";
    return (
      tag === "input" ||
      tag === "textarea" ||
      tag === "select" ||
      Boolean(el.isContentEditable)
    );
  }

  function createThemeIcon(theme) {
    const svg = svgEl("svg", {
      viewBox: "0 0 24 24",
      width: "14",
      height: "14",
      fill: "none",
      stroke: "currentColor",
      "stroke-width": "2",
      "stroke-linecap": "round",
      "stroke-linejoin": "round",
      "aria-hidden": "true",
    });

    if (theme === "dark") {
      svg.append(
        svgEl("circle", { cx: 12, cy: 12, r: 4 }),
        svgEl("path", { d: "M12 2 V4" }),
        svgEl("path", { d: "M12 20 V22" }),
        svgEl("path", { d: "M4.93 4.93 L6.34 6.34" }),
        svgEl("path", { d: "M17.66 17.66 L19.07 19.07" }),
        svgEl("path", { d: "M2 12 H4" }),
        svgEl("path", { d: "M20 12 H22" }),
        svgEl("path", { d: "M4.93 19.07 L6.34 17.66" }),
        svgEl("path", { d: "M17.66 6.34 L19.07 4.93" })
      );
    } else {
      svg.append(
        svgEl("path", {
          d: "M21 12.8 A9 9 0 1 1 11.2 3 A7 7 0 0 0 21 12.8 Z",
        })
      );
    }

    return svg;
  }

  /* ------------------------------------------------------------------------ */
  /* Projects & GitHub Sync                                                   */
  /* ------------------------------------------------------------------------ */

  const grid = document.getElementById("projects-grid");
  const filterBar = document.getElementById("filter-bar");
  const filterStatus = document.getElementById("filter-status");
  const stats = document.getElementById("hero-stats");
  const badge = document.getElementById("sync-badge");
  const projectTemplate = document.getElementById("project-template");
  const filterButtons = Array.from(filterBar.querySelectorAll("button"));
  const dateFormatter = new Intl.DateTimeFormat("en-US", {
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
  let cards = Array.from(grid.children);
  let activeCategory = "All";
  let pendingRepos = null;

  function inferCategory(repo) {
    const language = (repo.language || "").toLowerCase();
    const keywords = [repo.name, repo.description, ...repo.topics].join(" ").toLowerCase();

    if (language === "lua" || /\bneovim\b|\bnvim\b/.test(keywords)) return "Neovim";
    if (language === "openscad" || /\bopenscad\b|\b3d\b|\bstl\b/.test(keywords)) return "3D";
    if (
      /\bcli\b|\btui\b|\btool\b|\bmcp\b/.test(keywords) ||
      ["python", "rust", "go", "shell", "typescript", "javascript"].includes(language)
    ) {
      return "Tools";
    }
    return "Other";
  }

  function applyFilter(announce = false) {
    let visibleCount = 0;
    for (const card of cards) {
      card.hidden = activeCategory !== "All" && card.dataset.category !== activeCategory;
      if (!card.hidden) visibleCount++;
    }
    for (const button of filterButtons) {
      button.setAttribute("aria-pressed", String(button.dataset.category === activeCategory));
    }
    if (announce) {
      filterStatus.textContent = activeCategory === "All"
        ? `Showing all ${visibleCount} projects.`
        : `Showing ${visibleCount} ${activeCategory} ${visibleCount === 1 ? "project" : "projects"}.`;
    }
  }

  function updateFilters() {
    const categories = new Set(cards.map((card) => card.dataset.category));
    if (activeCategory !== "All" && !categories.has(activeCategory)) activeCategory = "All";
    for (const button of filterButtons) {
      button.hidden = button.dataset.category !== "All" && !categories.has(button.dataset.category);
    }
    applyFilter();
  }

  function initFilters() {
    filterBar.inert = false;
    filterBar.addEventListener("click", (event) => {
      const button = event.target.closest("button");
      if (!button) return;
      const category = button.dataset.category;
      const next = category === activeCategory ? "All" : category;
      if (next === activeCategory) return;
      activeCategory = next;
      applyFilter(true);
      window.WomVim?.clearCardSelection();
    });
  }

  function normalizeRepos(data) {
    if (!Array.isArray(data)) throw new Error("Unexpected GitHub response");
    const repos = new Map();
    for (const repo of data) {
      if (!repo || typeof repo.name !== "string" || !repo.name.trim()) continue;
      const key = repo.name.toLowerCase();
      if (repo.fork || repo.archived || key === "wom.github.io") continue;
      repos.set(key, {
        key,
        name: repo.name,
        description: typeof repo.description === "string" ? repo.description.trim() : "",
        language: typeof repo.language === "string" ? repo.language : "",
        stars: Number.isInteger(repo.stargazers_count) ? repo.stargazers_count : null,
        forks: Number.isInteger(repo.forks_count) ? repo.forks_count : null,
        pushedAt: typeof repo.pushed_at === "string" ? repo.pushed_at : "",
        url: safeHttpUrl(repo.html_url),
        homepage: safeHttpUrl(repo.homepage),
        topics: Array.isArray(repo.topics) ? repo.topics.filter((topic) => typeof topic === "string") : [],
      });
    }
    return [...repos.values()];
  }

  function setText(node, text) {
    if (node.textContent !== text) node.textContent = text;
  }

  function updateCount(card, key, count) {
    const item = card.querySelector(`[data-count="${key}"]`);
    const number = item.querySelector(".count-value");
    const label = count === 1 ? key.slice(0, -1) : key;
    setText(number, String(count));
    setText(item.querySelector(".count-label"), ` ${label}`);
    item.title = `${count} ${label}`;
    item.hidden = key === "forks" && count === 0;
  }

  function updateCard(card, repo, isNew) {
    if (isNew) {
      card.dataset.repo = repo.key;
      card.dataset.category = inferCategory(repo);
      card.querySelector(".card-description").textContent =
        repo.description || "A public project by @wom.";
    }

    const title = card.querySelector(".card-title a");
    const url = repo.url || title.href || `${GITHUB_PROFILE_URL}/${encodeURIComponent(repo.name)}`;
    setText(title, repo.name);
    title.href = url;
    card.querySelector(".card-repo").href = url;

    if (repo.stars !== null) updateCount(card, "stars", repo.stars);
    if (repo.forks !== null) updateCount(card, "forks", repo.forks);

    const meta = card.querySelector(".card-meta");
    const [language, separator, date] = meta.children;
    if (repo.language) setText(language, repo.language);
    const timestamp = Date.parse(repo.pushedAt);
    if (Number.isFinite(timestamp)) {
      date.dateTime = repo.pushedAt;
      setText(date, dateFormatter.format(timestamp));
    }
    language.hidden = !language.textContent;
    date.hidden = !date.textContent;
    separator.hidden = language.hidden || date.hidden;
    meta.hidden = language.hidden && date.hidden;

    const homepage = card.querySelector(".card-homepage");
    if (repo.homepage && repo.homepage !== url) {
      homepage.href = repo.homepage;
      homepage.hidden = false;
    }

    const tags = card.querySelector(".card-tags");
    if (!tags.childElementCount && repo.topics.length) {
      tags.append(...repo.topics.slice(0, 3).map((topic) => {
        const chip = document.createElement("span");
        chip.className = "tag-chip";
        chip.textContent = topic;
        return chip;
      }));
      tags.hidden = false;
    }

    return {
      card,
      stars: Number(card.querySelector('[data-count="stars"] .count-value').textContent),
      pushedAt: Date.parse(date.dateTime) || 0,
    };
  }

  function applyLiveRepos(repos) {
    if (!repos.length) return;
    if (window.WomKatamari?.isActive()) {
      pendingRepos = repos;
      return;
    }

    const focused = document.activeElement;
    const existing = new Map(cards.map((card) => [card.dataset.repo, card]));
    const updated = repos.map((repo) => {
      const card = existing.get(repo.key);
      existing.delete(repo.key);
      return updateCard(card || projectTemplate.content.firstElementChild.cloneNode(true), repo, !card);
    });
    updated.sort((a, b) => b.stars - a.stars || b.pushedAt - a.pushedAt);

    for (const card of existing.values()) card.remove();
    cards = updated.map(({ card }) => card);
    let position = grid.firstElementChild;
    for (const card of cards) {
      if (card === position) {
        position = position.nextElementSibling;
      } else {
        grid.insertBefore(card, position);
      }
    }
    updateFilters();

    if (focused?.closest("#projects-grid, #filter-bar")) {
      if (focused.isConnected && !focused.closest("[hidden]")) {
        if (document.activeElement !== focused) focused.focus({ preventScroll: true });
      } else {
        filterButtons.find((button) => button.dataset.category === activeCategory)
          ?.focus({ preventScroll: true });
      }
    }

    const count = cards.length;
    const stars = updated.reduce((sum, project) => sum + project.stars, 0);
    setText(stats, `${count} public ${count === 1 ? "project" : "projects"} · ${stars} ${stars === 1 ? "star" : "stars"}`);
    badge.classList.add("is-live");
    badge.textContent = "live";
    badge.title = "Synced with GitHub (cached for 15 minutes)";
  }

  function readCachedRepos() {
    try {
      const cache = JSON.parse(sessionStorage.getItem(CACHE_KEY));
      const age = Date.now() - cache?.savedAt;
      if (age >= 0 && age < CACHE_TTL_MS && Array.isArray(cache.data) &&
          cache.data.every((repo) => typeof repo?.key === "string" && Array.isArray(repo.topics))) {
        return cache.data;
      }
    } catch {
      // An unavailable cache does not block the live request.
    }
    return null;
  }

  async function syncWithGitHub() {
    const cached = readCachedRepos();
    if (cached) {
      applyLiveRepos(cached);
      return;
    }

    try {
      const response = await fetch(GITHUB_REPOS_URL, {
        signal: AbortSignal.timeout(6000),
      });
      if (!response.ok) return;
      const repos = normalizeRepos(await response.json());
      applyLiveRepos(repos);
      try {
        sessionStorage.setItem(CACHE_KEY, JSON.stringify({ savedAt: Date.now(), data: repos }));
      } catch {
        // Storage can be disabled or full.
      }
    } catch {
      // The portfolio is already available as a static snapshot.
    }
  }

  /* ------------------------------------------------------------------------ */
  /* Theme                                                                    */
  /* ------------------------------------------------------------------------ */

  function updateThemeToggle() {
    const toggle = document.getElementById("theme-toggle");
    const theme = currentTheme();
    const target = theme === "dark" ? "Light" : "Dark";
    toggle.setAttribute("aria-label", `${target} theme`);
    toggle.querySelector(".theme-icon").replaceChildren(createThemeIcon(theme));
    toggle.querySelector(".theme-label").textContent = target;
  }

  function currentTheme() {
    return document.documentElement.dataset.theme || (systemTheme.matches ? "dark" : "light");
  }

  function setTheme(mode) {
    const next = mode === "dark" || mode === "light"
      ? mode
      : currentTheme() === "dark" ? "light" : "dark";
    document.documentElement.dataset.theme = next;
    const color = document.getElementById("theme-color-override");
    color.content = next === "dark" ? "#161922" : "#efeae1";
    color.removeAttribute("media");
    updateThemeToggle();
    try {
      localStorage.setItem(THEME_KEY, next);
    } catch {
      // Ignore storage errors
    }
    return next;
  }

  function initThemeToggle() {
    const toggle = document.getElementById("theme-toggle");
    updateThemeToggle();
    toggle.disabled = false;
    toggle.addEventListener("click", () => setTheme());
    systemTheme.addEventListener("change", () => {
      if (!document.documentElement.dataset.theme) updateThemeToggle();
    });
  }

  /* ------------------------------------------------------------------------ */
  /* Easter Eggs & Toybox                                                     */
  /* ------------------------------------------------------------------------ */

  function initHandleEasterEgg() {
    const btn = document.getElementById("handle-egg");
    btn.disabled = false;

    let resetTimer = null;
    let showingEgg = false;

    const reset = () => {
      showingEgg = false;
      btn.textContent = "@wom";
      btn.classList.remove("is-egg");
    };

    const show = () => {
      clearTimeout(resetTimer);
      showingEgg = true;
      btn.textContent = "hi mom <3";
      btn.classList.add("is-egg");
      resetTimer = setTimeout(reset, 2000);
    };

    triggerHiMom = () => {
      console.log("hi mom <3");
      show();
    };

    btn.addEventListener("click", () => {
      if (showingEgg) {
        clearTimeout(resetTimer);
        reset();
        return;
      }
      show();
    });
  }

  function initPupToggle() {
    const toggle = document.getElementById("pup-toggle");
    const mainImg = document.getElementById("pup-main-img");
    const secondaryImg = document.getElementById("pup-secondary-img");
    const caption = document.getElementById("pup-caption");

    const KATAMARI_CLICKS = 10;
    let activePupIndex = 0;
    let inSockMode = false;
    let clickCount = 0;
    let resetTimer = null;
    let rumbleTimer = null;

    function renderPup(index, captionText) {
      activePupIndex = index;
      const current = PUPS[activePupIndex];
      const other = PUPS[(activePupIndex + 1) % PUPS.length];

      mainImg.onerror = null;
      inSockMode = false;
      if (mainImg.getAttribute("src") !== current.src) mainImg.src = current.src;
      mainImg.alt = current.alt;
      if (secondaryImg.getAttribute("src") !== other.src) secondaryImg.src = other.src;
      caption.textContent = captionText || current.name;
      toggle.setAttribute(
        "aria-label",
        `Showing ${current.name}. Switch to ${other.name}.`
      );
    }

    function activateSockMode() {
      clearTimeout(resetTimer);
      clickCount = 0;
      activePupIndex = 0;
      inSockMode = true;
      secondaryImg.src = PUPS[1].src;
      mainImg.alt = "Leo with a sock in his mouth";
      caption.textContent = "Leo · sock acquired";
      toggle.setAttribute(
        "aria-label",
        "Showing Leo with a sock. Switch to Donut."
      );

      mainImg.onerror = () => {
        renderPup(0, "Leo · sock (offline)");
      };
      mainImg.src = LEO_SOCK_URL;
    }

    function launchKatamari(forcedIndex) {
      if (window.WomKatamari?.isActive()) return;
      if (window.WomVim && window.WomVim.isQuit()) {
        window.WomVim.reopenPage();
      }
      window.WomVim?.closeCmdline();
      if (typeof forcedIndex === "number") {
        renderPup(forcedIndex);
      }
      clearTimeout(resetTimer);
      clickCount = 0;
      const current = PUPS[activePupIndex];
      const otherIndex = (activePupIndex + 1) % PUPS.length;
      const otherPup = PUPS[otherIndex];
      const pupInfo = inSockMode
        ? {
            name: current.name,
            src: mainImg.src,
            alt: mainImg.alt,
          }
        : current;
      caption.textContent = current.name;

      loadToybox("katamari.js")
        .then(() => {
          if (window.WomKatamari && !window.WomKatamari.isActive()) {
            const bounds = toggle.getBoundingClientRect();
            if (bounds.top < 0 || bounds.bottom > document.documentElement.clientHeight) {
              toggle.scrollIntoView({ block: "center", behavior: "instant" });
            }
            window.WomKatamari.start({
              pup: pupInfo,
              otherPup,
              originEl: mainImg,
              onRollAgain: () => launchKatamari(otherIndex),
              onStop: () => {
                clickCount = 0;
                caption.textContent = inSockMode
                  ? "Leo · sock acquired"
                  : PUPS[activePupIndex].name;
                if (pendingRepos) {
                  const repos = pendingRepos;
                  pendingRepos = null;
                  applyLiveRepos(repos);
                }
              },
            });
          }
        })
        .catch(() => {
          // Ignore load error quietly
        });
    }

    pupController = {
      set: (name) => {
        const lower = String(name || "").toLowerCase();
        if (lower === "leo") {
          renderPup(0);
        } else if (lower === "donut") {
          renderPup(1);
        } else {
          renderPup((activePupIndex + 1) % PUPS.length);
        }
      },
      sock: activateSockMode,
      launchKatamari,
    };

    renderPup(0);
    toggle.disabled = false;

    toggle.addEventListener("dragstart", (e) => {
      e.preventDefault();
    });

    toggle.addEventListener("click", () => {
      if (window.WomKatamari && window.WomKatamari.isActive()) return;

      clearTimeout(resetTimer);
      clickCount += 1;

      if (clickCount >= KATAMARI_CLICKS) {
        launchKatamari();
        return;
      }

      const nextIndex = inSockMode ? 1 : (activePupIndex + 1) % PUPS.length;
      const nextPup = PUPS[nextIndex];
      let nextCaption = nextPup.name;

      if (clickCount === 7) {
        loadToybox("katamari.js").catch(() => {});
      }

      if (clickCount >= 7) {
        nextCaption =
          clickCount === 9 ? `${nextPup.name} · hold on` : `${nextPup.name} · ...`;
        toggle.classList.remove("is-rumbling");
        void toggle.offsetWidth;
        toggle.classList.add("is-rumbling");
        clearTimeout(rumbleTimer);
        rumbleTimer = setTimeout(() => toggle.classList.remove("is-rumbling"), 260);
      }

      renderPup(nextIndex, nextCaption);

      resetTimer = setTimeout(() => {
        clickCount = 0;
        if (!window.WomKatamari || !window.WomKatamari.isActive()) {
          caption.textContent = inSockMode
            ? "Leo · sock acquired"
            : PUPS[activePupIndex].name;
        }
      }, 6000);
    });
  }

  function initSecretKeys() {
    let keyBuffer = "";
    let keyBufferTimer = null;

    const resetKeyBuffer = () => {
      keyBuffer = "";
      clearTimeout(keyBufferTimer);
      keyBufferTimer = null;
    };

    document.addEventListener("keydown", (e) => {
      if (e.defaultPrevented || e.isComposing || e.ctrlKey || e.metaKey || e.altKey) return;
      if (isEditableTarget(e.target)) return;
      if (window.WomKatamari && window.WomKatamari.isActive()) return;
      if (window.WomVim && window.WomVim.isCmdlineOpen()) return;

      if (e.key === ":") {
        e.preventDefault();
        resetKeyBuffer();
        loadToybox("vimmode.js")
          .then(() => {
            if (!window.WomKatamari?.isActive() && !window.WomVim.isCmdlineOpen()) {
              window.WomVim.openCmdline();
            }
          })
          .catch(() => {});
        return;
      }

      if (e.key === "Enter" && window.WomVim) {
        resetKeyBuffer();
        if (e.target.closest("a, button, summary")) return;
        if (window.WomVim.openSelectedCard()) {
          e.preventDefault();
        }
        return;
      }

      if (e.key === "Escape" && window.WomVim) {
        resetKeyBuffer();
        window.WomVim.clearCardSelection();
        return;
      }

      if (e.key.length === 1) {
        keyBuffer = (keyBuffer + e.key.toLowerCase()).slice(-4);
        clearTimeout(keyBufferTimer);
        keyBufferTimer = setTimeout(resetKeyBuffer, 2000);
        if (keyBuffer === "sock") {
          resetKeyBuffer();
          pupController.sock();
          return;
        }
      } else {
        resetKeyBuffer();
      }

      if (e.key === "j" || e.key === "k") {
        if (window.WomVim && window.WomVim.isQuit()) return;
        const delta = e.key === "j" ? 1 : -1;
        loadToybox("vimmode.js")
          .then(() => {
            if (window.WomVim && !window.WomVim.isQuit()) {
              window.WomVim.stepCard(delta);
            }
          })
          .catch(() => {});
      }
    });
  }

  function initConsoleToybox() {
    console.log(`hi mom <3 — ${GITHUB_PROFILE_URL}`);
    console.log("psst: try wom.help() or press :");

    window.wom = {
      help() {
        console.log(
          [
            "wom toybox:",
            "  wom.roll()       — launch katamari (or click pup 10x)",
            "  wom.wombient()   — toggle nested structural shading (:WombientToggle)",
            "  wom.pup(name?)   — swap pup, or pass 'leo' / 'donut'",
            "  wom.sock()       — acquire Leo's sock (or type 'sock' / :sock)",
            "  wom.theme(mode?) — 'light' | 'dark' | toggle",
            "  wom.hiMom()      — hi mom <3",
            "keys: ':' cmdline, 'j'/'k' cards, Enter open, Esc clear",
          ].join("\n")
        );
      },
      roll() {
        pupController.launchKatamari();
      },
      katamari() {
        pupController.launchKatamari();
      },
      wombient() {
        loadToybox("vimmode.js")
          .then(() => {
            if (window.WomVim) window.WomVim.toggleWombient();
          })
          .catch(() => {});
      },
      pup(name) {
        pupController.set(name);
      },
      sock() {
        pupController.sock();
      },
      theme(mode) {
        return setTheme(mode);
      },
      hiMom() {
        triggerHiMom();
      },
    };
  }

  /* ------------------------------------------------------------------------ */
  /* Bootstrap                                                                */
  /* ------------------------------------------------------------------------ */

  function init() {
    initThemeToggle();
    initHandleEasterEgg();
    initPupToggle();
    initSecretKeys();
    initConsoleToybox();

    initFilters();
    syncWithGitHub();
  }

  init();
})();
