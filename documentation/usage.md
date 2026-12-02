# Usage guide

This guide covers everything needed to build, test, deploy, mint, check ownership of, and display the TokenizeArt42 NFT.

> **Use a test-only wallet.** This project only ever uses the BSC **Testnet**: test BNB (tBNB) is free and has no value. Never put the private key of a wallet that holds real funds in `.env`.

## 1. Prerequisites

- **Node.js ≥ 18** (22 recommended) and **npm**.
- **MetaMask** (browser extension) with a dedicated test account.
- **tBNB**, free from the [BNB Chain testnet faucet](https://www.bnbchain.org/en/testnet-faucet). 0.05 tBNB is plenty.
- An **Etherscan API key** (free, at etherscan.io → API Keys). The same key works for testnet.bscscan.com. It is only needed to verify the source code.
- A **Pinata JWT** (free, at pinata.cloud → API Keys). It is only needed to upload new files to IPFS.

## 2. Installation

```bash
git clone https://github.com/Otxobot/tokenizerArt.git
cd tokenizerArt
npm install                       # installs deployment/'s dependencies (npm workspace)
cp deployment/.env.example deployment/.env
```

Fill in `deployment/.env`:

| Variable | Used for |
|---|---|
| `PRIVATE_KEY` | Deploying and minting. Becomes the contract owner. |
| `BSC_TESTNET_RPC_URL` | Optional; defaults to the public BNB Chain endpoint. |
| `ETHERSCAN_API_KEY` | Verifying the source code on BscScan. |
| `PINATA_JWT` | Uploading the artwork and metadata to IPFS. |

All the commands below are run from the `deployment/` folder.

## 3. Run the tests

```bash
cd deployment
npx hardhat test
```

There are 28 tests (15 for TokenizeArt42, 13 for the on-chain bonus contract), covering deployment, minting, `ownerOf` / `tokenURI`, the supply cap, transfers and approvals, and ownership privileges.

## 4. Try everything locally (optional)

```bash
npm run node                      # terminal 1: local blockchain on 127.0.0.1:8545
npm run deploy:localhost          # terminal 2
npm run mint:localhost
npm run show:localhost
```

## 5. Artwork and IPFS (already done for the live deployment)

```bash
npm run art:generate              # re-draws mint/assets/42-ouroboros.svg and .png
npm run ipfs:dry-run              # validates the metadata, no upload
npm run ipfs:upload               # pins PNG, SVG and metadata, then checks them
```

`ipfs:upload` writes `mint/metadata/42-ouroboros.json` and `mint/ipfs-cids.json` and prints the token URI (`ipfs://<metadata CID>`).

## 6. Deploy and verify on the BSC Testnet

```bash
npm run deploy:bscTestnet
npm run verify:bscTestnet
```

- `deploy` prints the contract address and saves it to `deployment/deployments/bscTestnet.json`. The other scripts read the address from there.
- `verify` publishes the source code. The *Contract* tab on BscScan then shows a green check, and the *Read Contract* / *Write Contract* tabs become available.

## 7. Mint

```bash
npm run mint:bscTestnet
```

By default, this mints to the owner wallet with the URI recorded in `mint/ipfs-cids.json`. Override with environment variables:

```bash
MINT_TO=0xRecipient... npm run mint:bscTestnet
TOKEN_URI=ipfs://<cid> npm run mint:bscTestnet
```

Only the contract owner can mint. The script checks this before sending a transaction.

## 8. Check who owns the NFT (`ownerOf`)

**From the terminal:**
```bash
npm run show:bscTestnet           # token #1
TOKEN_ID=2 npm run show:bscTestnet
```
It prints the contract information, `ownerOf`, `balanceOf`, `tokenURI`, the metadata read from IPFS, and links to the image.

**From BscScan (no tools needed):**
1. Open [the contract](https://testnet.bscscan.com/address/0xAC08d3c17A286756a4A03491E1080cF28F041598#readContract).
2. Go to *Contract* → *Read Contract*.
3. Expand `ownerOf`, enter `1` and click *Query*.

`tokenURI(1)`, `totalMinted`, `owner` and `ARTIST` can be read the same way.

## 9. Display the NFT

- **In a browser:** open the image link printed by `show`, or open the `tokenURI` through a gateway: `https://gateway.pinata.cloud/ipfs/<CID>`.
- **In MetaMask:**
  1. Add the BSC Testnet network: chainId `97`, RPC `https://data-seed-prebsc-1-s1.bnbchain.org:8545`, symbol `tBNB`, explorer `https://testnet.bscscan.com`.
  2. In *Settings → Security & privacy*, enable **Display NFT media** and the **IPFS gateway**.
  3. Select the account that owns the token, open the *NFTs* tab → *Import NFT*, and enter address `0xAC08d3c17A286756a4A03491E1080cF28F041598` and token id `1`.

  MetaMask only lets you import a token that the selected account owns.
- **On BscScan:** the [token page](https://testnet.bscscan.com/nft/0xAC08d3c17A286756a4A03491E1080cF28F041598/1) shows the owner and the transfer history.

## 10. Transfer the NFT

From MetaMask (*NFTs* → the token → *Send*), or on BscScan → *Write Contract* → connect the wallet → `safeTransferFrom(from, to, tokenId)`.
Only the holder, or an address the holder approved, can transfer a token.

## 11. Transfer contract ownership (minting rights)

1. The current owner calls `transferOwnership(newOwner)`.
2. The new owner calls `acceptOwnership()`.

Until step 2, the old owner keeps the rights. This avoids losing the contract to a mistyped address.

## 12. Bonus: the on-chain contract (`TokenizeArt42OnChain`)

The same scripts handle the bonus contract through the `CONTRACT` environment variable; the `onchain:*` npm scripts set it for you.

```bash
npm run art:onchain                   # regenerate code/contracts/OuroborosArt.sol from the artwork

# local blockchain (free, no tBNB needed)
npm run node                          # terminal 1
npm run onchain:deploy:localhost      # terminal 2
npm run onchain:mint:localhost
npm run onchain:show:localhost

# BSC Testnet (~0.00035 tBNB for the deployment)
npm run onchain:deploy:bscTestnet
npm run onchain:verify:bscTestnet
npm run onchain:mint:bscTestnet
npm run onchain:show:bscTestnet
```

- `mint` takes no token URI: the contract generates the metadata itself.
- `show` decodes the `data:` URI returned by `tokenURI`, prints the metadata and saves the image to `mint/output/TokenizeArt42OnChain-<id>.svg`. Open that file in any browser to display the NFT.
- Without the scripts, call `tokenURI(1)` (on BscScan *Read Contract*, for example) and paste the result into a browser's address bar: the browser decodes the JSON itself. Paste the `image` value the same way to see the artwork.

## 13. Bonus: the minting website

```bash
cd deployment
npm run website                       # open http://localhost:4242
```

1. Pick the **network** (BSC Testnet / Local chain) and the **collection** (IPFS / On-chain). The page shows the contract, its owner, how many tokens are minted, and the gallery, all read from the blockchain without a wallet.
2. **Who owns it?** Enter a token id and click *Check owner* to call `ownerOf`.
3. **Mint:** click *Connect wallet*, then *Mint NFT*. The page asks MetaMask to switch to (or add) the selected network. Leave *Recipient* empty to mint to your own wallet. For the IPFS collection, the token URI is prefilled from `mint/ipfs-cids.json`.

Only the contract owner can mint: with any other wallet, the page explains why the button is disabled.

**Minting on the local chain with MetaMask:**

1. Run `npm run node` and deploy (`npm run deploy:localhost` and/or `npm run onchain:deploy:localhost`).
2. In MetaMask, import Hardhat's first test account with the private key `0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80`. It is public and a test key only: never send real funds to it. This account deployed the contracts, so it is the owner.
3. Select *Local chain* on the page and mint. The page adds the "Local chain" network (chainId 31337) to MetaMask if needed.
4. After restarting the local chain, redeploy. If MetaMask complains about a nonce, use *Settings → Advanced → Clear activity tab data*.

## Troubleshooting

| Problem | Fix |
|---|---|
| `No deployer account` | `PRIVATE_KEY` is missing in `deployment/.env`. |
| `insufficient funds` | Get tBNB from a faucet (the official one, or Chainlink / QuickNode / the BNB Chain Discord), or ask a classmate. Everything can be shown on a local chain instead. |
| `Only the contract owner ... can mint` | The `.env` wallet is not the owner. |
| `No deployment found for network` | Run `deploy` for that network first. |
| Website: "deployment record is outdated" / "could not decode result data" (local chain) | The local chain was restarted and starts empty: redeploy. |
| Website: "No wallet found" | Install MetaMask. Reading the gallery and `ownerOf` works without one. |
| Metadata fetch fails / HTTP 429 | Public IPFS gateways rate-limit; `show` already tries several, so retry later. |
| MetaMask does not show the image | Enable *Display NFT media* and the IPFS gateway in settings. Images can take a moment to load. |
