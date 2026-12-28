// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {ERC721} from "@openzeppelin/contracts/token/ERC721/ERC721.sol";
import {ERC721URIStorage} from "@openzeppelin/contracts/token/ERC721/extensions/ERC721URIStorage.sol";
import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {Ownable2Step} from "@openzeppelin/contracts/access/Ownable2Step.sol";

contract TokenizeArt42 is ERC721URIStorage, Ownable2Step {
    // Hard cap, enforced even for the owner.
    uint256 public constant MAX_SUPPLY = 42;
    string public constant ARTIST = "abasante";
    uint256 private _nextTokenId = 1;

    event ArtMinted(address indexed recipient, uint256 indexed tokenId, string metadataURI);
    error MaxSupplyReached();
    error EmptyMetadataURI();
    error RenounceOwnershipDisabled();

    constructor(address initialOwner)
        ERC721("TokenizeArt42", "TA42")
        Ownable(initialOwner)
    {}

    function mint(address recipient, string calldata metadataURI)
        external
        onlyOwner
        returns (uint256 tokenId)
    {
        if (bytes(metadataURI).length == 0) revert EmptyMetadataURI();
        if (_nextTokenId > MAX_SUPPLY) revert MaxSupplyReached();

        tokenId = _nextTokenId;
        // Updated before _safeMint so a reentrant callback cannot reuse this id.
        _nextTokenId += 1;

        _safeMint(recipient, tokenId);
        // URI is fixed at mint time: there is no setter.
        _setTokenURI(tokenId, metadataURI);

        emit ArtMinted(recipient, tokenId, metadataURI);
    }

    function totalMinted() external view returns (uint256) {
        return _nextTokenId - 1;
    }

    // Disabled: the collection must always keep an owner.
    function renounceOwnership() public view override onlyOwner {
        revert RenounceOwnershipDisabled();
    }
}
