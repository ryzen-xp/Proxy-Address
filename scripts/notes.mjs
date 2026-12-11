import { randomBytes, createHash } from "node:crypto";

export const FIELD = 1n << 248n;
export const DEPTH = 8;

export function field(value) {
  if (typeof value !== "bigint" && (typeof value !== "string" || !/^(0|[1-9][0-9]*)$/.test(value))) {
    throw new Error("Expected a canonical decimal field element");
  }
  const result = BigInt(value);
  if (result < 0n || result >= FIELD) throw new Error("Field element out of range");
  return result;
}

export function newSecret() {
  // Rejection sampling avoids bias from reducing a random integer modulo the field.
  for (;;) {
    const value = BigInt("0x" + randomBytes(31).toString("hex"));
    if (value > 0n && value < FIELD) return value;
  }
}

export async function noteTools() {
  const hash = (...values) => {
    const bytes = Buffer.concat(values.map(value => Buffer.from(field(value).toString(16).padStart(62, "0"), "hex")));
    return BigInt("0x" + createHash("sha256").update(bytes).digest().subarray(0, 31).toString("hex"));
  };
  const commitment = (domain, secret) => hash(1n, domain, secret);
  const nullifier = (domain, secret) => hash(2n, domain, secret);
  const tag = (domain, secret, destination) => hash(3n, domain, secret, destination);
  const leaf = (commitment, amount) => {
    if (field(amount) === 0n) throw new Error("Amount must be positive");
    return hash(5n, commitment, amount);
  };

  function tree(commitments) {
    if (commitments.length > 2 ** DEPTH) throw new Error("Pool is full");
    const leaves = commitments.map(field);
    if (leaves.some(value => value === 0n)) throw new Error("Zero commitment is reserved");
    if (new Set(leaves.map(String)).size !== leaves.length) throw new Error("Duplicate commitment");
    const levels = [leaves.concat(Array(2 ** DEPTH - leaves.length).fill(0n))];
    for (let level = 0; level < DEPTH; level++) {
      const next = [];
      for (let index = 0; index < levels[level].length; index += 2) {
        next.push(hash(4n, levels[level][index], levels[level][index + 1]));
      }
      levels.push(next);
    }
    return {
      root: levels[DEPTH][0],
      path(index) {
        if (!Number.isInteger(index) || index < 0 || index >= leaves.length) throw new Error("Unknown deposit");
        const siblings = [];
        const directions = [];
        for (let level = 0; level < DEPTH; level++) {
          siblings.push(levels[level][index ^ 1]);
          directions.push(BigInt(index & 1));
          index = Math.floor(index / 2);
        }
        return { siblings, directions };
      },
    };
  }
  return { hash, commitment, nullifier, tag, leaf, tree };
}

export function json(value) {
  return JSON.stringify(value, (_, item) => typeof item === "bigint" ? item.toString() : item, 2) + "\n";
}
