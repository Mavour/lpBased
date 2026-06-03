import { JsonRpcProvider, Wallet } from "ethers";
import { BASE_CHAIN_ID } from "../constants.js";
import { withFallback } from "./retry.js";

export function createProviders(config) {
  return {
    primary: new JsonRpcProvider(config.rpc.primary, Number(BASE_CHAIN_ID), { staticNetwork: true }),
    fallback: new JsonRpcProvider(config.rpc.fallback, Number(BASE_CHAIN_ID), { staticNetwork: true })
  };
}

export function createWallet(config, provider) {
  if (!config.privateKey) {
    return null;
  }

  return new Wallet(config.privateKey, provider);
}

export async function verifyBaseNetwork(providers) {
  const network = await withFallback(
    "verify base network",
    () => providers.primary.getNetwork(),
    () => providers.fallback.getNetwork()
  );

  if (network.chainId !== BASE_CHAIN_ID) {
    throw new Error(`Expected Base chainId ${BASE_CHAIN_ID}, got ${network.chainId}`);
  }

  return network;
}
