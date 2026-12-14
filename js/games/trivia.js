// NFL Trivia: 10 timed multiple-choice questions at the difficulty you pick.
// Right answer = 500 to 1,000 points (faster = more), plus a streak bonus.
// Each difficulty has its own question set (js/games/trivia-questions.js)
// and its own leaderboard.
(() => {
  const ROUND = 10;
  const LEVELS = {
    easy:   { label: "Easy",   seconds: 15, about: "Rules, teams & big moments", color: "#4ade80" },
    medium: { label: "Medium", seconds: 12, about: "For real fans", color: "#ffd23f" },
    hard:   { label: "Hard",   seconds: 10, about: "Football nerds only", color: "#ff6b9a" },
  };
  const BANKS = window.TRIVIA_QUESTIONS || {};
  const LEVEL_KEY = "arcade.trivia.level";
  const bagKey = (lvl) => `arcade.trivia.bag.v4.${lvl}`;
  const boardFor = (lvl) => `trivia-${lvl}`;

  const $ = (id) => document.getElementById(id);
  const intro = $("tv-intro");
  const introTitle = $("tv-intro-title");
  const introText = $("tv-intro-text");
  const levelsEl = $("tv-levels");
  const startBtn = $("tv-start");
  const play = $("tv-play");
  const progressEl = $("tv-progress");
  const catEl = $("tv-cat");
  const scoreEl = $("tv-score");
  const timerEl = $("tv-timer");
  const bar = $("tv-bar");
  const secsEl = $("tv-secs");
  const streakEl = $("tv-streak");
  const questionEl = $("tv-question");
  const answersEl = $("tv-answers");
  const feedbackEl = $("tv-feedback");
  const nextBtn = $("tv-next");

  let level = "medium";
  let limit = LEVELS.medium.seconds * 1000; // ms per question for the game in progress
  let questions = [];
  let idx = 0;
  let score = 0;
  let streak = 0;
  let bestStreak = 0;
  let correct = 0;
  let shownAt = 0;
  let answered = true;

  try {
    const saved = localStorage.getItem(LEVEL_KEY);
    if (LEVELS[saved]) level = saved;
  } catch { /* private mode */ }

  function shuffle(arr) {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }

  // Deal questions from a shuffled "bag" saved in the browser, so you see
  // every question at a level once before any of them repeat.
  function dealQuestions(lvl, n) {
    const bank = BANKS[lvl] || [];
    let bag;
    try { bag = JSON.parse(localStorage.getItem(bagKey(lvl))); } catch { bag = null; }
    if (!Array.isArray(bag)) bag = [];
    bag = [...new Set(bag.filter((i) => Number.isInteger(i) && i >= 0 && i < bank.length))];
    if (bag.length < n) {
      const inBag = new Set(bag);
      bag = bag.concat(shuffle([...bank.keys()].filter((i) => !inBag.has(i))));
    }
    try { localStorage.setItem(bagKey(lvl), JSON.stringify(bag.slice(n))); } catch { /* private mode */ }
    return bag.slice(0, n).map((i) => bank[i]);
  }

  // ---------- Difficulty picker ----------

  function renderLevels() {
    levelsEl.replaceChildren(...Object.entries(LEVELS).map(([key, info]) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "choice";
      btn.dataset.level = key;
      btn.style.setProperty("--c", info.color);
      btn.setAttribute("role", "radio");
      const name = document.createElement("strong");
      name.textContent = info.label;
      const about = document.createElement("span");
      about.textContent = `${info.about} · ${info.seconds}s`;
      btn.append(name, about);
      btn.addEventListener("click", () => setLevel(key));
      return btn;
    }));
  }

  function setLevel(key) {
    level = key;
    try { localStorage.setItem(LEVEL_KEY, key); } catch { /* private mode */ }
    for (const btn of levelsEl.children) {
      const on = btn.dataset.level === key;
      btn.classList.toggle("on", on);
      btn.setAttribute("aria-checked", String(on));
    }
    GamePage.setBoard(boardFor(key), LEVELS[key].label);
  }

  // ---------- Playing ----------

  function start() {
    GamePage.reset();
    limit = LEVELS[level].seconds * 1000;
    questions = dealQuestions(level, ROUND);
    idx = score = streak = bestStreak = correct = 0;
    scoreEl.textContent = "0";
    intro.hidden = true;
    play.hidden = false;
    showQuestion();
    // Bring the question and answers into view (on phones you scroll down to reach Start).
    if (play.parentElement.getBoundingClientRect().top < 70 || answersEl.getBoundingClientRect().bottom > window.innerHeight) {
      play.parentElement.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }

  function showQuestion() {
    const q = questions[idx];
    progressEl.textContent = `${LEVELS[level].label} · Question ${idx + 1} of ${questions.length}`;
    catEl.textContent = q.c;
    questionEl.textContent = q.q;
    streakEl.textContent = streak >= 2 ? `🔥 ${streak} in a row` : "";
    feedbackEl.textContent = "";
    feedbackEl.className = "tv-feedback";
    nextBtn.hidden = true;

    const options = shuffle([q.a, ...q.w]);
    answersEl.replaceChildren(...options.map((text, i) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "tv-answer";
      btn.dataset.answer = text;
      const key = document.createElement("span");
      key.className = "tv-key";
      key.textContent = String(i + 1);
      const label = document.createElement("span");
      label.textContent = text;
      btn.append(key, label);
      btn.addEventListener("click", () => choose(text));
      return btn;
    }));

    // Show a full clock right away (not the last game's leftover time).
    secsEl.textContent = String(limit / 1000);
    bar.style.transform = "scaleX(1)";
    timerEl.classList.remove("low");

    answered = false;
    shownAt = performance.now();
    requestAnimationFrame(tick);
  }

  function tick() {
    if (answered) return;
    const left = Math.max(0, limit - (performance.now() - shownAt));
    bar.style.transform = `scaleX(${left / limit})`;
    secsEl.textContent = String(Math.ceil(left / 1000));
    timerEl.classList.toggle("low", left < limit / 3);
    if (left <= 0) return choose(null);
    requestAnimationFrame(tick);
  }

  function choose(text) {
    if (answered) return;
    answered = true;
    const q = questions[idx];
    const elapsed = Math.min(performance.now() - shownAt, limit);
    const right = text === q.a;

    let msg;
    if (right) {
      correct++;
      streak++;
      bestStreak = Math.max(bestStreak, streak);
      const speedPoints = Math.round(1000 * (1 - elapsed / limit / 2)); // 1,000 instantly, 500 at the buzzer
      const bonus = Math.min((streak - 1) * 100, 500);
      score += speedPoints + bonus;
      msg = `Correct! +${speedPoints.toLocaleString()}` + (bonus ? ` and a 🔥 streak bonus of +${bonus}` : "");
      feedbackEl.classList.add("good");
    } else {
      streak = 0;
      msg = text == null ? `Time's up! It was ${q.a}.` : `Nope! It was ${q.a}.`;
      feedbackEl.classList.add("bad");
    }

    for (const btn of answersEl.children) {
      btn.disabled = true;
      if (btn.dataset.answer === q.a) btn.classList.add("correct");
      else if (btn.dataset.answer === text) btn.classList.add("wrong");
      else btn.classList.add("dim");
    }

    scoreEl.textContent = score.toLocaleString();
    streakEl.textContent = streak >= 2 ? `🔥 ${streak} in a row` : "";
    feedbackEl.textContent = msg;
    nextBtn.textContent = idx + 1 < questions.length ? "Next question →" : "See my score";
    nextBtn.hidden = false;
    nextBtn.focus({ preventScroll: true });
    if (nextBtn.getBoundingClientRect().bottom > window.innerHeight) {
      nextBtn.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
  }

  function next() {
    if (!answered) return;
    idx++;
    if (idx < questions.length) return showQuestion();

    const label = LEVELS[level].label;
    play.hidden = true;
    intro.hidden = false;
    introTitle.textContent = `${score.toLocaleString()} points on ${label}!`;
    introText.textContent = `You got ${correct} of ${questions.length} right` +
      (bestStreak >= 2 ? `, with a best streak of ${bestStreak} in a row.` : ".") +
      " Go again, or try another difficulty.";
    startBtn.textContent = "Play again";
    GamePage.finish(score, `${label} · ${correct}/${questions.length} right · best streak ${bestStreak}`);
  }

  nextBtn.addEventListener("click", next);
  startBtn.addEventListener("click", start);

  document.addEventListener("keydown", (e) => {
    if (e.target instanceof HTMLElement && e.target.closest("input, textarea, select")) return;
    if (!play.hidden && !answered && /^[1-4]$/.test(e.key)) {
      const btn = answersEl.children[Number(e.key) - 1];
      if (btn) { e.preventDefault(); btn.click(); }
    } else if (e.key === "Enter" && !play.hidden && answered && e.target !== nextBtn) {
      e.preventDefault();
      next();
    }
  });

  GamePage.init({ id: "trivia", board: boardFor(level), boardLabel: LEVELS[level].label, restart: start });
  renderLevels();
  setLevel(level);
})();
