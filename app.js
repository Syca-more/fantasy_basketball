// ---------------------------------------------------------------
// SETTINGS
// Player lists live in players.json (edit that file to add players).
// Each player needs a matching data file, e.g. "Ty Lawson" -> ty_lawson.xls
// ---------------------------------------------------------------
const PLAYERS_FILE = "players.json";

const FILE_EXT = ".xls";
const FILE_FOLDER = "";   // use "data/" if you put the player files in a data folder

const COLUMNS = ["Date", "Opp", "Result", "MP", "FG", "FGA", "FG%", "3P", "3PA",
  "3P%", "eFG%", "FT", "FTA", "FT%", "ORB", "DRB", "TRB", "AST", "STL",
  "BLK", "TOV", "PF", "PTS", "GmSc", "+/-"];
const KEY_COLUMNS = ["TRB", "AST", "PTS"];   // highlighted in orange

// TEAM BOOST: if every displayed player's game is for the same team
// (and at least MIN_PLAYERS_FOR_BOOST players are shown), the total gets a bonus.
const TEAM_BOOST = 0.10;            // 10%
const MIN_PLAYERS_FOR_BOOST = 2;    // set to 1 to also boost a single player
const TEAM_COLUMN_NAMES = ["team", "tm"];   // header name(s) of the team column (any capitalization)

// ---------------------------------------------------------------
// SETTINGS (saved in this browser with localStorage)
// ---------------------------------------------------------------
const SETTINGS_KEY = "fbPickerSettings";
const THEMES = ["default", "scarlet", "wolverine"];
const DEFAULT_SETTINGS = { theme: "default", timmyPopup: true };

function loadSettings() {
  try {
    const saved = JSON.parse(localStorage.getItem(SETTINGS_KEY) || "{}");
    const merged = { ...DEFAULT_SETTINGS, ...saved };
    if (!THEMES.includes(merged.theme)) merged.theme = DEFAULT_SETTINGS.theme;
    merged.timmyPopup = merged.timmyPopup !== false;
    return merged;
  } catch (err) {
    return { ...DEFAULT_SETTINGS };
  }
}

function saveSettings() {
  try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings)); } catch (err) {}
}

let settings = loadSettings();

function applyTheme() {
  document.documentElement.dataset.theme = settings.theme;
}
applyTheme();

// ---------------------------------------------------------------
// SCREENS: title, settings, game (Standard mode)
// ---------------------------------------------------------------
const screens = {
  title: document.getElementById("titleScreen"),
  settings: document.getElementById("settingsScreen"),
  game: document.getElementById("gameScreen"),
  draft: document.getElementById("draftScreen"),
  board: document.getElementById("boardScreen")
};

function showScreen(name) {
  Object.entries(screens).forEach(([key, el]) => { el.hidden = key !== name; });
  window.scrollTo(0, 0);
}

const timmyToggle = document.getElementById("timmyToggle");
const themeButtons = document.querySelectorAll("#themeChoices button");

function renderSettings() {
  themeButtons.forEach(btn => btn.classList.toggle("selected", btn.dataset.theme === settings.theme));
  timmyToggle.checked = settings.timmyPopup;

  // Clear-leaderboard section: normal state for the per-browser board;
  // for the shared online board the button is hidden and a note explains why
  lbClearConfirm.hidden = true;
  lbClearBtn.hidden = leaderboardShared;
  lbClearMsg.textContent = "";
  document.getElementById("lbClearDesc").textContent = leaderboardShared ? LB_NOTE_SHARED : LB_NOTE_LOCAL;
}

themeButtons.forEach(btn => btn.addEventListener("click", () => {
  settings.theme = btn.dataset.theme;
  saveSettings();
  applyTheme();
  renderSettings();
}));

timmyToggle.addEventListener("change", () => {
  settings.timmyPopup = timmyToggle.checked;
  saveSettings();
});

document.getElementById("standardBtn").addEventListener("click", () => showScreen("game"));
document.getElementById("settingsBtn").addEventListener("click", () => { renderSettings(); showScreen("settings"); });
document.getElementById("settingsBackBtn").addEventListener("click", () => showScreen("title"));
document.getElementById("menuBtn").addEventListener("click", () => showScreen("title"));

// Filled in from players.json when the page loads
let POSITIONS = {};
let SECRET_PLAYER = "";
let SECRET_POSITION = "";

const fieldsEl = document.getElementById("fields");
const result = document.getElementById("result");
const summaryEl = document.getElementById("summary");
const timmyEl = document.getElementById("timmy");
const cache = {};    // so each file is only downloaded once
const combos = {};   // position -> its dropdown

