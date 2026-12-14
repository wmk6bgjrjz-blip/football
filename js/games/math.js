// Math Sprint: answer as many problems as you can in 60 seconds.
(() => {
  const DURATION = 60_000;
  const scoreEl = document.getElementById("ms-score");
  const timeEl = document.getElementById("ms-time");
  const bar = document.getElementById("ms-bar");
  const problemEl = document.getElementById("ms-problem");
  const input = document.getElementById("ms-input");
  const startBtn = document.getElementById("ms-start");

  let running = false;
  let answer = 0;
  let score = 0;
  let endAt = 0;

  const rand = (lo, hi) => lo + Math.floor(Math.random() * (hi - lo + 1));

  // Problems get bigger as your score goes up; × joins after 4 correct.
  function nextProblem() {
    const level = Math.min(score, 30);
    const ops = level < 4 ? ["+", "−"] : ["+", "−", "×"];
    const op = ops[rand(0, ops.length - 1)];
    const max = 10 + level * 3;
    let a, b;
    if (op === "+") {
      a = rand(2, max); b = rand(2, max); answer = a + b;
    } else if (op === "−") {
      a = rand(3, max); b = rand(1, a - 1); answer = a - b;
    } else {
      const top = level < 14 ? 9 : 12;
      a = rand(2, top); b = rand(2, top); answer = a * b;
    }
    problemEl.textContent = `${a} ${op} ${b}`;
    input.value = "";
  }

  function flash(cls) {
    input.classList.remove("good", "bad");
    void input.offsetWidth; // restart the animation
    input.classList.add(cls);
  }

  function start() {
    GamePage.reset();
    score = 0;
    scoreEl.textContent = "0";
    endAt = performance.now() + DURATION;
    running = true;
    startBtn.hidden = true;
    input.hidden = false;
    input.disabled = false;
    input.classList.remove("good", "bad");
    nextProblem();
    input.focus();
    requestAnimationFrame(tick);
  }

  function tick() {
    if (!running) return;
    const left = Math.max(0, endAt - performance.now());
    timeEl.textContent = (left / 1000).toFixed(1);
    bar.style.transform = `scaleX(${left / DURATION})`;
    if (left <= 0) return end();
    requestAnimationFrame(tick);
  }

  function end() {
    running = false;
    input.disabled = true;
    input.hidden = true;
    problemEl.textContent = "Time!";
    startBtn.textContent = "Play again";
    startBtn.hidden = false;
    GamePage.finish(score);
  }

  input.addEventListener("input", () => {
    input.value = input.value.replace(/[^0-9]/g, "");
    if (running && input.value !== "" && Number(input.value) === answer) {
      score++;
      scoreEl.textContent = String(score);
      flash("good");
      nextProblem();
    }
  });

  input.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && running && input.value !== "") {
      flash("bad");
      input.value = "";
    }
  });

  startBtn.addEventListener("click", start);
  GamePage.init({ id: "math", restart: start });
})();
