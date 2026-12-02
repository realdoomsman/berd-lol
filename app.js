// ---- edit these when the coin is live (or: python build.py --ca <mint>) ----
const CONFIG = {
  ca: "ynJ5yaZ1UhfrfyqdjTMoqbrmDzV725k8QqmhtpHpump", // $BERD mint address. empty = "ca: soon" and the buy/chart links stay hidden
  x: "https://x.com/BerdSoll", // full https:// urls. empty = hidden everywhere
  pump: "https://pump.fun/coin/ynJ5yaZ1UhfrfyqdjTMoqbrmDzV725k8QqmhtpHpump",
  dex: "https://dexscreener.com/solana/ynJ5yaZ1UhfrfyqdjTMoqbrmDzV725k8QqmhtpHpump",
  telegram: "",
};

// ---------------------------------------------------------------------------------------------
const DATA = Object.assign({ brand: {}, memes: [], reactions: [], templates: [], stickers: [], stickerZip: "" }, window.BERD || {});
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const REDUCED = matchMedia("(prefers-reduced-motion: reduce)").matches;
const PHONE = matchMedia("(max-width: 640px), (max-height: 480px) and (pointer: coarse)");
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const desk = $("#desktop");

function el(tag, attrs = {}, kids = []) {
  const n = document.createElement(tag);
  if (tag === "img") n.draggable = false;
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k === "text") n.textContent = v;
    else if (k === "class") n.className = v;
    else if (k.startsWith("on")) n.addEventListener(k.slice(2), v);
    else n.setAttribute(k, v === true ? "" : v);
  }
  for (const c of [].concat(kids)) if (c) n.append(c);
  return n;
}
const svgUse = (id, cls) => {
  const s = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  if (cls) s.setAttribute("class", cls);
  s.setAttribute("aria-hidden", "true");
  const u = document.createElementNS("http://www.w3.org/2000/svg", "use");
  u.setAttribute("href", "#" + id);
  s.append(u);
  return s;
};

let toastT;
function toast(msg) {
  const t = $("#toast");
  t.textContent = msg;
  t.classList.add("show");
  clearTimeout(toastT);
  toastT = setTimeout(() => t.classList.remove("show"), 1900);
}

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const ta = el("textarea", { readonly: true, style: "position:fixed;left:-9999px;top:0" });
    ta.value = text;
    document.body.append(ta);
    ta.select();
    let ok = false;
    try { ok = document.execCommand("copy"); } catch { ok = false; }
    ta.remove();
    return ok;
  }
}

const store = {
  get(k) { try { return localStorage.getItem("berd." + k); } catch { return null; } },
  set(k, v) { try { localStorage.setItem("berd." + k, String(v)); } catch { /* private mode: just won't persist */ } },
};

// ------------------------------------------------------------------ sound (off until someone turns it on)
let soundOn = store.get("sound") === "1";
let actx = null;
function sound(kind) {
  if (!soundOn) return;
  try {
    actx = actx || new (window.AudioContext || window.webkitAudioContext)();
    if (actx.state === "suspended") actx.resume();
    const t = actx.currentTime;
    const tone = (f0, f1, start, dur, type, vol) => {
      const o = actx.createOscillator(), g = actx.createGain();
      o.type = type;
      o.frequency.setValueAtTime(f0, t + start);
      o.frequency.exponentialRampToValueAtTime(f1, t + start + dur);
      g.gain.setValueAtTime(0.0001, t + start);
      g.gain.exponentialRampToValueAtTime(vol, t + start + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t + start + dur);
      o.connect(g).connect(actx.destination);
      o.start(t + start);
      o.stop(t + start + dur + 0.03);
    };
    if (kind === "open") tone(520, 760, 0, 0.09, "sine", 0.05);
    else if (kind === "err") { tone(440, 440, 0, 0.16, "triangle", 0.12); tone(330, 330, 0.12, 0.26, "triangle", 0.12); }
    else if (kind === "ding") tone(880, 870, 0, 0.32, "sine", 0.08);
    else if (kind === "boop") tone(330, 160, 0, 0.17, "square", 0.04);
  } catch { /* no audio here, stay quiet */ }
}
function setSound(on, quiet) {
  soundOn = on;
  store.set("sound", on ? "1" : "0");
  const b = $("#snd");
  b.setAttribute("aria-pressed", String(on));
  b.title = on ? "sound: on" : "sound: off";
  b.setAttribute("aria-label", b.title);
  $("use", b).setAttribute("href", on ? "#i-snd" : "#i-snd-off");
  if (on && !quiet) sound("ding");
}

// ------------------------------------------------------------------ window menubars (real dropdowns)
let drop = null, dropBtn = null;
function closeDrop() {
  if (drop) { drop.remove(); drop = null; }
  if (dropBtn) { dropBtn.classList.remove("on"); dropBtn.setAttribute("aria-expanded", "false"); dropBtn = null; }
}
function openDrop(b, items) {
  closeDrop();
  const box = el("div", { class: "ctx drop", role: "menu" });
  for (const it of items()) {
    if (it === "-") { box.append(el("hr")); continue; }
    const [label, fn, check] = it;
    const c = check ? !!check() : undefined;
    box.append(el("button", {
      type: "button", role: c === undefined ? "menuitem" : "menuitemcheckbox", "aria-checked": c === undefined ? null : String(c),
      class: c ? "chk" : null, text: label, onclick: () => { closeDrop(); fn(); },
    }));
  }
  document.body.append(box);
  const r = b.getBoundingClientRect();
  box.style.left = Math.max(2, Math.min(r.left, innerWidth - box.offsetWidth - 4)) + "px";
  box.style.top = r.bottom + "px";
  drop = box;
  dropBtn = b;
  b.classList.add("on");
  b.setAttribute("aria-expanded", "true");
}
function menubar(w, spec) {
  const bar = $(".menubar", w);
  if (!bar) return;
  bar.textContent = "";
  bar.removeAttribute("aria-hidden");
  bar.setAttribute("role", "menubar");
  for (const [label, items] of spec) {
    const b = el("button", { type: "button", class: "mb", "aria-haspopup": "menu", "aria-expanded": "false" }, [el("u", { text: label[0] }), label.slice(1)]);
    b.addEventListener("click", () => (dropBtn === b ? closeDrop() : openDrop(b, items)));
    b.addEventListener("pointerenter", () => { if (drop && dropBtn && dropBtn !== b && dropBtn.parentNode === bar) openDrop(b, items); });
    bar.append(b);
  }
}
function download(name, blob) {
  const url = URL.createObjectURL(blob);
  const a = el("a", { href: url, download: name });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}
