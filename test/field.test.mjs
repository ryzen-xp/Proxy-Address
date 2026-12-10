import test from "node:test";
import assert from "node:assert/strict";
import { FIELD, field, newSecret } from "../scripts/notes.mjs";

test("field encoding rejects aliases and out-of-range values", () => {
  assert.equal(field("123"), 123n);
  for (const value of ["01", "-1", "1e2", "0x10", "", FIELD.toString(), 12, -1n]) {
    assert.throws(() => field(value));
  }
});

test("note secrets are nonzero canonical field elements", () => {
  const secrets = Array.from({ length: 32 }, newSecret);
  assert.equal(new Set(secrets).size, secrets.length);
  for (const secret of secrets) assert.ok(secret > 0n && secret < FIELD);
});
