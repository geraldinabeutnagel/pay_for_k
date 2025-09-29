"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { ethers } from "ethers";
export function useMetaMaskEthersSigner() {
    const [provider, setProvider] = useState(undefined);
    const [chainId, setChainId] = useState(undefined);
    const [accounts, setAccounts] = useState(undefined);
    const [ethersSigner, setEthersSigner] = useState(undefined);
    const [ethersReadonlyProvider, setEthersReadonlyProvider] = useState(undefined);
    const [isConnected, setIsConnected] = useState(false);
    const sameChain = useRef();
    sameChain.current = (cid) => cid === chainId;
    const sameSigner = useRef();
    sameSigner.current = (s) => s?.address === ethersSigner?.address;
    const connect = useCallback(async () => {
        const anyWindow = window;
        if (!anyWindow?.ethereum)
            return;
        const provider_ = anyWindow.ethereum;
        const rpc = new ethers.BrowserProvider(provider_);
        const accs = await rpc.send("eth_requestAccounts", []);
        const signer = await rpc.getSigner();
        const net = await rpc.getNetwork();
        setProvider(provider_);
        setAccounts(accs);
        setEthersSigner(signer);
        setEthersReadonlyProvider(rpc);
        setChainId(Number(net.chainId));
        setIsConnected(true);
    }, []);
    useEffect(() => {
        const anyWindow = window;
        if (!anyWindow?.ethereum)
            return;
        const provider_ = anyWindow.ethereum;
        const rpc = new ethers.BrowserProvider(provider_);
        rpc.send("eth_accounts", []).then(async (accs) => {
            if (accs && accs[0]) {
                const signer = await rpc.getSigner();
                const net = await rpc.getNetwork();
                setProvider(provider_);
                setAccounts(accs);
                setEthersSigner(signer);
                setEthersReadonlyProvider(rpc);
                setChainId(Number(net.chainId));
                setIsConnected(true);
            }
        });
    }, []);
    return {
        provider,
        chainId,
        accounts,
        isConnected,
        connect,
        ethersSigner,
        ethersReadonlyProvider,
        sameChain,
        sameSigner,
    };
}
