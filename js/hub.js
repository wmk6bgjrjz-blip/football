// Home page: one card per game, each showing the current #1.
(() => {
  const grid = document.getElementById("games");

  for (const g of Site.games) {
    const card = document.createElement("a");
    card.className = "card";
    card.href = `games/${g.id}.html`;
    card.style.setProperty("--accent", g.accent);

    const icon = document.createElement("div");
    icon.className = "card-icon";
    icon.textContent = g.icon;
    icon.setAttribute("aria-hidden", "true");

    const title = document.createElement("h2");
    title.textContent = g.title;

    const blurb = document.createElement("p");
    blurb.textContent = g.blurb;

    const best = document.createElement("div");
    best.className = "card-best";
    best.textContent = "Loading top score…";

    card.append(icon, title, blurb, best);
    grid.append(card);

    Scores.top(g.board || g.id, { lowerIsBetter: g.lowerIsBetter, limit: 1 })
      .then(([top]) => {
        if (!top) { best.textContent = "No scores yet. Be the first!"; return; }
        const who = document.createElement("strong");
        who.textContent = top.name;
        best.replaceChildren(g.boardLabel ? `Top on ${g.boardLabel}: ` : "Top: ", who, ` · ${g.format(top.score)}`);
      })
      .catch(() => { best.textContent = "Leaderboard unavailable right now."; });
  }

  document.getElementById("mode-note").hidden = Scores.online;
})();
