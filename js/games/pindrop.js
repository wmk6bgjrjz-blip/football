// Pin Drop: we name a place, you drop a pin on the map where you think it is.
// 1,000 points if you're very close, fewer the further away you are.
// Maps: pindrop-maps.js · places: pindrop-places.js · map math: pindrop-geo.js
(() => {
  const ROUND = 10;
  const SVG_NS = "http://www.w3.org/2000/svg";
  const MAPS = window.PINDROP_MAPS || {};
  const PLACES = window.PINDROP_PLACES || {};
  const Geo = window.PinDropGeo;

  // The map choices. Within "full" km of the spot you get all 1,000 points;
  // after that, points shrink the further away you are ("scale" km: bigger = kinder).
  const CHOICES = {
    football: { label: "Football", about: "Stadiums & famous plays", map: "usa", seconds: 20, full: 25, scale: 300, color: "#4ade80" },
    usa:      { label: "USA", about: "Cities, capitals & landmarks", map: "usa", seconds: 20, full: 25, scale: 300, color: "#5aa9ff" },
    world:    { label: "World", about: "Cities & wonders everywhere", map: "world", seconds: 25, full: 50, scale: 1200, color: "#ffd23f" },
  };
  const MAX_ZOOM = { usa: 10, world: 16 };
  const CHOICE_KEY = "arcade.pindrop.map";
  const bagKey = (c) => `arcade.pindrop.bag.v1.${c}`;
  const boardFor = (c) => `pindrop-${c}`;
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const $ = (id) => document.getElementById(id);
  const stage = $("pd-stage");
  const intro = $("pd-intro");
  const introTitle = $("pd-intro-title");
  const introText = $("pd-intro-text");
  const choicesEl = $("pd-maps");
  const startBtn = $("pd-start");
  const recapEl = $("pd-recap");
  const play = $("pd-play");
  const progressEl = $("pd-progress");
  const kindEl = $("pd-kind");
  const scoreEl = $("pd-score");
  const timerEl = $("pd-timer");
  const bar = $("pd-bar");
  const secsEl = $("pd-secs");
  const placeEl = $("pd-place");
  const mapEl = $("pd-map");
  const svg = $("pd-svg");
  const feedbackEl = $("pd-feedback");
  const guessBtn = $("pd-guess");
  const nextBtn = $("pd-next");

  let choiceKey = "football";
  let choice = CHOICES.football; // the map choice for the game in progress
  let places = [];
  let idx = 0;
  let score = 0;
  let results = [];
  let playing = false;
  let locked = true; // true once this place's guess is in (or time ran out)
  let pin = null;    // { lon, lat, x, y } of your guess
  let shownAt = 0;
  let limit = 20000;

  try {
    const saved = localStorage.getItem(CHOICE_KEY);
    if (CHOICES[saved]) choiceKey = saved;
  } catch { /* private mode */ }

  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

  function shuffle(arr) {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }

  // Deal places from a shuffled "bag" saved in the browser, so you see every
  // place on a map once before any of them come back.
  function dealPlaces(key, n) {
    const bank = PLACES[key] || [];
    let bag;
    try { bag = JSON.parse(localStorage.getItem(bagKey(key))); } catch { bag = null; }
    if (!Array.isArray(bag)) bag = [];
    bag = [...new Set(bag.filter((i) => Number.isInteger(i) && i >= 0 && i < bank.length))];
    if (bag.length < n) {
      const inBag = new Set(bag);
      bag = bag.concat(shuffle([...bank.keys()].filter((i) => !inBag.has(i))));
    }
    try { localStorage.setItem(bagKey(key), JSON.stringify(bag.slice(n))); } catch { /* private mode */ }
    return bag.slice(0, n).map((i) => {
      const [kind, name, where, lat, lon] = bank[i];
      return { kind, name, where, lat, lon };
    });
  }

  function pointsFor(km) {
    if (km <= choice.full) return 1000;
    return Math.round(1000 * Math.exp(-(km - choice.full) / choice.scale));
  }

  function miles(km) {
    const mi = km * 0.621371;
    if (mi < 1) return "under 1 mi";
    return mi < 10 ? `${mi.toFixed(1)} mi` : `${Math.round(mi).toLocaleString()} mi`;
  }

  // ---------- The map: drawing, zooming and dragging ----------

  let mapKey = null; // which outline is drawn: "usa" or "world"
  let M = null;      // that map's data
  let proj = null;
  let marksEl = null;
  let marks = [];    // things that stay the same size on screen: { el, x, y }
  const view = { cx: 0, cy: 0, z: 1 }; // centre (map units) and zoom (1 = whole map)
  const box = { w: 1, h: 1 };          // size of the map on screen, in CSS pixels
  let anim = 0;

  function svgEl(tag, attrs = {}) {
    const n = document.createElementNS(SVG_NS, tag);
    for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
    return n;
  }

  function useMap(key) {
    if (mapKey === key) return;
    mapKey = key;
    M = MAPS[key];
    proj = Geo.projection(M.proj);
    mapEl.dataset.map = key;
    mapEl.style.setProperty("--ar", `${M.w} / ${M.h}`);
    const layers = M.layers.map(([cls, d]) => svgEl("path", { class: `pd-${cls}`, d }));
    marksEl = svgEl("g", { class: "pd-marks" });
    svg.replaceChildren(...layers, marksEl);
    marks = [];
  }

  const basePx = () => Math.min(box.w / M.w, box.h / M.h); // CSS px per map unit at zoom 1
  const maxZoom = () => MAX_ZOOM[mapKey] || 10;

  function measure() {
    const r = svg.getBoundingClientRect();
    box.w = Math.max(1, r.width);
    box.h = Math.max(1, r.height);
  }

  function render() {
    if (!M) return;
    view.z = clamp(view.z, 1, maxZoom());
    const ppu = basePx() * view.z;
    const vw = box.w / ppu, vh = box.h / ppu;
    view.cx = vw >= M.w ? M.w / 2 : clamp(view.cx, vw / 2, M.w - vw / 2);
    view.cy = vh >= M.h ? M.h / 2 : clamp(view.cy, vh / 2, M.h - vh / 2);
    svg.setAttribute("viewBox", `${view.cx - vw / 2} ${view.cy - vh / 2} ${vw} ${vh}`);
    const s = 1 / ppu; // map units per screen pixel: keeps pins the same size at any zoom
    for (const m of marks) m.el.setAttribute("transform", `translate(${m.x} ${m.y}) scale(${s})`);
  }

  function showWholeMap() {
    stopAnim();
    view.z = 1;
    view.cx = M.w / 2;
    view.cy = M.h / 2;
    render();
  }

  // Screen point → map units.
  function toMap(clientX, clientY) {
    const r = svg.getBoundingClientRect();
    const ppu = basePx() * view.z;
    return [view.cx + (clientX - r.left - box.w / 2) / ppu, view.cy + (clientY - r.top - box.h / 2) / ppu];
  }

  // Move the map so that map point `at` sits under the screen point.
  function pinUnder(at, clientX, clientY) {
    const r = svg.getBoundingClientRect();
    const ppu = basePx() * view.z;
    view.cx = at[0] - (clientX - r.left - box.w / 2) / ppu;
    view.cy = at[1] - (clientY - r.top - box.h / 2) / ppu;
    render();
  }

  function zoomAt(z, clientX, clientY) {
    stopAnim();
    const at = toMap(clientX, clientY);
    view.z = clamp(z, 1, maxZoom());
    pinUnder(at, clientX, clientY);
  }

  function zoomCentre(factor) {
    const r = svg.getBoundingClientRect();
    zoomAt(view.z * factor, r.left + r.width / 2, r.top + r.height / 2);
  }

  function stopAnim() {
    cancelAnimationFrame(anim);
    anim = 0;
  }

  // Glide the view to show all the given map points.
  function flyTo(points, maxZ) {
    stopAnim();
    const xs = points.map((p) => p[0]), ys = points.map((p) => p[1]);
    const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
    const pad = 56; // px of room around the points (pins are about 30px tall)
    const zx = (box.w - 2 * pad) / (Math.max(maxX - minX, 0.001) * basePx());
    const zy = (box.h - 2 * pad) / (Math.max(maxY - minY, 0.001) * basePx());
    const z = clamp(Math.min(zx, zy, maxZ), 1, maxZoom());
    // Aim a little above the middle, since pins stick up above the spot they mark.
    const target = { cx: (minX + maxX) / 2, cy: (minY + maxY) / 2 - 12 / (basePx() * z), z };
    if (reduceMotion) { Object.assign(view, target); render(); return; }
    const from = { ...view };
    const t0 = performance.now();
    const step = (now) => {
      const t = Math.min(1, (now - t0) / 700);
      const e = t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2;
      view.z = from.z * (target.z / from.z) ** e;
      view.cx = from.cx + (target.cx - from.cx) * e;
      view.cy = from.cy + (target.cy - from.cy) * e;
      render();
      anim = t < 1 ? requestAnimationFrame(step) : 0;
    };
    anim = requestAnimationFrame(step);
  }

  // ---------- Pins and markers ----------

  function addMark(el, x, y) {
    marksEl.append(el);
    const m = { el, x, y };
    marks.push(m);
    return m;
  }

  function clearMarks() {
    marksEl.replaceChildren();
    marks = [];
  }

  function makePin() {
    const g = svgEl("g", { class: "pd-pin" });
    g.append(
      svgEl("ellipse", { class: "pd-pin-shadow", cx: 0, cy: 0, rx: 6, ry: 2.5 }),
      svgEl("path", { d: "M0 0C-2.5-7-11-12-11-21a11 11 0 1 1 22 0c0 9-8.5 14-11 21z" }),
      svgEl("circle", { class: "pd-pin-dot", cx: 0, cy: -21, r: 4 }),
    );
    return g;
  }

  function makeGoal(label) {
    const g = svgEl("g", { class: "pd-goal" });
    const text = svgEl("text", { x: 0, y: 28, "text-anchor": "middle" }); // below the spot, so your pin doesn't cover it
    text.textContent = label.length > 30 ? `${label.slice(0, 29).trim()}…` : label;
    g.append(svgEl("circle", { r: 10 }), svgEl("circle", { class: "pd-goal-dot", r: 3.5 }), text);
    return g;
  }

  let pinMark = null;

  function dropPin(x, y) {
    if (!playing || locked) return;
    // Snap to a real place on the map (matters at the rounded edges of the world map).
    const [lon, lat] = proj.invert(x, y);
    [x, y] = proj.forward(lon, lat);
    if (!(x >= 0 && y >= 0 && x <= M.w && y <= M.h)) return;
    pin = { lon, lat, x, y };
    if (!pinMark) pinMark = addMark(makePin(), x, y);
    pinMark.x = x;
    pinMark.y = y;
    render();
    guessBtn.disabled = false;
    setFeedback(null, "Happy with it? Lock it in, or tap somewhere else to move your pin.");
  }

  // ---------- Pointer, wheel and keyboard controls ----------

  const pointers = new Map();
  let gesture = null;

  function startPinch() {
    const [a, b] = [...pointers.values()];
    const mid = [(a.x + b.x) / 2, (a.y + b.y) / 2];
    gesture = { kind: "pinch", at: toMap(...mid), z0: view.z, d0: Math.max(10, Math.hypot(a.x - b.x, a.y - b.y)) };
  }

  svg.addEventListener("pointerdown", (e) => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    stopAnim();
    svg.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.size === 1) {
      gesture = { kind: "pan", x0: e.clientX, y0: e.clientY, at: toMap(e.clientX, e.clientY), moved: false, slop: e.pointerType === "mouse" ? 4 : 9 };
    } else if (pointers.size === 2) {
      startPinch();
    }
  });

  svg.addEventListener("pointermove", (e) => {
    if (!pointers.has(e.pointerId) || !gesture) return;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (gesture.kind === "pan") {
      if (!gesture.moved && Math.hypot(e.clientX - gesture.x0, e.clientY - gesture.y0) < gesture.slop) return;
      gesture.moved = true;
      mapEl.classList.add("dragging");
      pinUnder(gesture.at, e.clientX, e.clientY);
    } else if (pointers.size >= 2) {
      const [a, b] = [...pointers.values()];
      view.z = clamp(gesture.z0 * Math.hypot(a.x - b.x, a.y - b.y) / gesture.d0, 1, maxZoom());
      pinUnder(gesture.at, (a.x + b.x) / 2, (a.y + b.y) / 2);
    }
  });

  function pointerEnd(e) {
    if (!pointers.has(e.pointerId)) return;
    pointers.delete(e.pointerId);
    if (e.type === "pointerup" && gesture && gesture.kind === "pan" && !gesture.moved) {
      dropPin(...toMap(e.clientX, e.clientY));
    }
    if (pointers.size === 1) {
      // Lifted one finger of a pinch: keep dragging with the other, but don't drop a pin.
      const [p] = pointers.values();
      gesture = { kind: "pan", x0: p.x, y0: p.y, at: toMap(p.x, p.y), moved: true };
    } else if (pointers.size === 0) {
      gesture = null;
      mapEl.classList.remove("dragging");
    }
  }
  svg.addEventListener("pointerup", pointerEnd);
  svg.addEventListener("pointercancel", pointerEnd);

  svg.addEventListener("wheel", (e) => {
    e.preventDefault();
    const dy = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaMode === 2 ? e.deltaY * 400 : e.deltaY;
    zoomAt(view.z * Math.exp(-clamp(dy, -200, 200) * 0.0025), e.clientX, e.clientY);
  }, { passive: false });

  $("pd-zoom-in").addEventListener("click", () => zoomCentre(1.8));
  $("pd-zoom-out").addEventListener("click", () => zoomCentre(1 / 1.8));
  $("pd-zoom-reset").addEventListener("click", showWholeMap);

  // Keyboard: arrows move the map, + and − zoom, Space drops the pin in the middle.
  mapEl.addEventListener("keydown", (e) => {
    if (e.target !== mapEl || !M) return;
    const ppu = basePx() * view.z;
    const stepX = box.w * 0.15 / ppu, stepY = box.h * 0.15 / ppu;
    const moves = { ArrowLeft: [-stepX, 0], ArrowRight: [stepX, 0], ArrowUp: [0, -stepY], ArrowDown: [0, stepY] };
    if (moves[e.key]) {
      stopAnim();
      view.cx += moves[e.key][0];
      view.cy += moves[e.key][1];
      render();
    } else if (e.key === "+" || e.key === "=") zoomCentre(1.5);
    else if (e.key === "-" || e.key === "_") zoomCentre(1 / 1.5);
    else if (e.key === " ") dropPin(view.cx, view.cy);
    else return;
    e.preventDefault();
  });

  new ResizeObserver(() => {
    if (play.hidden || !M) return;
    measure();
    render();
  }).observe(mapEl);

  // ---------- Map choice ----------

  function renderChoices() {
    choicesEl.replaceChildren(...Object.entries(CHOICES).map(([key, info]) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "choice";
      btn.dataset.choice = key;
      btn.style.setProperty("--c", info.color);
      btn.setAttribute("role", "radio");
      const name = document.createElement("strong");
      name.textContent = info.label;
      const about = document.createElement("span");
      about.textContent = `${info.about} · ${info.seconds}s`;
      btn.append(name, about);
      btn.addEventListener("click", () => setChoice(key));
      return btn;
    }));
  }

  function setChoice(key) {
    choiceKey = key;
    try { localStorage.setItem(CHOICE_KEY, key); } catch { /* private mode */ }
    for (const btn of choicesEl.children) {
      const on = btn.dataset.choice === key;
      btn.classList.toggle("on", on);
      btn.setAttribute("aria-checked", String(on));
    }
    GamePage.setBoard(boardFor(key), CHOICES[key].label);
  }

  // ---------- Playing ----------

  function setFeedback(headline, detail, tone) {
    const parts = [];
    if (headline) parts.push(Object.assign(document.createElement("strong"), { textContent: headline }));
    if (detail) parts.push(Object.assign(document.createElement("span"), { textContent: detail }));
    feedbackEl.replaceChildren(...parts);
    feedbackEl.className = `pd-feedback${tone ? ` ${tone}` : ""}`;
  }

  function start() {
    GamePage.reset();
    choice = CHOICES[choiceKey];
    limit = choice.seconds * 1000;
    places = dealPlaces(choiceKey, ROUND);
    idx = score = 0;
    results = [];
    scoreEl.textContent = "0";
    useMap(choice.map);
    intro.hidden = true;
    play.hidden = false;
    playing = true;
    measure();
    showPlace();
    // Bring the clue and the map into view (on phones you scroll down to reach Start).
    if (stage.getBoundingClientRect().top < 70 || mapEl.getBoundingClientRect().bottom > window.innerHeight) {
      stage.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "start" });
    }
  }

  function showPlace() {
    const place = places[idx];
    progressEl.textContent = `${choice.label} · Place ${idx + 1} of ${places.length}`;
    kindEl.textContent = place.kind;
    placeEl.textContent = place.name;
    clearMarks();
    pin = null;
    pinMark = null;
    measure();
    showWholeMap();
    setFeedback(null, "Tap the map to drop your pin.");
    guessBtn.hidden = false;
    guessBtn.disabled = true;
    nextBtn.hidden = true;

    secsEl.textContent = String(limit / 1000);
    bar.style.transform = "scaleX(1)";
    timerEl.classList.remove("low");
    locked = false;
    shownAt = performance.now();
    requestAnimationFrame(tick);
  }

  function tick() {
    if (locked || !playing) return;
    const left = Math.max(0, limit - (performance.now() - shownAt));
    bar.style.transform = `scaleX(${left / limit})`;
    secsEl.textContent = String(Math.ceil(left / 1000));
    timerEl.classList.toggle("low", left < limit / 3);
    if (left <= 0) return lockIn(true);
    requestAnimationFrame(tick);
  }

  function lockIn(timeUp = false) {
    if (!playing || locked) return;
    if (!pin && !timeUp) return;
    locked = true;
    const place = places[idx];
    const [gx, gy] = proj.forward(place.lon, place.lat);
    const where = place.where && !place.name.includes(place.where) ? place.where : "";

    let km = null, pts = 0;
    if (pin) {
      km = Geo.distanceKm(pin.lat, pin.lon, place.lat, place.lon);
      pts = pointsFor(km);
      const line = svgEl("line", { class: "pd-line", x1: pin.x, y1: pin.y, x2: gx, y2: gy });
      marksEl.prepend(line);
    }
    score += pts;
    results.push({ place, km, pts });
    addMark(makeGoal(place.name), gx, gy);
    if (pinMark) marksEl.append(pinMark.el); // keep your pin on top

    if (pin) {
      const praise = pts === 1000 ? "Bullseye!" : pts >= 800 ? "So close!" : pts >= 500 ? "Not bad!" : pts >= 200 ? "In the neighborhood." : "Way off!";
      setFeedback(`${praise} +${pts.toLocaleString()}`, `${miles(km)} away${where ? ` · ${where}` : ""}`, pts >= 500 ? "good" : pts >= 200 ? "" : "bad");
      flyTo([[pin.x, pin.y], [gx, gy]], maxZoom() / 2);
    } else {
      setFeedback("Time's up! No pin, no points.", where ? `Here's where it is: ${where}` : "Here's where it is.", "bad");
      flyTo([[gx, gy]], 3);
    }

    scoreEl.textContent = score.toLocaleString();
    bar.style.transform = `scaleX(${Math.max(0, 1 - (performance.now() - shownAt) / limit)})`;
    guessBtn.hidden = true;
    nextBtn.textContent = idx + 1 < places.length ? "Next place →" : "See my score";
    nextBtn.hidden = false;
    nextBtn.focus({ preventScroll: true });
    if (nextBtn.getBoundingClientRect().bottom > window.innerHeight) {
      nextBtn.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "nearest" });
    }
  }

  function next() {
    if (!playing || !locked) return;
    idx++;
    if (idx < places.length) return showPlace();
    finishGame();
  }

  function finishGame() {
    playing = false;
    stopAnim();
    play.hidden = true;
    intro.hidden = false;

    const label = choice.label;
    const pinned = results.filter((r) => r.km != null);
    const best = pinned.reduce((a, r) => (!a || r.km < a.km ? r : a), null);
    const avgKm = pinned.length ? pinned.reduce((s, r) => s + r.km, 0) / pinned.length : null;

    introTitle.textContent = `${score.toLocaleString()} points on ${label}!`;
    introText.textContent = best
      ? `Your closest guess was ${best.place.name}, just ${miles(best.km)} away. On average you were ${miles(avgKm)} off.`
      : "You didn't drop any pins that time. Tap the map, then lock in your guess.";
    startBtn.textContent = "Play again";

    recapEl.replaceChildren(...results.map((r) => {
      const li = document.createElement("li");
      const name = document.createElement("span");
      name.textContent = r.place.name;
      const how = document.createElement("span");
      how.className = "pd-recap-score";
      how.textContent = r.km == null ? "no pin · 0" : `${miles(r.km)} · ${r.pts.toLocaleString()}`;
      if (r.pts === 1000) li.classList.add("bullseye");
      li.append(name, how);
      return li;
    }));
    recapEl.hidden = false;

    GamePage.finish(score, best
      ? `${label} · closest ${miles(best.km)} · average ${miles(avgKm)} off`
      : `${label} · no pins dropped`);
  }

  guessBtn.addEventListener("click", () => lockIn());
  nextBtn.addEventListener("click", next);
  startBtn.addEventListener("click", start);

  document.addEventListener("keydown", (e) => {
    if (e.key !== "Enter" || !playing) return;
    if (e.target instanceof HTMLElement && e.target.closest("input, textarea, select, button")) return;
    e.preventDefault();
    if (!locked) lockIn();
    else next();
  });

  GamePage.init({ id: "pindrop", board: boardFor(choiceKey), boardLabel: CHOICES[choiceKey].label, restart: start });
  renderChoices();
  setChoice(choiceKey);
})();