// ---------------------------------------------------------------
// Searchable dropdown: click shows ALL options, typing filters them
// ---------------------------------------------------------------
function createCombo(players, id) {
  const wrap = document.createElement("div");
  wrap.className = "combo";

  const input = document.createElement("input");
  input.id = id;
  input.type = "text";
  input.placeholder = "Select Player";
  input.autocomplete = "off";

  const arrow = document.createElement("span");
  arrow.className = "arrow";
  arrow.textContent = "▾";

  const list = document.createElement("ul");
  list.className = "options";
  list.hidden = true;

  wrap.append(input, arrow, list);

  let selected = "";   // last valid choice
  let shown = [];      // options currently visible
  let active = -1;     // keyboard-highlighted index

  function render(filter) {
    const q = filter.trim().toLowerCase();
    shown = q ? players.filter(p => p.toLowerCase().includes(q)) : players.slice();
    active = -1;
    list.innerHTML = "";
    if (!shown.length) {
      const li = document.createElement("li");
      li.className = "empty";
      li.textContent = players.length ? "No matches" : "No players added yet";
      list.appendChild(li);
      return;
    }
    shown.forEach(p => {
      const li = document.createElement("li");
      li.textContent = p;
      if (p === selected) li.classList.add("selected");
      // mousedown (not click) so it fires before the input loses focus
      li.addEventListener("mousedown", e => { e.preventDefault(); choose(p); });
      list.appendChild(li);
    });
  }

  function setActive(i) {
    const items = list.querySelectorAll("li:not(.empty)");
    items.forEach(li => li.classList.remove("active"));
    active = i;
    if (items[i]) {
      items[i].classList.add("active");
      items[i].scrollIntoView({ block: "nearest" });
    }
  }

  function openAll() { render(""); list.hidden = false; }
  function close() { list.hidden = true; }
  function choose(p) { selected = p; input.value = p; close(); input.blur(); }

  input.addEventListener("focus", () => { input.select(); openAll(); });
  input.addEventListener("click", () => { if (list.hidden) openAll(); });
  input.addEventListener("input", () => { render(input.value); list.hidden = false; });

  input.addEventListener("blur", () => {
    const typed = input.value.trim();
    const exact = players.find(p => p.toLowerCase() === typed.toLowerCase());
    if (exact) selected = exact;            // typed a full valid name
    else if (typed === "") selected = "";   // cleared the box
    input.value = selected;                 // otherwise revert to last valid choice
    close();
  });

  input.addEventListener("keydown", e => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      if (list.hidden) openAll();
      if (shown.length) setActive(Math.min(active + 1, shown.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      if (shown.length) setActive(Math.max(active - 1, 0));
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (!list.hidden) {
        if (active >= 0) choose(shown[active]);
        else if (shown.length === 1) choose(shown[0]);
      }
    } else if (e.key === "Escape") {
      input.value = selected;
      close();
    }
  });

  return { el: wrap, getValue: () => selected };
}

// ---------------------------------------------------------------
// Data loading
// ---------------------------------------------------------------
function fileFor(name) {
  const slug = name.toLowerCase().trim()
    .replace(/[^a-z0-9\s]/g, "")
    .replace(/\s+/g, "_");
  return FILE_FOLDER + slug + FILE_EXT;
}

