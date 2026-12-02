// Bonus "on-chain inscription": writes the artwork into a Solidity library so
// that the image is stored directly in the contract's bytecode.
//
//   node mint/scripts/generateOnChainArt.js
//
// Output:
//   code/contracts/OuroborosArt.sol          library returning the SVG
//   mint/assets/42-ouroboros-onchain.svg     the same SVG, for reference
//
// The SVG is the compact rendering of the "42 - ouroboros" artwork
// (see buildCompactSvg in generateArt.js): ~8.5 KB instead of ~66 KB, so it
// fits comfortably in a contract (EVM contract size limit: 24 KB).

const fs = require("fs");
const path = require("path");
const { buildCompactSvg } = require("./generateArt");

const REPO_ROOT = path.join(__dirname, "..", "..");
const LIBRARY_OUTPUT = path.join(REPO_ROOT, "code", "contracts", "OuroborosArt.sol");
const SVG_OUTPUT = path.join(REPO_ROOT, "mint", "assets", "42-ouroboros-onchain.svg");

// Each chunk becomes one line of adjacent Solidity string literals, which the
// compiler joins into a single string ("a" "b" == "ab").
const CHUNK_LENGTH = 96;

function toSolidityStringLines(text) {
  // Solidity string literals must be printable ASCII and must not contain an
  // unescaped double quote or backslash: the compact SVG uses single quotes.
  if (/[^\x20-\x7e]/.test(text) || /["\\]/.test(text)) {
    throw new Error("SVG contains characters that cannot go into a Solidity string literal.");
  }
  const lines = [];
  for (let offset = 0; offset < text.length; offset += CHUNK_LENGTH) {
    lines.push(`            "${text.slice(offset, offset + CHUNK_LENGTH)}"`);
  }
  return lines.join("\n");
}

function buildLibrarySource(svg) {
  return `// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

// -----------------------------------------------------------------------------
// GENERATED FILE - do not edit by hand.
// Source: mint/scripts/generateOnChainArt.js (run it to regenerate).
// -----------------------------------------------------------------------------

/**
 * @title  OuroborosArt
 * @author abasante (42 login)
 * @notice The "42 - ouroboros" artwork as an SVG document stored directly in
 *         the contract bytecode (${svg.length} bytes), so the image lives
 *         on-chain and needs no external storage (no IPFS, no server).
 */
library OuroborosArt {
    /// @notice Returns the full SVG image.
    function svg() internal pure returns (string memory) {
        return
${toSolidityStringLines(svg)};
    }
}
`;
}

function main() {
  const svg = buildCompactSvg();
  fs.writeFileSync(LIBRARY_OUTPUT, buildLibrarySource(svg));
  fs.writeFileSync(SVG_OUTPUT, svg + "\n");
  console.log(`Solidity library written to ${path.relative(process.cwd(), LIBRARY_OUTPUT)} (${svg.length} bytes of SVG)`);
  console.log(`Reference SVG written to ${path.relative(process.cwd(), SVG_OUTPUT)}`);
}

main();
