/* eslint-disable no-console */
const fs = require('fs');
const path = require('path');
const hre = require('hardhat');

async function main() {
  await hre.run('compile');

  const PayK = await hre.ethers.getContractFactory('PayK');
  const payK = await PayK.deploy();
  await payK.waitForDeployment();

  const address = await payK.getAddress();
  const network = await hre.ethers.provider.getNetwork();
  const chainId = Number(network.chainId);

  console.log('PayK deployed to:', address, 'on chainId', chainId);

  const artifact = await hre.artifacts.readArtifact('PayK');

  const sharedDir = path.join(__dirname, '..', 'shared');
  const feContractDir = path.join(__dirname, '..', 'frontend', 'src', 'contracts');

  fs.mkdirSync(sharedDir, { recursive: true });
  fs.mkdirSync(feContractDir, { recursive: true });

  const info = { name: 'PayK', address, chainId };

  fs.writeFileSync(path.join(sharedDir, 'contract.json'), JSON.stringify(info, null, 2));
  fs.writeFileSync(path.join(sharedDir, 'PayK.abi.json'), JSON.stringify(artifact.abi, null, 2));

  fs.writeFileSync(
    path.join(feContractDir, 'PayK.json'),
    JSON.stringify({ address, chainId, abi: artifact.abi }, null, 2)
  );

  console.log('Exported ABI and address to shared/ and frontend/src/contracts/.');
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});