const about = () => dialog("about berd", "berd ($BERD)\nstanding on the default hill since 2001.\nhave u heard? berd is the word.", "i-info");
const npText = (w) => $(".np", w).innerText.replace(/\n{3,}/g, "\n\n").trim() + "\n";
const MENUS = {
  notepad: (w) => [
    ["file", () => [["save as .txt", () => download(w.dataset.title.split(" - ")[0], new Blob([npText(w)], { type: "text/plain" }))], "-", ["close", () => close(w)]]],
    ["edit", () => [
      ["select all", () => { const s = getSelection(); s.removeAllRanges(); const r = document.createRange(); r.selectNodeContents($(".np", w)); s.addRange(r); }],
      ["copy all", async () => toast((await copyText(npText(w))) ? "copied. heard." : "couldn't copy.")],
    ]],
    ["format", () => [["word wrap", () => w.classList.toggle("nowrap"), () => !w.classList.contains("nowrap")]]],
    ["help", () => [["about berd", about]]],
  ],
  explorer: (w) => [
    ["file", () => [
      ...(w.id === "w-stickers" && DATA.stickerZip ? [["download all (.zip)", () => $("[data-zip]", w).click()], "-"] : []),
      ["close", () => close(w)],
    ]],
    ["view", () => [
      ["big thumbnails", () => w.classList.remove("small"), () => !w.classList.contains("small")],
      ["small thumbnails", () => w.classList.add("small"), () => w.classList.contains("small")],
    ]],
    ["help", () => [["about berd", about]]],
  ],
  paint: (w) => [
    ["file", () => [["new", () => Paint.reset()], ["open pic...", () => $("[data-upload]", w).click()], ["save png", () => Paint.save()], "-", ["close", () => close(w)]]],
    ["edit", () => [["add berd", () => Paint.act("add")], ["flip berd", () => Paint.act("flip")], ["copy berd", () => Paint.act("dupe")], ["bring to front", () => Paint.act("front")], ["remove berd", () => Paint.act("del")]]],
    ["image", () => [["square", () => Paint.setSize("1080x1080"), () => Paint.size() === "1080x1080"], ["wide", () => Paint.setSize("1200x675"), () => Paint.size() === "1200x675"], ["tall", () => Paint.setSize("1080x1350"), () => Paint.size() === "1080x1350"]]],
    ["help", () => [["how to use", () => dialog("berd paint", "pick a background or upload ur own pic.\ndrag berd to move him.\ndrag the round handle to size + tilt him (two fingers on a phone).\nadd more berds, write ur text, save png.", "i-info")], ["about berd", about]]],
  ],
};

