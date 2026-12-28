// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {ERC721} from "@openzeppelin/contracts/token/ERC721/ERC721.sol";
import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {Ownable2Step} from "@openzeppelin/contracts/access/Ownable2Step.sol";
import {Base64} from "@openzeppelin/contracts/utils/Base64.sol";
import {Strings} from "@openzeppelin/contracts/utils/Strings.sol";
import {OuroborosArt} from "./OuroborosArt.sol";

contract TokenizeArt42OnChain is ERC721, Ownable2Step {
    // Hard cap, enforced even for the owner.
    uint256 public constant MAX_SUPPLY = 42;
    string public constant ARTIST = "abasante";
    string public constant TITLE = "42 - ouroboros";
    uint256 private _nextTokenId = 1;

    event ArtMinted(address indexed recipient, uint256 indexed tokenId);
    error MaxSupplyReached();
    error RenounceOwnershipDisabled();

    constructor(address initialOwner)
        ERC721("TokenizeArt42 OnChain", "TA42OC")
        Ownable(initialOwner)
    {}

    function mint(address recipient) external onlyOwner returns (uint256 tokenId) {
        if (_nextTokenId > MAX_SUPPLY) revert MaxSupplyReached();

        tokenId = _nextTokenId;
        // Updated before _safeMint so a reentrant callback cannot reuse this id.
        _nextTokenId += 1;

        _safeMint(recipient, tokenId);
        emit ArtMinted(recipient, tokenId);
    }

    function totalMinted() external view returns (uint256) {
        return _nextTokenId - 1;
    }

    function imageSVG() external pure returns (string memory) {
        return OuroborosArt.svg();
    }

    // Builds ERC-721 metadata on-chain and embeds the SVG as a base64 data URI.
    function tokenURI(uint256 tokenId) public view override returns (string memory) {
        _requireOwned(tokenId); // Reverts for nonexistent tokens.

        string memory imageDataURI = string.concat(
            "data:image/svg+xml;base64,",
            Base64.encode(bytes(OuroborosArt.svg()))
        );
        string memory tokenIdText = Strings.toString(tokenId);

        string memory json = string.concat(
            '{"name":"', TITLE, " #", tokenIdText, '",',
            '"description":"A golden ouroboros - the serpent eating its own tail - encircling the number 42. ',
            'Image and metadata are stored entirely on-chain. Created by abasante for the 42 TokenizeArt project.",',
            '"image":"', imageDataURI, '",',
            '"artist":"', ARTIST, '",',
            '"attributes":[',
            '{"trait_type":"Artist","value":"', ARTIST, '"},',
            '{"trait_type":"Title","value":"ouroboros"},',
            '{"trait_type":"School","value":"42"},',
            '{"trait_type":"Storage","value":"On-chain"},',
            '{"display_type":"number","trait_type":"Edition","value":', tokenIdText, "}",
            "]}"
        );

        return string.concat("data:application/json;base64,", Base64.encode(bytes(json)));
    }

    // Disabled: the collection must always keep an owner.
    function renounceOwnership() public view override onlyOwner {
        revert RenounceOwnershipDisabled();
    }
}
