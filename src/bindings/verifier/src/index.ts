import "./caatinga-polyfills";
export { Client } from "./client";
export * from "./types";

export const networks = {
  testnet: {
    networkPassphrase: "Test SDF Network ; September 2015",
    contractId: "CDBYGW5I4RH5KB37BBQRVSLBUJCMFLD3BBXWM24LZG2TAGGHSH74PB6G",
  },
} as const;