// ------------------------------------------------------------------ config -> page
function applyConfig() {
  const url = (k) => (typeof CONFIG[k] === "string" && /^https:\/\//.test(CONFIG[k].trim()) ? CONFIG[k].trim() : "");
  for (const a of $$("[data-link]")) {
    const u = url(a.dataset.link);
    if (u) a.href = u;
    else a.removeAttribute("href");
  }
  for (const n of $$("[data-needs]")) n.hidden = !url(n.dataset.needs);
  const handle = (url("x").match(/x\.com\/([A-Za-z0-9_]+)/) || [])[1];
  if (handle) for (const n of $$("[data-handle]")) n.textContent = "@" + handle;
  const ca = (CONFIG.ca || "").trim();
  $("#ca").value = ca || "ca: soon";
  $("#cn-ca").textContent = ca;
  for (const n of $$("[data-when-no-ca]")) n.hidden = !!ca;
  for (const n of $$("[data-when-ca]")) n.hidden = !ca;
  $("#balloon p").textContent = ca ? "berd is live. tap to copy the ca." : "berd is the word. click here to read berd.txt";
}

async function copyCa(btn) {
  const ca = (CONFIG.ca || "").trim();
  if (!ca) { toast("no ca yet. soon."); return; }
  const ok = await copyText(ca);
  toast(ok ? "ca copied. heard." : "couldn't copy. select it by hand.");
  if (ok && btn && btn.classList.contains("btn")) {
    btn.dataset.label ||= btn.textContent;
    btn.textContent = "copied";
    clearTimeout(btn._t);
    btn._t = setTimeout(() => { btn.textContent = btn.dataset.label; }, 1600);
  }
}

// phones: the ca note sits right under the icon grid, and berd shrinks if needed so the note never covers his face
function layoutNote() {
  const note = $("#canote"), root = document.documentElement.style;
  if (!PHONE.matches || note.hidden) { root.removeProperty("--note-top"); root.removeProperty("--free"); return; }
  const top = desk.getBoundingClientRect().top;
  const iconsBottom = Math.max(...$$(".icons .icon").filter((i) => i.offsetParent).map((i) => i.getBoundingClientRect().bottom)) - top;
  root.setProperty("--note-top", Math.round(iconsBottom + 8) + "px");
  const noteBottom = iconsBottom + 8 + note.offsetHeight;
  root.setProperty("--free", Math.max(120, Math.round(desk.clientHeight - noteBottom - 10)) + "px");
}

// ------------------------------------------------------------------ windows
let zTop = 10;
let cascade = 0;
const wins = new Map(); // id -> {node, task}

function chrome(w) {
  const tb = el("header", { class: "tb" }, [
    svgUse(w.dataset.icon || "i-txt", "ti"),
    el("h2", { text: w.dataset.title || "" }),
    el("div", { class: "tbb" }, [
      w.classList.contains("dialog") ? null : el("button", { class: "b-min", type: "button", "aria-label": "minimize", onclick: () => minimize(w) }),
      w.classList.contains("dialog") ? null : el("button", { class: "b-max", type: "button", "aria-label": "maximize", onclick: () => toggleMax(w) }),
      el("button", { class: "b-x", type: "button", "aria-label": "close", onclick: () => close(w) }),
    ]),
  ]);
  w.prepend(tb);
  w.setAttribute("role", "dialog");
  w.setAttribute("aria-label", w.dataset.title || "");
  w.addEventListener("pointerdown", () => focusWin(w));
  tb.addEventListener("dblclick", (e) => { if (!e.target.closest("button") && !w.classList.contains("dialog")) toggleMax(w); });
  drag(w, tb);
}

function setTitle(w, t) {
  w.dataset.title = t;
  $(".tb h2", w).textContent = t;
  w.setAttribute("aria-label", t);
  const rec = wins.get(w.id);
  if (rec && rec.task) $("span", rec.task).textContent = t;
}

function drag(w, handle) {
  let sx, sy, ox, oy, id = null;
  handle.addEventListener("pointerdown", (e) => {
    if (e.button !== 0 || e.target.closest("button") || w.classList.contains("max") || (PHONE.matches && !w.classList.contains("dialog"))) return;
    id = e.pointerId;
    handle.setPointerCapture(id);
    sx = e.clientX; sy = e.clientY; ox = w.offsetLeft; oy = w.offsetTop;
  });
  handle.addEventListener("pointermove", (e) => {
    if (e.pointerId !== id) return;
    const W = desk.clientWidth, H = desk.clientHeight;
    const x = Math.min(Math.max(ox + e.clientX - sx, 80 - w.offsetWidth), W - 80);
    const y = Math.min(Math.max(oy + e.clientY - sy, 0), H - 30);
    w.style.left = x + "px";
    w.style.top = y + "px";
  });
  const end = (e) => { if (e.pointerId === id) id = null; };
  handle.addEventListener("pointerup", end);
  handle.addEventListener("pointercancel", end);
}

function place(w) {
  const [dw, dh] = (w.dataset.size || "520x420").split("x").map(Number);
  const W = desk.clientWidth, H = desk.clientHeight;
  const ww = Math.min(dw, W - 20), hh = Math.min(dh, H - 16);
  w.style.width = ww + "px";
  w.style.height = w.classList.contains("dialog") ? "" : hh + "px";
  if (w.classList.contains("dialog")) {
    w.style.left = Math.max(8, (W - ww) / 2) + "px";
    w.style.top = Math.max(8, (H - (w.offsetHeight || 150)) / 2.6) + "px";
    return;
  }
  const step = (cascade++ % 6) * 26;
  const x = Math.min(110 + step + Math.max(0, (W - 110 - ww) * 0.12), W - ww - 4);
  const y = Math.min(16 + step, Math.max(4, H - hh - 4));
  w.style.left = Math.max(4, x) + "px";
  w.style.top = Math.max(4, y) + "px";
}

function focusWin(w) {
  if (w.classList.contains("active") && +w.style.zIndex === zTop) return;
  for (const o of $$(".win.active")) o.classList.remove("active");
  w.classList.add("active");
  w.style.zIndex = ++zTop;
  for (const [, r] of wins) if (r.task) r.task.classList.toggle("on", r.node === w && !w.classList.contains("min"));
}

// ---- motion: quick xp-ish zooms. individual scale/translate props so they never fight css transforms
function fx(w, frames, ms) {
  if (REDUCED || !w.animate) return Promise.resolve();
  return w.animate(frames, { duration: ms, easing: "cubic-bezier(.2,.7,.3,1)" }).finished.catch(() => {});
}
function towardTask(w) {
  const r = wins.get(w.id), b = r && r.task ? r.task.getBoundingClientRect() : null;
  const a = w.getBoundingClientRect();
  if (!b || !a.width) return { translate: "0 40px", scale: ".2" };
  return { translate: `${b.left - a.left}px ${b.top - a.top}px`, scale: `${Math.max(0.05, b.width / a.width)} ${Math.max(0.03, b.height / a.height)}` };
}

function open(id) {
  const w = $("#w-" + id);
  if (!w) return;
  closeMenus();
  if (!w.dataset.ready) {
    chrome(w);
    w.dataset.ready = "1";
    INIT[id]?.(w);
    const kind = w.classList.contains("paint") ? "paint" : $(".np", w) ? "notepad" : w.classList.contains("explorer") ? "explorer" : "";
    if (kind) menubar(w, MENUS[kind](w));
  }
  if (w.hidden) {
    w.hidden = false;
    place(w);
    const task = el("button", { class: "task", type: "button", onclick: () => taskClick(w) }, [svgUse(w.dataset.icon || "i-txt"), el("span", { text: w.dataset.title })]);
    $("#tasks").append(task);
    $("#tasks").scrollLeft = $("#tasks").scrollWidth;
    wins.set(w.id, { node: w, task });
    OPENED[id]?.(w);
    sound("open");
    $("#balloon").hidden = true;
    fx(w, [{ opacity: 0, scale: ".94" }, { opacity: 1, scale: "1" }], 150);
  } else if (w.classList.contains("min")) {
    restore(w);
    return w;
  }
  focusWin(w);
  return w;
}

function taskClick(w) {
  if (w.classList.contains("min")) restore(w);
  else if (w.classList.contains("active")) minimize(w);
  else focusWin(w);
}

function restore(w) {
  w.classList.remove("min");
  w.style.transformOrigin = "0 0";
  focusWin(w);
  fx(w, [{ opacity: 0.2, ...towardTask(w) }, { opacity: 1, translate: "0 0", scale: "1" }], 190).then(() => { w.style.transformOrigin = ""; });
}

async function minimize(w) {
  if (w.dataset.busy) return;
  w.dataset.busy = "1";
  w.classList.remove("active");
  const r = wins.get(w.id);
  if (r && r.task) r.task.classList.remove("on");
  const next = [...wins.values()].filter((o) => !o.node.classList.contains("min") && o.node !== w).sort((a, b) => b.node.style.zIndex - a.node.style.zIndex)[0];
  if (next) focusWin(next.node);
  w.style.transformOrigin = "0 0";
  await fx(w, [{ opacity: 1, translate: "0 0", scale: "1" }, { opacity: 0.2, ...towardTask(w) }], 190);
  w.style.transformOrigin = "";
  w.classList.add("min");
  delete w.dataset.busy;
}

function toggleMax(w) { w.classList.toggle("max"); Paint.fit(); }

async function close(w) {
  if (w.dataset.busy) return;
  const r = wins.get(w.id);
  if (r && r.task) r.task.remove();
  wins.delete(w.id);
  w.dataset.busy = "1";
  await fx(w, [{ opacity: 1, scale: "1" }, { opacity: 0, scale: ".94" }], 120);
  delete w.dataset.busy;
  if (w.classList.contains("dialog")) { w.remove(); }
  else {
    w.hidden = true;
    w.classList.remove("max", "min", "active");
    CLOSED[w.id.slice(2)]?.(w);
  }
  const next = [...wins.values()].filter((o) => !o.node.classList.contains("min")).sort((a, b) => b.node.style.zIndex - a.node.style.zIndex)[0];
  if (next && !$(".win.active:not([hidden])")) focusWin(next.node);
}

// little error/info boxes. not in the taskbar, close with ok.
let dlgN = 0;
function dialog(title, msg, icon = "i-err", onOk) {
  const d = el("section", { class: "win dialog", "data-title": title, "data-icon": icon, "data-size": "330x160", id: "d-" + ++dlgN }, [
    el("div", { class: "dlg" }, [svgUse(icon), el("p", { text: msg })]),
    el("div", { class: "dlg-btns" }, [el("button", { class: "btn", type: "button", text: "ok", onclick: () => { close(d); onOk?.(); } })]),
  ]);
  desk.append(d);
  chrome(d);
  place(d);
  wins.set(d.id, { node: d });
  focusWin(d);
  sound(icon === "i-err" ? "err" : "ding");
  fx(d, [{ opacity: 0, scale: ".9" }, { opacity: 1, scale: "1" }], 140);
  $(".dlg-btns .btn", d).focus({ preventScroll: true });
  return d;
}

// ------------------------------------------------------------------ desktop icons
function wireIcons() {
  let last = null;
  for (const ic of $$(".icon")) {
    ic.addEventListener("click", (e) => {
      const touch = e.pointerType === "touch" || PHONE.matches || matchMedia("(pointer: coarse)").matches;
      if (ic.tagName === "A") { if (!touch && e.detail !== 0) e.preventDefault(); select(ic); return; }
      if (touch || e.detail === 0) { activate(ic); return; } // tap or keyboard enter
      select(ic);
    });
    ic.addEventListener("dblclick", () => { if (ic.tagName === "A") { window.open(ic.href, "_blank", "noopener"); } else activate(ic); });
  }
  function select(ic) {
    if (last) last.classList.remove("sel");
    ic.classList.add("sel");
    last = ic;
  }
  desk.addEventListener("pointerdown", (e) => {
    if (!e.target.closest(".icon") && last) { last.classList.remove("sel"); last = null; }
  });
}

function activate(n) {
  if (n.dataset.open) open(n.dataset.open);
  else if ("exe" in n.dataset) berdExe();
}

let exeN = 0;
function berdExe() {
  closeMenus();
  const msgs = ["berd.exe is already running.\nsince 2001.", "berd.exe is still running.\nevery other narrative has closed.", "berd.exe uptime: 25 years.\nthe word stays.", "have u heard?\nberd is the word."];
  dialog("berd.exe", msgs[Math.min(exeN++, msgs.length - 1)], exeN === 1 ? "i-err" : "i-info");
}

// ------------------------------------------------------------------ berd on the hill
const LINES = ["berd.", "have u heard?", "berd is the word.", "the word stays.", "heard.", "still standing on the hill.", "low poly, high conviction.", "everybody's hearing it."];
let sayT, sayI = 0;
function say(text) {
  const s = $("#say");
  s.textContent = text;
  s.hidden = false;
  clearTimeout(sayT);
  sayT = setTimeout(() => { s.hidden = true; }, 2600);
}
$("#stand").addEventListener("click", () => {
  const s = $("#stand");
  s.classList.remove("hop");
  void s.offsetWidth; // restart the hop
  s.classList.add("hop");
  sound("boop");
  say(LINES[sayI++ % LINES.length]);
});
$("#stand").addEventListener("animationend", (e) => e.currentTarget.classList.remove("hop"));

// ------------------------------------------------------------------ taskbar, start menu, tray
const menu = $("#menu"), startBtn = $("#start"), ctx = $("#ctx");
function closeMenus() {
  menu.hidden = true;
  startBtn.setAttribute("aria-expanded", "false");
  ctx.hidden = true;
  closeDrop();
}
startBtn.addEventListener("click", (e) => {
  e.stopPropagation();
  const show = menu.hidden;
  closeMenus();
  menu.hidden = !show;
  startBtn.setAttribute("aria-expanded", String(show));
});
document.addEventListener("pointerdown", (e) => {
  if (!menu.hidden && !menu.contains(e.target) && !startBtn.contains(e.target)) closeMenus();
  if (!ctx.hidden && !ctx.contains(e.target)) ctx.hidden = true;
  if (drop && !drop.contains(e.target) && !e.target.closest(".menubar")) closeDrop();
});
for (const b of $$("[data-open]", menu)) b.addEventListener("click", () => open(b.dataset.open));
for (const b of $$("[data-exe]", menu)) b.addEventListener("click", berdExe);
for (const a of $$("a", menu)) a.addEventListener("click", closeMenus);
$("[data-heard]", menu).addEventListener("click", () => { closeMenus(); balloon(); });
$("[data-logoff]", menu).addEventListener("click", () => { closeMenus(); dialog("log off", "nowhere to log off to.\nthis is the default hill.", "i-info"); });
$("[data-turnoff]", menu).addEventListener("click", () => { closeMenus(); dialog("turn off", "berd doesn't turn off.\nstill standing on the hill.", "i-info"); });
document.addEventListener("keydown", (e) => {
  if (e.key !== "Escape") return;
  if (!menu.hidden || !ctx.hidden || drop) { closeMenus(); return; }
  const top = $(".win.active:not([hidden])");
  if (top && (top.classList.contains("dialog") || top.id === "w-view")) close(top);
});

function tick() {
  const d = new Date();
  const c = $("#clock");
  c.textContent = d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }).toLowerCase();
  c.dateTime = d.toISOString();
  c.title = d.toLocaleDateString([], { weekday: "long", year: "numeric", month: "long", day: "numeric" }).toLowerCase();
}
tick();
setInterval(tick, 10000);

