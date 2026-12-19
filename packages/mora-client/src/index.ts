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


export const networks = {
  testnet: {
    networkPassphrase: "Test SDF Network ; September 2015",
    contractId: "CCAKFXWQIG22SBVB54ARYWTWIIXSI2PECHH6CL2EWZKSZRTGIEXX6OWU",
  }
} as const

export const Errors = {
  /**
   * The amount must be greater than zero.
   */
  1: {message:"InvalidAmount"},
  /**
   * The window is longer than `MAX_WINDOW_SECS`.
   */
  2: {message:"WindowTooLong"},
  /**
   * No payment has this id.
   */
  3: {message:"NotFound"},
  /**
   * The payment is no longer pending.
   */
  4: {message:"NotPending"},
  /**
   * The undo window has already closed.
   */
  5: {message:"WindowClosed"},
  /**
   * The undo window is still open, so the payment cannot be settled yet.
   */
  6: {message:"WindowOpen"},
  /**
   * Sender and recipient are the same account.
   */
  7: {message:"SelfPayment"}
}

/**
 * Where a payment stands. Only `Pending` can change; every other state is final.
 */
export enum Status {
  Pending = 0,
  Final = 1,
  Undone = 2,
  Returned = 3,
}


export interface Payment {
  /**
 * Set when the recipient confirms the payment reached the right person.
 */
acknowledged: boolean;
  amount: i128;
  expiry: ExpiryRule;
  /**
 * Ledger time the undo window closes, in seconds. Equal to `sent_at`
 * for payments that were final on arrival.
 */
finalize_at: u64;
  from: string;
  /**
 * Ledger time the payment was sent, in seconds.
 */
sent_at: u64;
  /**
 * Ledger time the payment reached a terminal status, or 0 while pending.
 */
settled_at: u64;
  status: Status;
  to: string;
  token: string;
}

/**
 * What happens when the window closes on a payment that is still pending.
 */
export enum ExpiryRule {
  Release = 0,
  ReturnUnlessAcknowledged = 1,
}







export interface Client {
  /**
   * Construct and simulate a send transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Send `amount` of `token` from `from` to `to`, held for `window_secs`
   * seconds before it becomes final. Returns the payment id.
   * 
   * A zero window, or a recipient in final-only mode, delivers at once.
   */
  send: ({from, to, token, amount, window_secs, expiry}: {from: string, to: string, token: string, amount: i128, window_secs: u64, expiry: ExpiryRule}, options?: MethodOptions) => Promise<AssembledTransaction<u64>>

  /**
   * Construct and simulate a undo transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Undo a pending payment while its window is open. The full amount goes
   * back to the sender. Only the sender can undo.
   */
  undo: ({id}: {id: u64}, options?: MethodOptions) => Promise<AssembledTransaction<null>>

  /**
   * Construct and simulate a confirm transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * The sender makes a pending payment final now, without waiting for the
   * window to close ("looks right").
   */
  confirm: ({id}: {id: u64}, options?: MethodOptions) => Promise<AssembledTransaction<null>>

  /**
   * Construct and simulate a finalize transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Settle a pending payment once its window has closed. Anyone can call
   * this, so funds never depend on the sender or recipient showing up.
   * 
   * The payment goes to the recipient, unless it was sent with
   * `ReturnUnlessAcknowledged` and never acknowledged, or the recipient
   * cannot receive the token; in those cases it goes back to the sender.
   * Returns the resulting status.
   */
  finalize: ({id}: {id: u64}, options?: MethodOptions) => Promise<AssembledTransaction<Status>>

  /**
   * Construct and simulate a is_final transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * True once the recipient has the funds for good. A checkout should
   * release goods only when this is true.
   */
  is_final: ({id}: {id: u64}, options?: MethodOptions) => Promise<AssembledTransaction<boolean>>

  /**
   * Construct and simulate a acknowledge transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * The recipient confirms a pending payment reached the right person.
   * This does not release the funds early; it lets a
   * `ReturnUnlessAcknowledged` payment be delivered at the deadline.
   */
  acknowledge: ({id}: {id: u64}, options?: MethodOptions) => Promise<AssembledTransaction<null>>

  /**
   * Construct and simulate a get_payment transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   */
  get_payment: ({id}: {id: u64}, options?: MethodOptions) => Promise<AssembledTransaction<Payment>>

  /**
   * Construct and simulate a is_final_only transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   */
  is_final_only: ({account}: {account: string}, options?: MethodOptions) => Promise<AssembledTransaction<boolean>>

