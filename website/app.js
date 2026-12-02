// TokenizeArt42 minting website.
//
// - Reads the contracts directly from the blockchain through a public RPC, so
//   the gallery, contract info and ownerOf lookup work WITHOUT a wallet.
// - Uses MetaMask (window.ethereum) only to sign transactions (mint).
// - Contract addresses come from the deployment records written by
//   deployment/scripts/deploy.js (served by website/server.js).
//
// Security notes:
// - Only the contract owner can mint: the contract enforces it, and the page
//   also checks it first to show a clear message instead of a failed tx.
// - Metadata comes from the blockchain / IPFS and is treated as untrusted:
//   it is only ever inserted with textContent (never innerHTML), and image
//   URLs are restricted to ipfs://, https:// and data:image/ URIs.

/* global ethers */
"use strict";

// ---------------------------------------------------------------------------
// Configuration
// ---------------------------------------------------------------------------

const NETWORKS = {
  bscTestnet: {
    label: "BSC Testnet",
    chainId: 97,
    rpcUrl: "https://data-seed-prebsc-1-s1.bnbchain.org:8545",
    explorerUrl: "https://testnet.bscscan.com",
    currency: { name: "Test BNB", symbol: "tBNB", decimals: 18 },
    deploymentPrefix: "bscTestnet",
  },
  localhost: {
    label: "Local chain",
    chainId: 31337,
    rpcUrl: "http://127.0.0.1:8545",
    explorerUrl: null,
    currency: { name: "Ether", symbol: "ETH", decimals: 18 },
    deploymentPrefix: "localhost",
  },
};

const COLLECTIONS = {
  TokenizeArt42: {
    label: "IPFS",
    expectedName: "TokenizeArt42",
    description: "Image and metadata stored on IPFS",
    mintTakesUri: true,
    deployScript: "deploy",
  },
  TokenizeArt42OnChain: {
    label: "On-chain",
    expectedName: "TokenizeArt42 OnChain",
    description: "Image and metadata stored on-chain",
    mintTakesUri: false,
    deployScript: "onchain:deploy",
  },
};

// Human-readable ABI: only the functions, events and errors the page uses.
const COMMON_ABI = [
  "function name() view returns (string)",
  "function symbol() view returns (string)",
  "function owner() view returns (address)",
  "function ARTIST() view returns (string)",
  "function MAX_SUPPLY() view returns (uint256)",
  "function totalMinted() view returns (uint256)",
  "function ownerOf(uint256 tokenId) view returns (address)",
  "function tokenURI(uint256 tokenId) view returns (string)",
  "event Transfer(address indexed from, address indexed to, uint256 indexed tokenId)",
  "error OwnableUnauthorizedAccount(address account)",
  "error MaxSupplyReached()",
  "error EmptyMetadataURI()",
  "error ERC721InvalidReceiver(address receiver)",
  "error ERC721NonexistentToken(uint256 tokenId)",
];
const ABIS = {
  TokenizeArt42: [...COMMON_ABI, "function mint(address recipient, string metadataURI) returns (uint256)"],
  TokenizeArt42OnChain: [...COMMON_ABI, "function mint(address recipient) returns (uint256)"],
};

// Public IPFS gateways, tried in order.
const IPFS_GATEWAYS = ["https://gateway.pinata.cloud/ipfs/", "https://ipfs.io/ipfs/", "https://dweb.link/ipfs/"];

// Friendly messages for the contract's custom errors.
const ERROR_MESSAGES = {
  OwnableUnauthorizedAccount: "Only the contract owner can mint.",
  MaxSupplyReached: "The collection is complete: all 42 tokens have been minted.",
  EmptyMetadataURI: "The token URI cannot be empty.",
  ERC721InvalidReceiver: "This recipient cannot receive NFTs.",
  ERC721NonexistentToken: "This token does not exist.",
};

// ---------------------------------------------------------------------------
// State
// ---------------------------------------------------------------------------