let balloonT;
function balloon() {
  const b = $("#balloon");
  b.hidden = false;
  clearTimeout(balloonT);
  balloonT = setTimeout(() => { b.hidden = true; }, 9000);
}
$("#balloon").addEventListener("click", (e) => {
  $("#balloon").hidden = true;
  if (e.target.closest(".bl-x")) return;
  if ((CONFIG.ca || "").trim()) copyCa();
  else open("berd");
});
$("#trayberd").addEventListener("click", balloon);

// right-click on the desktop
desk.addEventListener("contextmenu", (e) => {
  if (e.target.closest(".win") || PHONE.matches) return;
  e.preventDefault();
  closeMenus();
  ctx.hidden = false;
  ctx.style.left = Math.min(e.clientX, innerWidth - ctx.offsetWidth - 4) + "px";
  ctx.style.top = Math.min(e.clientY, innerHeight - ctx.offsetHeight - 34) + "px";
});
ctx.addEventListener("click", (e) => {
  const b = e.target.closest("[data-ctx]");
  if (!b) return;
  ctx.hidden = true;
  const a = b.dataset.ctx;
  if (a === "new") dialog("new word", "there is no new word.\nberd is the word.", "i-info");
  else if (a === "props") dialog("display properties", "wallpaper: the default hill\nresident: berd\nsince: 2001\nstatus: still standing.", "i-info");
  else if (a === "arrange") toast("icons arranged. berd stayed where he was.");
  else if (a === "refresh") { toast("refreshed. same hill. same berd."); say("berd."); }
});