async function loadRows(name) {
  if (cache[name]) return cache[name];
  const url = fileFor(name);
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Could not find ${url} (HTTP ${res.status})`);
  const wb = XLSX.read(await res.arrayBuffer(), { type: "array" });
  const sheet = wb.Sheets[wb.SheetNames[0]];
  const all = XLSX.utils.sheet_to_json(sheet, { defval: "", raw: false });

  // Only rows with a value in MP can be picked (skips Did Not Play / Inactive
  // rows, and repeated header rows where the MP cell just says "MP")
  const rows = all.filter(r => {
    const mp = String(r["MP"] ?? "").trim();
    return mp !== "" && mp !== "MP";
  });

  cache[name] = rows;
  return rows;
}

// Finds the team abbreviation in a row, whatever the team column's capitalization
function getTeam(row) {
  for (const key of Object.keys(row)) {
    if (TEAM_COLUMN_NAMES.includes(key.trim().toLowerCase())) {
      return String(row[key] ?? "").trim().toUpperCase();
    }
  }
  return "";
}

// ---------------------------------------------------------------
// Result cards
// ---------------------------------------------------------------
function cellClass(col, value) {
  if (KEY_COLUMNS.includes(col)) return "key";
  if (col === "Result") {
    if (String(value).trim().startsWith("W")) return "win";
    if (String(value).trim().startsWith("L")) return "loss";
  }
  return "";
}

function errorCard(position, text) {
  return `<div class="card"><h2><span class="pos">${position}</span></h2>
          <div class="message error">${text}</div></div>`;
}

// Turns a cell into a number; blank or non-numeric cells give null (a real 0 stays 0)
function parseNumber(value) {
  const n = parseFloat(String(value ?? "").replace(/[^0-9.\-]/g, ""));
  return isNaN(n) ? null : n;
}

// GAME SCORE for games where the file has no GmSc:
//   PTS + 0.4*FG - 0.7*FGA - 0.4*(FTA - FT) + 0.7*ORB + 0.3*DRB
//       + STL + 0.7*AST + 0.7*BLK - 0.4*PF - TOV
// PTS, FG, FGA, FT and FTA are required. Any other stat that is blank (older seasons
// didn't record them) counts as 0, except that if ORB/DRB are blank but total rebounds
// (TRB) is there, the rebounds are split using ORB_SHARE.
// Returns { score, missing: [names of stats that weren't recorded] }, or null if the
// required stats aren't there either.
const ORB_SHARE = 0.3;   // share of rebounds assumed to be offensive when only TRB is known

function estimateGmSc(row) {
  const get = key => parseNumber(row[key]);
  const pts = get("PTS"), fg = get("FG"), fga = get("FGA"), ft = get("FT"), fta = get("FTA");
  if ([pts, fg, fga, ft, fta].some(v => v === null)) return null;

  const missing = [];
  const orNull = (key) => {
    const v = get(key);
    if (v === null) missing.push(key);
    return v === null ? 0 : v;
  };

  let orb = get("ORB"), drb = get("DRB");
  const trb = get("TRB");
  if (orb === null && drb === null) {
    if (trb !== null) {
      orb = trb * ORB_SHARE;
      drb = trb - orb;
      missing.push("ORB", "DRB");
    } else {
      orb = 0; drb = 0;
      missing.push("ORB", "DRB");
    }
  } else if (orb === null) {
    orb = trb !== null ? Math.max(0, trb - drb) : 0;
    missing.push("ORB");
  } else if (drb === null) {
    drb = trb !== null ? Math.max(0, trb - orb) : 0;
    missing.push("DRB");
  }

  const stl = orNull("STL"), ast = orNull("AST"), blk = orNull("BLK"), pf = orNull("PF"), tov = orNull("TOV");

  const score = pts + 0.4 * fg - 0.7 * fga - 0.4 * (fta - ft)
    + 0.7 * orb + 0.3 * drb + stl + 0.7 * ast + 0.7 * blk - 0.4 * pf - tov;
  return { score, missing };
}

async function buildCard(position, name) {
  try {
    const rows = await loadRows(name);
    if (!rows.length) throw new Error("That file has no rows with minutes played (MP).");
    const row = { ...rows[Math.floor(Math.random() * rows.length)] };   // a copy, so the saved rows stay untouched

    // GmSc from the file; if it's missing, work it out from the other stats
    let gmsc = parseNumber(row["GmSc"]);
    let estimate = null;
    if (gmsc === null) {
      estimate = estimateGmSc(row);
      if (estimate) {
        gmsc = estimate.score;
        row["GmSc"] = gmsc.toFixed(1);
      }
    }
    const estNote = estimate
      ? "Estimated from the available stats" + (estimate.missing.length ? ". Not recorded: " + estimate.missing.join(", ") : "")
      : "";
    const team = getTeam(row);

    const head = COLUMNS
      .map(c => `<th class="${KEY_COLUMNS.includes(c) ? "key" : ""}">${c}</th>`)
      .join("");
    const cells = COLUMNS.map(c => {
      const isEst = c === "GmSc" && estimate;
      return `<td class="${cellClass(c, row[c])}${isEst ? " est" : ""}"${isEst ? ` title="${estNote}"` : ""}>${row[c] ?? ""}${isEst ? "*" : ""}</td>`;
    }).join("");

    const html = `
      <div class="card">
        <h2><span class="pos">${position}:</span> ${name}
          <small>${team ? `<span class="team">${team}</span> · ` : ""}${row["Date"] ?? ""} ${row["Opp"] ? "vs " + row["Opp"] : ""}</small>
          ${gmsc !== null ? `<span class="gmsc${estimate ? " est" : ""}"${estimate ? ` title="${estNote}"` : ""}>GmSc ${row["GmSc"]}${estimate ? " (est.)" : ""}</span>` : ""}</h2>
        <div class="wrap"><table><tr>${head}</tr><tr>${cells}</tr></table></div>
      </div>`;
    return { html, gmsc, team, ok: true, estimated: !!estimate };
  } catch (err) {
    return { html: errorCard(position, err.message), gmsc: null, team: "", ok: false, estimated: false };
  }
}

// ---------------------------------------------------------------
// Submit
// ---------------------------------------------------------------
async function handleSubmit() {
  const chosen = Object.keys(POSITIONS)
    .map(pos => [pos, combos[pos].getValue()])
    .filter(([, name]) => name !== "");

  summaryEl.innerHTML = "";

  if (!chosen.length) {
    result.innerHTML = `<div class="message">Select at least one player first.</div>`;
    return;
  }

  result.innerHTML = `<div class="message">Loading...</div>`;
  const built = await Promise.all(chosen.map(([pos, name]) => buildCard(pos, name)));
  showResults(built, result, summaryEl, "standard");
}

// Shows the result cards plus the total score and team boost.
// Used by both Standard mode and Draft mode.
function showResults(built, resultEl, summaryEl, mode) {
  const scores = built.map(b => b.gmsc).filter(g => g !== null);
  const baseTotal = scores.reduce((sum, g) => sum + g, 0);

  // Team boost: every successfully loaded game must have the same, non-blank team
  const loaded = built.filter(b => b.ok);
  const teams = loaded.map(b => b.team);
  const sameTeam = loaded.length >= MIN_PLAYERS_FOR_BOOST &&
    teams.every(t => t !== "") &&
    teams.every(t => t === teams[0]);
  const boostTeam = sameTeam ? teams[0] : "";
  const total = sameTeam ? baseTotal * (1 + TEAM_BOOST) : baseTotal;

  resultEl.innerHTML = built.map(b => b.html).join("");

  if (scores.length) {
    const pct = Math.round(TEAM_BOOST * 100);
    summaryEl.innerHTML = `
      <div class="summary">
        <div>
          <div class="label">Total Game Score</div>
          <div class="sub">${sameTeam
            ? `${baseTotal.toFixed(1)} base + ${pct}% team boost`
            : `Sum of GmSc across ${scores.length} player${scores.length === 1 ? "" : "s"}`}${built.some(b => b.estimated) ? " · includes an estimated GmSc*" : ""}</div>
        </div>
        ${sameTeam ? `<div class="boost">+${pct}% Team Boost (${boostTeam})</div>` : ""}
        <div class="total">${total.toFixed(1)}</div>
        <button class="compare-btn">Compare Score</button>
      </div>`;

    const finalScore = Number(total.toFixed(1));
    const session = { saved: false, entryId: null };   // remembers if THIS result was already saved
    summaryEl.querySelector(".compare-btn")
      .addEventListener("click", () => openLeaderboard(mode, finalScore, session));
  }
}

// Reset button (bottom left): reloads the page, clearing selections and results
document.getElementById("resetBtn").addEventListener("click", () => {
  // remember to come back to the game screen (not the title screen) after reloading
  try { sessionStorage.setItem("fbResume", "game"); } catch (err) {}
  location.reload();
});

// ---------------------------------------------------------------
// Release the Beast: show Timmy for 3 seconds and unlock Tim Duncan
// ---------------------------------------------------------------
new Image().src = "timmy.png";   // preload so it appears instantly
let timmyTimer;
document.getElementById("beastBtn").addEventListener("click", () => {
  const list = POSITIONS[SECRET_POSITION];
  if (list && !list.includes(SECRET_PLAYER)) list.push(SECRET_PLAYER);

  // Tim Duncan is unlocked either way; the popup only shows if the setting is on
  if (!settings.timmyPopup) return;

  timmyEl.hidden = false;
  clearTimeout(timmyTimer);
  timmyTimer = setTimeout(() => { timmyEl.hidden = true; }, 3000);
});

// ---------------------------------------------------------------
// Start-up: load players.json, then build the dropdowns
// ---------------------------------------------------------------
// ---------------------------------------------------------------
// LEADERBOARD
// Each mode (Standard / Draft) has its own board.
// All saving and loading goes through `leaderboardStore`, so it can later be
// swapped for a shared online database without changing anything else.
// Right now scores are saved in THIS browser only (localStorage).
// ---------------------------------------------------------------
const LB_KEY = "fbPickerLeaderboard";
const LB_NEIGHBORS = 4;    // how many scores to show above and below yours
const LB_NAME_MAX = 16;    // longest name allowed
const MODE_LABELS = { standard: "Standard", draft: "Draft" };

// Notes shown in Settings next to the clear button
const LB_NOTE_LOCAL = "Scores are saved in this browser. Clearing removes the Standard and Draft boards and can't be undone.";
const LB_NOTE_SHARED = "The leaderboard is shared online, so it can't be cleared from here. To reset it, delete the scores in the Firebase console.";

// Per-browser store (used until Firebase is set up, or if it can't connect)
const localStore = {
  // returns an array of { id, name, score, date } for one mode
  async load(mode) {
    try {
      const all = JSON.parse(localStorage.getItem(LB_KEY) || "{}");
      return Array.isArray(all[mode]) ? all[mode] : [];
    } catch (err) {
      return [];
    }
  },
  // the highest ("high") or lowest ("low") n scores, plus how many are saved in total
  async board(mode, direction, n) {
    const list = (await localStore.load(mode))
      .map(e => ({ name: e.name, score: Number(e.score) }))
      .sort((a, b) => b.score - a.score);
    const rows = direction === "low" ? list.slice().reverse().slice(0, n) : list.slice(0, n);
    return { rows, total: list.length };
  },
  // removes every saved score (all modes); returns true on success
  async clear() {
    try {
      localStorage.removeItem(LB_KEY);
      return true;
    } catch (err) {
      return false;
    }
  },
  // saves one entry; returns the saved entry's id, or null if it failed
  async add(mode, entry) {
    try {
      const all = JSON.parse(localStorage.getItem(LB_KEY) || "{}");
      const list = Array.isArray(all[mode]) ? all[mode] : [];
      list.push(entry);
      all[mode] = list;
      localStorage.setItem(LB_KEY, JSON.stringify(all));
      return entry.id;
    } catch (err) {
      return null;
    }
  }
};

// All leaderboard code talks to `leaderboardStore`. It starts as the per-browser
// store and switches to the shared online one if Firebase is set up.
let leaderboardStore = localStore;
let leaderboardShared = false;   // true when scores live in the shared online database
let fbFirestore = null;          // Firestore tools, set once Firebase connects
let fbDb = null;                 // the database itself

const FIREBASE_SDK_VERSION = "13.1.0";
const LB_LOAD_LIMIT = 1000;      // most scores loaded per board

// If firebase-config.js contains your Firebase settings, switch to the shared board.
async function setupSharedLeaderboard() {
  const cfg = window.FIREBASE_CONFIG;
  if (!cfg || !cfg.projectId) return;   // no settings yet: keep saving in this browser

  try {
    const base = `https://www.gstatic.com/firebasejs/${FIREBASE_SDK_VERSION}`;
    const [appModule, fs] = await Promise.all([
      import(`${base}/firebase-app.js`),
      import(`${base}/firebase-firestore.js`)
    ]);
    const db = fs.getFirestore(appModule.initializeApp(cfg));
    fbFirestore = fs;
    fbDb = db;
    const boardFor = mode => fs.collection(db, "scores_" + mode);   // scores_standard, scores_draft

    leaderboardStore = {
      // highest scores first, up to LB_LOAD_LIMIT
      async load(mode) {
        const q = fs.query(boardFor(mode), fs.orderBy("score", "desc"), fs.limit(LB_LOAD_LIMIT));
        const snap = await fs.getDocs(q);
        return snap.docs.map(d => ({ id: d.id, name: d.data().name, score: d.data().score }));
      },
      // returns the new document's id, or null if it failed
      async add(mode, entry) {
        try {
          const ref = await fs.addDoc(boardFor(mode), {
            name: entry.name,
            score: entry.score,
            createdAt: fs.serverTimestamp()
          });
          return ref.id;
        } catch (err) {
          console.error("Could not save score:", err);
          return null;
        }
      },
      // the highest ("high") or lowest ("low") n scores, plus how many are saved in total
      async board(mode, direction, n) {
        const q = fs.query(boardFor(mode), fs.orderBy("score", direction === "low" ? "asc" : "desc"), fs.limit(n));
        const snap = await fs.getDocs(q);
        const rows = snap.docs.map(d => ({ name: d.data().name, score: d.data().score }));
        let total = null;   // used to work out ranks for the lowest scores
        try {
          total = (await fs.getCountFromServer(boardFor(mode))).data().count;
        } catch (err) {
          console.error("Could not count scores:", err);
        }
        return { rows, total };
      },
      // the shared board can't be cleared from the page (see LB_NOTE_SHARED)
      async clear() { return false; }
    };
    leaderboardShared = true;
  } catch (err) {
    console.error("Could not start the shared leaderboard. Using this browser only.", err);
  }
}
const leaderboardReady = setupSharedLeaderboard();

