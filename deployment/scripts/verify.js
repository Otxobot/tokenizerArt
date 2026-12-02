// Verifies (publishes the source code of) a deployed NFT contract
// on the block explorer, so anyone can read the code and call its functions
// (ownerOf, tokenURI, ...) from the explorer's "Read Contract" tab.
//
//   npx hardhat run scripts/verify.js --network bscTestnet
//   CONTRACT=TokenizeArt42OnChain npx hardhat run scripts/verify.js --network bscTestnet
//
// Requires ETHERSCAN_API_KEY in deployment/.env (Etherscan API v2 key, which
// also covers testnet.bscscan.com).

const hre = require("hardhat");
const { selectedContractName, loadDeployment, explorerAddressUrl } = require("./deploymentRecord");

async function main() {
  const { network } = hre;
  if (!process.env.ETHERSCAN_API_KEY) {
    throw new Error("ETHERSCAN_API_KEY is missing in deployment/.env");
  }
  const deployment = loadDeployment(network.name, selectedContractName());
  console.log(`Verifying ${deployment.contract} at ${deployment.address} on ${network.name}...`);

  try {
    await hre.run("verify:verify", {
      address: deployment.address,
      contract: `code/contracts/${deployment.contract}.sol:${deployment.contract}`,
      constructorArguments: [deployment.owner],
    });
  } catch (error) {
    if (!/already verified/i.test(error.message)) throw error;
    console.log("Contract is already verified.");
  }
  console.log(`✔ Source code published: ${explorerAddressUrl(network.name, deployment.address)}#code`);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
