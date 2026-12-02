# TokenizeArt42 — "42 - ouroboros"

<p align="center">
  <img src="mint/assets/42-ouroboros.png" alt="42 - ouroboros NFT" width="420">
</p>

An ERC-721 (BEP-721) non-fungible token deployed on the **BNB Smart Chain Testnet**, created by **abasante** for the 42 *TokenizeArt* project.
The artwork, a golden ouroboros (the serpent eating its own tail) encircling the number 42, and its metadata are stored on **IPFS**.

---

## Deployment

| | |
|---|---|
| **Network** | BNB Smart Chain **Testnet** (chainId `97`) |
| **Contract address** | [`0xAC08d3c17A286756a4A03491E1080cF28F041598`](https://testnet.bscscan.com/address/0xAC08d3c17A286756a4A03491E1080cF28F041598) |
| **Collection name / symbol** | `TokenizeArt42` / `TA42` |
| **Source code** | Verified on BscScan: [Code tab](https://testnet.bscscan.com/address/0xAC08d3c17A286756a4A03491E1080cF28F041598#code) |
| **Contract owner (minter)** | `0xa7Da328814a2681244BAC09E776a6A0e93bafcA5` |
| **Deployment transaction** | [`0xefa89547…0738a`](https://testnet.bscscan.com/tx/0xefa89547c1d118844a84cab16eb6c76bc124b9afa34bab8d34c064a00fe0738a) (block `145986695`) |

### Minted NFT

| | |
|---|---|
| **Token id** | `1` ([token page](https://testnet.bscscan.com/nft/0xAC08d3c17A286756a4A03491E1080cF28F041598/1)) |
| **`ownerOf(1)`** | `0xa7Da328814a2681244BAC09E776a6A0e93bafcA5` |
| **`tokenURI(1)`** | `ipfs://bafkreihmqiheqlvboyuvh6rxqadzbt5ba2wgb5uwquynrvkv67fyrgoe2e` ([view](https://gateway.pinata.cloud/ipfs/bafkreihmqiheqlvboyuvh6rxqadzbt5ba2wgb5uwquynrvkv67fyrgoe2e)) |
| **Image (PNG)** | `ipfs://bafybeibelwmtlbszlxfoctf6h3aghwkntis6papmk7atady2tqoqraktmq` ([view](https://gateway.pinata.cloud/ipfs/bafybeibelwmtlbszlxfoctf6h3aghwkntis6papmk7atady2tqoqraktmq)) |
| **Image (SVG master)** | `ipfs://bafkreidmtbfgxkrcoywrm3w57cmkxja7x42t2wulttx2otplqlw2iig334` ([view](https://gateway.pinata.cloud/ipfs/bafkreidmtbfgxkrcoywrm3w57cmkxja7x42t2wulttx2otplqlw2iig334)) |
| **Metadata name / artist** | `42 - ouroboros` / `abasante` |

**Check the owner yourself:** open the contract on BscScan → *Contract* → *Read Contract* → `ownerOf` → `tokenId = 1` → *Query*.
Or run `npm run show:bscTestnet` from `deployment/` (see [Quickstart](#quickstart)).

---

## Repository layout

```
README.md              this file: choices, reasons, deployment info
package.json           npm workspace root (tooling lives in deployment/)
code/
  contracts/TokenizeArt42.sol     the NFT smart contract
  contracts/TokenizeArt42OnChain.sol  bonus: image + metadata on-chain
  contracts/OuroborosArt.sol      bonus: the SVG as a Solidity library (generated)
  test/TokenizeArt42.test.js      unit tests (15)
  test/TokenizeArt42OnChain.test.js   unit tests for the bonus (13)
deployment/
  hardhat.config.js               compiler + BSC Testnet + BscScan verification
  .env.example                    secrets template (the real .env is git-ignored)
  scripts/deploy.js               deploys the contract, records its address
  scripts/verify.js               publishes the source code on BscScan
  scripts/deploymentRecord.js     shared helpers
  deployments/bscTestnet.json     address, owner and tx of the live deployment
mint/
  assets/42-ouroboros.svg|png     the artwork
  metadata/                       metadata template + the final pinned JSON
  ipfs-cids.json                  CIDs of everything pinned on IPFS
  scripts/generateArt.js          draws the artwork (code-generated SVG + PNG)
  scripts/uploadToIpfs.js         pins image + metadata on IPFS and checks them
  scripts/mint.js                 mints the NFT
  scripts/showNft.js              shows ownerOf / tokenURI / metadata / image
website/
  index.html, style.css, app.js   bonus: minting website (MetaMask + ethers.js)
  server.js                       local server for the website (port 4242)
documentation/
  whitepaper.md                   what the NFT is, how it works, metadata spec
  usage.md                        step-by-step guide to build, deploy, mint, display
  security.md                     privileges, threat model, mitigations
```

---

## Choices and reasons

### Blockchain: BNB Smart Chain Testnet
- The subject is a partnership with BNB Chain and explicitly suggests the BSC Testnet.
- It is EVM-compatible: the same tooling, language and standards as Ethereum, which are the most mature and best documented in Web3.
- Test BNB is free from the faucet, so **no real money is ever involved**.
- BscScan Testnet can verify source code and exposes a *Read Contract* UI, which makes it easy to demonstrate `ownerOf` during the evaluation.

### Standard: ERC-721 / BEP-721
BEP-721 is the BSC name for the ERC-721 interface; they are identical. ERC-721 is *the* standard for non-fungible tokens (each token has a unique id and a single owner), and the Metadata extension (`name`, `symbol`, `tokenURI`) lets wallets and explorers find the image and description of each token.

### Language and framework: Solidity + Hardhat
- **Solidity 0.8.28**: the native language of EVM chains, with built-in overflow checks.
- **Hardhat**: compiles, runs a local blockchain for tests, deploys with scripts and verifies on BscScan in a single, scriptable tool (reproducible commands rather than clicks in an online IDE such as Remix).
- The scripts are plain JavaScript (Node.js 22) to keep the project simple to read.

### Library: OpenZeppelin Contracts 5
Instead of re-implementing ERC-721 by hand, the contract inherits from OpenZeppelin's **audited** implementations (`ERC721URIStorage`, `Ownable2Step`). The custom code is limited to the project rules, which keeps the attack surface small and the code review focused.

### Contract design and security decisions
| Decision | Reason |
|---|---|
| Only the owner can `mint` | Collection is curated by the artist; nobody else can create tokens. |
| `Ownable2Step` | Transferring ownership requires the new owner to `acceptOwnership()`, so a typo in an address cannot lose the contract. |
| `renounceOwnership` disabled | Prevents leaving the collection permanently without an owner by mistake. |
| `MAX_SUPPLY = 42` | Scarcity, and a hard limit that even the owner cannot exceed. |
| No `setTokenURI` | Metadata is fixed at mint time; together with IPFS content addressing, the artwork can never be swapped. |
| `_safeMint` | Refuses to send tokens to contracts that cannot handle NFTs (tokens would be stuck). |
| `ARTIST = "abasante"` constant | The artist is recorded on-chain as well as in the metadata. |
| No upgradeability / proxy | No hidden admin power to change the code after deployment. |

The owner has **no power over tokens that belong to someone else**: only a holder (or an address they approved) can transfer their NFT. See [documentation/security.md](documentation/security.md).

### Storage: IPFS through Pinata
- The subject requires the image to be stored with a distributed registry technology. **IPFS** is the standard for NFTs.
- IPFS is **content-addressed**: a CID is a hash of the file, so `ipfs://<CID>` always returns exactly that file. Changing one pixel would produce a different CID.
- Files have to be *pinned* by at least one node to stay available; **Pinata** provides free pinning and an HTTP API, so the upload is a reproducible script (`uploadToIpfs.js`), which also downloads every file back and checks its SHA-256.
- The metadata points to the **PNG** as `image` (every wallet displays PNG) and to the **SVG** master as `image_svg`.

### Metadata
Follows the ERC-721 metadata JSON schema used by wallets and marketplaces. As required by the subject, **the name includes 42 and a title** (`"42 - ouroboros"`) and **the artist is my login** (`"artist": "abasante"`, also repeated as an attribute).

### Artwork
The ouroboros (a snake eating its own tail) is an ancient symbol of the eternal cycle, a nod to the 42 peer-learning loop. The image is **generated by code** (`mint/scripts/generateArt.js`): it is reproducible, and the **42 is drawn with vector paths instead of a font**, so it renders identically everywhere and is always correctly displayed.

### Repository tooling
Hardhat refuses to compile sources outside its own folder. To keep the contract in `code/` and all the deployment tooling in `deployment/` (as the subject asks), the repository root is a tiny **npm workspace**: `npm install` at the root installs `deployment/`'s dependencies.

---

## Quickstart

Requirements: Node.js ≥ 18 (22 recommended), npm, and for the live network a **test-only** MetaMask wallet with some tBNB from the [BNB Chain faucet](https://www.bnbchain.org/en/testnet-faucet).

```bash
npm install                      # at the repository root
cd deployment
cp .env.example .env             # then fill in the values (never commit .env)

npx hardhat test                 # run the 28 unit tests

npm run deploy:bscTestnet        # deploy the contract
npm run verify:bscTestnet        # publish the source code on BscScan
npm run mint:bscTestnet          # mint the NFT (owner only)
npm run show:bscTestnet          # ownerOf, tokenURI, metadata and image links
```

Optional: `npm run art:generate` re-draws the artwork, and `npm run ipfs:upload` pins it with its metadata on IPFS.
Everything can also be tried on a local blockchain (`npm run node`, then the `:localhost` scripts).
The full walkthrough, including how to display the NFT in MetaMask, is in [documentation/usage.md](documentation/usage.md).

---

## Bonus

### ✅ A beautiful NFT
The artwork is a polished, code-generated composition (see [Artwork](#artwork)).

### ✅ On-chain inscription: `TokenizeArt42OnChain`
A second contract where **both the image and the metadata live on-chain**, with no IPFS and no server:

- The SVG is stored in the contract bytecode through the generated library [`OuroborosArt.sol`](code/contracts/OuroborosArt.sol).
- `tokenURI(id)` builds the metadata JSON on the fly and returns it as `data:application/json;base64,...`. Its `image` is itself `data:image/svg+xml;base64,...`, so the whole NFT can be read from the contract alone.
- The IPFS master SVG (66 KB) is too large for a contract (the EVM limit is 24 KB of code), so `buildCompactSvg()` renders the **same artwork in 8.5 KB** (2° sampling, integer coordinates, shared shapes). The whole contract is 15 KB.
- Same rules as the main contract: owner-only minting, `MAX_SUPPLY = 42`, two-step ownership, renounce disabled, and no setter, so the art is immutable. Metadata: name `42 - ouroboros #<id>`, artist `abasante`.
- 13 dedicated tests, including one that decodes `tokenURI` like a wallet and checks that the embedded image is exactly the generated SVG.

**Deployment status:** fully tested locally, **not yet deployed on the BSC Testnet** (the deployment costs ~3.4M gas, about 0.00035 tBNB, and the faucets were unavailable). Demo it in one minute on a local blockchain:

```bash
cd deployment
npm run node                          # terminal 1
npm run onchain:deploy:localhost      # terminal 2
npm run onchain:mint:localhost
npm run onchain:show:localhost        # decodes the on-chain metadata, saves the image to mint/output/
```

On the testnet, the same flow is `onchain:deploy:bscTestnet`, `onchain:verify:bscTestnet`, `onchain:mint:bscTestnet` and `onchain:show:bscTestnet`.

### ✅ Minting website
A web page to mint and display the NFTs with a graphical interface ([`website/`](website/)):

```bash
cd deployment && npm run website      # then open http://localhost:4242
```

- **Gallery:** every minted token with its image, name, artist and `ownerOf`, read live from the chain. No wallet needed.
- **`ownerOf` lookup:** enter a token id to see its owner, with a link to BscScan.
- **Mint:** connect MetaMask and mint. The page switches the wallet to the right network, or adds it. Only the contract owner can mint: the page checks it first and the contract enforces it.
- **Switches** between the IPFS and on-chain collections, and between the BSC Testnet and a local chain. Views can be shared as links (`?network=localhost&collection=TokenizeArt42OnChain`).
- **No build step and no CDN:** plain HTML/CSS/JS with ethers.js. A tiny dependency-free Node server (`website/server.js`) serves the page and the deployment records, so the page always uses the real contract addresses. It listens on `127.0.0.1` only and serves a fixed list of files.
- **Untrusted metadata:** text is never inserted as HTML, and images are restricted to `ipfs://`, `https://` and `data:image/` sources.

---

## Documentation

- [Whitepaper](documentation/whitepaper.md): what the NFT represents, how it works, the metadata specification.
- [Usage guide](documentation/usage.md): build, test, deploy, mint, verify the owner, display the NFT.
- [Security](documentation/security.md): roles and privileges, threat model, mitigations.
