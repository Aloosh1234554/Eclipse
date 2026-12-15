import { demoProfile, samples } from "./demo.js";
const $ = (selector) => document.querySelector(selector);
const app = $("#app"),
  modal = $("#modal"),
  params = new URLSearchParams(location.search);
const demo = params.has("demo");
const esc = (value) =>
  String(value ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
const icon = (name, size = 19) =>
  `<svg class="icon" width="${size}" height="${size}" aria-hidden="true"><use href="/static/icons.svg#${name}"/></svg>`;
const brand = `<div class="brand"><img src="/static/mark.svg" width="40" height="40" alt="">ECLIPSE</div>`;
const modules = {
  overview: ["Overview", "LayoutDashboard"],
  welcome: ["Welcome", "Hand", "Greet new members and assign roles."],
  tickets: ["Tickets", "Ticket", "Manage private support requests."],
  music: ["Music", "Music2", "Play YouTube requests in voice chat."],
  levels: [
    "Levels",
    "ChartNoAxesCombined",
    "Reward activity with XP and roles.",
  ],
};
const keys = ["welcome", "tickets", "levels", "music"];
const num = (n) => n.toLocaleString("en-US");
const catNames = ["General Support", "Report", "VIP"];
let me,
  guild,
  data,
  page = "overview",
  busy = false,
  toastTimer,
  dirty = false,
  online = true;
function toast(message, error = false) {
  const box = $("#notice");
  box.className = error ? "error" : "success";
  box.innerHTML =
    icon(error ? "Info" : "CircleCheck") + `<span>${esc(message)}</span>`;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    box.className = "";
    box.replaceChildren();
  }, 5000);
}
async function api(path, method = "GET", body) {
  const headers = { "Content-Type": "application/json" };
  if (me?.csrf) headers["X-CSRF-Token"] = me.csrf;
  const res = await fetch("/api/" + path, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  if (res.status === 401) {
    location.replace("/");
    throw Error("Session expired.");
  }
  const result = await res.json().catch(() => ({}));
  if (!res.ok)
    throw Error(
      typeof result.detail === "string"
        ? result.detail
        : "Couldn’t complete that request. Check your settings and retry.",
    );
  return result;
}
function landing(error) {
  const login =
    "/auth/login?guild=" + encodeURIComponent(params.get("guild") || "");
  app.innerHTML = `<main class="landing">
    <header class="flex items-center justify-between">${brand}<a class="secondary" href="/?demo">Explore demo ${icon("ArrowUpRight", 16)}</a></header>
    <section><div class="eyebrow">${icon("Orbit", 18)} Discord dashboard</div>
    <h1>Eclipse <span lang="ar">الكسوف</span></h1>
    <p>Welcome members, manage support tickets, and reward activity across your Discord servers.</p>
    ${error ? `<p role="alert">${esc(error)}</p>` : ""}
    <a class="primary" href="${login}"><svg aria-hidden="true" viewBox="0 0 24 24" width="22" height="22" fill="currentColor"><path d="M20 5a20 20 0 0 0-5-1.6l-.6 1.2a19 19 0 0 0-4.8 0L9 3.4A20 20 0 0 0 4 5a20 20 0 0 0-3 13 20 20 0 0 0 6 3l1.3-2-2-1 .5-.4a13 13 0 0 0 10.4 0l.5.4-2 1 1.3 2a20 20 0 0 0 6-3 20 20 0 0 0-3-13ZM8 15c-2.6 0-2.6-5 0-5s2.6 5 0 5Zm8 0c-2.6 0-2.6-5 0-5s2.6 5 0 5Z"/></svg>Continue with Discord</a>
    <small class="flex items-center gap-2">${icon("ShieldCheck", 15)} Administrator or Manage Server required</small></section>
    <footer>ECLIPSE &nbsp; / &nbsp; الكسوف</footer></main>`;
}
function avatar(url, name, idx = 0) {
  return url
    ? `<img class="avatar" alt="" src="${esc(url)}">`
    : `<span class="avatar planet p${idx}">${esc(name.slice(0, 1))}</span>`;
}
function dialog(title, html) {
  modal.innerHTML = `<div class="flex items-center justify-between mb-5"><h2>${esc(title)}</h2><button class="square" data-action="dismiss" aria-label="Close">${icon("X")}</button></div>${html}`;
  modal.showModal();
}
function servers() {
  dialog(
    "Select server",
    me.guilds
      .map(
        (g, i) =>
          `<button data-guild="${g.id}" class="server">${avatar(g.icon, g.name, i + 1)}<span class="truncate">${esc(g.name)}</span>${icon(guild?.id === g.id ? "Check" : "ChevronRight", 16)}</button>`,
      )
      .join("") +
      (demo
        ? ""
        : `<a class="secondary w-full mt-4" href="${esc(me.invite)}" target="_blank" rel="noopener">${icon("Plus")} Add Eclipse to a server</a>`),
  );
}
function shell() {
  const id = me.guilds.indexOf(guild) + 1;
  app.innerHTML = `<div class="frame">
  <button id="shade" aria-label="Close navigation" data-action="menu"></button>
  <aside>${brand}
    <button class="server" data-action="servers">${avatar(guild.icon, guild.name, id)}<span class="truncate">${esc(guild.name)}</span>${icon("ChevronsUpDown", 16)}</button>
    <nav><small>Dashboard</small>
      ${Object.entries(modules)
        .map(
          ([key, [name, glyph]], i) =>
            `${i === 1 ? "<small>Modules</small>" : ""}<button data-page="${key}" class="navitem">${icon(glyph, 20)} ${name}</button>`,
        )
        .join("")}
    </nav>
    <div class="mt-auto">
    <button data-action="help" class="navitem">${icon("CircleHelp")} Help & guide</button>
    <div class="botline" id="botline"></div>
    </div>
  </aside>
  <div class="workspace">
    <header class="bar">
      <button class="square mobile" data-action="menu" aria-label="Open navigation">${icon("Menu")}</button>
      <div class="crumb flex gap-3 items-center"><span>Dashboard</span>${icon("ChevronRight", 15)}<strong id="crumb"></strong></div>
      <div class="ml-auto flex items-center gap-4">
        ${demo ? '<a href="/" class="sample">Demo mode</a>' : ""}
        <button class="square" data-action="refresh" title="Refresh" aria-label="Refresh">${icon("RefreshCw", 17)}</button>
        <button class="profile" aria-label="Account" data-action="profile">${avatar(me.avatar, me.user, 5)}<span class="truncate">${esc(me.user)}</span>${icon("ChevronDown", 16)}</button>
      </div>
    </header>
    <main id="main"></main>
  </div></div>`;
  render();
}
function status() {
  $("#botline").innerHTML =
    `<span class="dot ${online ? "" : "offline"}"></span>${online ? (demo ? "Demo bot" : "Bot online") : "Disconnected"}<span class="flex items-center gap-1 ml-auto">${icon("Signal", 15)} ${online && data.latency != null ? data.latency + " ms" : "—"}</span>`;
}
function toggle(key) {
  return `<button type="button" class="switch" role="switch" aria-label="${modules[key][0]}" aria-checked="${data.config[key].enabled}" data-toggle="${key}"><span></span></button>`;
}
function render() {
  document.title = modules[page][0] + " · Eclipse";
  $("#crumb").textContent = modules[page][0];
  document
    .querySelectorAll("nav button")
    .forEach((btn) =>
      btn.setAttribute(
        "aria-current",
        btn.dataset.page === page ? "page" : "false",
      ),
    );
  status();
  $("#main").innerHTML = page === "overview" ? overview() : editor();
  if (page === "welcome") preview();
  dirty = false;
}
function plot(values, id) {
  const max = Math.max(1, ...values);
  let path = "",
    last;
  values.forEach((v, i) => {
    const y = 51 - (43 * v) / max,
      x = i * 25;
    path += i ? ` C${x - 14} ${last} ${x - 12} ${y} ${x} ${y}` : `M0 ${y}`;
    last = y;
  });
  return `<svg viewBox="0 0 156 62" class="chart" role="img" aria-label="Daily values ${values.join(", ")}">
    <defs><linearGradient id="fill${id}" x2="0" y2="1"><stop stop-color="currentColor" stop-opacity=".29"/><stop offset="1" stop-color="currentColor" stop-opacity="0"/></linearGradient></defs>
    <path d="${path} L150 62H0Z" fill="url(#fill${id})"/><path d="${path}" fill="none" stroke="currentColor" stroke-width="2.4"/><circle cx="150" cy="${last}" r="3.3" fill="currentColor"/></svg>`;
}
function overview() {
  return `<section class="hero">
    <div class="eyebrow"><span></span>Server overview</div>
    <h1 title="${esc(guild.name)}" class="truncate">${esc(guild.name)}</h1>
    <div class="facts flex flex-wrap">${[
      ["Users", data.members, "members"],
      ["Hash", data.channelCount, "channels"],
      ["Shield", data.roleCount, "roles"],
    ]
      .map(([i, v, s]) => `<span>${icon(i, 17)} ${num(v)} ${s}</span>`)
      .join("")}</div>
  </section>
  <div class="sectionHead"><h2>Server activity</h2><span class="flex gap-2 items-center">${icon("CalendarDays", 16)} Last 7 days</span></div>
  <section class="metrics">${[
    ["joins", "Users", "New members"],
    ["tickets", "Ticket", "Tickets opened"],
    ["xp", "Zap", "XP awarded"],
  ]
    .map(([key, glyph, name], i) => {
      const values = data.stats[key];
      return `<article class="card metric tint${i}" title="Daily totals (UTC) · ${values.map(num).join(" · ")}">
      <div class="flex items-center gap-3"><span class="tile">${icon(glyph, 18)}</span>${name}</div>
      <div class="metricbottom"><strong>${num(values.reduce((a, b) => a + b, 0))}</strong>${plot(values, i)}</div></article>`;
    })
    .join("")}</section>
  <div class="lower">
    <section class="card modules"><div class="cardhead"><h2>Modules</h2><span>${keys.filter((k) => data.config[k].enabled).length} of ${keys.length} active</span></div>
    ${keys
      .map(
        (key, i) => `<div class="module tint${i}">
      <button data-page="${key}" class="grow min-w-0 text-left flex items-center gap-4">
      <span class="tile">${icon(modules[key][1], 22)}</span><span><strong>${modules[key][0]}</strong><small>${key === "tickets" ? data.stats.open + " open tickets" : modules[key][2]}</small></span></button>
      ${toggle(key)}<button class="go" data-page="${key}" aria-label="Configure ${key}">${icon("ChevronRight", 18)}</button></div>`,
      )
      .join("")}</section>
    <section class="card leaders"><div class="cardhead"><h2>Top members</h2>${icon("Trophy", 19)}</div>
    ${
      data.top.length
        ? data.top
            .map(
              (m, i) => `<div class="leader">
      <span class="place">${i === 0 ? icon("Crown", 17) : i + 1}</span>${avatar(m.avatar, m.name, i + 1)}<strong class="truncate">${esc(m.name)}</strong>
      <span class="ml-auto whitespace-nowrap">${num(m.xp)} XP</span><small>Lvl ${m.level}</small>
    </div>`,
            )
            .join("")
        : '<p class="empty">Members will appear here once they earn XP.</p>'
    }</section>
  </div>`;
}
function select(name, label, choices, value, required = false) {
  const missing = value && !choices.some((opt) => opt.id === value);
  return `<label>${label}<select name="${name}" ${required ? "required" : ""}><option value="">${required ? "Select one" : page === "music" ? "Automatic · #music" : "None"}</option>
    ${missing ? `<option selected value="${esc(value)}">Unavailable · ${esc(value)}</option>` : ""}
    ${choices.map((o) => `<option value="${o.id}" ${value === o.id ? "selected" : ""}>${esc(o.name)}</option>`).join("")}</select></label>`;
}
function reward({ role, level } = {}) {
  return `<div class="reward">
    <label>Level<input type="number" name="level" value="${level || 1}" required min="1" max="10000"></label>
    ${select(
      "reward",
      "Role",
      data.roles.filter((r) => r.assignable),
      role,
      true,
    )}
    <button type="button" class="square" data-action="remove" aria-label="Remove reward">${icon("Trash2", 17)}</button></div>`;
}
function editor() {
  const cfg = data.config[page],
    [name, glyph, desc] = modules[page];
  let body, help;
  if (page === "welcome") {
    body =
      select("channel", "Welcome channel", data.channels, cfg.channel) +
      select(
        "role",
        "Auto-role",
        data.roles.filter((r) => r.assignable),
        cfg.role,
      ) +
      `<label>Welcome message<textarea name="message" maxlength="1000" required rows="5">${esc(cfg.message)}</textarea></label>
    <div class="flex gap-2 flex-wrap">${["user", "server", "count"].map((t) => `<button type="button" class="token" data-token="{${t}}">{${t}}</button>`).join("")}</div>`;
    help = `<h2>Message preview</h2><div class="mock"><strong> Eclipse <small>APP</small></strong><p id="preview" dir="auto"></p></div><p>Each greeting includes an animated banner with the member’s avatar and display name.</p>`;
  } else if (page === "music") {
    body =
      select(
        "channel",
        "Song request channel",
        data.musicChannels ?? data.channels,
        cfg.channel,
      ) +
      "<p>Automatic mode uses a single text channel named #music. If that name is missing or duplicated, select a channel here. Each message in this channel becomes a request and earns no XP.</p>";
    help =
      "<h2>Play a song</h2><p>Join a voice channel, then send a song title or a YouTube link. No command needed.</p><p>Give Eclipse View Channel, Send Messages and Embed Links in the request channel, and Connect and Speak in voice.</p><p>Listeners can pause, resume, skip, view the queue and stop. Changing channels or switching music off clears the queue.</p>";
  } else if (page === "tickets") {
    body =
      select("panel", "Ticket panel channel", data.channels, cfg.panel) +
      select(
        "log",
        "Private ticket log",
        data.channels.filter((c) => c.private),
        cfg.log,
      ) +
      select("support", "Support role", data.roles, cfg.support) +
      `<fieldset><legend>Ticket categories</legend>${catNames.map((c) => `<label class="check"><input type="checkbox" name="categories" value="${c}" ${cfg.categories.includes(c) ? "checked" : ""}> ${c}</label>`).join("")}</fieldset>`;
    help = `<h2>Ticket panel</h2><p>Publish a new animated panel in the saved channel. Each member can have one private ticket open at a time.</p>
    <p>Keep the log visible only to trusted staff. Closing a ticket archives its HTML transcript there before deleting the channel.</p>
    <button class="secondary" data-action="deploy">${icon("Send", 16)} Deploy Ticket Panel</button><div id="post"></div>`;
  } else {
    body =
      select("channel", "Level-up channel", data.channels, cfg.channel) +
      `<div class="grid grid-cols-2 gap-4"><label>XP per message<input name="rate" type="number" min="1" max="100" required value="${cfg.rate}"></label>
      <label>Cooldown (seconds)<input name="cooldown" type="number" min="5" max="86400" required value="${cfg.cooldown}"></label></div>
      <h3>Level role rewards</h3><div id="rewards">${cfg.rewards.map(reward).join("")}</div>
      <button type="button" class="secondary" data-action="add">${icon("Plus", 16)} Add reward</button>`;
    help = `<h2>How XP works</h2><p>Each eligible message awards XP after the member’s cooldown. Level 1 starts at 100 XP, level 2 at 400 XP, and level 3 at 900 XP.</p><p>Rewards stack on level-up. Removing a rule leaves previously assigned roles in place. Select None to turn off announcements.</p>`;
  }
  return `<button data-page="overview" class="back">${icon("ArrowLeft", 16)} Overview</button>
    <div class="editorhead tint${keys.indexOf(page)}"><span class="tile">${icon(glyph, 24)}</span><div><h1>${name}</h1><p>${desc}</p></div>${toggle(page)}</div>
    <div class="editor"><form id="form" class="card">${body}<div class="formbottom"><button class="primary">${icon("Save", 17)} Save changes</button></div></form>
    <section class="card help">${help}</section></div>`;
}
function preview() {
  $("#preview").textContent = $("textarea").value.replace(
    /\{(user|server|count)\}/g,
    (_, t) =>
      ({ user: "@" + me.user, server: guild.name, count: data.members + 1 })[t],
  );
}
function values() {
  const form = new FormData($("#form"));
  let out = Object.fromEntries(form);
  for (const key of ["channel", "role", "panel", "log", "support"])
    if (out[key] === "") out[key] = null;
  if (page === "tickets") {
    out.categories = form.getAll("categories");
    if (!out.categories.length) throw Error("Select at least one category.");
  }
  if (page === "levels") {
    out.rate = Number(out.rate);
    out.cooldown = Number(out.cooldown);
    out.rewards = form
      .getAll("reward")
      .map((role, i) => ({ level: Number(form.getAll("level")[i]), role }));
    delete out.level;
    delete out.reward;
    if (new Set(out.rewards.map((r) => r.role)).size !== out.rewards.length)
      throw Error("Each reward needs a distinct role.");
  }
  return out;
}
async function save(key, values) {
  if (demo) {
    const cfg = structuredClone(data.config);
    Object.assign(cfg[key], values);
    if (cfg.music.channel && cfg.music.channel === cfg.tickets.log)
      throw Error("Keep music separate from private ticket logs.");
    if (cfg.welcome.enabled && !cfg.welcome.channel)
      throw Error("Choose a welcome channel first.");
    if (
      cfg.tickets.enabled &&
      (!cfg.tickets.support ||
        !cfg.tickets.log ||
        !cfg.tickets.panel ||
        cfg.tickets.panel === cfg.tickets.log)
    )
      throw Error("Choose separate panel and log channels and a support role.");
    if (
      cfg.tickets.support &&
      [cfg.welcome.role, ...cfg.levels.rewards.map((r) => r.role)].includes(
        cfg.tickets.support,
      )
    )
      throw Error("Support roles can’t be automated.");
    data.config = cfg;
    data.revision++;
  } else
    Object.assign(
      data,
      await api(`guilds/${guild.id}/${key}`, "PATCH", {
        revision: data.revision,
        values,
      }),
    );
  render();
  toast(demo ? "Demo updated for this visit." : "Settings saved.");
}
function leave() {
  return !dirty || confirm("Discard unsaved changes?");
}
async function load(g) {
  const fresh = demo ? samples[g.id] : await api("guilds/" + g.id);
  data = fresh;
  guild = g;
  online = true;
  page = "overview";
  history.replaceState(null, "", `/?${demo ? "demo&" : ""}guild=${g.id}`);
  shell();
}
async function run(fn) {
  if (busy) return;
  busy = true;
  document.body.setAttribute("aria-busy", "true");
  try {
    await fn();
  } catch (e) {
    toast(e.message, true);
  } finally {
    busy = false;
    document.body.removeAttribute("aria-busy");
  }
}
document.addEventListener("submit", (e) => {
  e.preventDefault();
  run(() => save(page, values()));
});
document.addEventListener("input", (e) => {
  if (e.target.closest("form")) {
    dirty = true;
    if (page === "welcome") preview();
  }
});
window.addEventListener("beforeunload", (e) => {
  if (dirty) {
    e.preventDefault();
    e.returnValue = true;
  }
});
document.addEventListener("click", (e) => {
  const btn = e.target.closest("button");
  if (!btn || (btn.type === "submit" && btn.form)) return;
  const { action, page: target, toggle: key, guild: id, token } = btn.dataset;
  run(async () => {
    if (action === "dismiss") {
      modal.close();
      return;
    }
    if (action === "menu") {
      $(".frame").classList.toggle("show");
      return;
    }
    if (action === "servers") {
      servers();
      return;
    }
    if (action === "profile") {
      dialog(
        me.user,
        `<button class="secondary w-full" data-action="logout">${icon("LogOut")} ${demo ? "Exit demo" : "Sign out"}</button>`,
      );
      return;
    }
    if (action === "logout") {
      if (!demo) await api("logout", "POST");
      dirty = false;
      location.assign("/");
      return;
    }
    if (action === "help") {
      dialog(
        "Eclipse guide",
        `<div class="guide">${demo ? "<p>This demo uses sample data in this tab. Refreshing resets edits. No Discord actions are sent.</p>" : ""}
      <p>Open a module, save its settings, then turn on the switch. Switches take effect immediately.</p>
      <p>Missing a channel? Check that you can see it and Eclipse can view it, send messages and attach files. Ticket logs must be hidden from @everyone.</p>
      <p>For automatic roles, grant Manage Roles and place Eclipse above the reward roles. Avoid sensitive or moderator roles.</p>
      <p>Members can use /rank, /leaderboard and /dashboard in Discord.</p></div>`,
      );
      return;
    }
    if (id) {
      modal.close();
      if (leave()) await load(me.guilds.find((g) => g.id === id));
      return;
    }
    if (target && leave()) {
      page = target;
      $(".frame").classList.remove("show");
      render();
      window.scrollTo(0, 0);
      return;
    }
    if (action === "refresh" && leave()) {
      const current = page;
      await load(guild);
      page = current;
      render();
      toast("Dashboard refreshed.");
      return;
    }
    if (key) {
      const changes = { enabled: !data.config[key].enabled };
      if (dirty) {
        if (
          !confirm("Save your changes and switch the module?") ||
          !$("#form").reportValidity()
        )
          return;
        Object.assign(changes, values());
      }
      await save(key, changes);
    }
    if (token) {
      const field = $("textarea");
      field.setRangeText(
        token,
        field.selectionStart,
        field.selectionEnd,
        "end",
      );
      field.focus();
      preview();
      dirty = true;
    }
    if (action === "remove") {
      btn.closest(".reward").remove();
      dirty = true;
    }
    if (action === "add") {
      if (document.querySelectorAll(".reward").length >= 25)
        throw Error("You can set up to 25 rewards.");
      $("#rewards").insertAdjacentHTML("beforeend", reward());
      dirty = true;
    }
    if (action === "deploy") {
      if (dirty) throw Error("Save changes before deploying.");
      if (!data.config.tickets.enabled) throw Error("Enable tickets first.");
      if (demo) {
        dialog(
          "Demo panel",
          `<p>No message was sent. Members would see these options in ${esc(data.channels.find((c) => c.id === data.config.tickets.panel).name)}.</p><div class="flex flex-wrap mt-4 gap-2">${data.config.tickets.categories.map((c) => `<span class="token">${esc(c)}</span>`).join("")}</div>`,
        );
        return;
      }
      const result = await api(
        `guilds/${guild.id}/panel?revision=${data.revision}`,
        "POST",
      );
      $("#post").innerHTML =
        `<a target="_blank" rel="noopener" href="${esc(result.url)}">View panel in Discord ↗</a>`;
      toast("Panel deployed.");
    }
  });
});
async function start() {
  try {
    me = demo ? demoProfile : await api("me");
    if (!me.user) {
      landing(
        params.has("error")
          ? "Sign-in was canceled or expired. Please try again."
          : "",
      );
      return;
    }
    if (!me.guilds.length) {
      app.innerHTML = `<main class="landing"><header>${brand}</header><section><h2>No manageable servers</h2><p>Add Eclipse to a server you manage, then sign in again.</p><a class="primary" href="${esc(me.invite)}" target="_blank" rel="noopener">Add Eclipse</a> <button class="secondary" data-action="logout">Sign out</button></section></main>`;
      return;
    }
    await load(
      me.guilds.find((g) => g.id === params.get("guild")) || me.guilds[0],
    );
  } catch (e) {
    landing(e.message);
  }
}
setInterval(async () => {
  if (demo || !guild || busy || document.hidden) return;
  const current = guild;
  try {
    const stats = await api("guilds/" + guild.id + "?stats=true");
    if (current !== guild || busy) return;
    Object.assign(data, stats);
    online = true;
    if (page === "overview" && !document.activeElement.closest("#main"))
      render();
  } catch {
    online = false;
  }
  status();
}, 30000);
start();