const state = {
  networkKey: loadPreference("networkKey", "bscTestnet", NETWORKS),
  collectionKey: loadPreference("collectionKey", "TokenizeArt42", COLLECTIONS),
  deployment: null, // deployment record of the selected contract, or null
  readContract: null, // contract connected to the public RPC (read-only)
  contractOwner: null,
  account: null, // connected wallet address
  walletChainId: null,
  defaultTokenUri: "",
  loadId: 0, // ignores results of outdated loads when the selection changes
};

const elements = {
  networkSelector: document.getElementById("network-selector"),
  collectionSelector: document.getElementById("collection-selector"),
  connectButton: document.getElementById("connect-button"),
  walletStatus: document.getElementById("wallet-status"),
  contractInfo: document.getElementById("contract-info"),
  mintForm: document.getElementById("mint-form"),
  mintRecipient: document.getElementById("mint-recipient"),
  mintUriField: document.getElementById("mint-uri-field"),
  mintUri: document.getElementById("mint-uri"),
  mintHint: document.getElementById("mint-hint"),
  mintButton: document.getElementById("mint-button"),
  mintStatus: document.getElementById("mint-status"),
  lookupForm: document.getElementById("lookup-form"),
  lookupTokenId: document.getElementById("lookup-token-id"),
  lookupResult: document.getElementById("lookup-result"),
  gallery: document.getElementById("gallery"),
  refreshButton: document.getElementById("refresh-button"),
};

// ---------------------------------------------------------------------------
// Small helpers
// ---------------------------------------------------------------------------

/** Creates a DOM element. Text is always set with textContent (XSS-safe). */
function createElement(tag, { className, text, attributes } = {}, children = []) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  for (const [name, value] of Object.entries(attributes || {})) element.setAttribute(name, value);
  for (const child of children) if (child) element.append(child);
  return element;
}

function externalLink(href, text) {
  return createElement("a", { text, attributes: { href, target: "_blank", rel: "noopener" } });
}

const shortenAddress = (address) => `${address.slice(0, 6)}…${address.slice(-4)}`;

function loadPreference(key, fallback, allowedValues) {
  // A URL parameter wins (e.g. ?network=localhost&collection=TokenizeArt42OnChain),
  // so a given view can be shared as a link.
  const urlValue = new URLSearchParams(location.search).get(key.replace("Key", ""));
  if (urlValue && urlValue in allowedValues) return urlValue;
  try {
    const value = localStorage.getItem(`tokenizeart42.${key}`);
    return value && value in allowedValues ? value : fallback;
  } catch {
    return fallback; // storage can be unavailable (private mode, blocked cookies...)
  }
}

function savePreference(key, value) {
  try {
    localStorage.setItem(`tokenizeart42.${key}`, value);
  } catch {
    /* not critical */
  }
}

const currentNetwork = () => NETWORKS[state.networkKey];
const currentCollection = () => COLLECTIONS[state.collectionKey];

function explorerLink(kind, value) {
  const { explorerUrl } = currentNetwork();
  return explorerUrl ? `${explorerUrl}/${kind}/${value}` : null;
}

/** Returns an https:// URL for an ipfs:// URI (or the URI itself otherwise). */
function ipfsToHttp(uri, gatewayIndex = 0) {
  return uri.startsWith("ipfs://") ? IPFS_GATEWAYS[gatewayIndex] + uri.slice("ipfs://".length) : uri;
}

/** Only allow image sources we know are safe to put in an <img>. */
function isSafeImageSource(uri) {
  return typeof uri === "string" && /^(ipfs:\/\/|https:\/\/|data:image\/)/.test(uri);
}

