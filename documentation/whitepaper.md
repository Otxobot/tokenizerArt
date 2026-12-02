# TokenizeArt42 — Whitepaper

## 1. Summary

**TokenizeArt42** is a small collection of non-fungible tokens (NFTs) by the artist **abasante**, deployed on the BNB Smart Chain Testnet. Its first piece, **"42 - ouroboros"**, is a golden ouroboros encircling the number 42.

Each token is a unique, provable certificate of ownership of an artwork:
- the **blockchain** records who owns which token (`ownerOf`),
- **IPFS** stores the artwork and its description in a tamper-proof way,
- the **smart contract** links the two and enforces the rules of the collection.

| Property | Value |
|---|---|
| Collection | `TokenizeArt42` (`TA42`) |
| Standard | ERC-721 / BEP-721 with the Metadata extension |
| Network | BNB Smart Chain Testnet (chainId 97) |
| Contract | `0xAC08d3c17A286756a4A03491E1080cF28F041598` |
| Maximum supply | 42 tokens |
| Artist | abasante |

## 2. What the NFT represents

"42 - ouroboros" represents the 42 learning model. The ouroboros, the serpent eating its own tail, is one of the oldest symbols of the eternal cycle: an end that is also a beginning. At 42, learning works the same way: each project feeds the next, and every student becomes, in turn, an evaluator.

Owning the token means being the recorded owner of this artwork on the blockchain. It does not transfer copyright or any real-world right; it is an educational project on a test network with no monetary value.

## 3. How it works

```mermaid
flowchart LR
    A[generateArt.js] -->|SVG + PNG| B[(IPFS via Pinata)]
    B -->|image CID| C[metadata JSON]
    C -->|pinned| B
    B -->|"ipfs://metadata CID"| D[mint.js]
    D -->|"mint(recipient, tokenURI)"| E[TokenizeArt42 contract<br/>BSC Testnet]
    E -->|"ownerOf / tokenURI"| F[BscScan, MetaMask, showNft.js]
    F -->|"resolve ipfs:// via a gateway"| B
```

1. **Artwork:** `mint/scripts/generateArt.js` draws the artwork as an SVG (vector) and exports a 2000×2000 PNG.
2. **Storage:** `mint/scripts/uploadToIpfs.js` pins both images on IPFS, writes their CIDs into the metadata, pins the metadata, then downloads everything back to check it.
3. **Contract:** `TokenizeArt42` is deployed once. The deployer becomes the owner, the only address allowed to mint.
4. **Mint:** the owner calls `mint(recipient, "ipfs://<metadata CID>")`. The contract creates token `#1`, assigns it to the recipient, stores its URI and emits `Transfer` + `ArtMinted`.
5. **Read / display:** anyone can call `ownerOf(1)` and `tokenURI(1)`. Wallets and explorers follow `tokenURI` → metadata → `image` to display the artwork.

### Why the artwork cannot be changed
- An IPFS CID is the hash of the content. `ipfs://bafy…` can only ever return those exact bytes.
- The contract has no function to change a token's URI after minting.

So once minted, a token always points to the same metadata, which always points to the same image.

## 4. Smart contract

`code/contracts/TokenizeArt42.sol` builds on OpenZeppelin's audited `ERC721URIStorage` and `Ownable2Step`.

### Public functions

| Function | Who | Description |
|---|---|---|
| `mint(recipient, metadataURI)` | owner | Creates the next token (ids start at 1). Reverts if the URI is empty, the recipient is the zero address or cannot receive NFTs, or `MAX_SUPPLY` is reached. |
| `ownerOf(tokenId)` | anyone | Current owner of a token. |
| `balanceOf(address)` | anyone | Number of tokens held by an address. |
| `tokenURI(tokenId)` | anyone | Metadata URI (`ipfs://…`) of a token. |
| `totalMinted()` | anyone | Number of tokens minted so far. |
| `MAX_SUPPLY()` / `ARTIST()` | anyone | `42` / `"abasante"`. |
| `name()` / `symbol()` | anyone | `TokenizeArt42` / `TA42`. |
| `transferFrom`, `safeTransferFrom` | holder or approved | Move a token. |
| `approve`, `setApprovalForAll` | holder | Allow another address to move tokens. |
| `transferOwnership(newOwner)` | owner | Step 1 of a contract ownership transfer. |
| `acceptOwnership()` | pending owner | Step 2: completes the transfer. |
| `renounceOwnership()` | — | Disabled, always reverts. |
| `supportsInterface(id)` | anyone | ERC-165 detection (ERC-721, ERC-721 Metadata). |

