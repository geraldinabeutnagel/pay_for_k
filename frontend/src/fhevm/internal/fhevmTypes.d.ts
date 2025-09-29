import type { FhevmInstance } from "../fhevmTypes";

export type FhevmRelayerSDKType = {
  __initialized__?: boolean;
  initSDK: (options?: FhevmInitSDKOptions) => Promise<boolean>;
  createInstance: (config: FhevmInstanceConfig) => Promise<FhevmInstance>;
  SepoliaConfig: {
    aclContractAddress: `0x${string}`;
    inputVerifierContractAddress: `0x${string}`;
    kmsContractAddress: `0x${string}`;
    chainId: number;
    gatewayChainId: number;
  };
};

export type FhevmInstanceConfig = {
  network: string | unknown;
  publicKey?: {
    data: Uint8Array | null;
    id: string | null;
  };
  publicParams: {
    "2048": {
      publicParamsId: string;
      publicParams: Uint8Array;
    };
  } | null;
} & FhevmRelayerSDKType["SepoliaConfig"];

export type FhevmInitSDKOptions = Record<string, never> | undefined;

export type FhevmWindowType = Window & { relayerSDK: FhevmRelayerSDKType };


