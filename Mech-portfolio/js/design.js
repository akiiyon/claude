// Three first-pass design calculators. Formulae and assumptions are stated on the page.
{
const n = (x, d = 0) => x.toLocaleString("en-IN", { minimumFractionDigits: d, maximumFractionDigits: d });
function bench(id, inputs, calc) {
  const el = document.getElementById(id), box = el.querySelector(".in");
  box.innerHTML = inputs.map(i => i.opts
    ? `<label for="${id}-${i.k}">${i.t}<select id="${id}-${i.k}">${i.opts.map(([v, t]) => `<option value="${v}"${v === i.v ? " selected" : ""}>${t}</option>`).join("")}</select></label>`
    : `<label for="${id}-${i.k}"><span>${i.t}<output></output></span><input type="range" id="${id}-${i.k}" min="${i.min}" max="${i.max}" step="${i.s}" value="${i.v}"></label>`).join("");
  const run = () => {
    const v = {};
    for (const i of inputs) { const c = document.getElementById(`${id}-${i.k}`); v[i.k] = +c.value; if (!i.opts) c.previousElementSibling.lastChild.textContent = `${n(v[i.k], i.d || 0)} ${i.u}`; }
    const r = calc(v);
    el.querySelector("svg").innerHTML = r.svg;
    el.querySelector(".out").innerHTML = r.out.map(([a, b]) => `<div><dt>${a}</dt><dd>${b}</dd></div>`).join("");
    const c = el.querySelector(".chk"); c.textContent = r.msg; c.classList.toggle("bad", !r.ok);
  };
  box.addEventListener("input", run); run();
}

bench("b-rack", [
  { k: "b", t: "Clear bar spacing", min: 40, max: 150, s: 5, v: 100, u: "mm" },
  { k: "v", t: "Approach velocity", min: .5, max: 2.5, s: .1, v: 1.2, u: "m/s", d: 1 },
  { k: "c", t: "Area clogged", min: 0, max: 50, s: 5, v: 20, u: "%" },
  { k: "l", t: "Bar support spacing", min: 300, max: 1000, s: 25, v: 500, u: "mm" },
  { k: "f", t: "Bar profile", v: 2.42, opts: [[2.42, "Square edges"], [1.83, "Rounded nose"], [.76, "Streamlined"]] },
], ({ b, v, c, l, f }) => {
  const t = 12, va = v / (1 - c / 100), vb = va * (b + t) / b;
  const loss = f * (t / b) ** (4 / 3) * Math.sin(75 * Math.PI / 180) * va * va / (2 * 9.81) * 1000;
  const shed = .155 * vb / (t / 1000);
  const nat = 16 / (2 * Math.PI * (l / 1000) ** 2) * Math.sqrt(2.05e11 * (t / 1000) ** 2 / 12 / (7850 + 1000 * b / t));
  const r = nat / shed, k = .95, pitch = (b + t) * k, m = Math.ceil(400 / pitch) + 1;
  let s = "", seed = 0;
  for (let i = 0; i < m; i++) {
    const y = 200 + (i - (m - 1) / 2) * pitch, rx = f > 2 ? 0 : 9;
    for (const o of [-.28, 0, .28]) { const yy = y + pitch / 2 + o * b * k; s += `<path d="M20 ${yy}H${180 + vb * 95}" stroke="#22a9bd" stroke-width="3" stroke-linecap="round" opacity=".75"/>`; }
    s += f < 1 ? `<path d="M210 ${y}q8 -10 26 -9L330 ${y}L236 ${y + 9}q-18 1-26-9Z" fill="#f4572b"/>` : `<rect x="210" y="${y - 9}" width="112" height="18" rx="${rx}" fill="#f4572b"/>`;
  }
  for (let y = 0; y < 400; y += 8) { seed = (seed * 37 + 23) % 101; if (seed < c) s += `<ellipse cx="${192 + seed % 11}" cy="${y + 4}" rx="13" ry="6" fill="#5f7a3e"/>`; }
  s += `<rect x="430" y="0" width="130" height="400" fill="#fff"/><text x="446" y="34">Frequency, Hz</text>`;
  const mx = Math.max(nat, shed, 1), H = 270;
  [["Bar", nat, "#f4572b"], ["Flow", shed, "#22a9bd"]].forEach(([a, x, col], i) => { const h = x / mx * H, X = 452 + i * 50; s += `<rect x="${X}" y="${350 - h}" width="36" height="${h}" fill="${col}"/><text x="${X + 18}" y="${342 - h}" text-anchor="middle">${n(x)}</text><text x="${X + 18}" y="374" text-anchor="middle">${a}</text>`; });
  return { svg: s, out: [["Head loss", n(loss, loss < 10 ? 1 : 0) + " mm"], ["Velocity between bars", n(vb, 2) + " m/s"], ["Bar ÷ flow frequency", n(r, 1)]], ok: r >= 2.5,
    msg: r >= 2.5 ? "Bar frequency is clear of vortex shedding (target 2.5 or more)." : "Resonance risk: bring the bar supports closer or slow the flow." };
});

bench("b-gate", [
  { k: "w", t: "Clear span", min: 3, max: 9, s: .5, v: 7, u: "m", d: 1 },
  { k: "h", t: "Gate height", min: 3, max: 9, s: .5, v: 8, u: "m", d: 1 },
  { k: "H", t: "Head on sill", min: 10, max: 80, s: 1, v: 45, u: "m" },
  { k: "g", t: "Horizontal girders", min: 3, max: 10, s: 1, v: 6, u: "" },
  { k: "n", t: "Wheels, both sides", min: 4, max: 20, s: 2, v: 12, u: "" },
  { k: "W", t: "Gate weight", min: 10, max: 120, s: 5, v: 60, u: "t" },
], ({ w, h, H, g, n: nw, W }) => {
  const top = H - h, F = 9.81 * w * h * (H - h / 2), q = F / g / w, M = q * w * w / 8;   // kN, kN/m, kNm
  const fr = .015 * F, down = W * 9.81 * .87, r = down / fr, sc = 34, x0 = 185 - w * sc / 2, y0 = 200 - h * sc / 2, gw = w * sc, gh = h * sc;
  const d = k => Math.sqrt(top * top + k / g * (H * H - top * top));
  let s = `<rect x="${x0 - 30}" y="0" width="${gw + 60}" height="${y0 + gh}" fill="#22a9bd" opacity=".3"/><rect x="${x0 - 46}" y="0" width="26" height="400" fill="#8fa39d"/><rect x="${x0 + gw + 20}" y="0" width="26" height="400" fill="#8fa39d"/><rect x="${x0 - 46}" y="${y0 + gh}" width="${gw + 92}" height="${400 - y0 - gh}" fill="#8fa39d"/>
  <path d="M${x0 + gw / 2 - 20} ${y0}V0M${x0 + gw / 2 + 20} ${y0}V0" stroke="#102c2f" stroke-width="3"/>`;
  for (let i = 0; i < nw / 2; i++) { const y = y0 + (i + .5) * gh / (nw / 2); for (const x of [x0 - 8, x0 + gw + 8]) s += `<rect x="${x - 9}" y="${y - 9}" width="18" height="18" rx="4" fill="#102c2f"/>`; }
  s += `<rect x="${x0}" y="${y0}" width="${gw}" height="${gh}" fill="#ff8f6d"/><path d="M${x0 + 6} ${y0}v${gh}M${x0 + gw - 6} ${y0}v${gh}" stroke="#c93a12" stroke-width="12"/>`;
  const px = 400, P = z => 15 + 115 * z / H;
  s += `<path d="M${px} ${y0}h${P(top)}L${px + P(H)} ${y0 + gh}H${px}Z" fill="#22a9bd" opacity=".55"/><text x="${px}" y="${Math.max(18, y0 - 10)}">Water pressure</text>`;
  for (let k = 0; k < g; k++) { const a = d(k), b = d(k + 1), c = 2 / 3 * (b ** 3 - a ** 3) / (b * b - a * a), y = y0 + (c - top) * sc; s += `<path d="M${x0} ${y}h${gw}" stroke="#c93a12" stroke-width="8"/><path d="M${px + P(c)} ${y}H${px + 6}m9 -5l-9 5l9 5" stroke="#102c2f" stroke-width="2" fill="none"/>`; }
  s += `<path d="M${x0} ${y0 + gh}h${gw}" stroke="#102c2f" stroke-width="5"/>`;
  return { svg: s, out: [["Water load", n(F / 1000, 1) + " MN"], ["Load per wheel", n(F / nw) + " kN"], ["Girder moment", n(M) + " kNm"]], ok: r >= 1.25,
    msg: r >= 1.25 ? `Closes under its own weight: ${n(r, 1)} times friction (target 1.25 or more).` : `Will not close reliably: ${n(r, 2)} times friction. Add ballast or cut friction.` };
});

bench("b-pipe", [
  { k: "D", t: "Internal diameter", min: 2, max: 8, s: .1, v: 5, u: "m", d: 1 },
  { k: "H", t: "Static head at bottom", min: 50, max: 800, s: 10, v: 490, u: "m" },
  { k: "r", t: "Water hammer rise", min: 0, max: 60, s: 5, v: 30, u: "%" },
  { k: "k", t: "Pressure taken by rock", min: 0, max: 50, s: 5, v: 20, u: "%" },
  { k: "y", t: "Steel yield strength", v: 500, opts: [[250, "250 MPa"], [350, "350 MPa"], [500, "500 MPa"], [690, "690 MPa"]] },
], ({ D, H, r, k, y }) => {
  const hand = Math.ceil((D * 1000 + 500) / 400), p = z => 9.81e-3 * z * (1 + r / 100);
  const T = z => Math.max(hand, Math.ceil(p(z) * (1 - k / 100) * D * 1000 / (2 * .6 * y * .95) + 2)), t = T(H);
  const R = 48 + D * 9, tt = 4 + t * .32, cx = 150, cy = 200;
  let s = `<rect width="300" height="400" fill="#456762"/><circle cx="${cx}" cy="${cy}" r="${R + tt + 20}" fill="#d9ddd6"/><circle cx="${cx}" cy="${cy}" r="${R + tt}" fill="#f4572b"/><circle cx="${cx}" cy="${cy}" r="${R}" fill="#22a9bd"/><g stroke="#fff" stroke-width="3" fill="none">`;
  for (let a = 0; a < 360; a += 45) s += `<path transform="rotate(${a} ${cx} ${cy})" d="M${cx} ${cy - R * .5}V${cy - R + 8}m-6 8l6-8l6 8"/>`;
  s += `</g><text x="16" y="30" style="fill:#fff">Rock, concrete, steel</text><text x="${cx}" y="${cy + 5}" text-anchor="middle" style="fill:#06262a">${n(p(H), 1)} MPa</text><text x="322" y="30">Plate by depth, mm</text>`;
  for (let i = 0; i < 8; i++) { const z = H * (i + 1) / 8, q = T(z), w = 165 * q / Math.max(t, 1), Y = 48 + i * 42; s += `<rect x="322" y="${Y}" width="${w}" height="36" fill="${q > hand ? "#f4572b" : "#f7a58c"}"/><text x="${330 + w}" y="${Y + 24}">${q}</text>`; }
  return { svg: s, out: [["Design pressure", n(p(H), 1) + " MPa"], ["Plate at bottom", t + " mm"], ["Steel at bottom", n(Math.PI * (D + t / 1000) * t * 7.85 / 1000, 1) + " t/m"]], ok: t <= 50,
    msg: t > 50 ? "Over 50 mm: welding and heat treatment get difficult. Try a stronger steel." : t === hand ? "Handling stiffness governs, not pressure." : "Pressure governs, and the plate stays at a practical welding thickness." };
});
}
