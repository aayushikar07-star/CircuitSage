const test = require("node:test");
const assert = require("node:assert");
const CE = require("../static/ce-math.js");
const V = { vcc: 12, r1: 47000, r2: 10000, rc: 4700, re: 1000, rl: 47000, beta: 200 };
const near = (a, b, tol) => assert.ok(Math.abs(a - b) <= tol, `${a} not near ${b}`);

test("operating point of the demo circuit", () => {
  const r = CE.analyze(V);
  near(r.vb, 2.05, 0.02); near(r.ve, 1.35, 0.02); near(r.vc, 5.69, 0.03);
  near(r.ic * 1000, 1.343, 0.01); assert.equal(r.region, "active");
  near(r.gainBypassed, -222, 3); near(r.gainUnbypassed, -4.2, 0.1);
});
test("every simulated fault is found from its own readings", () => {
  for (const f of CE.faultTable(V)) {
    const d = CE.diagnose(V, f.v);
    assert.ok(d.confident);
    assert.ok(d.matches.some((m) => m.id === f.id), f.id);
  }
});
test("no power", () => assert.equal(CE.diagnose(V, { vb: 0, ve: 0, vc: 0 }).matches[0].id, "nopower"));
test("nonsense readings are not reported as confident", () =>
  assert.equal(CE.diagnose(V, { vb: 9, ve: 1, vc: 3 }).confident, false));
test("bad input is rejected", () => assert.throws(() => CE.analyze({ ...V, r1: 0 })));
