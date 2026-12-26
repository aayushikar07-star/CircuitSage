// Deterministic analysis of an NPN voltage-divider-bias common-emitter stage.
// No AI here: the same inputs always give the same numbers.
(function (root) {
  const VBE = 0.7, VCE_SAT = 0.2;
  const par = (a, b) => (a * b) / (a + b);

  // DC solution from the Thevenin equivalent of the base divider.
  function solve(vcc, vth, rth, rc, re, beta) {
    if (vth <= VBE) return { vb: vth, ve: 0, vc: vcc, ic: 0, ie: 0, region: "cut-off" };
    const ib = (vth - VBE) / (rth + (beta + 1) * re);
    let ic = beta * ib, ie = (beta + 1) * ib;
    let ve = ie * re, vc = vcc - ic * rc, region = "active";
    if (vc - ve < VCE_SAT) {
      region = "saturation";
      ve = ((vth - VBE) / rth + (vcc - VCE_SAT) / rc) / (1 / re + 1 / rth + 1 / rc);
      vc = ve + VCE_SAT;
      ie = ve / re;
      ic = (vcc - vc) / rc;
    }
    return { vb: ve + VBE, ve, vc, ic, ie, region };
  }

  function analyze({ vcc, r1, r2, rc, re, rl = Infinity, beta = 200 }) {
    for (const [k, v] of Object.entries({ vcc, r1, r2, rc, re, beta }))
      if (!(Number.isFinite(v) && v > 0)) throw new Error(k + " must be a positive number");
    const op = solve(vcc, (vcc * r2) / (r1 + r2), par(r1, r2), rc, re, beta);
    const out = { ...op, vce: op.vc - op.ve };
    if (op.region === "active") {
      const rac = rl === Infinity ? rc : par(rc, rl);
      const small = 0.026 / op.ie;
      out.smallRe = small;
      out.gainBypassed = -rac / small;
      out.gainUnbypassed = -rac / (small + re);
      out.zin = par(par(r1, r2), beta * small);
    }
    return out;
  }

  // What a multimeter (to ground) should roughly read under each single fault.
  function faultTable({ vcc, r1, r2, rc, re, beta = 200 }) {
    const vth = (vcc * r2) / (r1 + r2), rth = par(r1, r2);
    const pick = ({ vb, ve, vc }) => ({ vb, ve, vc });
    const diodeOnly = vth > VBE ? ((vth - VBE) / (rth + re)) * re : 0;
    const baseDiode = { vb: vth > VBE ? diodeOnly + VBE : vth, ve: diodeOnly };
    return [
      { id: "ok", name: "DC bias is correct", v: pick(solve(vcc, vth, rth, rc, re, beta)),
        fix: "If there is still no proper output, the fault is on the AC side. Check the input capacitor, output capacitor, signal generator and ground clip. Gain of only a few times suggests an open emitter bypass capacitor. A clipped output suggests too large an input signal." },
      { id: "r1open", name: "R1 open or not connected", v: { vb: 0, ve: 0, vc: vcc },
        fix: "Check that R1 runs from VCC to the base. A short across R2 gives the same readings." },
      { id: "r2open", name: "R2 open or not connected", v: pick(solve(vcc, vcc, r1, rc, re, beta)),
        fix: "Check that R2 runs from the base to ground." },
      { id: "rcopen", name: "RC open or collector not powered", v: { ...baseDiode, vc: diodeOnly },
        fix: "Check both ends of RC and its breadboard row." },
      { id: "reopen", name: "RE open (emitter not grounded)", v: { vb: vth, ve: Math.max(vth - 0.6, 0), vc: vcc },
        fix: "Check that RE reaches ground. A floating emitter reading depends on your meter." },
      { id: "reshort", name: "RE or emitter capacitor shorted", v: pick(solve(vcc, vth, rth, rc, 0.001, beta)),
        fix: "Look for a jumper across RE, or remove the capacitor and test it." },
      { id: "ceshort", name: "Transistor shorted collector to emitter", v: { vb: vth, ve: (vcc * re) / (rc + re), vc: (vcc * re) / (rc + re) },
        fix: "Power off, test the transistor in diode mode and replace it if it is shorted." },
      { id: "beopen", name: "Base not connected to transistor, or base-emitter junction open", v: { vb: vth, ve: 0, vc: vcc },
        fix: "Confirm the pinout for your exact part number, then check the base row." },
      { id: "copen", name: "Collector lead open", v: { ...baseDiode, vc: vcc },
        fix: "Check the collector leg is in the same breadboard row as RC." },
    ];
  }

  function diagnose(values, measured) {
    const { vcc } = values, { vb, ve, vc } = measured;
    if (![vb, ve, vc].every(Number.isFinite)) throw new Error("Enter all three voltages");
    if ([vb, ve, vc].every((x) => Math.abs(x) < 0.05))
      return { matches: [{ id: "nopower", name: "No power reaching the circuit",
        fix: "Measure VCC at the breadboard rail. Check the supply output, ground lead and split power rails. An open R1 together with an open RC also reads like this." }], confident: true };
    const tol = (x) => Math.max(0.25, 0.12 * Math.abs(x), 0.01 * vcc);
    const scored = faultTable(values).map((f) => ({ ...f,
      score: Math.max(...["vb", "ve", "vc"].map((k) => Math.abs(measured[k] - f.v[k]) / tol(f.v[k]))) }))
      .sort((a, b) => a.score - b.score);
    const close = scored.filter((f) => f.score <= 1.5);
    return { matches: close.length ? close.slice(0, 3) : scored.slice(0, 2), confident: close.length > 0 };
  }

  const api = { analyze, diagnose, faultTable };
  if (typeof module !== "undefined") module.exports = api;
  else root.CE = api;
})(this);
