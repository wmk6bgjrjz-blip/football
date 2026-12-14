// The leaderboard panel and the "save your score" box on every game page.
// A game calls GamePage.init({ id, restart }) once, GamePage.reset() when a
// new round starts, and GamePage.finish(score, detail) when it ends.
// A game with several leaderboards (like NFL Trivia's difficulties) passes
// init({ board, boardLabel }) and calls GamePage.setBoard(board, label) to switch.
const GamePage = (() => {
  let game = null;
  let boardId = null;    // which leaderboard is shown and saved to
  let boardLabel = "";
  let titleEl = null;
  let restart = null;
  const $ = (id) => document.getElementById(id);

  function el(tag, className, text) {
    const n = document.createElement(tag);
    if (className) n.className = className;
    if (text != null) n.textContent = text;
    return n;
  }

  function init(opts) {
    game = Site.game(opts.id);
    boardId = opts.board || game.id;
    boardLabel = opts.boardLabel || "";
    restart = opts.restart || null;
    buildBoard();
    refresh();
  }

  function setBoard(id, label = "") {
    boardLabel = label;
    titleEl.textContent = boardLabel ? `Leaderboard · ${boardLabel}` : "Leaderboard";
    if (id === boardId) return;
    boardId = id;
    refresh();
  }

  function buildBoard() {
    const board = $("board");
    const head = el("div", "board-head");
    const refreshBtn = el("button", "link-btn", "Refresh");
    refreshBtn.type = "button";
    refreshBtn.addEventListener("click", refresh);
    titleEl = el("h2", null, boardLabel ? `Leaderboard · ${boardLabel}` : "Leaderboard");
    head.append(titleEl, refreshBtn);

    const list = el("ol", "board-list");
    list.id = "board-list";
    const note = el("p", "board-note", Scores.online
      ? "Best score per player, shared with everyone."
      : "Saved on this device only until the shared leaderboard is set up.");
    board.replaceChildren(head, list, note);
  }

  async function refresh() {
    const list = $("board-list");
    const id = boardId;
    list.replaceChildren(el("li", "board-msg", "Loading…"));
    try {
      const rows = await Scores.top(id, { lowerIsBetter: game.lowerIsBetter, limit: 10 });
      if (id !== boardId) return; // switched boards while this was loading
      if (!rows.length) {
        list.replaceChildren(el("li", "board-msg", "No scores yet. Be the first!"));
        return;
      }
      const me = Site.getName().toLowerCase();
      list.replaceChildren(...rows.map((r, i) => {
        const li = el("li");
        if (me && r.name.toLowerCase() === me) li.classList.add("me");
        li.append(el("span", "rank", String(i + 1)), el("span", "name", r.name), el("span", "score", game.format(r.score)));
        return li;
      }));
    } catch (err) {
      if (id !== boardId) return;
      list.replaceChildren(el("li", "board-msg", `Couldn't load the leaderboard (${err.message}).`));
    }
  }

  function reset() {
    const box = $("result");
    box.hidden = true;
    box.replaceChildren();
  }

  function finish(score, detail) {
    const box = $("result");
    const board = boardId; // save to the board this round was played on
    const scoreEl = el("p", "result-score", game.format(score));
    const parts = [el("p", "result-label", "Your score"), scoreEl];
    if (detail) parts.push(el("p", "result-detail", detail));

    const form = el("form", "save-form");
    const input = el("input");
    input.type = "text";
    input.maxLength = 16;
    input.placeholder = "Your name";
    input.autocomplete = "nickname";
    input.required = true;
    input.value = Site.getName();
    input.setAttribute("aria-label", "Your name");
    const saveBtn = el("button", "btn", "Save to leaderboard");
    saveBtn.type = "submit";
    form.append(input, saveBtn);

    const msg = el("p", "result-msg");
    msg.setAttribute("role", "status");

    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      const name = Site.cleanName(input.value);
      if (!name) { msg.textContent = "Type a name first (letters and numbers)."; input.focus(); return; }
      Site.setName(name);
      input.value = name;
      saveBtn.disabled = input.disabled = true;
      msg.textContent = "Saving…";
      try {
        await Scores.submit(board, name, score);
        msg.textContent = "Saved!";
        saveBtn.textContent = "Saved";
        if (board === boardId) refresh();
      } catch (err) {
        msg.textContent = `Couldn't save (${err.message}). Try again.`;
        saveBtn.disabled = input.disabled = false;
      }
    });

    parts.push(form, msg);
    if (restart) {
      const again = el("button", "btn btn-ghost", "Play again");
      again.type = "button";
      again.addEventListener("click", () => restart());
      parts.push(again);
    }

    box.replaceChildren(...parts);
    box.hidden = false;
    box.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }

  // True when the key press is meant for a text box or button, not the game.
  function isTyping(e) {
    const t = e.target;
    return t instanceof HTMLElement && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT|BUTTON)$/.test(t.tagName));
  }

  return { init, setBoard, reset, finish, refresh, isTyping };
})();
