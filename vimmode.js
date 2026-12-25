(() => {
  "use strict";

  const COMMANDS = [
    "WombientToggle",
    "WombientEnable",
    "WombientDisable",
    "katamari",
    "set bg=dark",
    "set bg=light",
    "colorscheme dark",
    "colorscheme light",
    "pup",
    "leo",
    "donut",
    "sock",
    "q",
    "q!",
    "wq",
    "e!",
    "help",
  ];

  const HISTORY_MAX = 25;
  const TOAST_DURATION_MS = 3600;

  let cmdlineEl = null;
  let inputEl = null;
  let toastEl = null;
  let toastTimer = null;
  let closedEl = null;
  let history = [];
  let historyCursor = 0;

  let tabMatches = [];
  let tabIndex = -1;

  /* ------------------------------------------------------------------------ */
  /* Toast & State Helpers                                                    */
  /* ------------------------------------------------------------------------ */

  function hideToast() {
    clearTimeout(toastTimer);
    if (toastEl) {
      toastEl.classList.remove("is-visible");
    }
  }

  function showToast(message) {
    if (!toastEl) {
      toastEl = document.createElement("div");
      toastEl.id = "vim-toast";
      toastEl.setAttribute("role", "status");
      toastEl.setAttribute("aria-live", "polite");
      document.body.appendChild(toastEl);
    }

    toastEl.textContent = message;
    toastEl.classList.add("is-visible");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      if (toastEl) {
        toastEl.classList.remove("is-visible");
      }
    }, TOAST_DURATION_MS);
  }

  function isCmdlineOpen() {
    return Boolean(cmdlineEl && cmdlineEl.classList.contains("is-open"));
  }

  function isQuit() {
    const shell = document.querySelector(".page-shell");
    return Boolean(shell && shell.classList.contains("is-vim-quit"));
  }

  /* ------------------------------------------------------------------------ */
  /* Wombient Shading & Card Navigation                                       */
  /* ------------------------------------------------------------------------ */

  function setWombient(enabled) {
    if (enabled) {
      document.documentElement.setAttribute("data-wombient", "on");
      showToast("wombient: enabled");
    } else {
      document.documentElement.removeAttribute("data-wombient");
      showToast("wombient: disabled");
    }
    return enabled;
  }

  function toggleWombient() {
    const next = document.documentElement.getAttribute("data-wombient") !== "on";
    return setWombient(next);
  }

  function getCards() {
    return Array.from(document.querySelectorAll("#projects-grid .project-card"));
  }

  function clearCardSelection() {
    let hadSelection = false;
    for (const card of getCards()) {
      if (card.classList.contains("is-vim-selected")) {
        card.classList.remove("is-vim-selected");
        hadSelection = true;
      }
    }
    return hadSelection;
  }

  function stepCard(delta) {
    if (isQuit()) return false;
    const cards = getCards();
    if (cards.length === 0) return false;

    const currentIdx = cards.findIndex((c) =>
      c.classList.contains("is-vim-selected")
    );
    const nextIdx =
      currentIdx === -1
        ? delta >= 0
          ? 0
          : cards.length - 1
        : (currentIdx + delta + cards.length) % cards.length;

    for (const card of cards) {
      card.classList.remove("is-vim-selected");
    }

    const target = cards[nextIdx];
    target.classList.add("is-vim-selected");
    target.scrollIntoView({ block: "nearest", behavior: "smooth" });
    return true;
  }

  function openSelectedCard() {
    const active = document.querySelector(
      "#projects-grid .project-card.is-vim-selected"
    );
    if (!active) return false;

    const link = active.querySelector(".card-title a");
    if (!link || !link.href) return false;

    window.open(link.href, "_blank", "noopener,noreferrer");
    return true;
  }

  /* ------------------------------------------------------------------------ */
  /* Quit / Reopen                                                            */
  /* ------------------------------------------------------------------------ */

  function quitPage() {
    clearCardSelection();
    const shell = document.querySelector(".page-shell");
    if (shell) {
      shell.classList.add("is-vim-quit");
    }

    if (!closedEl) {
      closedEl = document.createElement("div");
      closedEl.id = "vim-closed";

      const status = document.createElement("p");
      status.className = "vim-closed-status";
      status.textContent = "[Process exited 0]";

      const reopenBtn = document.createElement("button");
      reopenBtn.type = "button";
      reopenBtn.className = "vim-reopen-btn";
      reopenBtn.textContent = ":e! to reopen";
      reopenBtn.addEventListener("click", () => {
        reopenPage();
        showToast("reopened");
      });

      closedEl.append(status, reopenBtn);
      document.body.appendChild(closedEl);
      reopenBtn.focus();
    }
  }

  function reopenPage() {
    const shell = document.querySelector(".page-shell");
    if (shell) {
      shell.classList.remove("is-vim-quit");
    }
    if (closedEl && closedEl.parentNode) {
      closedEl.parentNode.removeChild(closedEl);
    }
    closedEl = null;
  }

  /* ------------------------------------------------------------------------ */
  /* Command Table                                                            */
  /* ------------------------------------------------------------------------ */

  const COMMAND_HANDLERS = {
    wombienttoggle: () => toggleWombient(),
    wombientenable: () => setWombient(true),
    wombientdisable: () => setWombient(false),
    katamari: () => {
      clearCardSelection();
      if (isQuit()) reopenPage();
      if (window.wom && typeof window.wom.roll === "function") {
        window.wom.roll();
      }
    },
    dark: () => {
      if (window.wom && typeof window.wom.theme === "function") {
        window.wom.theme("dark");
      }
      showToast("background=dark");
    },
    light: () => {
      if (window.wom && typeof window.wom.theme === "function") {
        window.wom.theme("light");
      }
      showToast("background=light");
    },
    pup: () => {
      if (window.wom && typeof window.wom.pup === "function") {
        window.wom.pup();
      }
    },
    leo: () => {
      if (window.wom && typeof window.wom.pup === "function") {
        window.wom.pup("leo");
      }
      showToast("Leo");
    },
    donut: () => {
      if (window.wom && typeof window.wom.pup === "function") {
        window.wom.pup("donut");
      }
      showToast("Donut");
    },
    sock: () => {
      if (window.wom && typeof window.wom.sock === "function") {
        window.wom.sock();
      }
      showToast("Leo · sock acquired");
    },
    himom: () => {
      if (window.wom && typeof window.wom.hiMom === "function") {
        window.wom.hiMom();
      }
      showToast("hi mom <3");
    },
    q: () => showToast("E37: No write since last change (add ! to override)"),
    "q!": () => quitPage(),
    "e!": () => {
      reopenPage();
      showToast("reopened");
    },
    help: () =>
      showToast(
        ":WombientToggle · :katamari · :set bg=dark|light · :sock · :q! · j/k"
      ),
  };

  const COMMAND_ALIASES = {
    wombient: "wombienttoggle",
    roll: "katamari",
    "set bg=dark": "dark",
    "set background=dark": "dark",
    "colorscheme dark": "dark",
    "set bg=light": "light",
    "set background=light": "light",
    "colorscheme light": "light",
    "hi mom": "himom",
    wq: "q!",
    h: "help",
  };

  function runCommand(raw) {
    const trimmed = String(raw || "").trim().replace(/^:+/, "").trim();
    if (!trimmed) return;

    const lower = trimmed.toLowerCase().replace(/\s+/g, " ");
    const key = COMMAND_ALIASES[lower] || lower;
    const handler = COMMAND_HANDLERS[key];

    if (handler) {
      handler();
    } else {
      showToast(`E492: Not an editor command: ${trimmed}`);
    }
  }

  /* ------------------------------------------------------------------------ */
  /* Command-Line UI                                                          */
  /* ------------------------------------------------------------------------ */

  function resetTabCycle() {
    tabMatches = [];
    tabIndex = -1;
  }

  function closeCmdline() {
    if (!cmdlineEl) return;
    resetTabCycle();
    cmdlineEl.classList.remove("is-open");
    if (inputEl) {
      inputEl.value = "";
      inputEl.blur();
    }
  }

  function autocompleteInput() {
    if (!inputEl) return;

    if (tabMatches.length === 0) {
      const prefix = inputEl.value.trim().toLowerCase();
      tabMatches = prefix
        ? COMMANDS.filter((cmd) => cmd.toLowerCase().startsWith(prefix))
        : COMMANDS.slice();
      tabIndex = -1;
    }

    if (tabMatches.length === 0) return;
    tabIndex = (tabIndex + 1) % tabMatches.length;
    inputEl.value = tabMatches[tabIndex];
  }

  function ensureCmdline() {
    if (cmdlineEl) return;

    cmdlineEl = document.createElement("form");
    cmdlineEl.id = "vim-cmdline";
    cmdlineEl.setAttribute("role", "search");
    cmdlineEl.setAttribute("aria-label", "Neovim command line");

    const prefix = document.createElement("span");
    prefix.className = "vim-cmdline-prefix";
    prefix.setAttribute("aria-hidden", "true");
    prefix.textContent = ":";

    inputEl = document.createElement("input");
    inputEl.type = "text";
    inputEl.className = "vim-cmdline-input";
    inputEl.autocomplete = "off";
    inputEl.spellcheck = false;
    inputEl.setAttribute("aria-label", "Neovim command");
    inputEl.placeholder = "help";

    cmdlineEl.append(prefix, inputEl);
    document.body.appendChild(cmdlineEl);

    cmdlineEl.addEventListener("submit", (e) => {
      e.preventDefault();
      const raw = inputEl.value.trim();
      closeCmdline();
      if (raw) {
        history.push(raw);
        if (history.length > HISTORY_MAX) {
          history = history.slice(-HISTORY_MAX);
        }
        historyCursor = history.length;
        runCommand(raw);
      }
    });

    inputEl.addEventListener("input", resetTabCycle);

    inputEl.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        closeCmdline();
        return;
      }
      if (e.key === "Tab") {
        e.preventDefault();
        autocompleteInput();
        return;
      }
      if (e.key === "ArrowUp") {
        if (history.length === 0) return;
        e.preventDefault();
        resetTabCycle();
        historyCursor = Math.max(0, historyCursor - 1);
        inputEl.value = history[historyCursor] || "";
        return;
      }
      if (e.key === "ArrowDown") {
        if (history.length === 0) return;
        e.preventDefault();
        resetTabCycle();
        historyCursor = Math.min(history.length, historyCursor + 1);
        inputEl.value = history[historyCursor] || "";
      }
    });
  }

  function openCmdline() {
    ensureCmdline();
    hideToast();
    resetTabCycle();
    historyCursor = history.length;
    inputEl.value = "";
    cmdlineEl.classList.add("is-open");
    inputEl.focus();
  }

  window.WomVim = {
    openCmdline,
    closeCmdline,
    toggleWombient,
    setWombient,
    stepCard,
    openSelectedCard,
    clearCardSelection,
    runCommand,
    reopenPage,
    isCmdlineOpen,
    isQuit,
  };
})();
