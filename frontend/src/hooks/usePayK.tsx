"use client";

import { ethers } from "ethers";
import {
  RefObject,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { FhevmInstance } from "@/fhevm/fhevmTypes";
import { FhevmDecryptionSignature } from "@/fhevm/FhevmDecryptionSignature";
import { GenericStringStorage } from "@/fhevm/GenericStringStorage";
import payKInfo from "@/contracts/PayK.json";

type ClearValueType = {
  handle: string;
  clear: string | bigint | boolean;
};

export const usePayK = (parameters: {
  instance: FhevmInstance | undefined;
  fhevmDecryptionSignatureStorage: GenericStringStorage;
  eip1193Provider: ethers.Eip1193Provider | undefined;
  chainId: number | undefined;
  ethersSigner: ethers.JsonRpcSigner | undefined;
  ethersReadonlyProvider: ethers.ContractRunner | undefined;
  sameChain: RefObject<(chainId: number | undefined) => boolean>;
  sameSigner: RefObject<
    (ethersSigner: ethers.JsonRpcSigner | undefined) => boolean
  >;
}) => {
  const {
    instance,
    fhevmDecryptionSignatureStorage,
    chainId,
    ethersSigner,
    ethersReadonlyProvider,
    sameChain,
    sameSigner,
  } = parameters;

  const [encPurchaseCountHandle, setEncPurchaseCountHandle] = useState<string | undefined>(undefined);
  const [clearPurchaseCount, setClearPurchaseCount] = useState<ClearValueType | undefined>(undefined);
  const clearPurchaseCountRef = useRef<ClearValueType>(undefined);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [isDecrypting, setIsDecrypting] = useState<boolean>(false);
  const [isPurchasing, setIsPurchasing] = useState<boolean>(false);
  const [message, setMessage] = useState<string>("");

  const isDecrypted = encPurchaseCountHandle && encPurchaseCountHandle === clearPurchaseCount?.handle;

  const contractAddress = useMemo(() => {
    if (!payKInfo || typeof payKInfo !== "object") return undefined;
    if (!payKInfo.address) return undefined;
    return payKInfo.address as `0x${string}`;
  }, []);

  const contractAbi = (payKInfo as any).abi;

  const canGetEncCount = useMemo(() => {
    return contractAddress && ethersReadonlyProvider && !isRefreshing;
  }, [contractAddress, ethersReadonlyProvider, isRefreshing]);

  const refreshEncPurchaseCount = useCallback((contentId: number) => {
    if (isRefreshing) return;
    if (!contractAddress || !ethersReadonlyProvider) return;

    setIsRefreshing(true);
    const thisContract = new ethers.Contract(
      contractAddress,
      contractAbi,
      ethersReadonlyProvider
    );

    thisContract
      .getPurchaseCountEnc(contentId)
      .then((value: string) => {
        setEncPurchaseCountHandle(value);
      })
      .catch((e: any) => {
        setMessage("getPurchaseCountEnc failed: " + e);
      })
      .finally(() => setIsRefreshing(false));
  }, [contractAddress, contractAbi, ethersReadonlyProvider, isRefreshing]);

  const canDecrypt = useMemo(() => {
    return (
      contractAddress &&
      instance &&
      ethersSigner &&
      !isRefreshing &&
      !isDecrypting &&
      encPurchaseCountHandle &&
      encPurchaseCountHandle !== ethers.ZeroHash &&
      encPurchaseCountHandle !== clearPurchaseCount?.handle
    );
  }, [contractAddress, instance, ethersSigner, isRefreshing, isDecrypting, encPurchaseCountHandle, clearPurchaseCount]);

  const decryptEncPurchaseCount = useCallback(() => {
    if (isRefreshing || isDecrypting) return;
    if (!contractAddress || !instance || !ethersSigner) return;

    if (encPurchaseCountHandle === clearPurchaseCountRef.current?.handle) return;
    if (!encPurchaseCountHandle) {
      setClearPurchaseCount(undefined);
      clearPurchaseCountRef.current = undefined;
      return;
    }
    if (encPurchaseCountHandle === ethers.ZeroHash) {
      setClearPurchaseCount({ handle: encPurchaseCountHandle, clear: BigInt(0) });
      clearPurchaseCountRef.current = { handle: encPurchaseCountHandle, clear: BigInt(0) };
      return;
    }

    const thisEncHandle = encPurchaseCountHandle;
    const thisSigner = ethersSigner;

    setIsDecrypting(true);
    setMessage("Start decrypt purchase counter");

    const run = async () => {
      try {
        const sig = await FhevmDecryptionSignature.loadOrSign(
          instance,
          [contractAddress as `0x${string}`],
          thisSigner,
          fhevmDecryptionSignatureStorage
        );

        if (!sig) {
          setMessage("Unable to build FHEVM decryption signature");
          return;
        }

        const res = await instance.userDecrypt(
          [{ handle: thisEncHandle, contractAddress: contractAddress as `0x${string}` }],
          sig.privateKey,
          sig.publicKey,
          sig.signature,
          sig.contractAddresses,
          sig.userAddress,
          sig.startTimestamp,
          sig.durationDays
        );

        setClearPurchaseCount({ handle: thisEncHandle, clear: res[thisEncHandle] });
        clearPurchaseCountRef.current = { handle: thisEncHandle, clear: res[thisEncHandle] };
        setMessage("Decryption completed");
      } finally {
        setIsDecrypting(false);
      }
    };

    run();
  }, [contractAddress, encPurchaseCountHandle, instance, ethersSigner, fhevmDecryptionSignatureStorage]);

  const canPurchase = useMemo(() => {
    return contractAddress && instance && ethersSigner && !isRefreshing && !isPurchasing;
  }, [contractAddress, instance, ethersSigner, isRefreshing, isPurchasing]);

  const purchaseWithFHE = useCallback(async (contentId: number, priceWei: bigint, paymentToken: string) => {
    if (isRefreshing || isPurchasing) return;
    if (!contractAddress || !instance || !ethersSigner) return;

    setIsPurchasing(true);
    setMessage("Start purchase...");

    try {
      // build encrypted input for increment by 1
      const input = instance.createEncryptedInput(
        contractAddress as `0x${string}`,
        ethersSigner.address
      );
      input.add32(1);
      const enc = await input.encrypt();

      const thisContract = new ethers.Contract(
        contractAddress,
        contractAbi,
        ethersSigner
      );

      const overrides: any = {};
      if (paymentToken === ethers.ZeroAddress) {
        overrides.value = priceWei;
      }

      const tx: ethers.TransactionResponse = await thisContract.purchase(
        contentId,
        enc.handles[0],
        enc.inputProof,
        overrides
      );

      await tx.wait();
      setMessage("Purchase completed");
    } catch (e) {
      setMessage("Purchase failed: " + (e as any)?.message);
    } finally {
      setIsPurchasing(false);
    }
  }, [contractAddress, contractAbi, instance, ethersSigner]);

  return {
    contractAddress,
    canGetEncCount,
    canDecrypt,
    canPurchase,
    refreshEncPurchaseCount,
    decryptEncPurchaseCount,
    purchaseWithFHE,
    isRefreshing,
    isDecrypting,
    isPurchasing,
    encHandle: encPurchaseCountHandle,
    clear: clearPurchaseCount?.clear,
    isDecrypted,
    message,
  };
};


