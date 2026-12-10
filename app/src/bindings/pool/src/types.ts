

    /**
 * Struct: Proof
 */
export interface Proof {
  a: Uint8Array;
  b: Uint8Array;
  c: Uint8Array;
}

/**
 * Struct: State
 */
export interface State {
  asset: string;
  domain: Uint8Array;
  leaves: Array<Uint8Array>;
  roots: Array<Uint8Array>;
  spent: Array<Uint8Array>;
  verifier: string;
}
    
    