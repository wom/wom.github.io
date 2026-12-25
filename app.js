(() => {
  "use strict";

  /* ------------------------------------------------------------------------ */
  /* Config & Data                                                            */
  /* ------------------------------------------------------------------------ */

  const GITHUB_USER = "wom";
  const GITHUB_PROFILE_URL = `https://github.com/${GITHUB_USER}`;
  const GITHUB_REPOS_URL = `https://api.github.com/users/${GITHUB_USER}/repos?per_page=100&sort=updated`;
  const CACHE_KEY = "wom_gh_repos_v1";
  const CACHE_TTL_MS = 15 * 60 * 1000;
  const THEME_KEY = "wom-theme";
  const SVG_NS = "http://www.w3.org/2000/svg";
  const LEO_SOCK_URL = "https://avatars.githubusercontent.com/u/63154?v=4";

  const CATEGORY_ORDER = ["Neovim", "Tools", "3D", "Other"];
  const CATEGORIES = {
    Neovim: { accent: "sky" },
    Tools: { accent: "peach" },
    "3D": { accent: "sage" },
    Other: { accent: "lavender" },
  };

  const PUPS = [
    {
      name: "Leo",
      src: "assets/leo.jpg",
      alt: "Leo, a Blenheim Cavalier King Charles Spaniel",
    },
    {
      name: "Donut",
      src: "assets/donut.jpg",
      alt: "Donut, a Ruby Cavalier King Charles Spaniel",
    },
  ];

  // Curated catalog & fallback snapshot (preserves descriptions when GitHub returns null)
  const CURATED_PROJECTS = {
    wombient: {
      name: "wombient",
      category: "Neovim",
      description:
        "Ambient structural shading for Neovim buffers — subtle per-block background tints and a soft left stripe powered by Tree-sitter and LSP folds.",
      language: "Lua",
      stars: 15,
      forks: 0,
      pushed_at: "2026-07-06T04:30:31Z",
      html_url: "https://github.com/wom/wombient",
      homepage: null,
      icon: "stripes",
      tags: ["neovim", "lua", "tree-sitter"],
      extraLinks: [],
    },
    womwiki: {
      name: "womwiki",
      category: "Neovim",
      description:
        "A personal wiki plugin for Neovim with daily notes, [[wikilinks]], backlinks, link graph, calendar view, and multi-picker support.",
      language: "Lua",
      stars: 6,
      forks: 2,
      pushed_at: "2026-08-08T05:32:07Z",
      html_url: "https://github.com/wom/womwiki",
      homepage: null,
      icon: "wiki",
      tags: ["neovim", "wiki", "markdown"],
      extraLinks: [],
    },
    storyforge: {
      name: "StoryForge",
      category: "Tools",
      description:
        "Full-screen TUI and MCP server that generates illustrated children's bedtime stories with AI, persistent worlds, and character registries.",
      language: "Python",
      stars: 2,
      forks: 0,
      pushed_at: "2026-11-24T01:11:48Z",
      html_url: "https://github.com/wom/StoryForge",
      homepage: null,
      icon: "book",
      tags: ["tui", "mcp", "bedtime stories"],
      extraLinks: [],
    },
    womodels: {
      name: "womodels",
      category: "3D",
      description:
        "Practical 3D-printable OpenSCAD models for split keyboards and desks — including Glove80 and Go60 perches with built-in phone cradles.",
      language: "OpenSCAD",
      stars: 0,
      forks: 0,
      pushed_at: "2026-11-08T16:58:53Z",
      html_url: "https://github.com/wom/womodels",
      homepage: null,
      icon: "cube",
      tags: ["openscad", "3d printing", "keyboards"],
      extraLinks: [
        {
          label: "Printables",
          url: "https://www.printables.com/model/1881381-go60-perch",
        },
      ],
    },
    parse_cbz: {
      name: "parse_cbz",
      category: "Tools",
      description:
        "Zero-dependency Python dataclass and CLI for parsing manga and comic CBZ filenames — tested on 10,724+ real filenames.",
      language: "Python",
      stars: 0,
      forks: 1,
      pushed_at: "2026-01-20T23:01:35Z",
      html_url: "https://github.com/wom/parse_cbz",
      homepage: null,
      icon: "comic",
      tags: ["python", "cli", "manga"],
      extraLinks: [],
    },
  };

  let allProjects = [];
  let activeCategory = "All";
  const scriptLoadCache = new Map();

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

  function isSafeHttpUrl(url) {
    if (typeof url !== "string" || !url.trim()) {
      return false;
    }
    try {
      const parsed = new URL(url.trim());
      return parsed.protocol === "https:" || parsed.protocol === "http:";
    } catch {
      return false;
    }
  }

  function createExternalLink(url, text, className) {
    const link = document.createElement("a");
    if (className) link.className = className;
    link.href = isSafeHttpUrl(url) ? url : GITHUB_PROFILE_URL;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    link.textContent = text;
    return link;
  }

  function svgEl(tag, attrs = {}) {
    const el = document.createElementNS(SVG_NS, tag);
    for (const [k, v] of Object.entries(attrs)) {
      el.setAttribute(k, String(v));
    }
    return el;
  }

  function loadScriptOnce(src) {
    if (scriptLoadCache.has(src)) {
      return scriptLoadCache.get(src);
    }
    const promise = new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = src;
      script.async = true;
      script.onload = () => resolve();
      script.onerror = () => {
        scriptLoadCache.delete(src);
        reject(new Error(`Failed to load ${src}`));
      };
      document.head.appendChild(script);
    });
    scriptLoadCache.set(src, promise);
    return promise;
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

  function formatUpdatedDate(isoString) {
    if (!isoString) return "";
    const date = new Date(isoString);
    if (Number.isNaN(date.getTime())) return "";
    return date.toLocaleDateString("en-US", {
      month: "short",
      year: "numeric",
    });
  }

  function categoryAccent(category) {
    return (CATEGORIES[category] || CATEGORIES.Other).accent;
  }

  function createProjectIcon(iconKey) {
    const svg = svgEl("svg", {
      viewBox: "0 0 24 24",
      fill: "none",
      stroke: "currentColor",
      "stroke-width": "2",
      "stroke-linecap": "round",
      "stroke-linejoin": "round",
      "aria-hidden": "true",
    });

    switch (iconKey) {
      case "stripes":
        svg.append(
          svgEl("rect", { x: 3, y: 4, width: 18, height: 4, rx: 1.5 }),
          svgEl("rect", { x: 6, y: 10, width: 15, height: 4, rx: 1.5 }),
          svgEl("rect", { x: 9, y: 16, width: 12, height: 4, rx: 1.5 })
        );
        break;
      case "wiki":
        svg.append(
          svgEl("circle", { cx: 6, cy: 12, r: 2.5 }),
          svgEl("circle", { cx: 18, cy: 6, r: 2.5 }),
          svgEl("circle", { cx: 18, cy: 18, r: 2.5 }),
          svgEl("path", { d: "M8.3 10.9 L15.7 7.1" }),
          svgEl("path", { d: "M8.3 13.1 L15.7 16.9" })
        );
        break;
      case "book":
        svg.append(
          svgEl("path", {
            d: "M12 6.5 C10 4.8 6.5 4.5 3 5.5 V18.5 C6.5 17.5 10 17.8 12 19.5",
          }),
          svgEl("path", {
            d: "M12 6.5 C14 4.8 17.5 4.5 21 5.5 V18.5 C17.5 17.5 14 17.8 12 19.5",
          }),
          svgEl("path", { d: "M12 6.5 V19.5" })
        );
        break;
      case "cube":
        svg.append(
          svgEl("path", { d: "M12 3 L20 7.5 V16.5 L12 21 L4 16.5 V7.5 Z" }),
          svgEl("path", { d: "M4 7.5 L12 12 L20 7.5" }),
          svgEl("path", { d: "M12 12 V21" })
        );
        break;
      case "comic":
        svg.append(
          svgEl("rect", { x: 4, y: 4, width: 16, height: 16, rx: 2.5 }),
          svgEl("path", { d: "M4 11 H20" }),
          svgEl("path", { d: "M11 11 V20" })
        );
        break;
      default:
        svg.append(
          svgEl("path", {
            d: "M12 3 L14.2 9.2 L20.5 11.5 L14.2 13.8 L12 20 L9.8 13.8 L3.5 11.5 L9.8 9.2 Z",
          })
        );
        break;
    }

    return svg;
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

  function inferCategory(repo) {
    const langLower =
      typeof repo.language === "string" ? repo.language.toLowerCase() : "";
    const nameLower =
      typeof repo.name === "string" ? repo.name.toLowerCase() : "";
    const descLower =
      typeof repo.description === "string" ? repo.description.toLowerCase() : "";
    const topicsLower = Array.isArray(repo.topics)
      ? repo.topics.join(" ").toLowerCase()
      : "";
    const haystack = `${nameLower} ${descLower} ${topicsLower}`;

    if (langLower === "lua" || /\bneovim\b|\bnvim\b/.test(haystack)) {
      return "Neovim";
    }
    if (langLower === "openscad" || /\bopenscad\b|\b3d\b|\bstl\b/.test(haystack)) {
      return "3D";
    }
    if (
      /\bcli\b|\btui\b|\btool\b|\bmcp\b/.test(haystack) ||
      ["python", "rust", "go", "shell", "typescript", "javascript"].includes(
        langLower
      )
    ) {
      return "Tools";
    }
    return "Other";
  }

  function sortProjects(projects) {
    return projects.slice().sort((a, b) => {
      if (b.stars !== a.stars) return b.stars - a.stars;
      return (
        new Date(b.pushed_at || 0).getTime() -
        new Date(a.pushed_at || 0).getTime()
      );
    });
  }

  function buildFallbackProjects() {
    const items = Object.values(CURATED_PROJECTS).map((project) => {
      const category = project.category || "Other";
      return { ...project, category, accent: categoryAccent(category) };
    });
    return sortProjects(items);
  }

  function mergeApiRepos(apiRepos) {
    const filtered = apiRepos.filter((repo) => {
      if (!repo || typeof repo.name !== "string") return false;
      if (repo.fork === true || repo.archived === true) return false;
      if (repo.name.toLowerCase() === "wom.github.io") return false;
      return true;
    });

    const merged = filtered.map((repo) => {
      const key = repo.name.toLowerCase();
      const curated = CURATED_PROJECTS[key];
      const apiDesc =
        typeof repo.description === "string" ? repo.description.trim() : "";

      const description = apiDesc
        ? apiDesc
        : curated && curated.description
          ? curated.description
          : "A public project by @wom.";

      const tags =
        curated && Array.isArray(curated.tags) && curated.tags.length > 0
          ? curated.tags
          : Array.isArray(repo.topics)
            ? repo.topics.slice(0, 3)
            : [];

      const category = curated ? curated.category : inferCategory(repo);

      return {
        name: repo.name,
        category,
        description,
        language: repo.language || (curated ? curated.language : null),
        stars:
          typeof repo.stargazers_count === "number"
            ? repo.stargazers_count
            : curated
              ? curated.stars
              : 0,
        forks:
          typeof repo.forks_count === "number"
            ? repo.forks_count
            : curated
              ? curated.forks
              : 0,
        pushed_at: repo.pushed_at || (curated ? curated.pushed_at : null),
        html_url: isSafeHttpUrl(repo.html_url)
          ? repo.html_url
          : curated
            ? curated.html_url
            : `${GITHUB_PROFILE_URL}/${encodeURIComponent(repo.name)}`,
        homepage: isSafeHttpUrl(repo.homepage)
          ? repo.homepage.trim()
          : curated && isSafeHttpUrl(curated.homepage)
            ? curated.homepage
            : null,
        accent: categoryAccent(category),
        icon: curated ? curated.icon : "sparkle",
        tags,
        extraLinks:
          curated && Array.isArray(curated.extraLinks) ? curated.extraLinks : [],
      };
    });

    return merged.length > 0 ? sortProjects(merged) : buildFallbackProjects();
  }

  function renderHeroStats(projects) {
    const statsEl = document.getElementById("hero-stats");
    if (!statsEl) return;

    const totalStars = projects.reduce((sum, p) => sum + (p.stars || 0), 0);
    const projectWord = projects.length === 1 ? "project" : "projects";
    const starWord = totalStars === 1 ? "star" : "stars";
    statsEl.textContent = `${projects.length} public ${projectWord} · ${totalStars} ${starWord}`;
  }

  function renderFilters(projects) {
    const filterBar = document.getElementById("filter-bar");
    if (!filterBar) return;

    const present = new Set(projects.map((p) => p.category || "Other"));
    const items = ["All", ...CATEGORY_ORDER.filter((cat) => present.has(cat))];

    if (!items.includes(activeCategory)) {
      activeCategory = "All";
    }

    const fragment = document.createDocumentFragment();
    for (const cat of items) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "filter-pill";

      if (cat !== "All") {
        btn.classList.add("has-accent", `filter-accent-${categoryAccent(cat)}`);
        const dot = document.createElement("span");
        dot.className = "filter-dot";
        dot.setAttribute("aria-hidden", "true");
        btn.appendChild(dot);
      }

      const label = document.createElement("span");
      label.textContent = cat;
      btn.appendChild(label);

      btn.setAttribute("aria-pressed", String(cat === activeCategory));
      btn.addEventListener("click", () => {
        const next = cat !== "All" && activeCategory === cat ? "All" : cat;
        if (next === activeCategory) return;
        activeCategory = next;
        renderFilters(allProjects);
        renderProjects(allProjects);
      });
      fragment.appendChild(btn);
    }

    filterBar.replaceChildren(fragment);
  }

  function createProjectCard(project, index) {
    const card = document.createElement("article");
    card.className = `project-card card-accent-${project.accent || "lavender"}`;
    card.style.animationDelay = `${Math.min(index * 40, 240)}ms`;

    const header = document.createElement("div");
    header.className = "card-header";

    const titleWrap = document.createElement("div");
    titleWrap.className = "card-title-wrap";

    const iconBadge = document.createElement("span");
    iconBadge.className = "icon-badge";
    iconBadge.appendChild(createProjectIcon(project.icon));

    const title = document.createElement("h3");
    title.className = "card-title";
    title.appendChild(createExternalLink(project.html_url, project.name));

    titleWrap.append(iconBadge, title);

    const counts = document.createElement("div");
    counts.className = "card-counts";

    const starItem = document.createElement("span");
    starItem.className = "count-item";
    starItem.title = `${project.stars} stars`;
    starItem.setAttribute("aria-label", `${project.stars} stars`);
    starItem.textContent = `★ ${project.stars}`;
    counts.appendChild(starItem);

    if (project.forks > 0) {
      const forkLabel = `${project.forks} ${project.forks === 1 ? "fork" : "forks"}`;
      const forkItem = document.createElement("span");
      forkItem.className = "count-item";
      forkItem.title = forkLabel;
      forkItem.setAttribute("aria-label", forkLabel);
      forkItem.textContent = `⑂ ${project.forks}`;
      counts.appendChild(forkItem);
    }

    header.append(titleWrap, counts);

    const desc = document.createElement("p");
    desc.className = "card-description";
    desc.textContent = project.description;

    card.append(header, desc);

    if (Array.isArray(project.tags) && project.tags.length > 0) {
      const tagsRow = document.createElement("div");
      tagsRow.className = "card-tags";
      for (const tag of project.tags) {
        const chip = document.createElement("span");
        chip.className = "tag-chip";
        chip.textContent = tag;
        tagsRow.appendChild(chip);
      }
      card.appendChild(tagsRow);
    }

    const footer = document.createElement("div");
    footer.className = "card-footer";

    const meta = document.createElement("div");
    meta.className = "card-meta";

    const updated = formatUpdatedDate(project.pushed_at);
    if (project.language) {
      const langSpan = document.createElement("span");
      langSpan.textContent = project.language;
      meta.appendChild(langSpan);
    }
    if (project.language && updated) {
      const sep = document.createElement("span");
      sep.className = "meta-sep";
      sep.setAttribute("aria-hidden", "true");
      sep.textContent = "·";
      meta.appendChild(sep);
    }
    if (updated) {
      const dateSpan = document.createElement("span");
      dateSpan.textContent = updated;
      meta.appendChild(dateSpan);
    }

    const links = document.createElement("div");
    links.className = "card-links";

    const extraCandidates = [];
    if (project.homepage && project.homepage !== project.html_url) {
      extraCandidates.push({ label: "Site", url: project.homepage });
    }
    if (Array.isArray(project.extraLinks)) {
      extraCandidates.push(...project.extraLinks);
    }

    for (const item of extraCandidates) {
      if (!item || !isSafeHttpUrl(item.url)) continue;
      links.appendChild(createExternalLink(item.url, `${item.label} ↗`, "card-link"));
    }

    links.appendChild(createExternalLink(project.html_url, "GitHub ↗", "card-link"));

    footer.append(meta, links);
    card.appendChild(footer);

    return card;
  }

  function renderProjects(projects) {
    const grid = document.getElementById("projects-grid");
    if (!grid) return;

    const visible =
      activeCategory === "All"
        ? projects
        : projects.filter((p) => p.category === activeCategory);

    if (visible.length === 0) {
      const empty = document.createElement("p");
      empty.className = "empty-state";
      empty.textContent = "No matching projects.";
      grid.replaceChildren(empty);
      return;
    }

    const fragment = document.createDocumentFragment();
    visible.forEach((project, idx) => {
      fragment.appendChild(createProjectCard(project, idx));
    });
    grid.replaceChildren(fragment);
  }

  function setSyncBadge(isLive, label) {
    const badge = document.getElementById("sync-badge");
    if (!badge) return;
    badge.classList.toggle("is-live", isLive);
    badge.textContent = label;
    badge.title = isLive
      ? "Synced with GitHub API (cached 15 min)"
      : "Showing curated fallback snapshot";
  }

  function applyProjects(projects, isLive) {
    allProjects = projects;
    renderHeroStats(allProjects);
    renderFilters(allProjects);
    renderProjects(allProjects);
    setSyncBadge(isLive, isLive ? "live" : "snapshot");
  }

  function readCachedRepos() {
    try {
      const raw = sessionStorage.getItem(CACHE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (!parsed || !Array.isArray(parsed.data)) return null;
      if (Date.now() - parsed.savedAt > CACHE_TTL_MS) return null;
      return parsed.data;
    } catch {
      return null;
    }
  }

  function writeCachedRepos(data) {
    try {
      sessionStorage.setItem(
        CACHE_KEY,
        JSON.stringify({ savedAt: Date.now(), data })
      );
    } catch {
      // Ignore storage quota/privacy errors
    }
  }

  async function syncWithGitHub() {
    const cached = readCachedRepos();
    if (cached) {
      applyProjects(mergeApiRepos(cached), true);
      return;
    }

    try {
      const res = await fetch(GITHUB_REPOS_URL, {
        headers: { Accept: "application/vnd.github+json" },
      });
      if (!res.ok) throw new Error(`GitHub API ${res.status}`);
      const data = await res.json();
      if (!Array.isArray(data)) throw new Error("Unexpected API payload");
      writeCachedRepos(data);
      applyProjects(mergeApiRepos(data), true);
    } catch {
      setSyncBadge(false, "snapshot");
    }
  }

  /* ------------------------------------------------------------------------ */
  /* Theme                                                                    */
  /* ------------------------------------------------------------------------ */

  function applyTheme(theme) {
    const normalized = theme === "dark" ? "dark" : "light";
    document.documentElement.setAttribute("data-theme", normalized);

    const toggle = document.getElementById("theme-toggle");
    if (!toggle) return;

    const isDark = normalized === "dark";
    toggle.setAttribute("aria-pressed", String(isDark));
    toggle.setAttribute(
      "aria-label",
      isDark ? "Switch to light theme" : "Switch to dark theme"
    );

    const iconWrap = toggle.querySelector(".theme-icon");
    if (iconWrap) {
      iconWrap.replaceChildren(createThemeIcon(normalized));
    }

    const label = toggle.querySelector(".theme-label");
    if (label) {
      label.textContent = isDark ? "Light" : "Dark";
    }
  }

  function setTheme(mode) {
    const current =
      document.documentElement.getAttribute("data-theme") === "dark"
        ? "dark"
        : "light";
    const next =
      mode === "dark" || mode === "light"
        ? mode
        : current === "dark"
          ? "light"
          : "dark";
    applyTheme(next);
    try {
      localStorage.setItem(THEME_KEY, next);
    } catch {
      // Ignore storage errors
    }
    return next;
  }

  function initThemeToggle() {
    const current =
      document.documentElement.getAttribute("data-theme") === "dark"
        ? "dark"
        : "light";
    applyTheme(current);

    const toggle = document.getElementById("theme-toggle");
    if (!toggle) return;
    toggle.addEventListener("click", () => setTheme());
  }

  /* ------------------------------------------------------------------------ */
  /* Easter Eggs & Toybox                                                     */
  /* ------------------------------------------------------------------------ */

  function initHandleEasterEgg() {
    const btn = document.getElementById("handle-egg");
    if (!btn) return;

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
    if (!toggle || !mainImg || !secondaryImg || !caption) return;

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
      mainImg.src = current.src;
      mainImg.alt = current.alt;
      secondaryImg.src = other.src;
      caption.textContent = captionText || current.name;
      toggle.setAttribute(
        "aria-label",
        `Showing ${current.name}. Click to switch to ${other.name}.`
      );
    }

    function activateSockMode() {
      clearTimeout(resetTimer);
      activePupIndex = 0;
      inSockMode = true;
      secondaryImg.src = PUPS[1].src;
      mainImg.alt = "Leo with a sock in his mouth";
      caption.textContent = "Leo · sock acquired";
      toggle.setAttribute(
        "aria-label",
        "Showing Leo with a sock. Click to switch to Donut."
      );

      mainImg.onerror = () => {
        mainImg.onerror = null;
        inSockMode = false;
        mainImg.src = PUPS[0].src;
        mainImg.alt = PUPS[0].alt;
        caption.textContent = "Leo · sock (offline)";
      };
      mainImg.src = LEO_SOCK_URL;
    }

    function launchKatamari(forcedIndex) {
      if (window.WomVim && window.WomVim.isQuit()) {
        window.WomVim.reopenPage();
      }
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
            src: mainImg.currentSrc || mainImg.src,
            alt: mainImg.alt,
          }
        : current;
      caption.textContent = current.name;

      loadScriptOnce("katamari.js")
        .then(() => {
          if (window.WomKatamari && !window.WomKatamari.isActive()) {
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
        loadScriptOnce("katamari.js").catch(() => {});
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
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (isEditableTarget(e.target)) return;
      if (window.WomKatamari && window.WomKatamari.isActive()) return;
      if (window.WomVim && window.WomVim.isCmdlineOpen()) return;

      if (e.key === ":") {
        e.preventDefault();
        resetKeyBuffer();
        loadScriptOnce("vimmode.js")
          .then(() => {
            if (window.WomVim) window.WomVim.openCmdline();
          })
          .catch(() => {});
        return;
      }

      if (e.key === "Enter" && window.WomVim) {
        resetKeyBuffer();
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
        loadScriptOnce("vimmode.js")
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
        loadScriptOnce("vimmode.js")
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

    applyProjects(buildFallbackProjects(), false);
    syncWithGitHub();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
