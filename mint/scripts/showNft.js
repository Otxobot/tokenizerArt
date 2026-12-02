// Shows everything about a minted NFT, straight from the blockchain + IPFS:
// who owns it (ownerOf), its metadata, and a link to display the image.
//
//   cd deployment
//   npx hardhat run ../mint/scripts/showNft.js --network bscTestnet
//   CONTRACT=TokenizeArt42OnChain npx hardhat run ../mint/scripts/showNft.js --network bscTestnet
//
// Optional environment variables:
//   CONTRACT=...  TokenizeArt42 (default) or TokenizeArt42OnChain
//   TOKEN_ID=1    token to inspect (default: 1)
//
// For the on-chain contract, the metadata and image are decoded from the
// data: URI returned by tokenURI, and the image is saved to
// mint/output/<contract>-<tokenId>.svg so it can be opened in a browser.

const fs = require("fs");
const path = require("path");
const hre = require("hardhat");
const {
  selectedContractName,
  loadDeployment,
  explorerAddressUrl,
  explorerTokenUrl,
} = require("../../deployment/scripts/deploymentRecord");

// Public IPFS gateways, tried in order (they sometimes rate-limit or time out).
const IPFS_GATEWAYS = [
  "https://gateway.pinata.cloud/ipfs/",
  "https://ipfs.io/ipfs/",
  "https://dweb.link/ipfs/",
];

/** Turns ipfs://<cid> into an https:// URL any browser can open. */
const ipfsToHttp = (uri, gateway = IPFS_GATEWAYS[0]) => uri.replace(/^ipfs:\/\//, gateway);

const OUTPUT_DIR = path.join(__dirname, "..", "output");

/** Decodes a base64 data: URI (used by the on-chain contract). */
function decodeBase64DataUri(uri) {
  const match = uri.match(/^data:([^;,]+);base64,(.*)$/s);
  if (!match) throw new Error(`Unsupported data URI: ${uri.slice(0, 40)}...`);
  return { mimeType: match[1], content: Buffer.from(match[2], "base64").toString("utf8") };
}

/** Fetches the metadata JSON from the first gateway that answers. */
async function fetchMetadata(tokenUri) {
  const failures = [];
  for (const gateway of IPFS_GATEWAYS) {
    try {
      const response = await fetch(ipfsToHttp(tokenUri, gateway), { signal: AbortSignal.timeout(30_000) });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      return await response.json();
    } catch (error) {
      failures.push(`${new URL(gateway).host}: ${error.message}`);
    }
  }
  console.warn(`  (could not fetch metadata from IPFS - ${failures.join(", ")})`);
  return null;
}

async function main() {
  const { ethers, network } = hre;
  const contractName = selectedContractName();
  const deployment = loadDeployment(network.name, contractName);
  const nft = await ethers.getContractAt(contractName, deployment.address);
  const tokenId = BigInt(process.env.TOKEN_ID || "1");

  console.log("=== Contract ===");
  console.log(`  contract:      ${contractName}`);
  console.log(`  address:       ${deployment.address} (${network.name})`);
  console.log(`  name / symbol: ${await nft.name()} / ${await nft.symbol()}`);
  console.log(`  artist:        ${await nft.ARTIST()}`);
  console.log(`  contract owner (can mint): ${await nft.owner()}`);
  console.log(`  minted: ${await nft.totalMinted()} / ${await nft.MAX_SUPPLY()}`);
  const contractUrl = explorerAddressUrl(network.name, deployment.address);
  if (contractUrl) console.log(`  explorer:      ${contractUrl}`);

  console.log(`\n=== Token #${tokenId} ===`);
  if (tokenId < 1n || tokenId > (await nft.totalMinted())) {
    throw new Error(`Token #${tokenId} does not exist (minted tokens: 1..${await nft.totalMinted()}).`);
  }
  const tokenOwner = await nft.ownerOf(tokenId);
  const tokenUri = await nft.tokenURI(tokenId);
  console.log(`  ownerOf(${tokenId}):   ${tokenOwner}`);
  console.log(`  balanceOf(owner): ${await nft.balanceOf(tokenOwner)}`);
  const isDataUri = tokenUri.startsWith("data:");
  console.log(
    `  tokenURI(${tokenId}):  ${isDataUri ? `${tokenUri.slice(0, 60)}... (${tokenUri.length} chars, on-chain)` : tokenUri}`
  );
  const tokenUrl = explorerTokenUrl(network.name, deployment.address, tokenId);
  if (tokenUrl) console.log(`  explorer:    ${tokenUrl}`);

  const metadata = isDataUri ? JSON.parse(decodeBase64DataUri(tokenUri).content) : await fetchMetadata(tokenUri);
  if (metadata) {
    console.log(`\n=== Metadata (${isDataUri ? "decoded from the on-chain data URI" : "from IPFS"}) ===`);
    console.log(`  name:   ${metadata.name}`);
    console.log(`  artist: ${metadata.artist}`);
    console.log(`  description: ${metadata.description}`);
    for (const attribute of metadata.attributes || []) {
      console.log(`  - ${attribute.trait_type}: ${attribute.value}`);
    }
    console.log("\n=== Display the NFT ===");
    if (metadata.image.startsWith("data:")) {
      // On-chain image: save it to a file that any browser can open.
      const image = decodeBase64DataUri(metadata.image);
      fs.mkdirSync(OUTPUT_DIR, { recursive: true });
      const imagePath = path.join(OUTPUT_DIR, `${contractName}-${tokenId}.svg`);
      fs.writeFileSync(imagePath, image.content);
      console.log(`  image (${image.mimeType}, ${image.content.length} bytes, read from the contract)`);
      console.log(`  saved to:  ${imagePath}`);
    } else {
      console.log(`  image:     ${ipfsToHttp(metadata.image)}`);
      if (metadata.image_svg) console.log(`  image SVG: ${ipfsToHttp(metadata.image_svg)}`);
    }
  }
}

main().catch((error) => {
  console.error(`\n✖ ${error.shortMessage || error.message}`);
  process.exitCode = 1;
});
