import type { FhevmInstance, FhevmInstanceConfig } from "../fhevmTypes";

export type FhevmRelayerSDKType = {
  __initialized__?: boolean;
  initSDK: (options?: FhevmInitSDKOptions) => Promise<boolean>;
  createInstance: (config: FhevmInstanceConfig) => Promise<FhevmInstance>;
  SepoliaConfig: {
    aclContractAddress: `0x${string}`;
    inputVerifierContractAddress: `0x${string}`;
    kmsContractAddress: `0x${string}`;
    verifyingContractAddressDecryption?: `0x${string}`;
    verifyingContractAddressInputVerification?: `0x${string}`;
    chainId: number;
    gatewayChainId: number;
  };
};

export type FhevmInitSDKOptions = Record<string, never> | undefined;

export type FhevmWindowType = Window & { relayerSDK: FhevmRelayerSDKType };


