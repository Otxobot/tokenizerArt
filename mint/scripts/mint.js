// Mints the "42 - ouroboros" NFT on the deployed TokenizeArt42 contract.
//
//   cd deployment
//   npx hardhat run ../mint/scripts/mint.js --network bscTestnet
//
// Optional environment variables:
//   MINT_TO=0x...         recipient (default: the owner/deployer wallet)
//   TOKEN_URI=ipfs://...  metadata URI (default: the metadata CID recorded in
//                         mint/ipfs-cids.json by uploadToIpfs.js)
//
// Only the contract owner can mint: the script checks this before sending
// the transaction, so a wrong wallet fails with a clear message.

const fs = require("fs");
const path = require("path");
const hre = require("hardhat");
const {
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
  const deployment = loadDeployment(network.name);
  const [signer] = await ethers.getSigners();
  const nft = await ethers.getContractAt("TokenizeArt42", deployment.address, signer);

  const recipient = process.env.MINT_TO || signer.address;
  const tokenUri = process.env.TOKEN_URI || defaultTokenUri();
  if (!ethers.isAddress(recipient)) throw new Error(`MINT_TO is not a valid address: ${recipient}`);
  if (!tokenUri.startsWith("ipfs://")) throw new Error(`TOKEN_URI must be an ipfs:// URI: ${tokenUri}`);

  const contractOwner = await nft.owner();
  if (contractOwner.toLowerCase() !== signer.address.toLowerCase()) {
    throw new Error(`Only the contract owner (${contractOwner}) can mint; current wallet is ${signer.address}.`);
  }

  console.log(`Contract:  ${deployment.address} (${network.name})`);
  console.log(`Recipient: ${recipient}`);
  console.log(`Token URI: ${tokenUri}`);

  const tx = await nft.mint(recipient, tokenUri);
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
  console.log(`  tokenURI(${tokenId}) = ${await nft.tokenURI(tokenId)}`);
  const txUrl = explorerTxUrl(network.name, tx.hash);
  if (txUrl) console.log(`  transaction: ${txUrl}`);
  const tokenUrl = explorerTokenUrl(network.name, deployment.address, tokenId);
  if (tokenUrl) console.log(`  token page:  ${tokenUrl}`);
}

main().catch((error) => {
  console.error(`\n✖ ${error.shortMessage || error.message}`);
  process.exitCode = 1;
});
