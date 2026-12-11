"use client";
import { Networks } from "@stellar/stellar-sdk";

let initialized = false;
export async function walletKit() {
  const [{ StellarWalletsKit }, { defaultModules }, { SwkAppDarkTheme }] = await Promise.all([
    import("@creit.tech/stellar-wallets-kit/sdk"),
    import("@creit.tech/stellar-wallets-kit/modules/utils"),
    import("@creit.tech/stellar-wallets-kit/types"),
  ]);
  if (!initialized) {
    StellarWalletsKit.init({ modules: defaultModules(), network: Networks.TESTNET, theme: SwkAppDarkTheme });
    initialized = true;
  }
  return StellarWalletsKit;
}

export async function signWithWallet(xdr: string, address: string) {
  const kit = await walletKit();
  const network = await kit.getNetwork();
  if (network.networkPassphrase !== Networks.TESTNET) throw new Error("Switch your wallet to Stellar testnet.");
  const { signedTxXdr } = await kit.signTransaction(xdr, { address, networkPassphrase: Networks.TESTNET });
  return { signedTxXdr };
}