  /**
   * Construct and simulate a payment_count transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Number of payments sent so far. Ids run from 0 to `payment_count - 1`.
   */
  payment_count: (options?: MethodOptions) => Promise<AssembledTransaction<u64>>

  /**
   * Construct and simulate a set_final_only transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Turn final-only mode on or off for `account`. Payments to a final-only
   * account are delivered at once, so a buyer can never undo them. Meant
   * for merchants and checkouts.
   */
  set_final_only: ({account, enabled}: {account: string, enabled: boolean}, options?: MethodOptions) => Promise<AssembledTransaction<null>>

}
export class Client extends ContractClient {
  static async deploy<T = Client>(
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
    return ContractClient.deploy(null, options)
  }
  constructor(public readonly options: ContractClientOptions) {
    super(
      new ContractSpec([ "AAAAAAAAAMJTZW5kIGBhbW91bnRgIG9mIGB0b2tlbmAgZnJvbSBgZnJvbWAgdG8gYHRvYCwgaGVsZCBmb3IgYHdpbmRvd19zZWNzYApzZWNvbmRzIGJlZm9yZSBpdCBiZWNvbWVzIGZpbmFsLiBSZXR1cm5zIHRoZSBwYXltZW50IGlkLgoKQSB6ZXJvIHdpbmRvdywgb3IgYSByZWNpcGllbnQgaW4gZmluYWwtb25seSBtb2RlLCBkZWxpdmVycyBhdCBvbmNlLgAAAAAABHNlbmQAAAAGAAAAAAAAAARmcm9tAAAAEwAAAAAAAAACdG8AAAAAABMAAAAAAAAABXRva2VuAAAAAAAAEwAAAAAAAAAGYW1vdW50AAAAAAALAAAAAAAAAAt3aW5kb3dfc2VjcwAAAAAGAAAAAAAAAAZleHBpcnkAAAAAB9AAAAAKRXhwaXJ5UnVsZQAAAAAAAQAAAAY=",
        "AAAAAAAAAHNVbmRvIGEgcGVuZGluZyBwYXltZW50IHdoaWxlIGl0cyB3aW5kb3cgaXMgb3Blbi4gVGhlIGZ1bGwgYW1vdW50IGdvZXMKYmFjayB0byB0aGUgc2VuZGVyLiBPbmx5IHRoZSBzZW5kZXIgY2FuIHVuZG8uAAAAAAR1bmRvAAAAAQAAAAAAAAACaWQAAAAAAAYAAAAA",
        "AAAAAAAAAGZUaGUgc2VuZGVyIG1ha2VzIGEgcGVuZGluZyBwYXltZW50IGZpbmFsIG5vdywgd2l0aG91dCB3YWl0aW5nIGZvciB0aGUKd2luZG93IHRvIGNsb3NlICgibG9va3MgcmlnaHQiKS4AAAAAAAdjb25maXJtAAAAAAEAAAAAAAAAAmlkAAAAAAAGAAAAAA==",
        "AAAAAAAAAWpTZXR0bGUgYSBwZW5kaW5nIHBheW1lbnQgb25jZSBpdHMgd2luZG93IGhhcyBjbG9zZWQuIEFueW9uZSBjYW4gY2FsbAp0aGlzLCBzbyBmdW5kcyBuZXZlciBkZXBlbmQgb24gdGhlIHNlbmRlciBvciByZWNpcGllbnQgc2hvd2luZyB1cC4KClRoZSBwYXltZW50IGdvZXMgdG8gdGhlIHJlY2lwaWVudCwgdW5sZXNzIGl0IHdhcyBzZW50IHdpdGgKYFJldHVyblVubGVzc0Fja25vd2xlZGdlZGAgYW5kIG5ldmVyIGFja25vd2xlZGdlZCwgb3IgdGhlIHJlY2lwaWVudApjYW5ub3QgcmVjZWl2ZSB0aGUgdG9rZW47IGluIHRob3NlIGNhc2VzIGl0IGdvZXMgYmFjayB0byB0aGUgc2VuZGVyLgpSZXR1cm5zIHRoZSByZXN1bHRpbmcgc3RhdHVzLgAAAAAACGZpbmFsaXplAAAAAQAAAAAAAAACaWQAAAAAAAYAAAABAAAH0AAAAAZTdGF0dXMAAA==",
        "AAAAAAAAAGdUcnVlIG9uY2UgdGhlIHJlY2lwaWVudCBoYXMgdGhlIGZ1bmRzIGZvciBnb29kLiBBIGNoZWNrb3V0IHNob3VsZApyZWxlYXNlIGdvb2RzIG9ubHkgd2hlbiB0aGlzIGlzIHRydWUuAAAAAAhpc19maW5hbAAAAAEAAAAAAAAAAmlkAAAAAAAGAAAAAQAAAAE=",
        "AAAAAAAAALRUaGUgcmVjaXBpZW50IGNvbmZpcm1zIGEgcGVuZGluZyBwYXltZW50IHJlYWNoZWQgdGhlIHJpZ2h0IHBlcnNvbi4KVGhpcyBkb2VzIG5vdCByZWxlYXNlIHRoZSBmdW5kcyBlYXJseTsgaXQgbGV0cyBhCmBSZXR1cm5Vbmxlc3NBY2tub3dsZWRnZWRgIHBheW1lbnQgYmUgZGVsaXZlcmVkIGF0IHRoZSBkZWFkbGluZS4AAAALYWNrbm93bGVkZ2UAAAAAAQAAAAAAAAACaWQAAAAAAAYAAAAA",
        "AAAAAAAAAAAAAAALZ2V0X3BheW1lbnQAAAAAAQAAAAAAAAACaWQAAAAAAAYAAAABAAAH0AAAAAdQYXltZW50AA==",
        "AAAAAAAAAAAAAAANaXNfZmluYWxfb25seQAAAAAAAAEAAAAAAAAAB2FjY291bnQAAAAAEwAAAAEAAAAB",
        "AAAAAAAAAEZOdW1iZXIgb2YgcGF5bWVudHMgc2VudCBzbyBmYXIuIElkcyBydW4gZnJvbSAwIHRvIGBwYXltZW50X2NvdW50IC0gMWAuAAAAAAANcGF5bWVudF9jb3VudAAAAAAAAAAAAAABAAAABg==",
        "AAAAAAAAAKhUdXJuIGZpbmFsLW9ubHkgbW9kZSBvbiBvciBvZmYgZm9yIGBhY2NvdW50YC4gUGF5bWVudHMgdG8gYSBmaW5hbC1vbmx5CmFjY291bnQgYXJlIGRlbGl2ZXJlZCBhdCBvbmNlLCBzbyBhIGJ1eWVyIGNhbiBuZXZlciB1bmRvIHRoZW0uIE1lYW50CmZvciBtZXJjaGFudHMgYW5kIGNoZWNrb3V0cy4AAAAOc2V0X2ZpbmFsX29ubHkAAAAAAAIAAAAAAAAAB2FjY291bnQAAAAAEwAAAAAAAAAHZW5hYmxlZAAAAAABAAAAAA==",
        "AAAABAAAAAAAAAAAAAAABUVycm9yAAAAAAAABwAAACVUaGUgYW1vdW50IG11c3QgYmUgZ3JlYXRlciB0aGFuIHplcm8uAAAAAAAADUludmFsaWRBbW91bnQAAAAAAAABAAAALFRoZSB3aW5kb3cgaXMgbG9uZ2VyIHRoYW4gYE1BWF9XSU5ET1dfU0VDU2AuAAAADVdpbmRvd1Rvb0xvbmcAAAAAAAACAAAAF05vIHBheW1lbnQgaGFzIHRoaXMgaWQuAAAAAAhOb3RGb3VuZAAAAAMAAAAhVGhlIHBheW1lbnQgaXMgbm8gbG9uZ2VyIHBlbmRpbmcuAAAAAAAACk5vdFBlbmRpbmcAAAAAAAQAAAAjVGhlIHVuZG8gd2luZG93IGhhcyBhbHJlYWR5IGNsb3NlZC4AAAAADFdpbmRvd0Nsb3NlZAAAAAUAAABEVGhlIHVuZG8gd2luZG93IGlzIHN0aWxsIG9wZW4sIHNvIHRoZSBwYXltZW50IGNhbm5vdCBiZSBzZXR0bGVkIHlldC4AAAAKV2luZG93T3BlbgAAAAAABgAAACpTZW5kZXIgYW5kIHJlY2lwaWVudCBhcmUgdGhlIHNhbWUgYWNjb3VudC4AAAAAAAtTZWxmUGF5bWVudAAAAAAH",
        "AAAAAwAAAE5XaGVyZSBhIHBheW1lbnQgc3RhbmRzLiBPbmx5IGBQZW5kaW5nYCBjYW4gY2hhbmdlOyBldmVyeSBvdGhlciBzdGF0ZSBpcyBmaW5hbC4AAAAAAAAAAAAGU3RhdHVzAAAAAAAEAAAAM0hlbGQgYnkgdGhlIGNvbnRyYWN0IHdoaWxlIHRoZSB1bmRvIHdpbmRvdyBpcyBvcGVuLgAAAAAHUGVuZGluZwAAAAAAAAAALURlbGl2ZXJlZCB0byB0aGUgcmVjaXBpZW50LiBDYW5ub3QgYmUgdW5kb25lLgAAAAAAAAVGaW5hbAAAAAAAAAEAAABCVW5kb25lIGJ5IHRoZSBzZW5kZXIgaW5zaWRlIHRoZSB3aW5kb3c7IHRoZSBmdWxsIGFtb3VudCB3ZW50IGJhY2suAAAAAAAGVW5kb25lAAAAAAACAAAAolNlbnQgYmFjayB0byB0aGUgc2VuZGVyIGF0IHRoZSBkZWFkbGluZSwgZWl0aGVyIGJlY2F1c2UgdGhlIHJlY2lwaWVudApjb3VsZCBub3QgcmVjZWl2ZSBpdCBvciBiZWNhdXNlIGEgYFJldHVyblVubGVzc0Fja25vd2xlZGdlZGAgcGF5bWVudAp3YXMgbmV2ZXIgYWNrbm93bGVkZ2VkLgAAAAAACFJldHVybmVkAAAAAw==",
        "AAAAAQAAAAAAAAAAAAAAB1BheW1lbnQAAAAACgAAAEVTZXQgd2hlbiB0aGUgcmVjaXBpZW50IGNvbmZpcm1zIHRoZSBwYXltZW50IHJlYWNoZWQgdGhlIHJpZ2h0IHBlcnNvbi4AAAAAAAAMYWNrbm93bGVkZ2VkAAAAAQAAAAAAAAAGYW1vdW50AAAAAAALAAAAAAAAAAZleHBpcnkAAAAAB9AAAAAKRXhwaXJ5UnVsZQAAAAAAa0xlZGdlciB0aW1lIHRoZSB1bmRvIHdpbmRvdyBjbG9zZXMsIGluIHNlY29uZHMuIEVxdWFsIHRvIGBzZW50X2F0YApmb3IgcGF5bWVudHMgdGhhdCB3ZXJlIGZpbmFsIG9uIGFycml2YWwuAAAAAAtmaW5hbGl6ZV9hdAAAAAAGAAAAAAAAAARmcm9tAAAAEwAAAC1MZWRnZXIgdGltZSB0aGUgcGF5bWVudCB3YXMgc2VudCwgaW4gc2Vjb25kcy4AAAAAAAAHc2VudF9hdAAAAAAGAAAARkxlZGdlciB0aW1lIHRoZSBwYXltZW50IHJlYWNoZWQgYSB0ZXJtaW5hbCBzdGF0dXMsIG9yIDAgd2hpbGUgcGVuZGluZy4AAAAAAApzZXR0bGVkX2F0AAAAAAAGAAAAAAAAAAZzdGF0dXMAAAAAB9AAAAAGU3RhdHVzAAAAAAAAAAAAAnRvAAAAAAATAAAAAAAAAAV0b2tlbgAAAAAAABM=",
        "AAAAAwAAAEdXaGF0IGhhcHBlbnMgd2hlbiB0aGUgd2luZG93IGNsb3NlcyBvbiBhIHBheW1lbnQgdGhhdCBpcyBzdGlsbCBwZW5kaW5nLgAAAAAAAAAACkV4cGlyeVJ1bGUAAAAAAAIAAAAnRGVsaXZlciB0byB0aGUgcmVjaXBpZW50ICh0aGUgZGVmYXVsdCkuAAAAAAdSZWxlYXNlAAAAAAAAAAB1RGVsaXZlciBvbmx5IGlmIHRoZSByZWNpcGllbnQgYWNrbm93bGVkZ2VkIHRoZSBwYXltZW50OyBvdGhlcndpc2UKcmV0dXJuIGl0IHRvIHRoZSBzZW5kZXIuIE1lYW50IGZvciBoaWdoLXJpc2sgc2VuZHMuAAAAAAAAGFJldHVyblVubGVzc0Fja25vd2xlZGdlZAAAAAE=",
        "AAAABQAAAIBBIHBheW1lbnQgZW50ZXJlZCB0aGUgY29udHJhY3QuIGBmaW5hbGl6ZV9hdCA9PSBzZW50X2F0YCBtZWFucyBpdCB3YXMKZGVsaXZlcmVkIGF0IG9uY2UgKHplcm8gd2luZG93IG9yIGEgZmluYWwtb25seSByZWNpcGllbnQpLgAAAAAAAAAEU2VudAAAAAEAAAAEc2VudAAAAAYAAAAAAAAAAmlkAAAAAAAGAAAAAQAAAAAAAAAEZnJvbQAAABMAAAABAAAAAAAAAAJ0bwAAAAAAEwAAAAEAAAAAAAAABXRva2VuAAAAAAAAEwAAAAAAAAAAAAAABmFtb3VudAAAAAAACwAAAAAAAAAAAAAAC2ZpbmFsaXplX2F0AAAAAAYAAAAAAAAAAg==",
        "AAAABQAAAEZUaGUgc2VuZGVyIHVuZGlkIGEgcGVuZGluZyBwYXltZW50OyB0aGUgZnVsbCBhbW91bnQgd2VudCBiYWNrIHRvIHRoZW0uAAAAAAAAAAAABlVuZG9uZQAAAAAAAQAAAAZ1bmRvbmUAAAAAAAEAAAAAAAAAAmlkAAAAAAAGAAAAAQAAAAI=",
        "AAAABQAAADJBIHBheW1lbnQgd2VudCBiYWNrIHRvIGl0cyBzZW5kZXIgYXQgdGhlIGRlYWRsaW5lLgAAAAAAAAAAAAhSZXR1cm5lZAAAAAEAAAAIcmV0dXJuZWQAAAACAAAAAAAAAAJpZAAAAAAABgAAAAEAAAB+VHJ1ZSB3aGVuIHRoZSByZWNpcGllbnQgY291bGQgbm90IHJlY2VpdmUgdGhlIHRva2VuIChmb3IgZXhhbXBsZSwgbm8KdHJ1c3RsaW5lKTsgZmFsc2Ugd2hlbiBhbiB1bmFja25vd2xlZGdlZCBwYXltZW50IGV4cGlyZWQuAAAAAAANdW5kZWxpdmVyYWJsZQAAAAAAAAEAAAAAAAAAAg==",
        "AAAABQAAAHFBIHBheW1lbnQgd2FzIGRlbGl2ZXJlZCB0byBpdHMgcmVjaXBpZW50LiBgZWFybHlgIGlzIHRydWUgd2hlbiB0aGUgc2VuZGVyCm1hZGUgaXQgZmluYWwgYmVmb3JlIHRoZSB3aW5kb3cgY2xvc2VkLgAAAAAAAAAAAAAJRmluYWxpemVkAAAAAAAAAQAAAAlmaW5hbGl6ZWQAAAAAAAACAAAAAAAAAAJpZAAAAAAABgAAAAEAAAAAAAAABWVhcmx5AAAAAAAAAQAAAAAAAAAC",
        "AAAABQAAAENUaGUgcmVjaXBpZW50IGNvbmZpcm1lZCBhIHBlbmRpbmcgcGF5bWVudCByZWFjaGVkIHRoZSByaWdodCBwZXJzb24uAAAAAAAAAAAMQWNrbm93bGVkZ2VkAAAAAQAAAAxhY2tub3dsZWRnZWQAAAABAAAAAAAAAAJpZAAAAAAABgAAAAEAAAAC",
        "AAAABQAAACxBbiBhY2NvdW50IHR1cm5lZCBmaW5hbC1vbmx5IG1vZGUgb24gb3Igb2ZmLgAAAAAAAAAMRmluYWxPbmx5U2V0AAAAAQAAAA5maW5hbF9vbmx5X3NldAAAAAAAAgAAAAAAAAAHYWNjb3VudAAAAAATAAAAAQAAAAAAAAAHZW5hYmxlZAAAAAABAAAAAAAAAAI=" ]),
      options
    )
  }
  public readonly fromJSON = {
    send: this.txFromJSON<u64>,
        undo: this.txFromJSON<null>,
        confirm: this.txFromJSON<null>,
        finalize: this.txFromJSON<Status>,
        is_final: this.txFromJSON<boolean>,
        acknowledge: this.txFromJSON<null>,
        get_payment: this.txFromJSON<Payment>,
        is_final_only: this.txFromJSON<boolean>,
        payment_count: this.txFromJSON<u64>,
        set_final_only: this.txFromJSON<null>
  }
}