// Remembers the last name submitted (in this browser) to pre-fill the name box
const LAST_NAME_KEY = "fbPickerLastName";

function getLastName() {
  try { return (localStorage.getItem(LAST_NAME_KEY) || "").slice(0, LB_NAME_MAX); } catch (err) { return ""; }
}

function rememberName(name) {
  try { localStorage.setItem(LAST_NAME_KEY, name); } catch (err) {}
}

const lbModal = document.getElementById("lbModal");
const lbTitle = document.getElementById("lbTitle");
const lbMsg = document.getElementById("lbMsg");
const lbList = document.getElementById("lbList");
const lbNameRow = document.getElementById("lbNameRow");
const lbName = document.getElementById("lbName");
const lbSubmit = document.getElementById("lbSubmit");
const lbSaveBtn = document.getElementById("lbSaveBtn");
let lbState = { mode: "standard", score: 0, session: { saved: false, entryId: null } };

async function openLeaderboard(mode, score, session) {
  lbState = { mode, score, session };
  lbTitle.textContent = `Leaderboard: ${MODE_LABELS[mode] || mode}`;
  lbName.value = "";
  lbNameRow.hidden = true;
  lbList.innerHTML = "";
  lbMsg.textContent = "Loading...";
  lbSaveBtn.hidden = true;
  lbModal.hidden = false;
  await leaderboardReady;   // finishes connecting to Firebase (if it's set up)
  await renderLeaderboard("");
  // a result that was already saved can't be saved a second time
  lbSaveBtn.hidden = lbState.session.saved;
}