/** Decodes a `data:<type>;base64,<payload>` URI to a UTF-8 string. */
function decodeBase64DataUri(uri) {
  const match = uri.match(/^data:[^;,]+;base64,(.*)$/s);
  if (!match) throw new Error("Unsupported data URI");
  const bytes = Uint8Array.from(atob(match[1]), (character) => character.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}

/** Loads token metadata from an on-chain data: URI or from IPFS. */
async function loadMetadata(tokenUri) {
  if (tokenUri.startsWith("data:")) return JSON.parse(decodeBase64DataUri(tokenUri));
  for (let gatewayIndex = 0; gatewayIndex < IPFS_GATEWAYS.length; gatewayIndex++) {
    try {
      const response = await fetch(ipfsToHttp(tokenUri, gatewayIndex), { signal: AbortSignal.timeout(20000) });
      if (response.ok) return await response.json();
    } catch {
      /* try the next gateway */
    }
  }
  throw new Error("Metadata unavailable on IPFS gateways");
}

/** Turns any ethers / wallet error into a short, human-readable message. */
function describeError(error) {
  if (error?.code === "ACTION_REJECTED" || error?.code === 4001) return "Transaction rejected in the wallet.";
  const revertName = error?.revert?.name;
  if (revertName && ERROR_MESSAGES[revertName]) return ERROR_MESSAGES[revertName];
  if (error?.code === "INSUFFICIENT_FUNDS") {
    return `Not enough ${currentNetwork().currency.symbol} to pay for gas.`;
  }
  return error?.shortMessage || error?.message || String(error);
}

function showStatus(element, kind, content) {
  element.hidden = false;
  element.className = `status is-${kind}`;
  element.replaceChildren(...(Array.isArray(content) ? content : [content]));
}

// ---------------------------------------------------------------------------
// Network / collection selectors
// ---------------------------------------------------------------------------

function renderSelector(container, options, selectedKey, onSelect) {
  container.replaceChildren(
    ...Object.entries(options).map(([key, option]) => {
      const button = createElement("button", {
        text: option.label,
        attributes: {
          type: "button",
          role: "radio",
          "aria-checked": String(key === selectedKey),
          title: option.description || option.label,
        },
      });
      button.addEventListener("click", () => onSelect(key));
      return button;
    })
  );
}

function renderSelectors() {
  renderSelector(elements.networkSelector, NETWORKS, state.networkKey, (key) => {
    state.networkKey = key;
    savePreference("networkKey", key);
    renderSelectors();
    loadCollection();
  });
  renderSelector(elements.collectionSelector, COLLECTIONS, state.collectionKey, (key) => {
    state.collectionKey = key;
    savePreference("collectionKey", key);
    renderSelectors();
    loadCollection();
  });
}

// ---------------------------------------------------------------------------
// Loading the selected contract
// ---------------------------------------------------------------------------

async function fetchDeploymentRecord() {
  const prefix = currentNetwork().deploymentPrefix;
  const fileName =
    state.collectionKey === "TokenizeArt42" ? `${prefix}.json` : `${prefix}.${state.collectionKey}.json`;
  const response = await fetch(`data/deployments/${fileName}`, { cache: "no-store" });
  return response.ok ? response.json() : null;
}

/** Loads everything about the selected network + collection. */
async function loadCollection() {
  const loadId = ++state.loadId;
  const isOutdated = () => loadId !== state.loadId;

  state.deployment = null;
  state.readContract = null;
  state.contractOwner = null;
  elements.contractInfo.replaceChildren(createElement("p", { className: "muted", text: "Loading…" }));
  elements.gallery.replaceChildren();
  elements.lookupResult.hidden = true;
  elements.mintStatus.hidden = true;
  updateMintForm();

  const deployment = await fetchDeploymentRecord().catch(() => null);
  if (isOutdated()) return;
  if (!deployment) {
    renderNotDeployed();
    return;
  }

  const network = currentNetwork();
  const provider = new ethers.JsonRpcProvider(network.rpcUrl, network.chainId, { staticNetwork: true });
  const contract = new ethers.Contract(deployment.address, ABIS[state.collectionKey], provider);

  try {
    const [name, symbol, owner, artist, totalMinted, maxSupply] = await Promise.all([
      contract.name(),
      contract.symbol(),
      contract.owner(),
      contract.ARTIST(),
      contract.totalMinted(),
      contract.MAX_SUPPLY(),
    ]);
    if (isOutdated()) return;
    if (name !== currentCollection().expectedName) {
      // The record points to another contract: typically a local chain that
      // was restarted (it starts empty and reuses the same addresses).
      throw new Error(`The deployment record is outdated (found "${name}" at ${deployment.address}).`);
    }

    state.deployment = deployment;
    state.readContract = contract;
    state.contractOwner = owner;
    renderContractInfo({ name, symbol, owner, artist, totalMinted, maxSupply });
    updateMintForm();
    await renderGallery(contract, Number(totalMinted), isOutdated);
  } catch (error) {
    if (isOutdated()) return;
    const isLocal = state.networkKey === "localhost";
    elements.contractInfo.replaceChildren(
      createElement("div", { className: "notice" }, [
        createElement("p", {
          text: isLocal
            ? `Cannot read the contract from the local blockchain (${describeError(error)}). ` +
              "Make sure it is running, and redeploy after each restart since it starts empty:"
            : `Cannot read the contract from ${network.label}: ${describeError(error)}`,
        }),
        isLocal
          ? createElement("pre", {
              text: `cd deployment && npm run node\n# in another terminal:\nnpm run ${currentCollection().deployScript}:localhost`,
            })
          : null,
      ])
    );
  }
}

function renderNotDeployed() {
  const network = currentNetwork();
  const collection = currentCollection();
  const command =
    state.networkKey === "localhost"
      ? `cd deployment && npm run node\n# in another terminal:\nnpm run ${collection.deployScript}:localhost`
      : `cd deployment && npm run ${collection.deployScript}:bscTestnet`;
  elements.contractInfo.replaceChildren(
    createElement("div", { className: "notice" }, [
      createElement("p", {
        text: `The ${collection.label} collection (${state.collectionKey}) is not deployed on ${network.label} yet. Deploy it with:`,
      }),
      createElement("pre", { text: command }),
    ])
  );
  elements.gallery.replaceChildren(createElement("p", { className: "empty", text: "Nothing to show yet." }));
}

function renderContractInfo({ name, symbol, owner, artist, totalMinted, maxSupply }) {
  const addressUrl = explorerLink("address", state.deployment.address);
  const ownerUrl = explorerLink("address", owner);
  const percent = Number((totalMinted * 100n) / maxSupply);

  const rows = [
    ["Name", createElement("span", { text: `${name} (${symbol})` })],
    [
      "Address",
      addressUrl
        ? externalLink(addressUrl, state.deployment.address)
        : createElement("span", { className: "mono", text: state.deployment.address }),
    ],
    ["Network", createElement("span", { text: `${currentNetwork().label} (chainId ${currentNetwork().chainId})` })],
    ["Owner", ownerUrl ? externalLink(ownerUrl, shortenAddress(owner)) : createElement("span", { className: "mono", text: owner })],
    ["Artist", createElement("span", { text: artist })],
    ["Storage", createElement("span", { text: currentCollection().description })],
    [
      "Minted",
      createElement("div", {}, [
        createElement("span", { text: `${totalMinted} / ${maxSupply}` }),
        createElement("div", { className: "progress" }, [
          createElement("span", { attributes: { style: `width:${percent}%` } }),
        ]),
      ]),
    ],
  ];
  const list = createElement("dl");
  for (const [label, value] of rows) list.append(createElement("dt", { text: label }), createElement("dd", {}, [value]));
  elements.contractInfo.replaceChildren(list);
}

// ---------------------------------------------------------------------------
// Gallery
// ---------------------------------------------------------------------------

async function renderGallery(contract, totalMinted, isOutdated) {
  if (totalMinted === 0) {
    elements.gallery.replaceChildren(createElement("p", { className: "empty", text: "No token minted yet." }));
    return;
  }
  // Newest first; each card loads independently so one slow IPFS fetch does
  // not block the others.
  const cards = [];
  for (let tokenId = totalMinted; tokenId >= 1; tokenId--) {
    const card = createElement("article", { className: "token-card" }, [
      createElement("div", { className: "token-image" }),
      createElement("div", { className: "token-body" }, [
        createElement("span", { className: "token-name", text: `Token #${tokenId}` }),
        createElement("span", { className: "muted", text: "Loading…" }),
      ]),
    ]);
    cards.push(card);
    fillTokenCard(card, contract, tokenId, isOutdated);
  }
  elements.gallery.replaceChildren(...cards);
}

async function fillTokenCard(card, contract, tokenId, isOutdated) {
  try {
    const [owner, tokenUri] = await Promise.all([contract.ownerOf(tokenId), contract.tokenURI(tokenId)]);
    const metadata = await loadMetadata(tokenUri);
    if (isOutdated()) return;

    const image = createElement("img", {
      className: "token-image",
      attributes: { alt: metadata.name || `Token #${tokenId}`, loading: "lazy" },
    });
    if (isSafeImageSource(metadata.image)) {
      // Fall back to the next IPFS gateway if one fails to serve the image.
      let gatewayIndex = 0;
      image.src = ipfsToHttp(metadata.image, gatewayIndex);
      image.addEventListener("error", () => {
        if (metadata.image.startsWith("ipfs://") && ++gatewayIndex < IPFS_GATEWAYS.length) {
          image.src = ipfsToHttp(metadata.image, gatewayIndex);
        }
      });
    }

    const isOnChain = tokenUri.startsWith("data:");
    const ownerUrl = explorerLink("address", owner);
    const tokenUrl = explorerLink(`nft/${state.deployment.address}`, tokenId);
    const links = createElement("div", { className: "token-links" }, [
      isOnChain ? null : externalLink(ipfsToHttp(tokenUri), "Metadata"),
      tokenUrl ? externalLink(tokenUrl, "BscScan") : null,
    ]);

    const name = createElement("span", { className: "token-name", text: metadata.name || `Token #${tokenId}` });
    name.append(createElement("span", { className: "badge", text: isOnChain ? "on-chain" : "IPFS" }));

    card.replaceChildren(
      image,
      createElement("div", { className: "token-body" }, [
        name,
        createElement("div", { className: "token-row" }, [
          createElement("span", { text: "Token id" }),
          createElement("span", { text: `#${tokenId}` }),
        ]),
        createElement("div", { className: "token-row" }, [
          createElement("span", { text: "Artist" }),
          createElement("span", { text: metadata.artist || "—" }),
        ]),
        createElement("div", { className: "token-row" }, [
          createElement("span", { text: "ownerOf" }),
          ownerUrl
            ? externalLink(ownerUrl, shortenAddress(owner))
            : createElement("span", { text: shortenAddress(owner), attributes: { title: owner } }),
        ]),
        links,
      ])
    );
  } catch (error) {
    if (isOutdated()) return;
    card.querySelector(".token-body .muted").textContent = `Could not load: ${describeError(error)}`;
  }
}

// ---------------------------------------------------------------------------
// ownerOf lookup
// ---------------------------------------------------------------------------

async function handleLookup(event) {
  event.preventDefault();
  if (!state.readContract) {
    showStatus(elements.lookupResult, "error", "No contract loaded for this network / collection.");
    return;
  }
  const rawTokenId = elements.lookupTokenId.value.trim();
  if (!/^\d+$/.test(rawTokenId)) {
    showStatus(elements.lookupResult, "error", "Enter a whole token id (1, 2, 3…).");
    return;
  }
  showStatus(elements.lookupResult, "pending", `Calling ownerOf(${rawTokenId})…`);
  try {
    const owner = await state.readContract.ownerOf(BigInt(rawTokenId));
    const ownerUrl = explorerLink("address", owner);
    const isYou = state.account && owner.toLowerCase() === state.account.toLowerCase();
    showStatus(elements.lookupResult, "ok", [
      createElement("div", { text: `ownerOf(${rawTokenId}) =` }),
      ownerUrl ? externalLink(ownerUrl, owner) : createElement("span", { className: "mono", text: owner }),
      isYou ? createElement("div", { className: "muted", text: "That is your connected wallet." }) : null,
    ].filter(Boolean));
  } catch (error) {
    showStatus(elements.lookupResult, "error", `Token #${rawTokenId}: ${describeError(error)}`);
  }
}

// ---------------------------------------------------------------------------
// Wallet
// ---------------------------------------------------------------------------

function renderWalletStatus() {
  if (!state.account) {
    elements.walletStatus.hidden = true;
    elements.connectButton.hidden = false;
    return;
  }
  elements.connectButton.hidden = true;
  elements.walletStatus.hidden = false;
  const onRightNetwork = state.walletChainId === currentNetwork().chainId;
  elements.walletStatus.classList.toggle("is-wrong-network", !onRightNetwork);
  elements.walletStatus.textContent = onRightNetwork
    ? `${shortenAddress(state.account)} · ${currentNetwork().label}`
    : `${shortenAddress(state.account)} · wrong network (chainId ${state.walletChainId})`;
}

async function connectWallet() {
  if (!window.ethereum) {
    alert("No wallet found. Install MetaMask (https://metamask.io) to mint.");
    return;
  }
  try {
    const accounts = await window.ethereum.request({ method: "eth_requestAccounts" });
    await updateWalletState(accounts);
  } catch (error) {
    alert(describeError(error));
  }
}

async function updateWalletState(accounts) {
  state.account = accounts?.[0] ? ethers.getAddress(accounts[0]) : null;
  state.walletChainId = state.account
    ? Number(await window.ethereum.request({ method: "eth_chainId" }))
    : null;
  if (state.account && !elements.mintRecipient.value) elements.mintRecipient.placeholder = state.account;
  renderWalletStatus();
  updateMintForm();
}

/** Asks the wallet to switch to the selected network (adding it if needed). */
async function ensureWalletNetwork() {
  const network = currentNetwork();
  const chainIdHex = ethers.toQuantity(network.chainId);
  if (state.walletChainId === network.chainId) return;
  try {
    await window.ethereum.request({ method: "wallet_switchEthereumChain", params: [{ chainId: chainIdHex }] });
  } catch (error) {
    if (error?.code !== 4902) throw error; // 4902 = network unknown to the wallet
    await window.ethereum.request({
      method: "wallet_addEthereumChain",
      params: [
        {
          chainId: chainIdHex,
          chainName: network.label,
          rpcUrls: [network.rpcUrl],
          nativeCurrency: network.currency,
          blockExplorerUrls: network.explorerUrl ? [network.explorerUrl] : undefined,
        },
      ],
    });
  }
  state.walletChainId = network.chainId;
  renderWalletStatus();
}

// ---------------------------------------------------------------------------
// Mint
// ---------------------------------------------------------------------------

function updateMintForm() {
  const collection = currentCollection();
  const isContractLoaded = Boolean(state.readContract);
  const isOwner =
    Boolean(state.account && state.contractOwner) &&
    state.account.toLowerCase() === state.contractOwner.toLowerCase();

  elements.mintUriField.hidden = !collection.mintTakesUri;
  if (collection.mintTakesUri && !elements.mintUri.value) elements.mintUri.value = state.defaultTokenUri;

  let hint = "";
  let isWarning = false;
  if (!isContractLoaded) {
    hint = "Select a network and collection where the contract is deployed.";
  } else if (!state.account) {
    hint = "Connect your wallet to mint. Only the contract owner can mint.";
  } else if (!isOwner) {
    hint = `Only the contract owner (${shortenAddress(state.contractOwner)}) can mint. Your wallet is not the owner.`;
    isWarning = true;
  } else {
    hint = collection.mintTakesUri
      ? "You are the owner. The token will point to the IPFS metadata above."
      : "You are the owner. The image and metadata are generated on-chain.";
  }
  elements.mintHint.textContent = hint;
  elements.mintHint.classList.toggle("is-warning", isWarning);
  elements.mintButton.disabled = !isContractLoaded || (Boolean(state.account) && !isOwner);
  elements.mintButton.textContent = state.account ? "Mint NFT" : "Connect wallet to mint";
}

async function handleMint(event) {
  event.preventDefault();
  if (!state.account) {
    await connectWallet();
    return;
  }
  const collection = currentCollection();
  const recipient = elements.mintRecipient.value.trim() || state.account;
  const tokenUri = elements.mintUri.value.trim();

  if (!ethers.isAddress(recipient)) {
    showStatus(elements.mintStatus, "error", "The recipient is not a valid address.");
    return;
  }
  if (collection.mintTakesUri && !tokenUri.startsWith("ipfs://")) {
    showStatus(elements.mintStatus, "error", "The token URI must be an ipfs:// URI.");
    return;
  }

  elements.mintButton.disabled = true;
  try {
    showStatus(elements.mintStatus, "pending", `Switching the wallet to ${currentNetwork().label}…`);
    await ensureWalletNetwork();

    const signer = await new ethers.BrowserProvider(window.ethereum).getSigner();
    const contract = new ethers.Contract(state.deployment.address, ABIS[state.collectionKey], signer);

    showStatus(elements.mintStatus, "pending", "Confirm the transaction in your wallet…");
    const tx = collection.mintTakesUri ? await contract.mint(recipient, tokenUri) : await contract.mint(recipient);

    const txUrl = explorerLink("tx", tx.hash);
    showStatus(elements.mintStatus, "pending", [
      createElement("div", { text: "Transaction sent, waiting for confirmation…" }),
      txUrl ? externalLink(txUrl, tx.hash) : createElement("span", { className: "mono", text: tx.hash }),
    ]);
    const receipt = await tx.wait();

    // Find the new token id in the Transfer event (from = zero address).
    const transfer = receipt.logs
      .map((log) => {
        try {
          return contract.interface.parseLog(log);
        } catch {
          return null;
        }
      })
      .find((parsed) => parsed?.name === "Transfer" && parsed.args.from === ethers.ZeroAddress);
    const tokenId = transfer ? transfer.args.tokenId.toString() : "?";

    showStatus(elements.mintStatus, "ok", [
      createElement("div", { text: `✔ Token #${tokenId} minted to ${shortenAddress(recipient)}.` }),
      txUrl ? externalLink(txUrl, "View the transaction") : null,
    ].filter(Boolean));
    elements.lookupTokenId.value = tokenId;
    await loadCollection();
    // loadCollection hides the status: show the success message again.
    showStatus(elements.mintStatus, "ok", [
      createElement("div", { text: `✔ Token #${tokenId} minted to ${shortenAddress(recipient)}.` }),
      txUrl ? externalLink(txUrl, "View the transaction") : null,
    ].filter(Boolean));
  } catch (error) {
    showStatus(elements.mintStatus, "error", describeError(error));
  } finally {
    updateMintForm();
  }
}

// ---------------------------------------------------------------------------
// Start
// ---------------------------------------------------------------------------

async function loadDefaultTokenUri() {
  try {
    const response = await fetch("data/ipfs-cids.json", { cache: "no-store" });
    if (response.ok) state.defaultTokenUri = (await response.json()).metadata?.uri || "";
  } catch {
    /* the field stays editable */
  }
}

async function start() {
  renderSelectors();
  elements.connectButton.addEventListener("click", connectWallet);
  elements.mintForm.addEventListener("submit", handleMint);
  elements.lookupForm.addEventListener("submit", handleLookup);
  elements.refreshButton.addEventListener("click", loadCollection);

  if (window.ethereum) {
    window.ethereum.on?.("accountsChanged", (accounts) => updateWalletState(accounts));
    window.ethereum.on?.("chainChanged", (chainIdHex) => {
      state.walletChainId = Number(chainIdHex);
      renderWalletStatus();
    });
    // Reconnect silently if the site was already authorised.
    const accounts = await window.ethereum.request({ method: "eth_accounts" }).catch(() => []);
    await updateWalletState(accounts);
  }

  await loadDefaultTokenUri();
  await loadCollection();
}

start();
