# Security

This document lists who can do what with the TokenizeArt42 contract, what could go wrong, and how the design prevents it.

## 1. Roles and privileges

| Action | Contract owner | Token holder | Approved address | Anyone |
|---|:-:|:-:|:-:|:-:|
| `mint` a new token | ✅ | ❌ | ❌ | ❌ |
| Transfer a token | only their own | ✅ | ✅ (that token / all, if approved) | ❌ |
| `approve` / `setApprovalForAll` | only their own | ✅ | ❌ | ❌ |
| Change a token's metadata | ❌ (no function exists) | ❌ | ❌ | ❌ |
| Burn / confiscate someone's token | ❌ | ❌ | ❌ | ❌ |
| Exceed `MAX_SUPPLY` (42) | ❌ | ❌ | ❌ | ❌ |
| `transferOwnership` (step 1) | ✅ | ❌ | ❌ | ❌ |
| `acceptOwnership` (step 2) | ❌ | ❌ | ❌ | pending owner only |
| `renounceOwnership` | ❌ (disabled) | ❌ | ❌ | ❌ |
| Read `ownerOf`, `tokenURI`, … | ✅ | ✅ | ✅ | ✅ |

The contract owner's only special power is **creating new tokens, up to 42**. Owning the contract gives **no control over tokens that already belong to someone**. All of this is checked by the unit tests in `code/test/TokenizeArt42.test.js`.

## 2. Threats and mitigations

| Threat | Mitigation |
|---|---|
| Someone other than the artist mints tokens | `mint` is `onlyOwner` (OpenZeppelin `Ownable`); it reverts with `OwnableUnauthorizedAccount`. |
| Ownership sent to a wrong address (typo) | `Ownable2Step`: the new owner must call `acceptOwnership()`, so an address nobody controls can never become the owner. |
| Contract left without an owner | `renounceOwnership` is overridden to always revert. |
| Unlimited minting dilutes the collection | `MAX_SUPPLY = 42`, enforced on-chain even for the owner. |
| Artwork swapped after sale ("rug pull" of the image) | No URI setter exists, and IPFS CIDs are content hashes: the URI, the metadata and the image are all immutable. |
| Token sent to a contract that cannot handle NFTs | `_safeMint` and `safeTransferFrom` require the receiving contract to implement `IERC721Receiver`. |
| Token minted to the zero address (lost) | `_safeMint` reverts with `ERC721InvalidReceiver`. |
| Empty / broken metadata | `mint` reverts with `EmptyMetadataURI`; the upload script validates the metadata before pinning. |
| Bugs in a home-made ERC-721 | The standard logic comes from OpenZeppelin Contracts 5, which is audited and widely used; the custom code is about 30 lines. |
| Integer overflow | Solidity ≥ 0.8 checks arithmetic automatically. |
| Hidden admin power to change the code | No proxy / upgradeability: the deployed bytecode is final, and its source is verified on BscScan so anyone can audit it. |
| Reentrancy during mint | The token id counter is updated before `_safeMint` calls the receiver hook, so a reentrant call can neither reuse an id nor bypass the cap. |

## 3. Key management

- The deployer private key lives only in `deployment/.env`, which is listed in `.gitignore`. `.env.example` contains no secrets.
- The wallet used is a **test-only** MetaMask account on the BSC Testnet. It holds only free tBNB and has never held real funds.
- The Pinata JWT and Etherscan API key are also only in `.env`; they cannot affect the contract.
- If a key leaks: the Pinata and Etherscan keys can be revoked from their dashboards. For the owner key, move ownership to a fresh wallet with `transferOwnership` followed by `acceptOwnership`.

## 4. Known limitations

- **Single-key owner:** the minting right belongs to one wallet. A multisig owner, which needs several signatures to mint, would be stronger for a real collection; `Ownable2Step` makes it possible to hand ownership to one later.
- **IPFS availability:** content addressing guarantees *integrity*, not *availability*. The files stay reachable as long as at least one IPFS node pins them (Pinata here). Anyone can re-pin the same CIDs to keep them alive. The bonus on-chain version removes this dependency entirely.
- **Gateways:** `https://` links go through public gateways, which can rate-limit. The canonical reference is always the `ipfs://` URI.
- **Testnet only:** the BSC Testnet can be reset or have its faucet change; the project has no real-world value by design.

## 5. How to verify all this yourself

1. Read the verified source on [BscScan](https://testnet.bscscan.com/address/0xAC08d3c17A286756a4A03491E1080cF28F041598#code).
2. Run the tests: `cd deployment && npx hardhat test`.
3. Try to mint from a non-owner wallet in *Write Contract*: the transaction reverts.
4. Compare the IPFS content with the repository files: `uploadToIpfs.js` already does this with SHA-256 for every file.
