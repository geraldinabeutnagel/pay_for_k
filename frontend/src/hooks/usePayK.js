"use client";
import { ethers } from "ethers";
import { useCallback, useMemo, useRef, useState, } from "react";
import { FhevmDecryptionSignature } from "@/fhevm/FhevmDecryptionSignature";
import payKInfo from "@/contracts/PayK.json";
export const usePayK = (parameters) => {
    const { instance, fhevmDecryptionSignatureStorage, chainId, ethersSigner, ethersReadonlyProvider, sameChain, sameSigner, } = parameters;
    const [encPurchaseCountHandle, setEncPurchaseCountHandle] = useState(undefined);
    const [clearPurchaseCount, setClearPurchaseCount] = useState(undefined);
    const clearPurchaseCountRef = useRef(undefined);
    const [isRefreshing, setIsRefreshing] = useState(false);
    const [isDecrypting, setIsDecrypting] = useState(false);
    const [isPurchasing, setIsPurchasing] = useState(false);
    const [message, setMessage] = useState("");
    const isDecrypted = encPurchaseCountHandle && encPurchaseCountHandle === clearPurchaseCount?.handle;
    const contractAddress = useMemo(() => {
        if (!payKInfo || typeof payKInfo !== "object")
            return undefined;
        if (!payKInfo.address)
            return undefined;
        return payKInfo.address;
    }, []);
    const contractAbi = payKInfo.abi;
    const canGetEncCount = useMemo(() => {
        return contractAddress && ethersReadonlyProvider && !isRefreshing;
    }, [contractAddress, ethersReadonlyProvider, isRefreshing]);
    const refreshEncPurchaseCount = useCallback((contentId) => {
        if (isRefreshing)
            return;
        if (!contractAddress || !ethersReadonlyProvider)
            return;
        setIsRefreshing(true);
        const thisContract = new ethers.Contract(contractAddress, contractAbi, ethersReadonlyProvider);
        thisContract
            .getPurchaseCountEnc(contentId)
            .then((value) => {
            setEncPurchaseCountHandle(value);
        })
            .catch((e) => {
            setMessage("getPurchaseCountEnc failed: " + e);
        })
            .finally(() => setIsRefreshing(false));
    }, [contractAddress, contractAbi, ethersReadonlyProvider, isRefreshing]);
    const canDecrypt = useMemo(() => {
        return (contractAddress &&
            instance &&
            ethersSigner &&
            !isRefreshing &&
            !isDecrypting &&
            encPurchaseCountHandle &&
            encPurchaseCountHandle !== ethers.ZeroHash &&
            encPurchaseCountHandle !== clearPurchaseCount?.handle);
    }, [contractAddress, instance, ethersSigner, isRefreshing, isDecrypting, encPurchaseCountHandle, clearPurchaseCount]);
    const decryptEncPurchaseCount = useCallback(() => {
        if (isRefreshing || isDecrypting)
            return;
        if (!contractAddress || !instance || !ethersSigner)
            return;
        if (encPurchaseCountHandle === clearPurchaseCountRef.current?.handle)
            return;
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
                const sig = await FhevmDecryptionSignature.loadOrSign(instance, [contractAddress], thisSigner, fhevmDecryptionSignatureStorage);
                if (!sig) {
                    setMessage("Unable to build FHEVM decryption signature");
                    return;
                }
                const res = await instance.userDecrypt([{ handle: thisEncHandle, contractAddress: contractAddress }], sig.privateKey, sig.publicKey, sig.signature, sig.contractAddresses, sig.userAddress, sig.startTimestamp, sig.durationDays);
                setClearPurchaseCount({ handle: thisEncHandle, clear: res[thisEncHandle] });
                clearPurchaseCountRef.current = { handle: thisEncHandle, clear: res[thisEncHandle] };
                setMessage("Decryption completed");
            }
            finally {
                setIsDecrypting(false);
            }
        };
        run();
    }, [contractAddress, encPurchaseCountHandle, instance, ethersSigner, fhevmDecryptionSignatureStorage]);
    const canPurchase = useMemo(() => {
        return contractAddress && instance && ethersSigner && !isRefreshing && !isPurchasing;
    }, [contractAddress, instance, ethersSigner, isRefreshing, isPurchasing]);
    const purchaseWithFHE = useCallback(async (contentId, priceWei, paymentToken) => {
        if (isRefreshing || isPurchasing)
            return;
        if (!contractAddress || !instance || !ethersSigner)
            return;
        setIsPurchasing(true);
        setMessage("Start purchase...");
        try {
            // build encrypted input for increment by 1
            const input = instance.createEncryptedInput(contractAddress, ethersSigner.address);
            input.add32(1);
            const enc = await input.encrypt();
            const thisContract = new ethers.Contract(contractAddress, contractAbi, ethersSigner);
            const overrides = {};
            if (paymentToken === ethers.ZeroAddress) {
                overrides.value = priceWei;
            }
            const tx = await thisContract.purchase(contentId, enc.handles[0], enc.inputProof, overrides);
            await tx.wait();
            setMessage("Purchase completed");
        }
        catch (e) {
            setMessage("Purchase failed: " + e?.message);
        }
        finally {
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