### Events
- `Transfer(from, to, tokenId)`: every mint and transfer (ERC-721).
- `ArtMinted(recipient, tokenId, metadataURI)`: every mint, with its URI.
- `Approval`, `ApprovalForAll`, `OwnershipTransferStarted`, `OwnershipTransferred`.

## 5. Metadata specification

The metadata follows the ERC-721 metadata JSON schema:

```json
{
  "name": "42 - ouroboros",
  "description": "A golden ouroboros - the serpent eating its own tail ...",
  "image": "ipfs://bafybeibelwmtlbszlxfoctf6h3aghwkntis6papmk7atady2tqoqraktmq",
  "image_svg": "ipfs://bafkreidmtbfgxkrcoywrm3w57cmkxja7x42t2wulttx2otplqlw2iig334",
  "artist": "abasante",
  "external_url": "https://github.com/Otxobot/tokenizerArt",
  "attributes": [
    { "trait_type": "Artist", "value": "abasante" },
    { "trait_type": "Title", "value": "ouroboros" },
    { "trait_type": "School", "value": "42" },
    { "trait_type": "Collection", "value": "TokenizeArt42" }
  ]
}
```

| Field | Rule |
|---|---|
| `name` | Must contain `42` and a title. |
| `artist` | Must be the 42 login of the creator: `abasante`. |
| `image` | `ipfs://` URI of the PNG, which every wallet can display. |
| `image_svg` | `ipfs://` URI of the vector master. |

`uploadToIpfs.js` refuses to upload metadata that breaks these rules.

## 6. The artwork

- 1000×1000 SVG canvas; PNG export at 2000×2000.
- A night sky with a deterministic starfield, a golden serpent with scales whose tail enters its open mouth, and a large glowing **42** in the centre.
- The 42 is drawn with vector strokes rather than a font, so it looks the same in every browser, wallet and explorer.
- Fully generated by code: running `npm run art:generate` reproduces the exact same files.

## 7. Bonus: on-chain inscription

`TokenizeArt42OnChain` (`TA42OC`) removes the dependency on IPFS entirely:

| | TokenizeArt42 (mandatory) | TokenizeArt42OnChain (bonus) |
|---|---|---|
| Image | PNG/SVG pinned on IPFS | SVG in the contract bytecode |
| Metadata | JSON pinned on IPFS | JSON generated by `tokenURI` |
| `tokenURI` | `ipfs://<CID>` | `data:application/json;base64,...` |
| `mint` | `mint(recipient, tokenURI)` | `mint(recipient)` |
| Availability | as long as someone pins the CIDs | as long as the blockchain exists |
| Deployment gas | ~1.4M | ~3.4M (the art is stored on-chain) |

The on-chain SVG is a compact rendering of the same artwork (8.5 KB instead of 66 KB), generated into `code/contracts/OuroborosArt.sol` by `mint/scripts/generateOnChainArt.js`, because a contract's code is limited to 24 KB.

## 8. Bonus: minting website

`website/` is a single-page app (HTML/CSS/JS + ethers.js, no build step) served by a tiny local Node server.

- It reads the contracts through the network's public RPC, so anyone can browse the gallery and check `ownerOf` without a wallet.
- It uses MetaMask only to sign the mint transaction, after switching the wallet to the right network.
- Contract addresses come from the deployment records written by `deploy.js`. The page checks that the contract at that address is the expected one, which detects a restarted local chain.
- On-chain tokens are decoded in the browser (`data:` URIs). IPFS tokens are loaded through public gateways, with fallbacks.
