import { contract, Keypair } from "mora-client";
import {
  isConnected,
  requestAccess,
  signTransaction as freighterSign,
} from "@stellar/freighter-api";
import { NETWORK } from "../config";

/** Anything that can sign a transaction for one Stellar address. */
export interface Signer {
  address: string;
  kind: "demo" | "wallet";
  signTransaction: NonNullable<contract.ClientOptions["signTransaction"]>;
}

/** A testnet key held by this browser. Demo use only: never put real funds on it. */
export function demoSigner(secret: string): Signer {
  const keypair = Keypair.fromSecret(secret);
  const { signTransaction } = contract.basicNodeSigner(keypair, NETWORK.passphrase);
  return { address: keypair.publicKey(), kind: "demo", signTransaction };
}

/** Connect a browser wallet that speaks the Freighter API (Varial, formerly
 * Freighter). Returns null when no such wallet is installed. */
export async function connectWallet(): Promise<Signer | null> {
  const connected = await isConnected();
  if (connected.error || !connected.isConnected) return null;

  const access = await requestAccess();
  if (access.error || !access.address) throw new Error(access.error?.message ?? "The wallet did not share an address");
  const address = access.address;

  return {
    address,
    kind: "wallet",
    signTransaction: async (xdr, opts) => {
      const signed = await freighterSign(xdr, {
        networkPassphrase: opts?.networkPassphrase ?? NETWORK.passphrase,
        address,
      });
      if (signed.error) throw new Error(signed.error.message ?? "The wallet refused to sign");
      return { signedTxXdr: signed.signedTxXdr, signerAddress: signed.signerAddress };
    },
  };
}
