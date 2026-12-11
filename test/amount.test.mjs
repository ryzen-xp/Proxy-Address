import test from "node:test";
import assert from "node:assert/strict";
import { xlmToStroops, formatXlm } from "../src/lib/amount.ts";

test("XLM amounts retain exact stroop precision", () => {
  assert.equal(xlmToStroops("0.0000001"), 1n);
  assert.equal(xlmToStroops("2.5"), 25_000_000n);
  assert.equal(formatXlm(25_000_000n), "2.5");
  for (const value of ["0", "0.0000000", "1.00000001", "-1", "1e2", "01", "1,2", ""]) {
    assert.throws(() => xlmToStroops(value));
  }
});
