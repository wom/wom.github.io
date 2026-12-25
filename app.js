(() => {
  "use strict";

  console.log("hi mom <3 — https://github.com/wom");

  const GITHUB_USER = "wom";
  const GITHUB_REPOS_URL = `https://api.github.com/users/${GITHUB_USER}/repos?per_page=100&sort=updated`;
  const CACHE_KEY = "wom_gh_repos_v1";
  const CACHE_TTL_MS = 15 * 60 * 1000;
  const THEME_KEY = "wom-theme";
  const SVG_NS = "http://www.w3.org/2000/svg";
  const CATEGORY_ORDER = ["Neovim", "Tools", "3D", "Other"];
  const CATEGORIES = {
    Neovim: { accent: "sky" },
    Tools: { accent: "peach" },
    "3D": { accent: "sage" },
    Other: { accent: "lavender" },
  };

  // Curated catalog & fallback snapshot (keeps descriptions intact when GitHub description is null)
  const CURATED_PROJECTS = {
    wombient: {
      name: "wombient",
      category: "Neovim",
      description:
        "Ambient structural shading for Neovim buffers — subtle per-block background tints and a soft left stripe powered by Tree-sitter and LSP folds.",
      language: "Lua",
      stars: 14,
      forks: 0,
      pushed_at: "2026-07-06T04:30:31Z",
      html_url: "https://github.com/wom/wombient",
      homepage: null,
      accent: "sky",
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
      accent: "sky",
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
      accent: "peach",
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
      accent: "sage",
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
      accent: "peach",
      icon: "comic",
      tags: ["python", "cli", "manga"],
      extraLinks: [],
    },
  };

  let allProjects = [];
  let activeCategory = "All";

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

  function svgEl(tag, attrs = {}) {
    const el = document.createElementNS(SVG_NS, tag);
    for (const [k, v] of Object.entries(attrs)) {
      el.setAttribute(k, String(v));
    }
    return el;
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

  function inferCategory(repo) {
    const lang = typeof repo.language === "string" ? repo.language : "";
    const langLower = lang.toLowerCase();
    const nameLower = typeof repo.name === "string" ? repo.name.toLowerCase() : "";
    const descLower =
      typeof repo.description === "string" ? repo.description.toLowerCase() : "";
    const topicsLower = Array.isArray(repo.topics)
      ? repo.topics.join(" ").toLowerCase()
      : "";
    const haystack = `${nameLower} ${descLower} ${topicsLower}`;

    if (
      langLower === "lua" ||
      /\bneovim\b|\bnvim\b/.test(haystack)
    ) {
      return "Neovim";
    }
    if (
      langLower === "openscad" ||
      /\bopenscad\b|\b3d\b|\bstl\b/.test(haystack)
    ) {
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

  function formatUpdatedDate(isoString) {
    if (!isoString) return "";
    const date = new Date(isoString);
    if (Number.isNaN(date.getTime())) return "";
    return date.toLocaleDateString("en-US", {
      month: "short",
      year: "numeric",
    });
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
      const accent = (CATEGORIES[category] || CATEGORIES.Other).accent;
      return { ...project, category, accent };
    });
    return sortProjects(items);
  }

  function mergeApiRepos(apiRepos) {
    const merged = [];
    const filtered = apiRepos.filter((repo) => {
      if (!repo || typeof repo.name !== "string") return false;
      if (repo.fork === true || repo.archived === true) return false;
      if (repo.name.toLowerCase() === "wom.github.io") return false;
      return true;
    });

    for (const repo of filtered) {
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
      const accent = (CATEGORIES[category] || CATEGORIES.Other).accent;

      merged.push({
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
            : `https://github.com/${GITHUB_USER}/${encodeURIComponent(repo.name)}`,
        homepage: isSafeHttpUrl(repo.homepage)
          ? repo.homepage.trim()
          : curated && isSafeHttpUrl(curated.homepage)
            ? curated.homepage
            : null,
        accent,
        icon: curated ? curated.icon : "sparkle",
        tags,
        extraLinks:
          curated && Array.isArray(curated.extraLinks) ? curated.extraLinks : [],
      });
    }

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
        const accent = (CATEGORIES[cat] || CATEGORIES.Other).accent;
        btn.classList.add("has-accent", `filter-accent-${accent}`);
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
    card.className = `project-card card-accent-${project.accent || "blue"}`;
    card.style.animationDelay = `${Math.min(index * 40, 240)}ms`;

    // Header
    const header = document.createElement("div");
    header.className = "card-header";

    const titleWrap = document.createElement("div");
    titleWrap.className = "card-title-wrap";

    const iconBadge = document.createElement("span");
    iconBadge.className = "icon-badge";
    iconBadge.appendChild(createProjectIcon(project.icon));

    const title = document.createElement("h3");
    title.className = "card-title";
    const titleLink = document.createElement("a");
    titleLink.href = isSafeHttpUrl(project.html_url)
      ? project.html_url
      : "https://github.com/wom";
    titleLink.target = "_blank";
    titleLink.rel = "noopener noreferrer";
    titleLink.textContent = project.name;
    title.appendChild(titleLink);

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
      const forkItem = document.createElement("span");
      forkItem.className = "count-item";
      forkItem.title = `${project.forks} ${project.forks === 1 ? "fork" : "forks"}`;
      forkItem.setAttribute(
        "aria-label",
        `${project.forks} ${project.forks === 1 ? "fork" : "forks"}`
      );
      forkItem.textContent = `⑂ ${project.forks}`;
      counts.appendChild(forkItem);
    }

    header.append(titleWrap, counts);

    // Description
    const desc = document.createElement("p");
    desc.className = "card-description";
    desc.textContent = project.description;

    card.append(header, desc);

    // Tags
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

    // Footer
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
      for (const item of project.extraLinks) {
        extraCandidates.push(item);
      }
    }

    for (const item of extraCandidates) {
      if (!item || !isSafeHttpUrl(item.url)) continue;
      const extraLink = document.createElement("a");
      extraLink.className = "card-link";
      extraLink.href = item.url;
      extraLink.target = "_blank";
      extraLink.rel = "noopener noreferrer";
      extraLink.textContent = `${item.label} ↗`;
      links.appendChild(extraLink);
    }

    const ghLink = document.createElement("a");
    ghLink.className = "card-link";
    ghLink.href = isSafeHttpUrl(project.html_url)
      ? project.html_url
      : "https://github.com/wom";
    ghLink.target = "_blank";
    ghLink.rel = "noopener noreferrer";
    ghLink.textContent = "GitHub ↗";
    links.appendChild(ghLink);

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
      allProjects = mergeApiRepos(cached);
      renderHeroStats(allProjects);
      renderFilters(allProjects);
      renderProjects(allProjects);
      setSyncBadge(true, "live");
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
      allProjects = mergeApiRepos(data);
      renderHeroStats(allProjects);
      renderFilters(allProjects);
      renderProjects(allProjects);
      setSyncBadge(true, "live");
    } catch {
      setSyncBadge(false, "snapshot");
    }
  }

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

  function initThemeToggle() {
    const current =
      document.documentElement.getAttribute("data-theme") === "dark"
        ? "dark"
        : "light";
    applyTheme(current);

    const toggle = document.getElementById("theme-toggle");
    if (!toggle) return;

    toggle.addEventListener("click", () => {
      const next =
        document.documentElement.getAttribute("data-theme") === "dark"
          ? "light"
          : "dark";
      applyTheme(next);
      try {
        localStorage.setItem(THEME_KEY, next);
      } catch {
        // Ignore storage errors
      }
    });
  }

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

    btn.addEventListener("click", () => {
      clearTimeout(resetTimer);
      if (showingEgg) {
        reset();
        return;
      }
      showingEgg = true;
      btn.textContent = "hi mom <3";
      btn.classList.add("is-egg");
      resetTimer = setTimeout(reset, 2000);
    });
  }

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

  function initPupToggle() {
    const toggle = document.getElementById("pup-toggle");
    const mainImg = document.getElementById("pup-main-img");
    const secondaryImg = document.getElementById("pup-secondary-img");
    const caption = document.getElementById("pup-caption");
    if (!toggle || !mainImg || !secondaryImg || !caption) return;

    const KATAMARI_CLICKS = 10;
    let activePupIndex = 0;
    let clickCount = 0;
    let resetTimer = null;
    let rumbleTimer = null;

    toggle.addEventListener("click", () => {
      if (window.WomKatamari && window.WomKatamari.isActive()) return;

      clearTimeout(resetTimer);
      clickCount += 1;

      if (clickCount >= KATAMARI_CLICKS && window.WomKatamari) {
        clickCount = 0;
        const current = PUPS[activePupIndex];
        caption.textContent = current.name;
        window.WomKatamari.start({
          pup: current,
          originEl: mainImg,
          onStop: () => {
            clickCount = 0;
            caption.textContent = PUPS[activePupIndex].name;
          },
        });
        return;
      }

      activePupIndex = (activePupIndex + 1) % PUPS.length;
      const current = PUPS[activePupIndex];
      const other = PUPS[(activePupIndex + 1) % PUPS.length];

      mainImg.src = current.src;
      mainImg.alt = current.alt;
      secondaryImg.src = other.src;
      toggle.setAttribute(
        "aria-label",
        `Showing ${current.name}. Click to switch to ${other.name}.`
      );

      if (clickCount >= 7) {
        caption.textContent =
          clickCount === 9 ? `${current.name} · hold on` : `${current.name} · ...`;
        toggle.classList.remove("is-rumbling");
        void toggle.offsetWidth;
        toggle.classList.add("is-rumbling");
        clearTimeout(rumbleTimer);
        rumbleTimer = setTimeout(() => toggle.classList.remove("is-rumbling"), 260);
      } else {
        caption.textContent = current.name;
      }

      resetTimer = setTimeout(() => {
        clickCount = 0;
        if (!window.WomKatamari || !window.WomKatamari.isActive()) {
          caption.textContent = PUPS[activePupIndex].name;
        }
      }, 6000);
    });
  }

  function init() {
    initThemeToggle();
    initHandleEasterEgg();
    initPupToggle();

    // Instant first paint from curated snapshot
    allProjects = buildFallbackProjects();
    renderHeroStats(allProjects);
    renderFilters(allProjects);
    renderProjects(allProjects);
    setSyncBadge(false, "snapshot");

    // Refresh quietly from GitHub API
    syncWithGitHub();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
