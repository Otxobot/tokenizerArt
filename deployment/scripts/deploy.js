// Deploys an NFT contract and records its address.
//
//   npx hardhat run scripts/deploy.js --network bscTestnet
//   CONTRACT=TokenizeArt42OnChain npx hardhat run scripts/deploy.js --network bscTestnet
//
// CONTRACT selects the contract: TokenizeArt42 (default, IPFS metadata) or
// TokenizeArt42OnChain (bonus, image + metadata stored on-chain).
//
// The deployer wallet (PRIVATE_KEY in deployment/.env) becomes the contract
// owner, i.e. the only account allowed to mint.
// The result is saved to deployment/deployments/ (see deploymentRecord.js),
// where the verify / mint / show scripts read it to find the contract.

const hre = require("hardhat");
const { selectedContractName, saveDeployment, explorerAddressUrl } = require("./deploymentRecord");

async function main() {
  const { ethers, network } = hre;
  const [deployer] = await ethers.getSigners();
  if (!deployer) throw new Error("No deployer account: set PRIVATE_KEY in deployment/.env");

  const balance = await ethers.provider.getBalance(deployer.address);
  console.log(`Network:  ${network.name} (chainId ${network.config.chainId ?? "local"})`);
  console.log(`Deployer: ${deployer.address} (balance ${ethers.formatEther(balance)})`);

  const contractName = selectedContractName();
  console.log(`Contract: ${contractName}`);
  const factory = await ethers.getContractFactory(contractName);
  const contract = await factory.deploy(deployer.address);
  const deploymentTx = contract.deploymentTransaction();
  console.log(`Deploying... tx ${deploymentTx.hash}`);

  // Wait for a few confirmations on public networks so the explorer has
  // indexed the bytecode before we try to verify it.
  const receipt = await deploymentTx.wait(network.name === "hardhat" || network.name === "localhost" ? 1 : 5);
  const contractAddress = await contract.getAddress();

  const record = {
    network: network.name,
    chainId: Number((await ethers.provider.getNetwork()).chainId),
    contract: contractName,
    address: contractAddress,
    owner: deployer.address,
    deploymentTx: deploymentTx.hash,
    blockNumber: receipt.blockNumber,
    deployedAt: new Date().toISOString(),
  };
  const recordPath = saveDeployment(network.name, record);

  console.log(`\n✔ ${contractName} deployed at ${contractAddress}`);
  console.log(`  name/symbol: ${await contract.name()} / ${await contract.symbol()}`);
  console.log(`  owner:       ${await contract.owner()}`);
  console.log(`  record:      ${recordPath}`);
  const explorerUrl = explorerAddressUrl(network.name, contractAddress);
  if (explorerUrl) console.log(`  explorer:    ${explorerUrl}`);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
