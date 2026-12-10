import "./caatinga-polyfills.js";
export { Client } from "./client.js";
export * from "./types.js";

export const networks = {
  testnet: {
    networkPassphrase: "Test SDF Network ; September 2015",
    contractId: "CDBYGW5I4RH5KB37BBQRVSLBUJCMFLD3BBXWM24LZG2TAGGHSH74PB6G",
  },
} as const;