// NFL Trivia (football-nerd mode): 10 timed multiple-choice questions.
// Right answer = 500 to 1,000 points (faster = more), plus a streak bonus.
(() => {
  const ROUND = 10;
  const LIMIT = 12_000; // ms per question
  const BANK = window.TRIVIA_QUESTIONS || [];
  const BAG_KEY = "arcade.trivia.bag.v3"; // v3 = football-nerd question bank

  const $ = (id) => document.getElementById(id);
  const intro = $("tv-intro");
  const introTitle = $("tv-intro-title");
  const introText = $("tv-intro-text");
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

  let questions = [];
  let idx = 0;
  let score = 0;
  let streak = 0;
  let bestStreak = 0;
  let correct = 0;
  let shownAt = 0;
  let answered = true;

  function shuffle(arr) {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }

  // Deal questions from a shuffled "bag" saved in the browser, so you see
  // every question once before any of them repeat.
  function dealQuestions(n) {
    let bag;
    try { bag = JSON.parse(localStorage.getItem(BAG_KEY)); } catch { bag = null; }
    if (!Array.isArray(bag)) bag = [];
    bag = [...new Set(bag.filter((i) => Number.isInteger(i) && i >= 0 && i < BANK.length))];
    if (bag.length < n) {
      const inBag = new Set(bag);
      bag = bag.concat(shuffle([...BANK.keys()].filter((i) => !inBag.has(i))));
    }
    try { localStorage.setItem(BAG_KEY, JSON.stringify(bag.slice(n))); } catch { /* private mode */ }
    return bag.slice(0, n).map((i) => BANK[i]);
  }

  function start() {
    GamePage.reset();
    questions = dealQuestions(ROUND);
    idx = score = streak = bestStreak = correct = 0;
    scoreEl.textContent = "0";
    intro.hidden = true;
    play.hidden = false;
    showQuestion();
    // On small screens, bring the question and answers into view.
    if (answersEl.getBoundingClientRect().bottom > window.innerHeight) {
      play.parentElement.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }

  function showQuestion() {
    const q = questions[idx];
    progressEl.textContent = `Question ${idx + 1} of ${questions.length}`;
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

    answered = false;
    shownAt = performance.now();
    requestAnimationFrame(tick);
  }

  function tick() {
    if (answered) return;
    const left = Math.max(0, LIMIT - (performance.now() - shownAt));
    bar.style.transform = `scaleX(${left / LIMIT})`;
    secsEl.textContent = String(Math.ceil(left / 1000));
    timerEl.classList.toggle("low", left < 5000);
    if (left <= 0) return choose(null);
    requestAnimationFrame(tick);
  }

  function choose(text) {
    if (answered) return;
    answered = true;
    const q = questions[idx];
    const elapsed = Math.min(performance.now() - shownAt, LIMIT);
    const right = text === q.a;

    let msg;
    if (right) {
      correct++;
      streak++;
      bestStreak = Math.max(bestStreak, streak);
      const speedPoints = Math.round(1000 * (1 - elapsed / LIMIT / 2)); // 1,000 instantly, 500 at the buzzer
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

    play.hidden = true;
    intro.hidden = false;
    introTitle.textContent = `${score.toLocaleString()} points!`;
    introText.textContent = `You got ${correct} of ${questions.length} right` +
      (bestStreak >= 2 ? `, with a best streak of ${bestStreak} in a row.` : ".");
    startBtn.textContent = "Play again";
    GamePage.finish(score, `${correct}/${questions.length} right · best streak ${bestStreak}`);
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

  GamePage.init({ id: "trivia", restart: start });
})();