// ------------------------------------------------------------------ how to buy
for (const b of $$("[data-copy-ca]")) b.addEventListener("click", () => { closeMenus(); copyCa(b); });
$("#ca").addEventListener("focus", (e) => e.target.select());

// ------------------------------------------------------------------ galleries + picture viewer
const FOLDERS = {
  memes: { name: "memes", items: () => DATA.memes },
  reactions: { name: "reactions", items: () => DATA.reactions },
  templates: { name: "templates", items: () => DATA.templates, paint: true },
  brand: { name: "berd pics", items: brandItems, paint: true },
};

function brandItems() {
  const b = DATA.brand || {};
  return [
    b.pfp && { src: b.pfp, thumb: b["t-pfp"], file: "berd-pfp.png", title: "berd pfp", alt: "berd standing on the default hill" },
    b["banner-1500x500"] && { src: b["banner-1500x500"], thumb: b["t-banner"], file: "berd-banner-1500x500.png", title: "berd banner", alt: "x banner: berd on the hill, have u heard? berd is the word." },
    b["berd-cut"] && { src: b["berd-cut"], thumb: b.berd, file: "berd-cutout.png", title: "berd cutout (transparent)", alt: "berd cut out on a transparent background, for making memes", cut: true },
    b.bliss && { src: b.bliss, thumb: b["t-hill"], file: "default-hill.jpg", title: "the default hill (empty)", alt: "the empty green hill under a blue sky, for making memes" },
  ].filter(Boolean);
}

function fillGrid(ul, items, onPick) {
  ul.textContent = "";
  items.forEach((it, i) => {
    const img = el("img", { src: it.thumb || it.src, alt: it.alt || it.title || "", loading: "lazy", decoding: "async" });
    if (it.w && it.h) { img.width = it.w; img.height = it.h; }
    ul.append(el("li", {}, el("button", { type: "button", title: it.title || "", onclick: () => onPick(i) }, [
      el("span", { class: "th" }, img),
      el("span", { class: "nm", text: it.title || it.file || "" }),
    ])));
  });
}

const INIT = {
  memes(w) {
    const tabs = $$("[data-folder]", w);
    const m = el("div", { class: "m-folders", role: "tablist", "aria-label": "folders" });
    for (const t of tabs) m.append(el("button", { class: "btn", type: "button", role: "tab", "data-folder": t.dataset.folder, text: t.textContent }));
    $(".addr", w).after(m);
    for (const t of $$("[data-folder]", w)) t.addEventListener("click", () => showFolder(w, t.dataset.folder));
    const first = Object.keys(FOLDERS).find((k) => FOLDERS[k].items().length) || "memes";
    showFolder(w, first);
  },
  stickers(w) {
    const items = DATA.stickers || [];
    fillGrid($("[data-grid]", w), items, (i) => viewer(items, i, "stickers"));
    $("[data-empty]", w).hidden = items.length > 0;
    $("[data-count]", w).textContent = items.length + " object" + (items.length === 1 ? "" : "s");
    const z = $("[data-zip]", w);
    if (DATA.stickerZip) { z.href = DATA.stickerZip; z.hidden = false; }
  },
  paint(w) { Paint.init(w); },
  bin(w) {
    $("[data-empty-bin]", w).addEventListener("click", () => {
      $("[data-bin]", w).textContent = "";
      $("[data-bin-count]", w).textContent = "0 objects";
      dialog("recycle bin", "emptied.\nnew ones will be in here by tomorrow.", "i-info");
    });
  },
  view(w) {
    $("[data-vprev]", w).addEventListener("click", () => step(-1));
    $("[data-vnext]", w).addEventListener("click", () => step(1));
    $("[data-vcopy]", w).addEventListener("click", async () => {
      const it = V.items[V.i];
      if (it && it.caption) toast((await copyText(it.caption)) ? "caption copied." : "couldn't copy.");
    });
    $("[data-vpaint]", w).addEventListener("click", () => {
      const it = V.items[V.i];
      if (!it) return;
      open("paint");
      if (it.cut) Paint.addBerd();
      else Paint.useImage(it.src);
    });
    w.addEventListener("keydown", (e) => {
      if (e.key === "ArrowLeft") step(-1);
      if (e.key === "ArrowRight") step(1);
    });
    $("[data-vimg]", w).addEventListener("load", (e) => e.target.classList.remove("ld"));
    $("[data-vimg]", w).addEventListener("error", (e) => { e.target.classList.remove("ld"); toast("couldn't load that picture."); });
  },
};
const OPENED = {
  paint() { Paint.fit(); },
};
const CLOSED = {};

function showFolder(w, key) {
  const f = FOLDERS[key];
  const items = f.items() || [];
  for (const t of $$("[data-folder]", w)) t.setAttribute("aria-selected", String(t.dataset.folder === key));
  fillGrid($("[data-grid]", w), items, (i) => viewer(items, i, key));
  $("[data-empty]", w).hidden = items.length > 0;
  $("[data-path]", w).textContent = "C:\\default hill\\my memes\\" + f.name;
  const n = items.length + " object" + (items.length === 1 ? "" : "s");
  $("[data-count]", w).textContent = n;
  $("[data-details]", w).textContent = f.name + "\n" + n + (f.paint ? "\nopen one in berd paint to make ur own." : "\nsave one. post it. have u heard?");
  $(".grid-wrap", w).scrollTop = 0;
}

const V = { items: [], i: 0, key: "" };
function viewer(items, i, key) {
  V.items = items; V.i = i; V.key = key;
  open("view");
  showPic();
}
function step(d) {
  if (!V.items.length) return;
  V.i = (V.i + d + V.items.length) % V.items.length;
  showPic();
}
function showPic() {
  const w = $("#w-view");
  const it = V.items[V.i];
  if (!it) return;
  const img = $("[data-vimg]", w);
  if (img.getAttribute("src") !== (it.view || it.src)) {
    img.classList.add("ld");
    img.src = it.view || it.src;
  }
  img.alt = it.alt || it.title || "";
  setTitle(w, (it.title || it.file) + " - picture viewer");
  const cap = $("[data-vcap]", w);
  cap.textContent = it.caption || "";
  cap.hidden = !it.caption;
  $("[data-vcopy]", w).hidden = !it.caption;
  const dl = $("[data-vdl]", w);
  dl.href = it.src;
  dl.setAttribute("download", it.file || "");
  $("[data-vpaint]", w).hidden = !(FOLDERS[V.key] && FOLDERS[V.key].paint);
  $("[data-vprev]", w).disabled = $("[data-vnext]", w).disabled = V.items.length < 2;
}

