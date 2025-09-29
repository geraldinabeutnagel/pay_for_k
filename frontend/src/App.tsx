import React, { useEffect, useMemo, useState } from 'react';
import { Contract, ethers } from 'ethers';
import axios from 'axios';
import contractInfo from './contracts/PayK.json';
import { useMetaMaskEthersSigner } from '@/hooks/metamask/useMetaMaskEthersSigner';
import { useFhevm } from '@/fhevm/useFhevm';
import { useInMemoryStorage } from '@/hooks/useInMemoryStorage';
import { FhevmDecryptionSignature } from '@/fhevm/FhevmDecryptionSignature';

type Content = {
  contentId: number;
  creator: string;
  title: string;
  description: string;
  encryptedCid: string;
  encryptionKeyHash: string;
  paymentToken: string;
  price: bigint;
  createdAt: bigint;
};

function formatEth(value: bigint) {
  try {
    return ethers.formatEther(value);
  } catch {
    return value.toString();
  }
}

function formatAddress(address: string) {
  return `${address.slice(0, 6)}...${address.slice(-4)}`;
}


function addGasBuffer(estimate: bigint): bigint {
  // 20% buffer + small constant to reduce out-of-gas risk
  return (estimate * 12n) / 10n + 10000n;
}


// Icon components
const WalletIcon = () => (
  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 10h18M7 15h1m4 0h1m-7 4h12a3 3 0 003-3V8a3 3 0 00-3-3H6a3 3 0 00-3 3v8a3 3 0 003 3z" />
  </svg>
);

const BookIcon = () => (
  <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.746 0 3.332.477 4.5 1.253v13C19.832 18.477 18.246 18 16.5 18c-1.746 0-3.332.477-4.5 1.253" />
  </svg>
);

const PlusIcon = () => (
  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
  </svg>
);

const LockIcon = () => (
  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
  </svg>
);

const UnlockIcon = () => (
  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 11V7a4 4 0 118 0m-4 8v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2z" />
  </svg>
);

const EthIcon = () => (
  <svg className="w-4 h-4" viewBox="0 0 24 24" fill="currentColor">
    <path d="M11.944 17.97L4.58 13.62 11.943 24l7.37-10.38-7.372 4.35h.003zM12.056 0L4.69 12.223l7.365 4.354 7.365-4.35L12.056 0z"/>
  </svg>
);

const LoadingSpinner = () => (
  <svg className="animate-spin -ml-1 mr-3 h-5 w-5 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
  </svg>
);

