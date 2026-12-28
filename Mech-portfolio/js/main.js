// Fills the personal sections from content.js.
{
const $ = id => document.getElementById(id);
const add = (tag, text, to) => { const e = document.createElement(tag); e.textContent = text; to.append(e); return e; };
if (PROFILE.name) { $("brand").textContent = PROFILE.name; document.title = `${PROFILE.name}, hydro-mechanical engineer`; }
$("role").textContent = `${PROFILE.role}, ${PROFILE.company}` + (PROFILE.period ? ` (${PROFILE.period})` : "");
$("roleText").textContent = PROFILE.summary;
for (const [a, b] of STEPS) { const li = add("li", "", $("steps")); add("h3", a, li); add("p", b, li); }
$("projects").hidden = !PROJECTS.length;
for (const p of PROJECTS) { const a = add("article", "", $("proj")); add("h3", p.name, a); add("p", [p.type, p.place].filter(Boolean).join(", "), a); for (const x of [p.work, p.result]) if (x) add("p", x, a); }
const link = (t, h) => { if (h) { const a = add("a", t, $("links")); a.href = h; a.className = "btn"; } };
link(PROFILE.email, PROFILE.email && "mailto:" + PROFILE.email); link("LinkedIn", PROFILE.linkedin); link("Résumé", PROFILE.resume); link("GitHub", PROFILE.github);
}
