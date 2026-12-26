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


// AI connection-diagram generator. SVG elements and labels are created safely with DOM APIs.
const generatorForm = $("generate-form");
if (generatorForm) {
  let lastDiagram = null;
  const svgNS = "http://www.w3.org/2000/svg";
  function svgEl(tag, attrs = {}, text) {
    const node = document.createElementNS(svgNS, tag);
    for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, String(value));
    if (text !== undefined) node.textContent = text;
    return node;
  }
  function drawDiagram(data) {
    const svg = $("circuit-svg");
    svg.replaceChildren();
    const nodes = data.nodes;
    const cols = 3, cardW = 190, cardH = 76, gapX = 48, gapY = 72, pad = 28;
    const positions = new Map();
    nodes.forEach((node, index) => {
      const col = index % cols, row = Math.floor(index / cols);
      positions.set(node.id, { x: pad + col * (cardW + gapX), y: pad + row * (cardH + gapY) });
    });
    const rows = Math.ceil(nodes.length / cols);
    const width = pad * 2 + cols * cardW + (cols - 1) * gapX;
    const height = pad * 2 + rows * cardH + Math.max(0, rows - 1) * gapY;
    svg.setAttribute("viewBox", `0 0 ${width} ${height}`);
    svg.setAttribute("width", width);
    svg.setAttribute("height", height);

    (Array.isArray(data.connections) ? data.connections : []).forEach((edge, index) => {
      const a = positions.get(edge.from), b = positions.get(edge.to);
      if (!a || !b) return;
      const x1 = a.x + cardW / 2, y1 = a.y + cardH / 2;
      const x2 = b.x + cardW / 2, y2 = b.y + cardH / 2;
      const midX = (x1 + x2) / 2;
      svg.append(svgEl("path", { d: `M ${x1} ${y1} L ${midX} ${y1} L ${midX} ${y2} L ${x2} ${y2}`, class: "wire" }));
      if (edge.label) {
        const label = svgEl("text", { x: midX + 5, y: (y1 + y2) / 2 - 5, class: "wire-label" }, edge.label);
        svg.append(label);
      }
    });
    nodes.forEach((node) => {
      const pos = positions.get(node.id);
      const group = svgEl("g");
      group.append(svgEl("rect", { x: pos.x, y: pos.y, width: cardW, height: cardH, rx: 9, class: "node-box" }));
      group.append(svgEl("text", { x: pos.x + 12, y: pos.y + 25, class: "node-title" }, node.label || node.id));
      group.append(svgEl("text", { x: pos.x + 12, y: pos.y + 47, class: "node-kind" }, `${node.kind || "component"} · ${node.id}`));
      if (node.note) group.append(svgEl("title", {}, node.note));
      svg.append(group);
    });
  }
  function renderDetails(data) {
    const root = $("generated-details");
    root.replaceChildren();
    const componentList = el("ul");
    data.nodes.forEach((n) => componentList.append(el("li", `${n.label || n.id}: ${n.note || n.kind || "component"}`)));
    root.append(componentList);
    const connectionList = el("ol");
    (data.connections || []).forEach((c) => {
      const from = data.nodes.find((n) => n.id === c.from)?.label || c.from;
      const to = data.nodes.find((n) => n.id === c.to)?.label || c.to;
      connectionList.append(el("li", `${from} → ${to}${c.label ? ` (${c.label})` : ""}`));
    });
    root.append(el("h4", "Connections"), connectionList);
    $("generated-warnings").replaceChildren(...(data.warnings || []).map((w) => el("p", `⚠ ${w}`)));
  }
  generatorForm.onsubmit = async (event) => {
    event.preventDefault();
    const description = $("circuit-description").value.trim();
    $("generator-status").textContent = "Generating your connection diagram…";
    $("generate-button").disabled = true;
    $("generated-result").hidden = true;
    try {
      const data = await post("/api/generate-circuit", { description });
      lastDiagram = data;
      $("generated-title").textContent = data.title || "Generated circuit";
      $("generated-description").textContent = data.description || "Conceptual connection map.";
      drawDiagram(data);
      renderDetails(data);
      $("generated-result").hidden = false;
      $("generator-status").textContent = "Diagram generated. Review every connection and component value before building.";
    } catch (error) {
      $("generator-status").textContent = error.message;
    } finally {
      $("generate-button").disabled = false;
    }
  };
  $("download-svg").onclick = () => {
    if (!lastDiagram) return;
    const svg = $("circuit-svg").cloneNode(true);
    svg.setAttribute("xmlns", svgNS);
    const blob = new Blob([new XMLSerializer().serializeToString(svg)], { type: "image/svg+xml" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "circuitsage-connection-diagram.svg";
    link.click();
    URL.revokeObjectURL(url);
  };
}
