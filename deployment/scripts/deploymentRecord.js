// Small helpers shared by the deploy / verify / mint / show scripts to read
// and write deployment/deployments/<network>.json.

const fs = require("fs");
const path = require("path");

const DEPLOYMENTS_DIR = path.join(__dirname, "..", "deployments");

/** Block explorer base URLs for the networks we deploy to. */
const EXPLORERS = {
  bscTestnet: "https://testnet.bscscan.com",
};

function deploymentPath(networkName) {
  return path.join(DEPLOYMENTS_DIR, `${networkName}.json`);
}

function saveDeployment(networkName, record) {
  fs.mkdirSync(DEPLOYMENTS_DIR, { recursive: true });
  const filePath = deploymentPath(networkName);
  fs.writeFileSync(filePath, JSON.stringify(record, null, 2) + "\n");
  return path.relative(process.cwd(), filePath);
}

function loadDeployment(networkName) {
  const filePath = deploymentPath(networkName);
  if (!fs.existsSync(filePath)) {
    throw new Error(
      `No deployment found for network "${networkName}" (${filePath}). Run scripts/deploy.js first.`
    );
  }
  return JSON.parse(fs.readFileSync(filePath, "utf8"));
}

function explorerAddressUrl(networkName, address) {
  return EXPLORERS[networkName] ? `${EXPLORERS[networkName]}/address/${address}` : null;
}

function explorerTxUrl(networkName, txHash) {
  return EXPLORERS[networkName] ? `${EXPLORERS[networkName]}/tx/${txHash}` : null;
}

function explorerTokenUrl(networkName, address, tokenId) {
  return EXPLORERS[networkName] ? `${EXPLORERS[networkName]}/nft/${address}/${tokenId}` : null;
}

module.exports = {
  saveDeployment,
  loadDeployment,
  explorerAddressUrl,
  explorerTxUrl,
  explorerTokenUrl,
};
