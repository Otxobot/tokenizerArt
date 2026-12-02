// Small helpers shared by the deploy / verify / mint / show scripts to read
// and write the deployment records in deployment/deployments/:
//   <network>.json                  TokenizeArt42 (mandatory, IPFS metadata)
//   <network>.<ContractName>.json   any other contract (e.g. the on-chain bonus)

const fs = require("fs");
const path = require("path");

const DEPLOYMENTS_DIR = path.join(__dirname, "..", "deployments");

/** Contracts the scripts know how to handle. */
const SUPPORTED_CONTRACTS = ["TokenizeArt42", "TokenizeArt42OnChain"];
const DEFAULT_CONTRACT = "TokenizeArt42";

/**
 * Contract selected with the CONTRACT environment variable
 * (default: TokenizeArt42), e.g. CONTRACT=TokenizeArt42OnChain.
 */
function selectedContractName() {
  const contractName = process.env.CONTRACT || DEFAULT_CONTRACT;
  if (!SUPPORTED_CONTRACTS.includes(contractName)) {
    throw new Error(`Unknown CONTRACT "${contractName}". Use one of: ${SUPPORTED_CONTRACTS.join(", ")}`);
  }
  return contractName;
}

/** Block explorer base URLs for the networks we deploy to. */
const EXPLORERS = {
  bscTestnet: "https://testnet.bscscan.com",
};

function deploymentPath(networkName, contractName) {
  const fileName =
    contractName === DEFAULT_CONTRACT ? `${networkName}.json` : `${networkName}.${contractName}.json`;
  return path.join(DEPLOYMENTS_DIR, fileName);
}

function saveDeployment(networkName, record) {
  fs.mkdirSync(DEPLOYMENTS_DIR, { recursive: true });
  const filePath = deploymentPath(networkName, record.contract);
  fs.writeFileSync(filePath, JSON.stringify(record, null, 2) + "\n");
  return path.relative(process.cwd(), filePath);
}

function loadDeployment(networkName, contractName = DEFAULT_CONTRACT) {
  const filePath = deploymentPath(networkName, contractName);
  if (!fs.existsSync(filePath)) {
    throw new Error(
      `No ${contractName} deployment found for network "${networkName}" (${filePath}). Run scripts/deploy.js first.`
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
  selectedContractName,
  saveDeployment,
  loadDeployment,
  explorerAddressUrl,
  explorerTxUrl,
  explorerTokenUrl,
};
