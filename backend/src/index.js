/* eslint-disable no-console */
const express = require('express');
const cors = require('cors');
const morgan = require('morgan');
const fs = require('fs');
const path = require('path');
const { ethers } = require('ethers');
require('dotenv').config();

const app = express();
app.use(cors());
app.use(express.json({ limit: '1mb' }));
app.use(morgan('dev'));

const PORT = process.env.PORT || 4000;
const RPC_URL = process.env.RPC_URL || 'http://127.0.0.1:8545';

const sharedDir = path.join(__dirname, '..', '..', 'shared');
const contractInfoPath = path.join(sharedDir, 'contract.json');
const contractAbiPath = path.join(sharedDir, 'PayK.abi.json');

let contractInfo = null;
let contractAbi = null;

if (fs.existsSync(contractInfoPath)) {
  contractInfo = JSON.parse(fs.readFileSync(contractInfoPath, 'utf8'));
}
if (fs.existsSync(contractAbiPath)) {
  contractAbi = JSON.parse(fs.readFileSync(contractAbiPath, 'utf8'));
}

const provider = new ethers.JsonRpcProvider(RPC_URL);
let contract = null;

async function initContract() {
  if (!contractInfo || !contractAbi) {
    console.warn('shared/contract.json or shared/PayK.abi.json not found. Deploy the contract first.');
    return;
  }
  contract = new ethers.Contract(contractInfo.address, contractAbi, provider);
}

initContract();

app.get('/api/health', (_req, res) => {
  res.json({ ok: true });
});

app.get('/api/contract-info', (_req, res) => {
  if (!contractInfo) return res.status(404).json({ error: 'Contract not deployed yet' });
  return res.json(contractInfo);
});

// Very simple mock hashing function
function simpleHash(input) {
  const base = Buffer.from(String(input)).toString('base64');
  return `hash_${base.slice(0, 16)}`;
}

app.post('/api/encrypt', (req, res) => {
  const { plaintext } = req.body || {};
  if (!plaintext) return res.status(400).json({ error: 'plaintext is required' });
  const encrypted = `ENC(${plaintext})`;
  const encryptionKeyHash = simpleHash(`key:${plaintext}`);
  return res.json({ encrypted, encryptionKeyHash });
});

app.post('/api/decrypt', async (req, res) => {
  try {
    const { contentId, userAddress } = req.body || {};
    if (!contract) return res.status(500).json({ error: 'Contract not initialized' });
    if (!contentId || !userAddress) return res.status(400).json({ error: 'contentId and userAddress are required' });

    const unlocked = await contract.hasUnlocked(contentId, userAddress);
    if (!unlocked) return res.status(403).json({ error: 'Not unlocked' });

    const result = await contract.getContentPublic(contentId);
    const encrypted = result[3];
    let plaintext = encrypted;
    if (typeof encrypted === 'string' && encrypted.startsWith('ENC(') && encrypted.endsWith(')')) {
      plaintext = encrypted.substring(4, encrypted.length - 1);
    } else {
      plaintext = `DECRYPTED(${encrypted})`;
    }
    return res.json({ plaintext });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: 'Internal error' });
  }
});

app.listen(PORT, () => {
  console.log(`Backend listening on http://localhost:${PORT}`);
});


