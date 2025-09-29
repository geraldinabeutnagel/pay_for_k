import { jsx as _jsx } from "react/jsx-runtime";
import { useFhevm } from "@/fhevm/useFhevm";
import { useInMemoryStorage } from "@/hooks/useInMemoryStorage";
import { useMetaMaskEthersSigner } from "@/hooks/metamask/useMetaMaskEthersSigner";
import App from "../App";
export default function PageApp() {
    // Expose FHEVM instance to child if needed later
    // Currently we keep App UI and wire FHEVM in place inside App when needed
    const { storage: fhevmDecryptionSignatureStorage } = useInMemoryStorage();
    const { provider, chainId, accounts, isConnected, connect, ethersSigner, ethersReadonlyProvider, sameChain, sameSigner, } = useMetaMaskEthersSigner();
    const { instance } = useFhevm({
        provider,
        chainId,
        initialMockChains: { 31337: "http://localhost:8545" },
        enabled: true,
    });
    // We keep UI in App and will refactor App to use hooks/usePayK to demonstrate
    return _jsx(App, {});
}
