// Mints the "42 - ouroboros" NFT on a deployed contract.
//
//   cd deployment
//   npx hardhat run ../mint/scripts/mint.js --network bscTestnet
//   CONTRACT=TokenizeArt42OnChain npx hardhat run ../mint/scripts/mint.js --network bscTestnet
//
// Optional environment variables:
//   CONTRACT=...          TokenizeArt42 (default) or TokenizeArt42OnChain
//   MINT_TO=0x...         recipient (default: the owner/deployer wallet)
//   TOKEN_URI=ipfs://...  metadata URI, TokenizeArt42 only (default: the
//                         metadata CID recorded in mint/ipfs-cids.json).
//                         The on-chain contract builds its own metadata.
//
// Only the contract owner can mint: the script checks this before sending
// the transaction, so a wrong wallet fails with a clear message.

const fs = require("fs");
const path = require("path");
const hre = require("hardhat");
const {
  selectedContractName,
  loadDeployment,
  explorerTxUrl,
  explorerTokenUrl,
} = require("../../deployment/scripts/deploymentRecord");

const CID_RECORD_PATH = path.join(__dirname, "..", "ipfs-cids.json");

function defaultTokenUri() {
  if (!fs.existsSync(CID_RECORD_PATH)) {
    throw new Error("mint/ipfs-cids.json not found: run uploadToIpfs.js first or set TOKEN_URI.");
  }
  return JSON.parse(fs.readFileSync(CID_RECORD_PATH, "utf8")).metadata.uri;
}

async function main() {
  const { ethers, network } = hre;
  const contractName = selectedContractName();
  const isOnChain = contractName === "TokenizeArt42OnChain";
  const deployment = loadDeployment(network.name, contractName);
  const [signer] = await ethers.getSigners();
  const nft = await ethers.getContractAt(contractName, deployment.address, signer);

  const recipient = process.env.MINT_TO || signer.address;
  if (!ethers.isAddress(recipient)) throw new Error(`MINT_TO is not a valid address: ${recipient}`);
  const tokenUri = isOnChain ? null : process.env.TOKEN_URI || defaultTokenUri();
  if (tokenUri && !tokenUri.startsWith("ipfs://")) throw new Error(`TOKEN_URI must be an ipfs:// URI: ${tokenUri}`);

  const contractOwner = await nft.owner();
  if (contractOwner.toLowerCase() !== signer.address.toLowerCase()) {
    throw new Error(`Only the contract owner (${contractOwner}) can mint; current wallet is ${signer.address}.`);
  }

  console.log(`Contract:  ${contractName} ${deployment.address} (${network.name})`);
  console.log(`Recipient: ${recipient}`);
  console.log(`Token URI: ${tokenUri ?? "generated on-chain by the contract"}`);

  const tx = isOnChain ? await nft.mint(recipient) : await nft.mint(recipient, tokenUri);
  console.log(`Minting... tx ${tx.hash}`);
  const receipt = await tx.wait();

  // Read the id of the new token from the ArtMinted event.
  const mintedEvent = receipt.logs
    .map((log) => {
      try {
        return nft.interface.parseLog(log);
      } catch {
        return null;
      }
    })
    .find((parsed) => parsed && parsed.name === "ArtMinted");
  const tokenId = mintedEvent.args.tokenId;

  console.log(`\n✔ Minted token #${tokenId}`);
  console.log(`  ownerOf(${tokenId}) = ${await nft.ownerOf(tokenId)}`);
  const mintedUri = await nft.tokenURI(tokenId);
  console.log(`  tokenURI(${tokenId}) = ${mintedUri.length > 90 ? `${mintedUri.slice(0, 90)}... (${mintedUri.length} chars)` : mintedUri}`);
  const txUrl = explorerTxUrl(network.name, tx.hash);
  if (txUrl) console.log(`  transaction: ${txUrl}`);
  const tokenUrl = explorerTokenUrl(network.name, deployment.address, tokenId);
  if (tokenUrl) console.log(`  token page:  ${tokenUrl}`);
}

main().catch((error) => {
  console.error(`\n✖ ${error.shortMessage || error.message}`);
  process.exitCode = 1;
});
