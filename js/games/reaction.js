// Quick Draw: a reaction-time test. Score = average of 5 rounds in ms (lower is better).
(() => {
  const ROUNDS = 5;
  const pad = document.getElementById("rx-pad");
  const title = document.getElementById("rx-title");
  const sub = document.getElementById("rx-sub");
  const roundsEl = document.getElementById("rx-rounds");

  let state = "idle";
  let times = [];
  let timer = 0;
  let goAt = 0;

  function show(next, heading, detail = "") {
    state = next;
    pad.dataset.state = next;
    title.textContent = heading;
    sub.textContent = detail;
  }

  function renderRounds() {
    roundsEl.replaceChildren(...Array.from({ length: ROUNDS }, (_, i) => {
      const chip = document.createElement("span");
      chip.className = "rx-round" + (i < times.length ? " done" : "");
      chip.textContent = i < times.length ? `${times[i]} ms` : `Round ${i + 1}`;
      return chip;
    }));
  }

  function arm() {
    show("waiting", "Wait for green…");
    clearTimeout(timer);
    timer = setTimeout(() => {
      goAt = performance.now();
      show("go", "CLICK!");
    }, 1200 + Math.random() * 2800);
  }

  function newGame() {
    clearTimeout(timer);
    times = [];
    renderRounds();
    GamePage.reset();
    arm();
  }

  function press() {
    switch (state) {
      case "idle":
      case "done":
        newGame();
        break;
      case "waiting":
        clearTimeout(timer);
        show("early", "Too soon!", "Wait for green. Click to redo this round.");
        break;
      case "early":
      case "result":
        arm();
        break;
      case "go": {
        const ms = Math.round(performance.now() - goAt);
        times.push(ms);
        renderRounds();
        if (times.length < ROUNDS) {
          show("result", `${ms} ms`, `Click for round ${times.length + 1} of ${ROUNDS}`);
        } else {
          const avg = Math.round(times.reduce((a, b) => a + b, 0) / times.length);
          show("done", `${avg} ms average`, "Click to play again");
          GamePage.finish(avg, `Your rounds: ${times.join(", ")} ms`);
        }
        break;
      }
    }
  }

  pad.addEventListener("pointerdown", (e) => {
    if (e.button !== 0) return;
    e.preventDefault();
    press();
  });

  document.addEventListener("keydown", (e) => {
    if (e.repeat || GamePage.isTyping(e)) return;
    if (e.key === " " || e.key === "Enter") {
      e.preventDefault();
      press();
    }
  });

  renderRounds();
  GamePage.init({ id: "reaction", restart: newGame });
})();