// ------------------------------------------------------------------ berd paint (the meme maker)
const Paint = (() => {
  const S = {
    w: 1080, h: 1080,
    bg: "bliss", // "bliss" | "#rrggbb" | "upload"
    bgImg: null, blissImg: null, upImg: null,
    berds: [], sel: -1,
    top: "", bottom: "", font: "impact",
  };
  let cv, ctx, win, cut = null, mask = null, drawQ = false;
  const pointers = new Map();
  let gesture = null;

  const loadImg = (src) => new Promise((res, rej) => {
    const im = new Image();
    im.decoding = "async";
    im.onload = () => res(im);
    im.onerror = () => rej(new Error("load " + src));
    im.src = src;
  });

  async function init(w) {
    win = w;
    cv = $("#pc");
    ctx = cv.getContext("2d");
    S.top = $("[data-top]", w).value;
    S.bottom = $("[data-bottom]", w).value;
    status("loading berd...");
    try {
      [cut, S.blissImg] = await Promise.all([loadImg(DATA.brand["berd-cut"] || "assets/brand/berd-cut.png"), loadImg(DATA.brand.bliss || "assets/brand/bliss.jpg")]);
    } catch {
      status("couldn't load berd. refresh and try again.");
      return;
    }
    // alpha mask so clicks only pick berd where he actually is
    const m = el("canvas", { width: 200, height: Math.round(200 * cut.height / cut.width) });
    const mc = m.getContext("2d", { willReadFrequently: true });
    mc.drawImage(cut, 0, 0, m.width, m.height);
    mask = { w: m.width, h: m.height, a: mc.getImageData(0, 0, m.width, m.height).data };
    S.bgImg = S.blissImg;
    S.berds = [{ x: 0.62, y: 0.6, s: 0.56, r: 0, f: false }];
    S.sel = 0;
    wire();
    syncUi();
    status("drag berd to move him. round handle = size + tilt.");
    try { await document.fonts.load('80px "berd impact"'); } catch { /* falls back to the stack */ }
    draw();
  }

  function status(t) { $("[data-pstatus]", win).textContent = t; }

  function wire() {
    for (const b of $$("[data-act]", win)) b.addEventListener("click", () => act(b.dataset.act));
    for (const b of $$("[data-bg]", win)) b.addEventListener("click", () => setBg(b.dataset.bg));
    $("[data-upload]", win).addEventListener("change", upload);
    for (const r of $$('input[name="psize"]', win)) r.addEventListener("change", () => resize(r.value));
    for (const r of $$('input[name="pfont"]', win)) r.addEventListener("change", () => { S.font = r.value; draw(); });
    $("[data-top]", win).addEventListener("input", (e) => { S.top = e.target.value; draw(); });
    $("[data-bottom]", win).addEventListener("input", (e) => { S.bottom = e.target.value; draw(); });
    $("[data-scale]", win).addEventListener("input", (e) => { const b = S.berds[S.sel]; if (b) { b.s = +e.target.value; draw(); } });
    $("[data-rot]", win).addEventListener("input", (e) => { const b = S.berds[S.sel]; if (b) { b.r = (+e.target.value * Math.PI) / 180; draw(); } });
    $("[data-save]", win).addEventListener("click", save);
    cv.addEventListener("pointerdown", down);
    cv.addEventListener("pointermove", move);
    cv.addEventListener("pointerup", up);
    cv.addEventListener("pointercancel", up);
    cv.addEventListener("wheel", (e) => {
      const b = S.berds[S.sel];
      if (!b) return;
      e.preventDefault();
      b.s = clampS(b.s * (e.deltaY < 0 ? 1.06 : 1 / 1.06));
      syncUi();
      draw();
    }, { passive: false });
    new ResizeObserver(fit).observe($(".pt-stage", win));
  }

  // keep the canvas fully visible inside the grey stage, whatever its aspect
  function fit() {
    if (!cv) return;
    const st = $(".pt-stage", win);
    const aw = st.clientWidth - 18, ah = st.clientHeight - 18;
    if (PHONE.matches) { cv.style.width = "100%"; cv.style.height = "auto"; return; }
    if (aw <= 0 || ah <= 0) return;
    const k = Math.min(aw / S.w, ah / S.h);
    cv.style.width = Math.floor(S.w * k) + "px";
    cv.style.height = Math.floor(S.h * k) + "px";
  }

  const clampS = (s) => Math.min(1.4, Math.max(0.08, s));

  function act(a) {
    const b = S.berds[S.sel];
    if (a === "add") { addBerd(); return; }
    if (!b) { status("pick a berd first (click him)."); return; }
    if (a === "flip") b.f = !b.f;
    if (a === "front") { S.berds.splice(S.sel, 1); S.berds.push(b); S.sel = S.berds.length - 1; }
    if (a === "dupe") { S.berds.push({ ...b, x: Math.min(0.95, b.x + 0.06), y: Math.min(0.95, b.y + 0.04) }); S.sel = S.berds.length - 1; }
    if (a === "del") { S.berds.splice(S.sel, 1); S.sel = S.berds.length - 1; }
    syncUi();
    draw();
  }

  function addBerd() {
    if (!cut) return;
    const n = S.berds.length;
    const spots = [[0.27, 0.66], [0.78, 0.64], [0.5, 0.7], [0.18, 0.5], [0.85, 0.45]];
    const [x, y] = spots[(n - 1 + spots.length) % spots.length];
    S.berds.push({ x, y, s: 0.36, r: 0, f: n % 2 === 1 });
    S.sel = S.berds.length - 1;
    syncUi();
    draw();
    status("berd added. drag him somewhere he shouldn't be.");
  }

  function setBg(v) {
    S.bg = v;
    S.bgImg = v === "bliss" ? S.blissImg : v === "upload" ? S.upImg : null;
    for (const b of $$("[data-bg]", win)) b.classList.toggle("on", b.dataset.bg === v);
    draw();
  }

  async function useImage(src) {
    try {
      const im = await loadImg(src);
      S.upImg = im;
      $("[data-fit]", win).hidden = false;
      setBg("upload");
      const r = $('input[name="psize"][value="fit"]', win);
      r.checked = true;
      resize("fit");
      status("new background. now add berd.");
    } catch {
      status("couldn't open that picture.");
    }
  }

  function upload(e) {
    const f = e.target.files && e.target.files[0];
    if (!f) return;
    if (!/^image\//.test(f.type)) { status("that's not a picture."); return; }
    const url = URL.createObjectURL(f);
    useImage(url).finally(() => setTimeout(() => URL.revokeObjectURL(url), 4000));
    e.target.value = "";
  }

  function resize(v) {
    if (v === "fit") {
      const im = S.upImg;
      if (!im) return;
      const k = 1200 / Math.max(im.naturalWidth, im.naturalHeight);
      S.w = Math.max(200, Math.round(im.naturalWidth * Math.min(k, 1.5)));
      S.h = Math.max(200, Math.round(im.naturalHeight * Math.min(k, 1.5)));
    } else {
      [S.w, S.h] = v.split("x").map(Number);
    }
    cv.width = S.w;
    cv.height = S.h;
    fit();
    draw();
  }

  function syncUi() {
    const b = S.berds[S.sel];
    $("[data-sel-box]", win).disabled = !b;
    for (const a of ["flip", "front", "dupe", "del"]) $(`[data-act="${a}"]`, win).disabled = !b;
    if (b) {
      $("[data-scale]", win).value = b.s;
      $("[data-rot]", win).value = Math.round((((b.r * 180) / Math.PI + 540) % 360) - 180);
    }
    for (const x of $$("[data-bg]", win)) x.classList.toggle("on", x.dataset.bg === S.bg);
  }

  // berd geometry in canvas px: height = s * canvas height
  function geo(b) {
    const h = b.s * Math.min(S.w, S.h) * 1.0;
    const w = (h * cut.width) / cut.height;
    return { cx: b.x * S.w, cy: b.y * S.h, w, h };
  }
  function handlePos(b) {
    const g = geo(b);
    const hx = (g.w / 2) * (b.f ? -1 : 1), hy = g.h / 2;
    return { x: g.cx + hx * Math.cos(b.r) - hy * Math.sin(b.r), y: g.cy + hx * Math.sin(b.r) + hy * Math.cos(b.r) };
  }

  function draw() {
    if (drawQ || !ctx) return;
    drawQ = true;
    requestAnimationFrame(() => { drawQ = false; render(ctx, true); });
  }

  function render(c, ui) {
    const W = S.w, H = S.h;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, W, H);
    if (S.bgImg) {
      const im = S.bgImg, iw = im.naturalWidth, ih = im.naturalHeight;
      const k = Math.max(W / iw, H / ih);
      // the hill sits a bit below centre; keep the sky when cropping tall
      const oy = S.bg === "bliss" ? (H - ih * k) * 0.55 : (H - ih * k) / 2;
      c.drawImage(im, (W - iw * k) / 2, oy, iw * k, ih * k);
    } else {
      c.fillStyle = S.bg.startsWith("#") ? S.bg : "#fff";
      c.fillRect(0, 0, W, H);
    }
    if (!cut) return;
    for (const b of S.berds) {
      const g = geo(b);
      c.save();
      c.translate(g.cx, g.cy);
      c.rotate(b.r);
      c.scale(b.f ? -1 : 1, 1);
      c.drawImage(cut, -g.w / 2, -g.h / 2, g.w, g.h);
      c.restore();
    }
    caption(c, S.top, "top");
    caption(c, S.bottom, "bottom");
    const b = S.berds[S.sel];
    if (ui && b) { // selection box + size/tilt handle sit on top of everything, never in the saved png
      const g = geo(b);
      const lw = Math.max(2, W / 500);
      c.save();
      c.translate(g.cx, g.cy);
      c.rotate(b.r);
      c.lineWidth = lw;
      c.setLineDash([lw * 4, lw * 3]);
      c.strokeStyle = "#316ac5";
      c.strokeRect(-g.w / 2, -g.h / 2, g.w, g.h);
      c.restore();
      const p = handlePos(b);
      const r = Math.max(10, S.w / 70);
      c.setLineDash([]);
      c.fillStyle = "#fff";
      c.strokeStyle = "#316ac5";
      c.lineWidth = Math.max(2, W / 400);
      c.beginPath();
      c.arc(p.x, p.y, r, 0, Math.PI * 2);
      c.fill();
      c.stroke();
    }
  }

  function wrap(c, text, maxW) {
    const words = text.split(/\s+/).filter(Boolean);
    const lines = [];
    let line = "";
    for (const w of words) {
      const t = line ? line + " " + w : w;
      if (c.measureText(t).width <= maxW || !line) line = t;
      else { lines.push(line); line = w; }
    }
    if (line) lines.push(line);
    return lines;
  }

  function caption(c, text, where) {
    text = (text || "").trim();
    if (!text) return;
    const W = S.w, H = S.h;
    const impact = S.font === "impact";
    const family = impact ? '"berd impact", Impact, "Arial Black", sans-serif' : 'bold {s}px Tahoma, Verdana, "Segoe UI", sans-serif';
    const maxW = W * 0.92;
    let size = Math.round(Math.min(W, H) * (impact ? 0.105 : 0.085));
    let lines;
    for (;;) {
      c.font = impact ? `${size}px ${family}` : family.replace("{s}", size);
      lines = wrap(c, text, maxW);
      const widest = Math.max(...lines.map((l) => c.measureText(l).width));
      if ((lines.length <= 3 && widest <= maxW) || size <= 18) break;
      size = Math.round(size * 0.92);
    }
    const lh = size * (impact ? 1.08 : 1.2);
    const pad = Math.min(W, H) * 0.035;
    c.textAlign = "center";
    c.textBaseline = "top";
    c.setLineDash([]);
    lines.forEach((l, i) => {
      const y = where === "top" ? pad + i * lh : H - pad - (lines.length - i) * lh;
      if (impact) {
        c.lineJoin = "round";
        c.miterLimit = 2;
        c.lineWidth = size / 7;
        c.strokeStyle = "#000";
        c.strokeText(l, W / 2, y);
        c.fillStyle = "#fff";
        c.fillText(l, W / 2, y);
      } else {
        c.save();
        c.shadowColor = "rgba(0, 20, 60, .85)";
        c.shadowBlur = size / 6;
        c.shadowOffsetX = size / 22;
        c.shadowOffsetY = size / 16;
        c.fillStyle = "#fff";
        c.fillText(l, W / 2, y);
        c.restore();
      }
    });
  }

  // ---- pointer: pick / drag / handle (size + tilt) / two-finger pinch
  function pt(e) {
    const r = cv.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * S.w, y: ((e.clientY - r.top) / r.height) * S.h };
  }
  function hit(p) {
    for (let i = S.berds.length - 1; i >= 0; i--) {
      const b = S.berds[i], g = geo(b);
      const dx = p.x - g.cx, dy = p.y - g.cy;
      let lx = dx * Math.cos(-b.r) - dy * Math.sin(-b.r);
      const ly = dx * Math.sin(-b.r) + dy * Math.cos(-b.r);
      if (b.f) lx = -lx;
      const u = lx / g.w + 0.5, v = ly / g.h + 0.5;
      if (u < 0 || u > 1 || v < 0 || v > 1) continue;
      const mx = Math.min(mask.w - 1, Math.floor(u * mask.w)), my = Math.min(mask.h - 1, Math.floor(v * mask.h));
      // a little forgiveness around his thin legs
      let on = false;
      for (let oy = -2; oy <= 2 && !on; oy++) for (let ox = -2; ox <= 2 && !on; ox++) {
        const xx = mx + ox, yy = my + oy;
        if (xx >= 0 && yy >= 0 && xx < mask.w && yy < mask.h && mask.a[(yy * mask.w + xx) * 4 + 3] > 40) on = true;
      }
      if (on) return i;
    }
    return -1;
  }

  function down(e) {
    if (!cut) return;
    e.preventDefault();
    cv.setPointerCapture(e.pointerId);
    const p = pt(e);
    pointers.set(e.pointerId, p);
    const b = S.berds[S.sel];
    if (pointers.size === 2 && b) {
      const [a, c] = [...pointers.values()];
      gesture = { type: "pinch", d0: Math.hypot(c.x - a.x, c.y - a.y), a0: Math.atan2(c.y - a.y, c.x - a.x), s0: b.s, r0: b.r };
      return;
    }
    if (b) {
      const h = handlePos(b);
      const rr = Math.max(10, S.w / 70) * (e.pointerType === "touch" ? 3 : 1.8);
      if (Math.hypot(p.x - h.x, p.y - h.y) <= rr) {
        const g = geo(b);
        gesture = { type: "handle", d0: Math.hypot(p.x - g.cx, p.y - g.cy), a0: Math.atan2(p.y - g.cy, p.x - g.cx), s0: b.s, r0: b.r };
        cv.classList.add("drag");
        return;
      }
    }
    const i = hit(p);
    S.sel = i;
    syncUi();
    if (i >= 0) {
      const t = S.berds[i];
      gesture = { type: "move", ox: p.x - t.x * S.w, oy: p.y - t.y * S.h };
      cv.classList.add("drag");
    } else gesture = null;
    draw();
  }

  function move(e) {
    if (!pointers.has(e.pointerId) || !gesture) return;
    const p = pt(e);
    pointers.set(e.pointerId, p);
    const b = S.berds[S.sel];
    if (!b) return;
    if (gesture.type === "move") {
      b.x = Math.min(1.1, Math.max(-0.1, (p.x - gesture.ox) / S.w));
      b.y = Math.min(1.2, Math.max(-0.2, (p.y - gesture.oy) / S.h));
    } else if (gesture.type === "handle") {
      const g = geo(b);
      const d = Math.hypot(p.x - g.cx, p.y - g.cy);
      b.s = clampS(gesture.s0 * (d / Math.max(1, gesture.d0)));
      b.r = gesture.r0 + Math.atan2(p.y - g.cy, p.x - g.cx) - gesture.a0;
      syncUi();
    } else if (gesture.type === "pinch" && pointers.size >= 2) {
      const [a, c] = [...pointers.values()];
      b.s = clampS(gesture.s0 * (Math.hypot(c.x - a.x, c.y - a.y) / Math.max(1, gesture.d0)));
      b.r = gesture.r0 + Math.atan2(c.y - a.y, c.x - a.x) - gesture.a0;
      syncUi();
    }
    draw();
  }

  function up(e) {
    pointers.delete(e.pointerId);
    if (pointers.size === 0) { gesture = null; cv.classList.remove("drag"); }
    else if (gesture && gesture.type === "pinch") gesture = null;
  }

  function save() {
    if (!cut) return;
    const out = el("canvas", { width: S.w, height: S.h });
    render(out.getContext("2d"), false);
    out.toBlob((blob) => {
      if (!blob) { status("couldn't save. try a smaller pic."); return; }
      download("berd-meme.png", blob);
      sound("ding");
      status("saved berd-meme.png. post it. have u heard?");
    }, "image/png");
  }

  function setSize(v) {
    if (!cv) return;
    const r = $(`input[name="psize"][value="${v}"]`, win);
    if (r) r.checked = true;
    resize(v);
  }

  function reset() {
    if (!cut) return;
    S.berds = [{ x: 0.62, y: 0.6, s: 0.56, r: 0, f: false }];
    S.sel = 0;
    S.top = $("[data-top]", win).value = "have u heard?";
    S.bottom = $("[data-bottom]", win).value = "berd is the word.";
    setBg("bliss");
    setSize("1080x1080");
    syncUi();
    status("new picture. drag berd to move him.");
  }

  return { init, fit, addBerd, useImage, act, save, reset, setSize, size: () => `${S.w}x${S.h}` };
})();