function closeLeaderboard() { lbModal.hidden = true; }

// Shows your score with up to 4 higher and 4 lower scores around it
async function renderLeaderboard(message) {
  let saved;
  try {
    saved = await leaderboardStore.load(lbState.mode);
  } catch (err) {
    console.error("Could not load the leaderboard:", err);
    lbList.innerHTML = "";
    lbMsg.textContent = "Could not load the leaderboard. Check your connection and try again.";
    return;
  }
  const session = lbState.session;
  const rows = saved.map(e => ({ name: e.name, score: Number(e.score), you: session.saved && e.id === session.entryId }));

  // if the saved entry is gone (for example the leaderboard was cleared), treat this result as unsaved
  if (session.saved && !rows.some(r => r.you)) session.saved = false;

  // Before saving, your score is shown as a "YOU" row (not stored yet)
  if (!session.saved) rows.push({ name: "YOU", score: lbState.score, you: true });

  // highest first; if tied, your row goes ahead of the others
  rows.sort((a, b) => (b.score - a.score) || (Number(b.you) - Number(a.you)));

  const idx = rows.findIndex(r => r.you);
  const start = Math.max(0, idx - LB_NEIGHBORS);
  const end = Math.min(rows.length, idx + LB_NEIGHBORS + 1);

  lbList.innerHTML = "";
  rows.slice(start, end).forEach((r, i) => {
    const row = document.createElement("div");
    row.className = "lb-row" + (r.you ? " you" : "");
    const rank = document.createElement("span");
    rank.className = "lb-rank";
    rank.textContent = "#" + (start + i + 1);
    const name = document.createElement("span");
    name.className = "lb-name";
    name.textContent = r.name;
    const score = document.createElement("span");
    score.className = "lb-score";
    score.textContent = r.score.toFixed(1);
    row.append(rank, name, score);
    lbList.appendChild(row);
  });

  if (message) lbMsg.textContent = message;
  else if (session.saved) lbMsg.textContent = `Already saved: you're #${idx + 1} of ${rows.length}.`;
  else if (saved.length === 0) lbMsg.textContent = "No scores saved yet. Yours would be #1!";
  else lbMsg.textContent = `Your score of ${lbState.score.toFixed(1)} ranks #${idx + 1} of ${rows.length}.`;
}

