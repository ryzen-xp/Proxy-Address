pragma circom 2.1.6;
include "../node_modules/circomlib/circuits/sha256/sha256.circom";
include "../node_modules/circomlib/circuits/bitify.circom";

// SHA-256 of n canonical 31-byte big-endian values, truncated to its first
// 31 bytes. This encoding works in the BLS12-381 scalar field.
template Hash(n) {
    signal input inputs[n];
    signal output out;
    component bits[n];
    component digest = Sha256(n * 248);
    for (var i = 0; i < n; i++) {
        bits[i] = Num2Bits(248);
        bits[i].in <== inputs[i];
        for (var j = 0; j < 248; j++) {
            digest.in[i * 248 + j] <== bits[i].out[247 - j];
        }
    }
    var value = 0;
    for (var i = 0; i < 248; i++) {
        value = value * 2 + digest.out[i];
    }
    out <== value;
}

// Depth 2 supports four deposits in the small testnet pool.
template Claim(depth) {
    signal input domain;
    signal input root;
    signal input nullifier;
    signal input destinationDigest;
    signal input tag;
    signal input amount;
    signal input secret;
    signal input siblings[depth];
    signal input directions[depth];

    component commitment = Hash(3);
    commitment.inputs[0] <== 1;
    commitment.inputs[1] <== domain;
    commitment.inputs[2] <== secret;

    component leaf = Hash(3);
    leaf.inputs[0] <== 5;
    leaf.inputs[1] <== commitment.out;
    leaf.inputs[2] <== amount;

    component spend = Hash(3);
    spend.inputs[0] <== 2;
    spend.inputs[1] <== domain;
    spend.inputs[2] <== secret;
    nullifier === spend.out;

    component authorization = Hash(4);
    authorization.inputs[0] <== 3;
    authorization.inputs[1] <== domain;
    authorization.inputs[2] <== secret;
    authorization.inputs[3] <== destinationDigest;
    tag === authorization.out;

    signal nodes[depth + 1];
    signal left[depth];
    signal right[depth];
    component branches[depth];
    nodes[0] <== leaf.out;
    for (var level = 0; level < depth; level++) {
        directions[level] * (directions[level] - 1) === 0;
        left[level] <== nodes[level] + directions[level] * (siblings[level] - nodes[level]);
        right[level] <== siblings[level] + directions[level] * (nodes[level] - siblings[level]);
        branches[level] = Hash(3);
        branches[level].inputs[0] <== 4;
        branches[level].inputs[1] <== left[level];
        branches[level].inputs[2] <== right[level];
        nodes[level + 1] <== branches[level].out;
    }
    root === nodes[depth];
}

component main {public [domain, root, nullifier, destinationDigest, tag, amount]} = Claim(2);
