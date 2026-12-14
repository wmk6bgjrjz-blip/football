// Leaderboard storage.
// With Supabase keys in js/config.js, scores are shared with everyone.
// Without them, scores are kept in this browser only (handy for testing).
const Scores = (() => {
  const cfg = window.SITE_CONFIG || {};
  const url = (cfg.supabaseUrl || "").trim().replace(/\/+$/, "");
  const key = (cfg.supabaseKey || "").trim();
  const online = Boolean(url && key);
  const LOCAL_PREFIX = "arcade.scores.";

  function headers(extra = {}) {
    const h = { apikey: key, "Content-Type": "application/json", ...extra };
    // Legacy "anon" keys are JWTs (start with eyJ) and also go in Authorization.
    // New sb_publishable_ keys only go in the apikey header.
    if (key.startsWith("eyJ")) h.Authorization = `Bearer ${key}`;
    return h;
  }

  function readLocal(game) {
    try { return JSON.parse(localStorage.getItem(LOCAL_PREFIX + game)) || []; } catch { return []; }
  }

  function writeLocal(game, rows) {
    try { localStorage.setItem(LOCAL_PREFIX + game, JSON.stringify(rows)); } catch { /* full or private mode */ }
  }

  // Same idea as the `leaderboard` view in supabase/setup.sql: one row per player, their best score.
  function bestPerPlayer(rows, lowerIsBetter) {
    const best = new Map();
    for (const r of rows) {
      const k = r.name.toLowerCase();
      const cur = best.get(k);
      const better = !cur || (lowerIsBetter ? r.score < cur.score : r.score > cur.score);
      if (better) best.set(k, { name: r.name, score: r.score });
    }
    return [...best.values()].sort((a, b) => (lowerIsBetter ? a.score - b.score : b.score - a.score));
  }

  async function top(game, { lowerIsBetter = false, limit = 10 } = {}) {
    if (!online) return bestPerPlayer(readLocal(game), lowerIsBetter).slice(0, limit);

    const col = lowerIsBetter ? "best_low" : "best_high";
    const q = new URLSearchParams({
      select: `name,${col}`,
      game: `eq.${game}`,
      order: `${col}.${lowerIsBetter ? "asc" : "desc"}`,
      limit: String(limit),
    });
    const res = await fetch(`${url}/rest/v1/leaderboard?${q}`, { headers: headers() });
    if (!res.ok) throw new Error(`server said ${res.status}`);
    const rows = await res.json();
    return rows.map((r) => ({ name: r.name, score: r[col] }));
  }

  async function submit(game, name, score) {
    const row = { game, name, score: Math.round(score) };
    if (!online) {
      const rows = readLocal(game);
      rows.push(row);
      writeLocal(game, rows.slice(-300));
      return;
    }
    const res = await fetch(`${url}/rest/v1/scores`, {
      method: "POST",
      headers: headers({ Prefer: "return=minimal" }),
      body: JSON.stringify(row),
    });
    if (!res.ok) throw new Error(`server said ${res.status}`);
  }

  return { online, top, submit };
})();
