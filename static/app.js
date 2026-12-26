const $ = (id) => document.getElementById(id);
// All AI text goes through textContent, never innerHTML.
function el(tag, text, attrs = {}) {
  const n = document.createElement(tag);
  if (text !== undefined && text !== null) n.textContent = text;
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
  return n;
}
let image = null, analysis = null, run = 0;
const list = (v) => (Array.isArray(v) ? v : []);
const status = (t) => ($("status").textContent = t);

async function post(url, body) {
  const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const data = await res.json().catch(() => ({ error: "Server error." }));
  if (!res.ok) throw new Error(data.error || "Request failed.");
  return data;
}

function loadFile(file) {
  if (!file) return;
  if (!/^image\/(png|jpeg|webp)$/.test(file.type)) return status("Upload a PNG, JPG or WEBP image.");
  if (file.size > 5e6) return status("Image is over 5 MB. Resize it and retry.");
  const reader = new FileReader();
  reader.onload = () => {
    run++; analysis = null; $("results").hidden = true;
    image = reader.result.split(",")[1];
    $("preview").src = reader.result; $("preview").hidden = false;
    $("analyze").disabled = false; status("");
  };
  reader.readAsDataURL(file);
}
$("file").onchange = (e) => loadFile(e.target.files[0]);
$("drop").ondragover = (e) => { e.preventDefault(); $("drop").classList.add("over"); };
$("drop").ondragleave = () => $("drop").classList.remove("over");
$("drop").ondrop = (e) => { e.preventDefault(); $("drop").classList.remove("over"); loadFile(e.dataTransfer.files[0]); };

$("analyze").onclick = async () => {
  const mine = ++run;
  $("analyze").disabled = true; status("Reading your circuit…");
  try {
    const data = await post("/api/analyze", { image });
    if (mine !== run) return;
    if (!data.is_circuit) throw new Error("That does not look like a circuit. Try a clearer diagram.");
    show(data, `AI analysis of your image. Confidence: ${data.confidence || "not given"}.` +
      (list(data.unreadable).length ? " Could not read: " + data.unreadable.join(", ") : ""));
    status("");
  } catch (e) { if (mine === run) status(e.message); }
  $("analyze").disabled = false;
};

$("demo").onclick = async () => {
  run++;
  const data = await (await fetch("sample.json")).json();
  $("preview").src = "sample-ce.png"; $("preview").hidden = false;
  image = null; $("analyze").disabled = true;
  show(data, "Saved demo: a prepared answer for this sample circuit, not a live AI reply.");
  status("");
};

const tabs = {
  "How it works": (p) => list(analysis.working).forEach((t) => p.append(el("p", t))),
  Components: (p) => {
    const t = el("table"), head = el("tr");
    ["Ref", "Type", "Value", "Specifications", "Purpose"].forEach((h) => head.append(el("th", h)));
    t.append(head);
    list(analysis.components).forEach((c) => {
      const r = el("tr");
      [c.ref, c.type, c.value, c.specs, c.purpose].forEach((v) => r.append(el("td", v)));
      t.append(r);
    });
    p.append(t);
  },
  "Build steps": (p) => {
    const ol = el("ol");
    list(analysis.steps).forEach((s) => ol.append(el("li", s)));
    p.append(ol, ...list(analysis.safety).map((s) => el("p", "⚠ " + s)));
  },
  Viva: (p) => list(analysis.viva).forEach((v) => {
    const d = el("details");
    d.append(el("summary", `[${v.level}] ${v.q}`), el("p", v.a));
    p.append(d);
  }),
  Troubleshooting: (p) => list(analysis.troubleshooting).forEach((x) => {
    const d = el("details");
    d.append(el("summary", x.symptom), el("p", "Likely cause: " + x.cause), el("p", "Check: " + x.check), el("p", "Fix: " + x.fix));
    p.append(d);
  }),
};

function openTab(name) {
  [...$("tabs").children].forEach((b) => b.setAttribute("aria-selected", b.textContent === name));
  $("panel").replaceChildren();
  tabs[name]($("panel"));
}
Object.keys(tabs).forEach((name) => {
  const b = el("button", name);
  b.onclick = () => openTab(name);
  $("tabs").append(b);
});

const FIELDS = { vcc: "VCC (V)", r1: "R1 (Ω)", r2: "R2 (Ω)", rc: "RC (Ω)", re: "RE (Ω)", rl: "RL (Ω, optional)", beta: "Beta (assumed)" };
function values() {
  const v = {};
  for (const k in FIELDS) v[k] = $("v-" + k).value === "" ? NaN : Number($("v-" + k).value);
  if (!(v.rl > 0)) v.rl = Infinity;
  return v;
}
function updateOp() {
  $("diagnosis").replaceChildren();
  try {
    const r = CE.analyze(values());
    $("op").textContent = `Expected: VB ${r.vb.toFixed(2)} V   VE ${r.ve.toFixed(2)} V   VC ${r.vc.toFixed(2)} V   IC ${(r.ic * 1000).toFixed(2)} mA   (${r.region})` +
      (r.gainBypassed ? `\nIdeal mid-band gain: ${r.gainBypassed.toFixed(0)} with CE, ${r.gainUnbypassed.toFixed(1)} without` : "");
  } catch { $("op").textContent = "Enter VCC, R1, R2, RC, RE and beta to see expected voltages."; }
}
function show(data, source) {
  analysis = data;
  $("results").hidden = false;
  $("title").textContent = data.title || "Your circuit";
  $("source").textContent = source;
  $("answer").textContent = "";
  $("values").replaceChildren(...Object.entries(FIELDS).map(([k, label]) => {
    const l = el("label", label), i = el("input", null, { type: "number", step: "any", id: "v-" + k });
    i.value = k === "beta" ? 200 : data.ce_values?.[k] ?? "";
    i.oninput = updateOp;
    l.append(i);
    return l;
  }));
  ["m-vb", "m-ve", "m-vc"].forEach((id) => ($(id).value = ""));
  updateOp();
  openTab("How it works");
}

$("diagnose").onclick = () => {
  const out = $("diagnosis");
  out.replaceChildren();
  const read = (id) => ($(id).value === "" ? NaN : Number($(id).value));
  try {
    const v = values();
    CE.analyze(v);
    const d = CE.diagnose(v, { vb: read("m-vb"), ve: read("m-ve"), vc: read("m-vc") });
    if (!d.confident) out.append(el("p", "No single fault matches well. Recheck the values and readings. Closest guesses:"));
    d.matches.forEach((m, i) => {
      const box = el("div", null, { class: "match" });
      box.append(el("strong", (i ? "Also possible: " : "Most likely: ") + m.name), el("p", m.fix));
      out.append(box);
    });
  } catch (e) { out.append(el("p", e.message)); }
};

$("askform").onsubmit = async (e) => {
  e.preventDefault();
  const mine = run;
  $("answer").textContent = "Thinking…";
  try {
    const data = await post("/api/ask", { question: $("q").value, analysis });
    if (mine === run) $("answer").textContent = data.answer;
  } catch (err) { if (mine === run) $("answer").textContent = err.message; }
};