async function submitLeaderboardName() {
  if (lbSubmit.disabled || lbState.session.saved) return;   // already saving, or already saved
  const name = lbName.value.trim().slice(0, LB_NAME_MAX);
  if (!name) {
    lbMsg.textContent = "Please enter a name first.";
    lbName.focus();
    return;
  }

  lbSubmit.disabled = true;
  const entry = {
    id: Date.now().toString(36) + Math.random().toString(36).slice(2, 8),
    name,
    score: lbState.score,
    date: new Date().toISOString().slice(0, 10)
  };
  const savedId = await leaderboardStore.add(lbState.mode, entry);
  lbSubmit.disabled = false;

  if (!savedId) {
    lbMsg.textContent = "Could not save your score. Please try again.";
    return;
  }
  rememberName(name);
  lbState.session.saved = true;
  lbState.session.entryId = savedId;
  lbNameRow.hidden = true;
  lbSaveBtn.hidden = true;
  await renderLeaderboard("Score saved!");
}

lbSaveBtn.addEventListener("click", () => {
  lbNameRow.hidden = false;
  lbSaveBtn.hidden = true;
  lbName.value = getLastName();   // pre-fill with the last name used (can be changed)
  lbName.focus();
  lbName.select();                // so typing replaces it right away
});
lbSubmit.addEventListener("click", submitLeaderboardName);
lbName.addEventListener("keydown", e => { if (e.key === "Enter") submitLeaderboardName(); });
document.getElementById("lbCloseBtn").addEventListener("click", closeLeaderboard);
lbModal.addEventListener("click", e => { if (e.target === lbModal) closeLeaderboard(); });
document.addEventListener("keydown", e => { if (e.key === "Escape" && !lbModal.hidden) closeLeaderboard(); });

// Settings: clear all saved scores (asks "are you sure?" first)
const lbClearBtn = document.getElementById("lbClearBtn");
const lbClearConfirm = document.getElementById("lbClearConfirm");
const lbClearMsg = document.getElementById("lbClearMsg");

lbClearBtn.addEventListener("click", () => {
  lbClearBtn.hidden = true;
  lbClearConfirm.hidden = false;
  lbClearMsg.textContent = "";
});
document.getElementById("lbClearNo").addEventListener("click", () => {
  lbClearConfirm.hidden = true;
  lbClearBtn.hidden = false;
});
document.getElementById("lbClearYes").addEventListener("click", async () => {
  const ok = await leaderboardStore.clear();
  lbClearConfirm.hidden = true;
  lbClearBtn.hidden = false;
  lbClearMsg.textContent = ok ? "Leaderboard cleared." : "Could not clear the leaderboard.";
});

// ---------------------------------------------------------------
// PLAYER REQUESTS
// Requests are saved in the "player_requests" collection of the online database.
// Each request's document ID is the player's name in a simplified form (lowercase,
// no accents or punctuation), so the same player can never be stored twice,
// even if two people submit at the same moment.
// ---------------------------------------------------------------
const REQ_NAME_MAX = 40;    // longest player name allowed

const reqModal = document.getElementById("reqModal");
const reqForm = document.getElementById("reqForm");
const reqDone = document.getElementById("reqDone");
const reqMsg = document.getElementById("reqMsg");
const reqName = document.getElementById("reqName");
const reqSubmit = document.getElementById("reqSubmit");
const reqDoneName = document.getElementById("reqDoneName");

// "Ty  Lawson", "ty lawson" and "Ty Lawson." all become "ty_lawson"
function playerKey(name) {
  return name
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "")   // drop accents
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, "")
    .trim()
    .replace(/\s+/g, "_");
}

function setReqMessage(text, isError) {
  reqMsg.textContent = text;
  reqMsg.classList.toggle("error", !!isError);
}

function showReqForm() {
  reqForm.hidden = false;
  reqDone.hidden = true;
  reqName.value = "";
  reqSubmit.disabled = false;
  setReqMessage("Enter the name of a player you'd like added.", false);
  reqName.focus();
}

function openRequest() {
  reqModal.hidden = false;
  showReqForm();
}

function closeRequest() { reqModal.hidden = true; }

async function requestExists(key) {
  const snap = await fbFirestore.getDoc(fbFirestore.doc(fbDb, "player_requests", key));
  return snap.exists();
}

async function createRequest(key, name) {
  await fbFirestore.setDoc(fbFirestore.doc(fbDb, "player_requests", key), {
    name,
    createdAt: fbFirestore.serverTimestamp()
  });
}

