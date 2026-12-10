import { defineConfig } from "@caatinga/core";

export default defineConfig({
  project: "proxy-address",
  defaultNetwork: "testnet",
  contracts: {
    pool: {
      path: "./contracts/pool",
      wasm: "./contracts/pool/target/wasm32v1-none/release/pool.wasm",
      dependsOn: ["verifier"],
      deployArgs: {
        asset: "CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC",
        verifier: "${contracts.verifier.contractId}"
      }
    },
    verifier: {
      path: "./contracts/verifier",
      wasm: "./contracts/verifier/target/wasm32v1-none/release/verifier.wasm",
      // The verifier's constructor stores the account allowed to call upgrade();
      // `ctg deploy --source <identity>` fills in that identity's address.
      deployArgs: { admin: "${source.address}" }
    }
  },
  networks: {
    testnet: {
      rpcUrl: "https://soroban-testnet.stellar.org",
      networkPassphrase: "Test SDF Network ; September 2015"
    },

  },
  frontend: {
    bindingsOutput: "./frontend/src/bindings"
  },
  zk: {
    circuits: {
      main: {
        path: "./circuits",
        protocol: "groth16",
        curve: "bls12381",
        verifierContract: "verifier"
      }
    }
  }
});
