"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ethers } from "ethers";

export function useMetaMaskEthersSigner() {
  const [provider, setProvider] = useState<ethers.Eip1193Provider | undefined>(
    undefined
  );
  const [chainId, setChainId] = useState<number | undefined>(undefined);
  const [accounts, setAccounts] = useState<string[] | undefined>(undefined);
  const [ethersSigner, setEthersSigner] = useState<
    ethers.JsonRpcSigner | undefined
  >(undefined);
  const [ethersReadonlyProvider, setEthersReadonlyProvider] = useState<
    ethers.ContractRunner | undefined
  >(undefined);
  const [isConnected, setIsConnected] = useState<boolean>(false);

  const sameChain = useRef<(chainId: number | undefined) => boolean>();
  sameChain.current = (cid: number | undefined) => cid === chainId;

  const sameSigner = useRef<
    (ethersSigner: ethers.JsonRpcSigner | undefined) => boolean
  >();
  sameSigner.current = (s: ethers.JsonRpcSigner | undefined) =>
    s?.address === ethersSigner?.address;

  const connect = useCallback(async () => {
    const anyWindow = window as any;
    if (!anyWindow?.ethereum) return;
    const provider_ = anyWindow.ethereum as ethers.Eip1193Provider;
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
    const anyWindow = window as any;
    if (!anyWindow?.ethereum) return;
    const provider_ = anyWindow.ethereum as ethers.Eip1193Provider;
    const rpc = new ethers.BrowserProvider(provider_);
    rpc.send("eth_accounts", []).then(async (accs: string[]) => {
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
  } as const;
}


