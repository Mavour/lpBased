import { Contract } from "ethers";
import { ADDRESSES } from "../constants.js";
import { readJson } from "./files.js";

let abiCache;

export async function loadAbis() {
  if (!abiCache) {
    abiCache = {
      nftManager: await readJson("abi/AerodromeNFTManager.json"),
      pool: await readJson("abi/AerodromePool.json"),
      erc20: await readJson("abi/ERC20.json")
    };
  }

  return abiCache;
}

export async function nftManager(providerOrSigner) {
  const abis = await loadAbis();
  return new Contract(ADDRESSES.NonfungiblePositionManager, abis.nftManager, providerOrSigner);
}

export async function poolContract(poolAddress, providerOrSigner) {
  const abis = await loadAbis();
  return new Contract(poolAddress, abis.pool, providerOrSigner);
}

export async function erc20Contract(tokenAddress, providerOrSigner) {
  const abis = await loadAbis();
  return new Contract(tokenAddress, abis.erc20, providerOrSigner);
}