// ------------------------------------------------------------------ boot (first visit only, click or any key skips)
function boot() {
  const b = $("#boot");
  const seen = store.get("booted") === "1";
  store.set("booted", "1");
  const after = () => {
    if (!PHONE.matches) open("berd");
    setTimeout(balloon, 900);
  };
  if (seen || REDUCED) { after(); return; }
  b.hidden = false;
  let done = false;
  const finish = () => {
    if (done) return;
    done = true;
    document.removeEventListener("keydown", finish);
    b.classList.add("out");
    setTimeout(() => { b.hidden = true; }, 400);
    after();
  };
  b.addEventListener("click", finish);
  document.addEventListener("keydown", finish);
  setTimeout(finish, 1800);
}

$("#snd").addEventListener("click", () => setSound(!soundOn));
setSound(soundOn, true);
// nothing on the desktop is a draggable picture or link (no browser ghost image). pointer-driven moves
// (window title bars, berd paint canvas) don't use html drag and drop, so they keep working.
for (const i of $$("img")) i.draggable = false;
document.addEventListener("dragstart", (e) => e.preventDefault());
applyConfig();
wireIcons();
layoutNote();
addEventListener("resize", layoutNote);
document.fonts?.ready.then(layoutNote);
boot();
// the desktop never scrolls: focus() and friends can still nudge an overflow:hidden page, so snap it back
addEventListener("scroll", () => { if (scrollX || scrollY) scrollTo(0, 0); }, { passive: true });
document.body.addEventListener("scroll", () => { document.body.scrollTop = document.body.scrollLeft = 0; }, { passive: true });
