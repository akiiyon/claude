// Interactive pumped storage scheme: camera, parts, and a small hydraulic model.
{
const $ = id => document.getElementById(id), calm = matchMedia("(prefers-reduced-motion:reduce)");
const svg = $("psp"), stage = $("stage"), HOME = [0, 0, 1600, 760];
let cam = [...HOME], goal = HOME, cur = -1;

$("spots").innerHTML = PARTS.map((p, i) => `<g class="spot${p.day ? " day" : ""}" data-i="${i}" tabindex="0" role="button" aria-label="${p.name}"><circle class="hit" cx="${p.dot[0]}" cy="${p.dot[1]}" r="24"/><circle class="dot" cx="${p.dot[0]}" cy="${p.dot[1]}" r="7"/><text x="${p.label[0]}" y="${p.label[1]}" text-anchor="${p.anchor || "start"}">${p.name}</text></g>`).join("");
$("parts").innerHTML = `<button data-i="-1">Whole scheme</button>` + PARTS.map((p, i) => `<button data-i="${i}">${p.name}</button>`).join("");

function show(i, focus) {
  cur = i; const p = PARTS[i], wide = innerWidth >= 1000;
  stage.classList.toggle("zoom", !!p); $("intro").hidden = !!p; $("panel").hidden = !p;
  document.querySelectorAll(".spot").forEach((s, k) => s.classList.toggle("on", k === i));
  for (const b of $("parts").children) {
    const on = +b.dataset.i === i; b.setAttribute("aria-pressed", on);
    if (on) $("parts").scrollTo({ left: b.offsetLeft - $("parts").clientWidth / 2 + b.offsetWidth / 2, behavior: calm.matches ? "auto" : "smooth" });
  }
  if (p) {
    const w = p.w * (wide ? 1.35 : 1), h = w * .475;
    goal = [p.at[0] - w * (wide ? .34 : .5), p.at[1] - h / 2, w, h];
    $("panel").innerHTML = `<button class="x" aria-label="Close and show whole scheme">×</button><h2 tabindex="-1">${p.name}</h2><p>${p.text}</p><h3>What the design covers</h3><ul>${p.design.map(d => `<li>${d}</li>`).join("")}</ul><p class="code">${p.code}</p>${p.bench ? `<p><a class="btn" href="#${p.bench}">Size this one</a></p>` : ""}<div class="pnav"><button class="line" data-d="-1">Previous</button><button class="line" data-d="1">Next</button></div>`;
    $("panel").scrollTop = 0;
    if (focus) $("panel").querySelector("h2").focus({ preventScroll: true });
  } else goal = HOME;
}
const pick = e => { const t = e.target.closest("[data-i]"); if (t) show(+t.dataset.i, e.type === "keydown"); };
$("spots").addEventListener("click", pick);
$("spots").addEventListener("keydown", e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); pick(e); } });
$("parts").addEventListener("click", pick);
$("panel").addEventListener("click", e => {
  if (e.target.closest(".x")) return show(-1);
  const d = e.target.dataset.d; if (d) show((cur + +d + PARTS.length) % PARTS.length);
});
addEventListener("keydown", e => { if (e.key === "Escape" && cur >= 0) show(-1); });
let lastW = innerWidth; addEventListener("resize", () => { if (innerWidth !== lastW) { lastW = innerWidth; if (cur >= 0) show(cur); } });

// ---- hydraulics (SI units) ----
const G = 9.81, LIVE = 5.6e6, AT = Math.PI * 16, AS = Math.PI * 64, LT = 1000;
const UP = f => 825 + 25 * f, LO = f => 400 - 20 * f;      // f = share of live storage held in the upper reservoir
const LOSS = 1.5e-4, C = .35 / (2 * G) * 4;                // total loss k·Q², headrace loss C·V²
const st = { mode: 1, n: 4, f: .7, q: 0, v: 0, z: 0, gate: 1, gateGoal: 1, ramp: 60 };
const head = () => UP(st.f) - LO(st.f);
function target() {
  if (!st.mode) return 0;
  const H = head();
  if (st.mode > 0) { let q = 260; for (let k = 0; k < 4; k++) q = st.n * 250e6 / (1000 * G * .9 * (H - LOSS * q * q)); return q; }
  let q = 215; for (let k = 0; k < 4; k++) q = st.n * 270e6 * .9 / (1000 * G * (H + LOSS * q * q)); return -q;
}
const say = t => $("say").textContent = t;
function sync() {
  for (const b of $("mode").children) b.setAttribute("aria-pressed", +b.dataset.v === st.mode);
  [...$("units").children].forEach((b, i) => b.setAttribute("aria-pressed", i + 1 === st.n));
  $("gate").textContent = st.gateGoal ? "Close intake gate" : "Open intake gate"; $("trip").disabled = !st.mode;
}
function setMode(m, msg) {
  if (m && !st.gateGoal) return say("Interlock: open the intake gate before starting the units.");
  if (m > 0 && st.f <= .002) return say("The upper reservoir is at its drawdown level. Pump first.");
  if (m < 0 && st.f >= .998) return say("The upper reservoir is full. Generate first.");
  st.mode = m; st.ramp = 60;
  say(msg || (m > 0 ? "Generating: water falls from the upper reservoir and drives the units." : m < 0 ? "Pumping: grid power lifts the same water back up." : "Standstill: units stopped, water held at both ends.")); sync();
}
$("mode").onclick = e => { if (e.target.dataset.v) setMode(+e.target.dataset.v); };
$("units").onclick = e => { const n = +e.target.textContent; if (e.target.tagName === "BUTTON") { st.n = n; sync(); } };
$("trip").onclick = () => { const up = st.mode > 0; setMode(0, up ? "Load rejection: the headrace keeps moving and pushes the surge shaft up." : "Pump trip: the surge shaft drops first, then recovers."); st.ramp = 8; if (cur !== 4) show(4); };
$("gate").onclick = () => {
  st.gateGoal = st.gateGoal ? 0 : 1;
  if (!st.gateGoal) { setMode(0, "Intake gate closing. The units are tripped by interlock."); st.ramp = 8; } else say("Intake gate opening after the tunnel is filled and pressures balance.");
  sync();
};

