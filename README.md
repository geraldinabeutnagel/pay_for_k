## PayK — Decentralized Knowledge Marketplace (FHEVM-enabled)

PayK is a full-stack demo DApp that lets creators publish encrypted premium content and users unlock it by paying on-chain. It showcases Fully Homomorphic Encryption (FHE) primitives via the FHEVM stack:

- Smart contract `PayK.sol` maintains a registry of content and prices and tracks an encrypted purchase counter per content using FHE handles.
- Frontend (React + Vite) connects with MetaMask and the FHEVM Relayer SDK to create encrypted inputs and decrypt on-chain FHE values client-side.
- Backend (Express) provides simple mock APIs to “encrypt/decrypt” content for the demo, and verifies unlock status on-chain before decrypting.


### Repository layout

- `contracts/` — Solidity sources (`PayK.sol`).
- `scripts/` — deployment script (`deploy-and-export.js`).
- `artifacts/`, `cache/` — Hardhat build outputs (auto-generated).
- `backend/` — Express server for demo encryption/decryption endpoints.
- `frontend/` — React app (Vite + Tailwind) consuming the contract and FHEVM.
- `shared/` — Contract address and ABI exported for both FE/BE after deploy.


### Prerequisites

- Node.js ≥ 18 (recommended LTS) and npm ≥ 9
- MetaMask browser extension
- A local Ethereum JSON-RPC endpoint (Hardhat node in this guide)


### Install dependencies

Run installs separately for root, frontend, and backend:

```bash
# at repo root
npm install

# frontend
cd frontend && npm install

# backend
cd ../backend && npm install
```


### Start a local blockchain (Hardhat)

In one terminal at the repository root:

```bash
npm run node
```

This starts Hardhat at `http://127.0.0.1:8545` with chainId `31337`. The terminal will print funded test accounts and private keys.


### Deploy the contract and export ABIs

In a second terminal at the repository root (while the node is running):

```bash
npm run deploy:local
```

This will:
- Compile and deploy `PayK.sol` to the local chain
- Export `shared/contract.json` (address, chainId) and `shared/PayK.abi.json`
- Export `frontend/src/contracts/PayK.json` (address, chainId, abi) for the UI


### Configure and run the backend API

Backend reads RPC URL and port from environment variables (defaults shown):

```bash
# backend/.env (optional)
RPC_URL=http://127.0.0.1:8545
PORT=4000
```

Start the backend in a third terminal:

```bash
# from repo root
npm run backend
# or
cd backend && npm run dev
```

Health check: `GET http://localhost:4000/api/health` → `{ ok: true }`


### Run the frontend

`frontend/vite.config.ts` proxies `/api` to `http://localhost:4000`, so the UI can call the backend transparently.

Start the UI in a fourth terminal:

```bash
# from repo root
npm run frontend
# or
cd frontend && npm run dev
```

Open the app at: `http://localhost:5173`


### Connect MetaMask (local Hardhat)

1. Add a network in MetaMask:
   - Network name: Localhost 8545 (Hardhat)
   - RPC URL: `http://127.0.0.1:8545`
   - Chain ID: `31337`
   - Currency symbol: `ETH`
2. Import one of the private keys printed by `npm run node` to get a funded test account.
3. Switch to the local network before using the app.


### Using the app (happy path)

1. Click “Connect Wallet”.
2. Click “Create Content”, fill in title/description/content, set a price (ETH), and publish.
3. Your item appears in the marketplace grid.
4. Another account can click “Purchase” to pay and unlock.
5. Click “Decrypt” to fetch plaintext via the backend (which checks on-chain unlock status).
6. Click “Decrypt Count” to request a client-side decryption of the encrypted purchase counter using the FHEVM Relayer SDK. The number is never stored in plaintext on-chain.


### How FHE is used here

- The contract stores an encrypted purchase counter per content: `mapping(uint256 => euint32)`.
- On purchase, the frontend creates an encrypted input (value = 1) with the FHEVM SDK and sends it to the contract.
- The contract updates the encrypted counter with FHE add, and grants decryption permissions to the caller for that handle.
- The frontend uses the Relayer SDK to decrypt the handle client-side when requested.


### Common commands

```bash
# compile contracts
npm run compile

# run tests
npm test

# clean build artifacts and node_modules (root + FE + BE)
npm run clean
```


### Troubleshooting

- Contract address not found / 404 from backend:
  - Ensure you ran `npm run deploy:local` after starting the node.
  - Confirm `shared/contract.json` and `frontend/src/contracts/PayK.json` exist.
- Wallet connected to wrong chain:
  - Switch MetaMask to chainId `31337` (localhost Hardhat).
- Frontend cannot reach `/api/*`:
  - Make sure backend is running at `http://localhost:4000`.
  - Vite dev server proxies `/api` by default; restart FE after backend starts if needed.
- “relayerSDK not available” or decryption fails:
  - Check network access to the Relayer SDK CDN.
  - Reload the page after your wallet connects; ensure the UI shows the correct chain.
- Hardhat node restarted:
  - The in-memory chain resets. Redeploy with `npm run deploy:local` so addresses are refreshed in `shared/` and `frontend/src/contracts/`.


### Notes and next steps

- The `purchase` flow supports either native ETH (address(0)) or ERC-20 tokens; the UI path in this demo uses native ETH.
- To target a public testnet (e.g., Sepolia), add a network to `hardhat.config.js`, fund an account, deploy with `npx hardhat run --network <name> scripts/deploy-and-export.js`, and update the frontend FHEVM config accordingly.


### License

MIT


