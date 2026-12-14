# Arcade

A small website of quick mini-games with leaderboards, for friends (and anyone else who finds it).

Games so far:

| Game | How it works | Score |
| --- | --- | --- |
| **Quick Draw** | Click the moment the pad turns green, 5 rounds | Average reaction time (lower wins) |
| **Dodge** | Slide left and right to avoid falling blocks | Blocks dodged |
| **NFL Trivia** | 10 football questions on Easy (15s), Medium (12s) or Hard (10s); each has its own leaderboard | Points: up to 1,000 per answer (faster = more) plus streak bonuses |
| **Pin Drop** | We name a place, you drop a pin on the map. 10 places on the Football, USA or World map; each has its own leaderboard | Points: up to 1,000 per place (closer = more) |

It's plain HTML, CSS and JavaScript: there's nothing to install or build.

## Project layout

```
index.html            Home page (game cards come from js/site.js)
games/*.html          One page per game
css/style.css         All the styling
js/config.js          Site name + Supabase keys  ← the file you edit
js/site.js            The list of games, player name, top bar
js/scores.js          Saves and loads leaderboard scores
js/game-page.js       Leaderboard panel + "save your score" box
js/games/*.js         The code for each game
supabase/setup.sql    Database setup for shared leaderboards
```

## Try it on your computer

Open `index.html` in a browser. Or, for a closer match to the live site, run a tiny local server from this folder:

```bash
python3 -m http.server 8000
```

Then visit http://localhost:8000.

## Put it online with GitHub Pages

1. Push this folder to a GitHub repository.
2. On GitHub, open the repo → **Settings** → **Pages**.
3. Under **Build and deployment**, set **Source** to *Deploy from a branch*, pick the `main` branch and the `/ (root)` folder, then **Save**.
4. After a minute or two the site is live at `https://<your-username>.github.io/<repo-name>/`.

Every time you push to `main`, the site updates.

## Turn on shared leaderboards (Supabase, free)

Until you do this, scores only save on each person's own device.

1. Make a free account at [supabase.com](https://supabase.com) and create a new project (any name, any region near you).
2. In the project, open **SQL Editor** → **New query**, paste everything from `supabase/setup.sql`, and click **Run**.
3. Open **Project Settings** → **API Keys** (or **API** on older dashboards). Copy:
   - the **Project URL** (looks like `https://abcd1234.supabase.co`), and
   - the **publishable** key (starts with `sb_publishable_`). On older projects this is the **anon / public** key.
4. Paste them into `js/config.js`:
   ```js
   supabaseUrl: "https://abcd1234.supabase.co",
   supabaseKey: "sb_publishable_...",
   ```
5. Commit and push. The note "scores only save on this device" disappears from the home page once it's working.

**Never** put the **secret** or **service_role** key in the website. The publishable key is meant to be public; the database rules in `setup.sql` only let visitors read scores and add new ones.

### Good to know

- This is a leaderboard built on trust, for friends. Someone who knows how could send a fake score. If that happens, delete the row in Supabase → **Table Editor** → `scores`.
- Names are limited to 16 characters (letters, numbers, spaces, `_ . -`).
- Free Supabase projects pause after about a week with no visitors. If the leaderboards stop loading, open the Supabase dashboard and click **Restore project**.

## Add NFL Trivia questions

Open `js/games/trivia-questions.js`. It has three lists, `easy`, `medium` and `hard`. Add a line like this to the one that fits:

```js
{ c: "Teams", q: "Which team plays in Green Bay?", a: "Packers", w: ["Bears", "Vikings", "Lions"] },
```

`c` is the category, `q` the question, `a` the right answer and `w` three wrong answers. The answers get shuffled automatically. Make the wrong answers believable (same era, same division, close numbers), and stick to facts that won't change (past seasons, retired players, rules) so questions don't go out of date.

## Add Pin Drop places

Open `js/games/pindrop-places.js`. It has three lists, `football`, `usa` and `world`. Add a line like this to the one that fits:

```js
["Landmark", "Space Needle", "Seattle, Washington", 47.6205, -122.3493],
```

That's the kind of place (shown as a label), what players are asked to find, where it is (shown after they guess), then latitude and longitude. To get those two numbers, right-click the spot in Google Maps and click the numbers at the top of the menu to copy them. Football and USA use a map of the lower 48 states, so keep Alaska and Hawaii out of those two lists.

The map outlines in `js/games/pindrop-maps.js` come from public-domain map data ([Natural Earth](https://www.naturalearthdata.com/) and the US Census Bureau) and don't need changing.

## Change the site name

Edit `siteName` in `js/config.js`.

## Add a new game

1. Copy one of the pages in `games/` (e.g. `games/dodge.html`) and give it a new name, like `games/snake.html`. Change the title, description and `--accent` color in it, and point its last `<script>` at your new game file.
2. Write the game in `js/games/snake.js`. When a round starts call `GamePage.reset()`, and when it ends call `GamePage.finish(score)`. At the bottom, call `GamePage.init({ id: "snake", restart: yourStartFunction })`.
3. Add an entry to the `games` list in `js/site.js` with the same `id`. It shows up on the home page automatically.

No database changes are needed for a new game.