st.q = target(); st.v = st.q / AT; st.z = UP(st.f) - C * st.v * Math.abs(st.v);
const py = m => 140 + (850 - m) * 1.8, fmt = x => Math.round(x).toLocaleString("en-IN");
const flows = document.querySelectorAll(".flow"); flows.forEach(f => f.style.strokeDasharray = "1 21");
let off = 0, spin = 0, last = 0, tick = 0;

function step(dt) {
  // reservoirs at 360x
  st.f = Math.min(1, Math.max(0, st.f - st.q * dt * 360 / LIVE));
  if (st.mode > 0 && st.f <= 0) setMode(0, "Upper reservoir at minimum drawdown. Units stopped, ready to pump.");
  if (st.mode < 0 && st.f >= 1) setMode(0, "Upper reservoir full. Units stopped, ready to generate.");
  st.gate += Math.sign(st.gateGoal - st.gate) * Math.min(Math.abs(st.gateGoal - st.gate), dt / 2.5);
  // surge at 25x, small sub-steps
  const T = target(), rate = 260 / st.ramp;
  for (let s = 0, k = 25, h = dt * 25 / k; s < k; s++) {
    st.q += Math.sign(T - st.q) * Math.min(Math.abs(T - st.q), rate * h);
    const g2 = Math.max(st.gate, .02), shut = (1 / g2 / g2 - 1) * .08;
    // the gate loss is stiff, so friction is taken implicitly
    st.v = (st.v + h * G / LT * (UP(st.f) - st.z)) / (1 + h * G / LT * (C * 1.6 + shut) * Math.abs(st.v));
    if (st.gate < .01) st.v = 0;
    st.z += h * (st.v * AT - st.q) / AS;
  }
}
function draw(dt) {
  const u = py(UP(st.f)), l = 548 + (400 - LO(st.f)) * 1.8, s = Math.min(232, Math.max(74, py(st.z)));
  $("upW").setAttribute("y", u); $("upW").setAttribute("height", 250 - u);
  $("loW").setAttribute("y", l); $("loW").setAttribute("height", 660 - l);
  $("surge").setAttribute("y", s); $("surge").setAttribute("height", 232 - s);
  $("gUp").setAttribute("transform", `translate(0 ${8 - 46 * st.gate})`);
  $("gDt").setAttribute("transform", "translate(0 -36)"); $("gLo").setAttribute("transform", "translate(0 -36)");
  const r = st.q / 260;
  if (!calm.matches) { off -= r * 95 * dt; spin += r * 420 * dt; }
  flows.forEach(f => { f.style.strokeDashoffset = off % 22; f.style.opacity = Math.min(1, Math.abs(r) * 5); });
  $("runner").setAttribute("transform", `rotate(${spin % 360} 985 621)`);
  $("miv").setAttribute("transform", `rotate(${Math.abs(st.q) > 3 ? 0 : 90} 914 620)`);
  if ((tick += dt) > .12) {
    tick = 0; const H = head(), q = st.q, a = Math.abs(q);
    const P = q >= 0 ? 9.81e-3 * q * .9 * (H - LOSS * q * q) : 9.81e-3 * a * (H + LOSS * q * q) / .9;
    $("kPl").textContent = q < -.5 ? "Pumping power" : "Output"; $("kP").textContent = fmt(P); $("kQ").textContent = fmt(a); $("kH").textContent = fmt(H);
    // mean head while emptying from f to 0
    $("kE").textContent = fmt(st.f * LIVE * 9810 * (425 + 22.5 * st.f) * .9 / 3.6e9); $("kS").textContent = fmt(st.z);
  }
}
function frame(t) {
  const dt = Math.min(.05, (t - last) / 1000 || 0); last = t;
  if (stage.getBoundingClientRect().bottom > -400) {
    step(dt); draw(dt);
    const k = calm.matches ? 1 : 1 - Math.exp(-dt * 5);
    if (cam.some((c, i) => Math.abs(c - goal[i]) > .05)) { cam = cam.map((c, i) => c + (goal[i] - c) * k); svg.setAttribute("viewBox", cam.join(" ")); }
  }
  requestAnimationFrame(frame);
}
show(-1); setMode(1); tick = 1; draw(0); requestAnimationFrame(frame);
}