export default function App() {
  const { storage: fhevmDecryptionSignatureStorage } = useInMemoryStorage();
  const { provider, chainId, accounts, isConnected, connect, ethersSigner, ethersReadonlyProvider } = useMetaMaskEthersSigner();
  const account = accounts && accounts[0] ? accounts[0] : null;
  const signer = ethersSigner as unknown as ethers.Signer | null;
  const { instance } = useFhevm({ provider, chainId, initialMockChains: { 31337: 'http://localhost:8545' }, enabled: true });
  const [total, setTotal] = useState<number>(0);
  const [items, setItems] = useState<Content[]>([]);
  const [loading, setLoading] = useState<boolean>(false);
  const [creating, setCreating] = useState<boolean>(false);
  const [decrypting, setDecrypting] = useState<Record<number, string | null>>({});
  const [purchasing, setPurchasing] = useState<Record<number, boolean>>({});
  const [showCreateForm, setShowCreateForm] = useState<boolean>(false);

  const contract = useMemo(() => {
    try {
      if (!signer) return null;
      return new Contract(contractInfo.address, contractInfo.abi, signer);
    } catch {
      return null;
    }
  }, [signer]);

  const load = async () => {
    if (!signer) return;
    setLoading(true);
    try {
      const c = new Contract(contractInfo.address, contractInfo.abi, signer);
      const t: bigint = await c.totalContents();
      const totalNum = Number(t);
      setTotal(totalNum);
      const arr: Content[] = [];
      for (let i = 1; i <= totalNum; i++) {
        try {
          const res = await c.getContentPublic(i);
          arr.push({
            contentId: i,
            creator: res[0],
            title: res[1],
            description: res[2],
            encryptedCid: res[3],
            encryptionKeyHash: res[4],
            paymentToken: res[5],
            price: res[6],
            createdAt: res[7],
          });
        } catch (e) {
          // skip missing
        }
      }
      setItems(arr.reverse()); // Show newest first
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signer]);

  const handleCreate = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!contract) return;
    const fd = new FormData(e.currentTarget);
    const title = String(fd.get('title') || 'Untitled');
    const description = String(fd.get('description') || '');
    const priceEth = String(fd.get('price') || '0.01');
    const plaintext = String(fd.get('plaintext') || 'demo content');
    setCreating(true);
    try {
      const enc = await axios.post('/api/encrypt', { plaintext });
      const encryptedCid = enc.data.encrypted;
      const encryptionKeyHash = enc.data.encryptionKeyHash;
      const price = ethers.parseEther(priceEth);
      let overrides: any = {};
      try {
        const est = await contract.publishContent.estimateGas(
          title,
          description,
          encryptedCid,
          encryptionKeyHash,
          ethers.ZeroAddress,
          price
        );
        overrides.gasLimit = addGasBuffer(est);
      } catch {
        overrides.gasLimit = 500000n; // fallback
      }
      const tx = await contract.publishContent(
        title,
        description,
        encryptedCid,
        encryptionKeyHash,
        ethers.ZeroAddress,
        price,
        overrides
      );
      await tx.wait();
      e.currentTarget.reset();
      setShowCreateForm(false);
      await load();
    } finally {
      setCreating(false);
    }
  };

  const handlePurchase = async (contentId: number, price: bigint, paymentToken: string) => {
    if (!contract || !instance || !ethersSigner) return;
    setPurchasing(prev => ({ ...prev, [contentId]: true }));
    try {
      const input = instance.createEncryptedInput(
        contractInfo.address as `0x${string}`,
        ethersSigner.address
      );
      input.add32(1);
      const enc = await input.encrypt();

      const overrides: any = {};
      if (paymentToken === ethers.ZeroAddress) {
        overrides.value = price;
      }

      const gasEst = await contract.purchase.estimateGas(contentId, enc.handles[0], enc.inputProof, overrides);
      overrides.gasLimit = addGasBuffer(gasEst);

      const tx = await contract.purchase(contentId, enc.handles[0], enc.inputProof, overrides);
      await tx.wait();
      await load();
    } finally {
      setPurchasing(prev => ({ ...prev, [contentId]: false }));
    }
  };

  const handleDecrypt = async (contentId: number) => {
    if (!account) return;
    setDecrypting((d) => ({ ...d, [contentId]: '...' }));
    try {
      const r = await axios.post('/api/decrypt', { contentId, userAddress: account });
      setDecrypting((d) => ({ ...d, [contentId]: r.data.plaintext }));
    } catch (e: any) {
      setDecrypting((d) => ({ ...d, [contentId]: e?.response?.data?.error || 'Failed to decrypt' }));
    }
  };

  const [countDecrypting, setCountDecrypting] = useState<Record<number, boolean>>({});
  const [countDecrypted, setCountDecrypted] = useState<Record<number, string | bigint>>({});

  const handleDecryptCount = async (contentId: number) => {
    if (!instance || !ethersSigner || !ethersReadonlyProvider) return;
    setCountDecrypting((m) => ({ ...m, [contentId]: true }));
    try {
      const ro = new Contract(contractInfo.address, contractInfo.abi, ethersReadonlyProvider);
      const handle: string = await ro.getPurchaseCountEnc(contentId);
      if (handle === ethers.ZeroHash) {
        setCountDecrypted((m) => ({ ...m, [contentId]: 0n }));
        return;
      }

      const sig = await FhevmDecryptionSignature.loadOrSign(
        instance,
        [contractInfo.address as `0x${string}`],
        ethersSigner,
        fhevmDecryptionSignatureStorage
      );
      if (!sig) {
        setCountDecrypted((m) => ({ ...m, [contentId]: 'signature failed' }));
        return;
      }
      const res = await instance.userDecrypt(
        [{ handle, contractAddress: contractInfo.address as `0x${string}` }],
        sig.privateKey,
        sig.publicKey,
        sig.signature,
        sig.contractAddresses,
        sig.userAddress,
        sig.startTimestamp,
        sig.durationDays
      );
      setCountDecrypted((m) => ({ ...m, [contentId]: res[handle] as unknown as string | bigint }));
    } finally {
      setCountDecrypting((m) => ({ ...m, [contentId]: false }));
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 via-white to-purple-50">
      {/* Header */}
      <header className="bg-white/80 backdrop-blur-md border-b border-gray-200 sticky top-0 z-50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between items-center h-16">
            <div className="flex items-center space-x-3">
              <div className="bg-gradient-to-r from-blue-600 to-purple-600 p-2 rounded-lg">
                <BookIcon />
              </div>
              <div>
                <h1 className="text-xl font-bold text-gray-900">PayK</h1>
                <p className="text-xs text-gray-500">Decentralized Knowledge Marketplace</p>
              </div>
            </div>
            
            <div className="flex items-center space-x-4">
      {!isConnected ? (
                <button
                  onClick={connect}
                  className="btn-primary flex items-center space-x-2"
                >
                  <WalletIcon />
                  <span>Connect Wallet</span>
                </button>
              ) : (
                <div className="flex items-center space-x-3">
                  <div className="bg-green-100 text-green-800 px-3 py-1 rounded-full text-sm font-medium">
                    Connected: {formatAddress(account!)}
                  </div>
                  <button
                    onClick={() => setShowCreateForm(!showCreateForm)}
                    className="btn-primary flex items-center space-x-2"
                  >
                    <PlusIcon />
                    <span>Create Content</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Hero Section */}
        <div className="text-center mb-12">
          <h2 className="text-4xl font-bold text-gray-900 mb-4">
            Discover Premium Knowledge Content
          </h2>
          <p className="text-xl text-gray-600 max-w-3xl mx-auto">
            A decentralized platform where creators publish encrypted content and users unlock it through secure payments. 
            All transactions are transparent and immutable on the blockchain.
          </p>
        </div>

        {/* Create Content Form */}
        {showCreateForm && account && (
          <div className="card mb-8 animate-slide-up">
            <div className="flex items-center justify-between mb-6">
              <h3 className="text-lg font-semibold text-gray-900">Create New Content</h3>
              <button
                onClick={() => setShowCreateForm(false)}
                className="text-gray-400 hover:text-gray-600"
              >
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>
            
            <form onSubmit={handleCreate} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Title</label>
                <input
                  name="title"
                  placeholder="Enter content title"
                  required
                  className="input-field"
                />
              </div>
              
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Description</label>
                <textarea
                  name="description"
                  placeholder="Brief description of your content"
                  rows={3}
                  className="input-field resize-none"
                />
              </div>
              
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Content</label>
                <textarea
                  name="plaintext"
                  placeholder="Your premium content (will be encrypted)"
                  rows={4}
                  className="input-field resize-none"
                />
              </div>
              
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Price (ETH)</label>
                <input
                  name="price"
                  type="number"
                  step="0.001"
                  placeholder="0.01"
                  defaultValue="0.01"
                  className="input-field"
                />
              </div>
              
              <div className="flex space-x-3 pt-4">
                <button
                  type="submit"
                  disabled={creating}
                  className="btn-primary flex-1 flex items-center justify-center space-x-2"
                >
                  {creating && <LoadingSpinner />}
                  <span>{creating ? 'Publishing...' : 'Publish Content'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowCreateForm(false)}
                  className="btn-secondary"
                >
                  Cancel
                </button>
              </div>
            </form>
          </div>
        )}

        {/* Marketplace Section */}
        <div className="mb-8">
          <div className="flex items-center justify-between mb-6">
            <h3 className="text-2xl font-bold text-gray-900">Knowledge Marketplace</h3>
            <div className="text-sm text-gray-500">
              {loading ? (
                <div className="flex items-center space-x-2">
                  <LoadingSpinner />
                  <span>Loading content...</span>
                </div>
              ) : (
                `${total} content${total !== 1 ? 's' : ''} available`
              )}
            </div>
          </div>

          {/* Content Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {items.map((item) => (
              <div key={item.contentId} className="card group hover:shadow-lg transition-all duration-300">
                <div className="flex items-start justify-between mb-4">
                  <div className="flex-1">
                    <h4 className="font-semibold text-gray-900 mb-2 group-hover:text-blue-600 transition-colors">
                      {item.title}
                    </h4>
                    <p className="text-gray-600 text-sm mb-3 line-clamp-2">
                      {item.description || 'No description provided'}
                    </p>
                  </div>
                  <div className="flex items-center space-x-1 text-gray-400">
                    <LockIcon />
                  </div>
                </div>

                <div className="bg-gray-50 rounded-lg p-3 mb-4">
                  <div className="flex items-center space-x-2 text-sm text-gray-500">
                    <LockIcon />
                    <span>Encrypted Content</span>
                  </div>
                </div>

                <div className="flex items-center justify-between mb-4">
                  <div className="flex items-center space-x-2">
                    <EthIcon />
                    <span className="font-semibold text-gray-900">
                      {formatEth(item.price)} ETH
                    </span>
                  </div>
                  <div className="text-xs text-gray-500">
                    by {formatAddress(item.creator)}
                  </div>
                </div>

                <div className="flex space-x-2">
                  <button
                    onClick={() => handlePurchase(item.contentId, item.price, item.paymentToken)}
                    disabled={purchasing[item.contentId]}
                    className="btn-primary flex-1 flex items-center justify-center space-x-2 text-sm"
                  >
                    {purchasing[item.contentId] && <LoadingSpinner />}
                    <span>{purchasing[item.contentId] ? 'Processing...' : 'Purchase'}</span>
                  </button>
                  <button
                    onClick={() => handleDecrypt(item.contentId)}
                    disabled={!account || decrypting[item.contentId] === '...'}
                    className="btn-secondary flex items-center space-x-2 text-sm"
                  >
                    <UnlockIcon />
                    <span>Decrypt</span>
                  </button>
                  <button
                    onClick={() => handleDecryptCount(item.contentId)}
                    disabled={!isConnected || countDecrypting[item.contentId]}
                    className="btn-secondary flex items-center space-x-2 text-sm"
                  >
                    <UnlockIcon />
                    <span>{countDecrypting[item.contentId] ? 'Decrypting...' : 'Decrypt Count'}</span>
                  </button>
                </div>

                {decrypting[item.contentId] === '...' && (
                  <div className="mt-3 bg-yellow-50 border border-yellow-200 text-yellow-800 text-sm rounded-lg p-3 flex items-center space-x-2">
                    <LoadingSpinner />
                    <span>Decrypting...</span>
                  </div>
                )}

                {typeof decrypting[item.contentId] === 'string' && decrypting[item.contentId] !== '...' && (
                  <div className={`mt-3 text-sm rounded-lg p-3 ${((decrypting[item.contentId] || '').toLowerCase().includes('not unlocked') || (decrypting[item.contentId] || '').toLowerCase().includes('error') || (decrypting[item.contentId] || '').toLowerCase().includes('fail')) ? 'bg-red-50 border border-red-200 text-red-700' : 'bg-green-50 border border-green-200 text-green-700'}`}>
                    <div className="flex items-center space-x-2">
                      <UnlockIcon />
                      <span className="font-medium">{((decrypting[item.contentId] || '').toLowerCase().includes('not unlocked') || (decrypting[item.contentId] || '').toLowerCase().includes('error') || (decrypting[item.contentId] || '').toLowerCase().includes('fail')) ? 'Decrypt failed' : 'Decrypted Content'}</span>
                    </div>
                    <div className="mt-2 break-words">{decrypting[item.contentId]}</div>
                  </div>
                )}

                {countDecrypted[item.contentId] !== undefined && (
                  <div className="mt-3 text-sm rounded-lg p-3 bg-blue-50 border border-blue-200 text-blue-700">
                    <div className="flex items-center space-x-2">
                      <UnlockIcon />
                      <span className="font-medium">Decrypted Purchase Count</span>
                    </div>
                    <div className="mt-2 break-words">{String(countDecrypted[item.contentId])}</div>
                  </div>
                )}

            </div>
          ))}
        </div>

          {items.length === 0 && !loading && (
            <div className="text-center py-12">
              <div className="bg-gray-100 rounded-full w-16 h-16 flex items-center justify-center mx-auto mb-4">
                <BookIcon />
              </div>
              <h3 className="text-lg font-medium text-gray-900 mb-2">No content available yet</h3>
              <p className="text-gray-500 mb-4">Be the first to publish premium content on the platform!</p>
              {account && (
                <button
                  onClick={() => setShowCreateForm(true)}
                  className="btn-primary"
                >
                  Create First Content
                </button>
              )}
            </div>
          )}
        </div>
      </main>

      {/* Footer */}
      <footer className="bg-white border-t border-gray-200 mt-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
          <div className="text-center text-gray-500 text-sm">
            <p>PayK - Decentralized Knowledge Marketplace</p>
            <p className="mt-1">Powered by Ethereum blockchain technology</p>
          </div>
        </div>
      </footer>
    </div>
  );
}


