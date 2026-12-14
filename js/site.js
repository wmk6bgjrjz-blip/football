// Shared bits used by every page: the list of games, the player name, the top bar.
const Site = (() => {
  const cfg = window.SITE_CONFIG || {};
  const NAME_KEY = "arcade.playerName";

  // Every game on the site. To add a game, add an entry here and a page in games/.
  const games = [
    {
      id: "reaction",
      title: "Quick Draw",
      blurb: "Click the instant the pad turns green. Five rounds, lowest average wins.",
      icon: "⚡",
      accent: "#ffd23f",
      lowerIsBetter: true,
      format: (s) => `${s} ms`,
    },
    {
      id: "dodge",
      title: "Dodge",
      blurb: "Slide left and right to avoid the falling blocks. They keep getting faster.",
      icon: "◆",
      accent: "#3ee0c4",
      lowerIsBetter: false,
      format: (s) => `${s} dodged`,
    },
    {
      id: "trivia",
      title: "NFL Trivia",
      blurb: "10 football questions against the clock, on Easy, Medium or Hard. Answer fast for more points.",
      icon: "🏈",
      accent: "#4ade80",
      board: "trivia-hard", // the home page shows the top Hard score
      boardLabel: "Hard",
      lowerIsBetter: false,
      format: (s) => `${s.toLocaleString()} pts`,
    },
    {
      id: "pindrop",
      title: "Pin Drop",
      blurb: "We name a place, you drop a pin on the map. Football stadiums, the USA or the whole world. Closer = more points.",
      icon: "📍",
      accent: "#ff8a3d",
      board: "pindrop-world", // the home page shows the top World score
      boardLabel: "World",
      lowerIsBetter: false,
      format: (s) => `${s.toLocaleString()} pts`,
    },
  ];

  const game = (id) => games.find((g) => g.id === id);

  // Letters (any language), numbers, spaces, _ . -  — max 16 characters.
  function cleanName(s) {
    return String(s || "")
      .replace(/[^\p{L}\p{N} _.-]/gu, "")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 16)
      .trim();
  }

  function getName() {
    try { return cleanName(localStorage.getItem(NAME_KEY)); } catch { return ""; }
  }

  function setName(name) {
    const clean = cleanName(name);
    try { localStorage.setItem(NAME_KEY, clean); } catch { /* private mode */ }
    document.querySelectorAll("[data-player-name]").forEach((el) => { el.value = clean; });
    return clean;
  }

  function mountChrome() {
    const siteName = cfg.siteName || "Arcade";
    const page = document.body.dataset.page;
    document.title = page ? `${page} · ${siteName}` : siteName;
    document.querySelectorAll("[data-site-name]").forEach((el) => { el.textContent = siteName; });

    const slot = document.getElementById("player-slot");
    if (slot) {
      const label = document.createElement("label");
      label.className = "player";
      label.textContent = "Playing as";
      const input = document.createElement("input");
      input.type = "text";
      input.maxLength = 16;
      input.placeholder = "your name";
      input.autocomplete = "nickname";
      input.spellcheck = false;
      input.dataset.playerName = "";
      input.value = getName();
      input.addEventListener("change", () => setName(input.value));
      input.addEventListener("keydown", (e) => { if (e.key === "Enter") input.blur(); });
      label.append(input);
      slot.replaceChildren(label);
    }
  }

  document.addEventListener("DOMContentLoaded", mountChrome);

  return { games, game, cleanName, getName, setName };
})();