async function submitRequest() {
  if (reqSubmit.disabled) return;

  const name = reqName.value.trim().replace(/\s+/g, " ").slice(0, REQ_NAME_MAX);
  const key = playerKey(name);
  if (key.length < 2) {
    setReqMessage("Please enter a valid player name.", true);
    reqName.focus();
    return;
  }

  reqSubmit.disabled = true;
  setReqMessage("Checking...", false);
  try {
    await leaderboardReady;   // finishes connecting to Firebase
    if (!leaderboardShared) {
      setReqMessage("Player requests need the online database, which isn't connected right now.", true);
      return;
    }

    // already one of the players in the game?
    const inGame = Object.values(POSITIONS).flat().concat(SECRET_PLAYER).filter(Boolean);
    if (inGame.some(p => playerKey(p) === key)) {
      setReqMessage(`${name} is already in the game.`, true);
      return;
    }

    // already requested by someone?
    if (await requestExists(key)) {
      setReqMessage(`${name} has already been requested.`, true);
      return;
    }

    await createRequest(key, name);
    reqForm.hidden = true;
    reqDone.hidden = false;
    reqDoneName.textContent = name;
  } catch (err) {
    console.error("Player request failed:", err);
    // If someone else requested the same player a split second ago, the database refuses
    // the overwrite and we end up here too.
    setReqMessage("Could not submit the request. It may already have been requested, or the connection failed.", true);
  } finally {
    reqSubmit.disabled = false;
  }
}

document.getElementById("requestBtn").addEventListener("click", openRequest);
reqSubmit.addEventListener("click", submitRequest);
reqName.addEventListener("keydown", e => { if (e.key === "Enter") submitRequest(); });
document.getElementById("reqCancel").addEventListener("click", closeRequest);
document.getElementById("reqClose").addEventListener("click", closeRequest);
document.getElementById("reqAnother").addEventListener("click", showReqForm);
reqModal.addEventListener("click", e => { if (e.target === reqModal) closeRequest(); });
document.addEventListener("keydown", e => { if (e.key === "Escape" && !reqModal.hidden) closeRequest(); });

// ---------------------------------------------------------------
// LEADERBOARD SCREEN (from the title screen)
// Shows one mode's board at a time: its highest 8 scores (default) or lowest 8.
// ---------------------------------------------------------------
const BOARD_SIZE = 8;    // how many scores to show

const boardMsg = document.getElementById("boardMsg");
const boardList = document.getElementById("boardList");
const boardModeButtons = document.querySelectorAll("#boardModeTabs button");
const boardOrderButtons = document.querySelectorAll("#boardOrderTabs button");
let boardMode = "standard";
let boardOrder = "high";    // "high" or "low"
let boardRequest = 0;       // so a slow load can't overwrite a newer one

async function renderBoardScreen() {
  const request = ++boardRequest;

  boardModeButtons.forEach(b => b.classList.toggle("selected", b.dataset.mode === boardMode));
  boardOrderButtons.forEach(b => b.classList.toggle("selected", b.dataset.order === boardOrder));
  boardList.innerHTML = "";
  boardMsg.textContent = "Loading...";

  await leaderboardReady;   // finishes connecting to Firebase (if it's set up)

  let result;
  try {
    result = await leaderboardStore.board(boardMode, boardOrder, BOARD_SIZE);
  } catch (err) {
    console.error("Could not load the leaderboard:", err);
    if (request === boardRequest) boardMsg.textContent = "Could not load the leaderboard. Check your connection and try again.";
    return;
  }
  if (request !== boardRequest) return;   // the person already switched to something else

  const { rows, total } = result;
  const modeLabel = MODE_LABELS[boardMode] || boardMode;
  const orderLabel = boardOrder === "high" ? "highest" : "lowest";

  if (!rows.length) {
    boardMsg.textContent = `No ${modeLabel} scores have been saved yet.`;
    return;
  }
  boardMsg.textContent = `${modeLabel}: ${orderLabel} ${rows.length} score${rows.length === 1 ? "" : "s"}`
    + (total !== null ? ` (${total} saved in all)` : "");

  rows.forEach((r, i) => {
    // rank counts from the top, so the lowest scores show their true rank (e.g. #57)
    const rank = boardOrder === "high" ? i + 1 : (total !== null ? total - i : null);

    const row = document.createElement("div");
    row.className = "lb-row";
    const rankEl = document.createElement("span");
    rankEl.className = "lb-rank";
    rankEl.textContent = rank !== null ? "#" + rank : "•";
    const nameEl = document.createElement("span");
    nameEl.className = "lb-name";
    nameEl.textContent = r.name;
    const scoreEl = document.createElement("span");
    scoreEl.className = "lb-score";
    scoreEl.textContent = Number(r.score).toFixed(1);
    row.append(rankEl, nameEl, scoreEl);
    boardList.appendChild(row);
  });
}

function openBoardScreen() {
  boardMode = "standard";
  boardOrder = "high";    // always starts on the highest scores
  showScreen("board");
  renderBoardScreen();
}

boardModeButtons.forEach(btn => btn.addEventListener("click", () => {
  boardMode = btn.dataset.mode;
  renderBoardScreen();
}));
boardOrderButtons.forEach(btn => btn.addEventListener("click", () => {
  boardOrder = btn.dataset.order;
  renderBoardScreen();
}));
document.getElementById("boardBtn").addEventListener("click", openBoardScreen);
document.getElementById("boardBackBtn").addEventListener("click", () => showScreen("title"));

