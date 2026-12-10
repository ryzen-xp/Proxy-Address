import {Proof, State} from './types.js';
import {Spec, AssembledTransaction, Client as ContractClient, ClientOptions as ContractClientOptions, MethodOptions, ExternalExecutableRef} from '@stellar/stellar-sdk/contract';
import {Address} from '@stellar/stellar-sdk';

// eslint-disable-next-line @typescript-eslint/no-unsafe-declaration-merging -- intentional: Client is both the typed interface and the ContractClient subclass that dispatches its methods via Proxy.
export interface Client {
  claim(args: { root: Uint8Array; nullifier: Uint8Array; destination: string | Address; tag: Uint8Array; proof: Proof }, options?: MethodOptions): Promise<AssembledTransaction<void>>;
  state(options?: MethodOptions): Promise<AssembledTransaction<State>>;
  deposit(args: { payer: string | Address; commitment: Uint8Array }, options?: MethodOptions): Promise<AssembledTransaction<void>>;
  destination_digest(args: { destination: string | Address }, options?: MethodOptions): Promise<AssembledTransaction<Uint8Array>>;
}

// eslint-disable-next-line @typescript-eslint/no-unsafe-declaration-merging -- intentional: Client is both the typed interface and the ContractClient subclass that dispatches its methods via Proxy.
export class Client extends ContractClient {
  constructor(public readonly options: ContractClientOptions) {
    super(
      new Spec(["AAAAAQAAAAAAAAAAAAAABVByb29mAAAAAAAAAwAAAAAAAAABYQAAAAAAA+4AAABgAAAAAAAAAAFiAAAAAAAD7gAAAMAAAAAAAAAAAWMAAAAAAAPuAAAAYA==", "AAAAAQAAAAAAAAAAAAAABVN0YXRlAAAAAAAABgAAAAAAAAAFYXNzZXQAAAAAAAATAAAAAAAAAAZkb21haW4AAAAAA+4AAAAgAAAAAAAAAAZsZWF2ZXMAAAAAA+oAAAPuAAAAIAAAAAAAAAAFcm9vdHMAAAAAAAPqAAAD7gAAACAAAAAAAAAABXNwZW50AAAAAAAD6gAAA+4AAAAgAAAAAAAAAAh2ZXJpZmllcgAAABM=", "AAAAAAAAAAAAAAAFY2xhaW0AAAAAAAAFAAAAAAAAAARyb290AAAD7gAAACAAAAAAAAAACW51bGxpZmllcgAAAAAAA+4AAAAgAAAAAAAAAAtkZXN0aW5hdGlvbgAAAAATAAAAAAAAAAN0YWcAAAAD7gAAACAAAAAAAAAABXByb29mAAAAAAAH0AAAAAVQcm9vZgAAAAAAAAA=", "AAAAAAAAAAAAAAAFc3RhdGUAAAAAAAAAAAAAAQAAB9AAAAAFU3RhdGUAAAA=", "AAAAAAAAAAAAAAAHZGVwb3NpdAAAAAACAAAAAAAAAAVwYXllcgAAAAAAABMAAAAAAAAACmNvbW1pdG1lbnQAAAAAA+4AAAAgAAAAAA==", "AAAAAAAAAAAAAAANX19jb25zdHJ1Y3RvcgAAAAAAAAIAAAAAAAAABWFzc2V0AAAAAAAAEwAAAAAAAAAIdmVyaWZpZXIAAAATAAAAAA==", "AAAAAAAAAAAAAAASZGVzdGluYXRpb25fZGlnZXN0AAAAAAABAAAAAAAAAAtkZXN0aW5hdGlvbgAAAAATAAAAAQAAA+4AAAAg"]),
      options
    );
  }

   static deploy<T = Client>(args: { asset: string | Address; verifier: string | Address }, options: MethodOptions & Omit<ContractClientOptions, 'contractId'> & { salt?: Uint8Array; address?: string; } & ({ wasmHash: Uint8Array | string; format?: "hex" | "base64"; externalRef?: never; } | { externalRef: ExternalExecutableRef; wasmHash?: never; format?: never; })): Promise<AssembledTransaction<T>> {
    return ContractClient.deploy(args, options);
  }
  public readonly fromJson = {
    claim : this.txFromJson<void>,  state : this.txFromJson<State>,  deposit : this.txFromJson<void>,  destination_digest : this.txFromJson<Uint8Array>
  };

  /** @deprecated Use fromJson instead. */
  public readonly fromJSON = this.fromJson;

}