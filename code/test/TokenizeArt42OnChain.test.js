// Unit tests for the bonus on-chain NFT contract (image + metadata on-chain).
// Run from ./deployment with:  npx hardhat test

const { expect } = require("chai");
const { ethers } = require("hardhat");
const { loadFixture } = require("@nomicfoundation/hardhat-toolbox/network-helpers");
const { buildCompactSvg } = require("../../mint/scripts/generateArt");

const JSON_PREFIX = "data:application/json;base64,";
const SVG_PREFIX = "data:image/svg+xml;base64,";

/** Decodes a base64 data URI, exactly like a wallet or marketplace would. */
function decodeDataUri(uri, prefix) {
  expect(uri.startsWith(prefix)).to.equal(true, `URI should start with ${prefix}`);
  return Buffer.from(uri.slice(prefix.length), "base64").toString("utf8");
}

describe("TokenizeArt42OnChain (bonus: on-chain inscription)", function () {
  async function deployFixture() {
    const [owner, alice, bob] = await ethers.getSigners();
    const factory = await ethers.getContractFactory("TokenizeArt42OnChain");
    const nft = await factory.deploy(owner.address);
    return { nft, owner, alice, bob };
  }

  describe("Deployment", function () {
    it("sets name, symbol, artist, title and owner", async function () {
      const { nft, owner } = await loadFixture(deployFixture);
      expect(await nft.name()).to.equal("TokenizeArt42 OnChain");
      expect(await nft.symbol()).to.equal("TA42OC");
      expect(await nft.ARTIST()).to.equal("abasante");
      expect(await nft.TITLE()).to.equal("42 - ouroboros");
      expect(await nft.owner()).to.equal(owner.address);
      expect(await nft.totalMinted()).to.equal(0n);
    });

    it("supports the ERC-721 and ERC-721 Metadata interfaces", async function () {
      const { nft } = await loadFixture(deployFixture);
      expect(await nft.supportsInterface("0x80ac58cd")).to.equal(true);
      expect(await nft.supportsInterface("0x5b5e139f")).to.equal(true);
    });

    it("stores exactly the generated artwork on-chain", async function () {
      const { nft } = await loadFixture(deployFixture);
      expect(await nft.imageSVG()).to.equal(buildCompactSvg());
    });
  });

  describe("On-chain metadata", function () {
    it("returns valid ERC-721 metadata JSON with the image embedded", async function () {
      const { nft, alice } = await loadFixture(deployFixture);
      await nft.mint(alice.address);

      const metadata = JSON.parse(decodeDataUri(await nft.tokenURI(1n), JSON_PREFIX));
      expect(metadata.name).to.equal("42 - ouroboros #1");
      expect(metadata.name).to.include("42");
      expect(metadata.artist).to.equal("abasante");
      expect(metadata.description).to.be.a("string").and.not.empty;
      expect(metadata.attributes).to.deep.include({ trait_type: "Artist", value: "abasante" });
      expect(metadata.attributes).to.deep.include({ trait_type: "Storage", value: "On-chain" });
      expect(metadata.attributes).to.deep.include({ display_type: "number", trait_type: "Edition", value: 1 });

      // The image is itself a data URI containing the full SVG.
      const svg = decodeDataUri(metadata.image, SVG_PREFIX);
      expect(svg).to.equal(buildCompactSvg());
      expect(svg.startsWith("<svg")).to.equal(true);
    });

    it("numbers each edition in the name", async function () {
      const { nft, alice } = await loadFixture(deployFixture);
      await nft.mint(alice.address);
      await nft.mint(alice.address);
      const metadata = JSON.parse(decodeDataUri(await nft.tokenURI(2n), JSON_PREFIX));
      expect(metadata.name).to.equal("42 - ouroboros #2");
    });

    it("reverts tokenURI for a token that does not exist", async function () {
      const { nft } = await loadFixture(deployFixture);
      await expect(nft.tokenURI(1n)).to.be.revertedWithCustomError(nft, "ERC721NonexistentToken");
    });
  });

  describe("Minting", function () {
    it("lets the owner mint, and ownerOf / balanceOf reflect it", async function () {
      const { nft, alice } = await loadFixture(deployFixture);
      await expect(nft.mint(alice.address))
        .to.emit(nft, "ArtMinted")
        .withArgs(alice.address, 1n)
        .and.to.emit(nft, "Transfer")
        .withArgs(ethers.ZeroAddress, alice.address, 1n);
      expect(await nft.ownerOf(1n)).to.equal(alice.address);
      expect(await nft.balanceOf(alice.address)).to.equal(1n);
      expect(await nft.totalMinted()).to.equal(1n);
    });

    it("rejects minting by a non-owner", async function () {
      const { nft, alice } = await loadFixture(deployFixture);
      await expect(nft.connect(alice).mint(alice.address))
        .to.be.revertedWithCustomError(nft, "OwnableUnauthorizedAccount")
        .withArgs(alice.address);
    });

    it("rejects minting to the zero address", async function () {
      const { nft } = await loadFixture(deployFixture);
      await expect(nft.mint(ethers.ZeroAddress)).to.be.revertedWithCustomError(nft, "ERC721InvalidReceiver");
    });

    it("enforces MAX_SUPPLY", async function () {
      const { nft, alice } = await loadFixture(deployFixture);
      for (let i = 0n; i < (await nft.MAX_SUPPLY()); i++) await nft.mint(alice.address);
      await expect(nft.mint(alice.address)).to.be.revertedWithCustomError(nft, "MaxSupplyReached");
    });
  });

  describe("Holder rights and ownership", function () {
    it("lets a holder transfer, but not the contract owner", async function () {
      const { nft, owner, alice, bob } = await loadFixture(deployFixture);
      await nft.mint(alice.address);
      await expect(nft.connect(owner).transferFrom(alice.address, bob.address, 1n)).to.be.revertedWithCustomError(
        nft,
        "ERC721InsufficientApproval"
      );
      await nft.connect(alice).transferFrom(alice.address, bob.address, 1n);
      expect(await nft.ownerOf(1n)).to.equal(bob.address);
    });

    it("uses a two-step ownership transfer", async function () {
      const { nft, owner, alice } = await loadFixture(deployFixture);
      await nft.transferOwnership(alice.address);
      expect(await nft.owner()).to.equal(owner.address);
      await nft.connect(alice).acceptOwnership();
      expect(await nft.owner()).to.equal(alice.address);
    });

    it("disables renounceOwnership", async function () {
      const { nft } = await loadFixture(deployFixture);
      await expect(nft.renounceOwnership()).to.be.revertedWithCustomError(nft, "RenounceOwnershipDisabled");
    });
  });
});
