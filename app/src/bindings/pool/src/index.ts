import "./caatinga-polyfills.js";
export { Client } from "./client.js";
export * from "./types.js";

export const networks = {
  testnet: {
    networkPassphrase: "Test SDF Network ; September 2015",
    contractId: "CDW4AL6LANUTDRV2DDAFAG2K63B73Q54JMLGLSUKMTBAS5EMHTMR4Q4U",
  },
} as const;