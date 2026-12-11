import { Buffer } from "buffer";
import { Address } from "@stellar/stellar-sdk";
import {
  AssembledTransaction,
  Client as ContractClient,
  ClientOptions as ContractClientOptions,
  MethodOptions,
  Result,
  Spec as ContractSpec,
} from "@stellar/stellar-sdk/contract";
import type {
  u32,
  i32,
  u64,
  i64,
  u128,
  i128,
  u256,
  i256,
  Option,
  Timepoint,
  Duration,
} from "@stellar/stellar-sdk/contract";
export * from "@stellar/stellar-sdk";
export * as contract from "@stellar/stellar-sdk/contract";
export * as rpc from "@stellar/stellar-sdk/rpc";

if (typeof window !== "undefined") {
  //@ts-ignore Buffer exists
  window.Buffer = window.Buffer || Buffer;
}





export interface Proof {
  a: Buffer;
  b: Buffer;
  c: Buffer;
}


export interface State {
  amounts: Array<i128>;
  asset: string;
  commitments: Array<Buffer>;
  domain: Buffer;
  leaves: Array<Buffer>;
  roots: Array<Buffer>;
  spent: Array<Buffer>;
  verifier: string;
}

export interface Client {
  /**
   * Construct and simulate a claim transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   */
  claim: ({root, nullifier, destination, tag, amount, proof}: {root: Buffer, nullifier: Buffer, destination: string, tag: Buffer, amount: i128, proof: Proof}, options?: MethodOptions) => Promise<AssembledTransaction<null>>

  /**
   * Construct and simulate a state transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   */
  state: (options?: MethodOptions) => Promise<AssembledTransaction<State>>

  /**
   * Construct and simulate a deposit transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   */
  deposit: ({payer, commitment, amount}: {payer: string, commitment: Buffer, amount: i128}, options?: MethodOptions) => Promise<AssembledTransaction<null>>

  /**
   * Construct and simulate a destination_digest transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   */
  destination_digest: ({destination}: {destination: string}, options?: MethodOptions) => Promise<AssembledTransaction<Buffer>>

}
export class Client extends ContractClient {
  static async deploy<T = Client>(
        /** Constructor/Initialization Args for the contract's `__constructor` method */
        {asset, verifier}: {asset: string, verifier: string},
    /** Options for initializing a Client as well as for calling a method, with extras specific to deploying. */
    options: MethodOptions &
      Omit<ContractClientOptions, "contractId"> & {
        /** The hash of the Wasm blob, which must already be installed on-chain. */
        wasmHash: Buffer | string;
        /** Salt used to generate the contract's ID. Passed through to {@link Operation.createCustomContract}. Default: random. */
        salt?: Buffer | Uint8Array;
        /** The format used to decode `wasmHash`, if it's provided as a string. */
        format?: "hex" | "base64";
      }
  ): Promise<AssembledTransaction<T>> {
    return ContractClient.deploy({asset, verifier}, options)
  }
  constructor(public readonly options: ContractClientOptions) {
    super(
      new ContractSpec([ "AAAAAQAAAAAAAAAAAAAABVByb29mAAAAAAAAAwAAAAAAAAABYQAAAAAAA+4AAABgAAAAAAAAAAFiAAAAAAAD7gAAAMAAAAAAAAAAAWMAAAAAAAPuAAAAYA==",
        "AAAAAQAAAAAAAAAAAAAABVN0YXRlAAAAAAAACAAAAAAAAAAHYW1vdW50cwAAAAPqAAAACwAAAAAAAAAFYXNzZXQAAAAAAAATAAAAAAAAAAtjb21taXRtZW50cwAAAAPqAAAD7gAAACAAAAAAAAAABmRvbWFpbgAAAAAD7gAAACAAAAAAAAAABmxlYXZlcwAAAAAD6gAAA+4AAAAgAAAAAAAAAAVyb290cwAAAAAAA+oAAAPuAAAAIAAAAAAAAAAFc3BlbnQAAAAAAAPqAAAD7gAAACAAAAAAAAAACHZlcmlmaWVyAAAAEw==",
        "AAAAAAAAAAAAAAAFY2xhaW0AAAAAAAAGAAAAAAAAAARyb290AAAD7gAAACAAAAAAAAAACW51bGxpZmllcgAAAAAAA+4AAAAgAAAAAAAAAAtkZXN0aW5hdGlvbgAAAAATAAAAAAAAAAN0YWcAAAAD7gAAACAAAAAAAAAABmFtb3VudAAAAAAACwAAAAAAAAAFcHJvb2YAAAAAAAfQAAAABVByb29mAAAAAAAAAA==",
        "AAAAAAAAAAAAAAAFc3RhdGUAAAAAAAAAAAAAAQAAB9AAAAAFU3RhdGUAAAA=",
        "AAAAAAAAAAAAAAAHZGVwb3NpdAAAAAADAAAAAAAAAAVwYXllcgAAAAAAABMAAAAAAAAACmNvbW1pdG1lbnQAAAAAA+4AAAAgAAAAAAAAAAZhbW91bnQAAAAAAAsAAAAA",
        "AAAAAAAAAAAAAAANX19jb25zdHJ1Y3RvcgAAAAAAAAIAAAAAAAAABWFzc2V0AAAAAAAAEwAAAAAAAAAIdmVyaWZpZXIAAAATAAAAAA==",
        "AAAAAAAAAAAAAAASZGVzdGluYXRpb25fZGlnZXN0AAAAAAABAAAAAAAAAAtkZXN0aW5hdGlvbgAAAAATAAAAAQAAA+4AAAAg" ]),
      options
    )
  }
  public readonly fromJSON = {
    claim: this.txFromJSON<null>,
        state: this.txFromJSON<State>,
        deposit: this.txFromJSON<null>,
        destination_digest: this.txFromJSON<Buffer>
  }
}