// ---------------------------------------------------------------
// DRAFT MODE: for each position, choose 1 of 3 randomly offered players.
// After the last position, a random game is pulled for each pick.
// ---------------------------------------------------------------
const DRAFT_OPTIONS = 3;   // how many players are offered per position

const draftPickEl = document.getElementById("draftPick");
const draftResultEl = document.getElementById("draftResult");
const draftSummaryEl = document.getElementById("draftSummary");
const draftStatusEl = document.getElementById("draftStatus");
let draftRound = 0;
let draftPicks = [];   // [{ position, name }]

// Returns `count` different random players from the list
function randomOffers(players, count) {
  const pool = players.slice();
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool.slice(0, count);
}

function startDraft() {
  draftRound = 0;
  draftPicks = [];
  draftSummaryEl.innerHTML = "";
  draftResultEl.innerHTML = "";
  draftResultEl.hidden = true;
  draftPickEl.hidden = false;
  showScreen("draft");

  const hasPlayers = Object.values(POSITIONS).some(list => list.length);
  if (!hasPlayers) {
    draftStatusEl.textContent = "";
    draftPickEl.innerHTML = `<div class="message error">No players loaded. Check players.json.</div>`;
    return;
  }
  renderDraftRound();
}

function renderDraftRound() {
  const positions = Object.keys(POSITIONS);

  // skip any position that has no players
  while (draftRound < positions.length && !POSITIONS[positions[draftRound]].length) draftRound++;
  if (draftRound >= positions.length) { finishDraft(); return; }

  const position = positions[draftRound];
  const offers = randomOffers(POSITIONS[position], DRAFT_OPTIONS);

  draftStatusEl.textContent = `Round ${draftRound + 1} of ${positions.length}`;
  draftPickEl.innerHTML = "";

  const title = document.createElement("h2");
  title.className = "draft-title";
  title.append("Pick your ");
  const posSpan = document.createElement("span");
  posSpan.textContent = position;
  title.append(posSpan);

  const hint = document.createElement("p");
  hint.className = "draft-hint";
  hint.textContent = "Choose one of these players. Their game is a surprise until the draft ends.";

  const offersEl = document.createElement("div");
  offersEl.className = "offers";
  offers.forEach(name => {
    const btn = document.createElement("button");
    btn.className = "offer";
    btn.textContent = name;
    btn.addEventListener("click", () => {
      draftPicks.push({ position, name });
      draftRound++;
      renderDraftRound();
    });
    offersEl.appendChild(btn);
  });

  const picksEl = document.createElement("div");
  picksEl.className = "picks";
  draftPicks.forEach(p => {
    const chip = document.createElement("span");
    chip.className = "pick-chip";
    const pos = document.createElement("b");
    pos.textContent = p.position + ":";
    chip.append(pos, " " + p.name);
    picksEl.appendChild(chip);
  });

  draftPickEl.append(title, hint, offersEl, picksEl);
}

async function finishDraft() {
  draftStatusEl.textContent = "Your team";
  draftPickEl.hidden = true;
  draftResultEl.hidden = false;
  draftResultEl.innerHTML = `<div class="message">Loading...</div>`;
  const built = await Promise.all(draftPicks.map(p => buildCard(p.position, p.name)));
  showResults(built, draftResultEl, draftSummaryEl, "draft");
}

document.getElementById("draftBtn").addEventListener("click", startDraft);
document.getElementById("draftRestartBtn").addEventListener("click", startDraft);
document.getElementById("draftMenuBtn").addEventListener("click", () => showScreen("title"));

async function init() {
  try {
    const res = await fetch(PLAYERS_FILE);
    if (!res.ok) throw new Error(`Could not find ${PLAYERS_FILE} (HTTP ${res.status})`);
    const data = await res.json();
    POSITIONS = data.positions || {};
    SECRET_PLAYER = (data.secret && data.secret.player) || "";
    SECRET_POSITION = (data.secret && data.secret.position) || "";
  } catch (err) {
    result.innerHTML = `<div class="message error">Could not load the player list: ${err.message}.
      If the file exists, check players.json for a missing comma or quote.</div>`;
    return;
  }

  // Build one dropdown per position
  Object.entries(POSITIONS).forEach(([position, players], i) => {
    const field = document.createElement("div");
    field.className = "field";

    const label = document.createElement("label");
    label.htmlFor = "input-" + i;
    label.textContent = position;

    // Passing the array itself (not a copy) lets us add a player to it later
    const combo = createCombo(players, "input-" + i);
    field.append(label, combo.el);
    fieldsEl.appendChild(field);
    combos[position] = combo;
  });

  // Submit button lives in the same row as the dropdowns
  const submitBtn = document.createElement("button");
  submitBtn.id = "submitBtn";
  submitBtn.textContent = "Submit";
  submitBtn.addEventListener("click", handleSubmit);
  fieldsEl.appendChild(submitBtn);
}

init();

// Start on the title screen, or straight back in the game after pressing Reset
let startScreen = "title";
try {
  if (sessionStorage.getItem("fbResume") === "game") startScreen = "game";
  sessionStorage.removeItem("fbResume");
} catch (err) {}
showScreen(startScreen);
