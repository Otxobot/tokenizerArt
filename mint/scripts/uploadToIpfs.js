// Uploads (pins) the "42 - ouroboros" artwork and its metadata to IPFS
// through Pinata, then checks that every file is retrievable from IPFS.
//
//   node mint/scripts/uploadToIpfs.js            # real upload (needs PINATA_JWT)
//   node mint/scripts/uploadToIpfs.js --dry-run  # validate + preview, no network
//
// Steps:
//   1. Pin the PNG image (used as the NFT "image": best wallet support).
//   2. Pin the SVG master (linked as "image_svg").
//   3. Fill both CIDs into the metadata template and pin the metadata JSON.
//   4. Download every file back from a public IPFS gateway and compare its
//      SHA-256 with the local file (proves the content is really on IPFS).
//   5. Save the final metadata (mint/metadata/42-ouroboros.json) and a record
//      of all CIDs (mint/ipfs-cids.json). The metadata URI to use when
//      minting is printed at the end.
//
// The Pinata JWT is read from deployment/.env (PINATA_JWT=...).

const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
require("dotenv").config({ path: path.join(__dirname, "..", "..", "deployment", ".env") });

const MINT_DIR = path.join(__dirname, "..");
const IMAGE_PNG_PATH = path.join(MINT_DIR, "assets", "42-ouroboros.png");
const IMAGE_SVG_PATH = path.join(MINT_DIR, "assets", "42-ouroboros.svg");
const METADATA_TEMPLATE_PATH = path.join(MINT_DIR, "metadata", "42-ouroboros.template.json");
const METADATA_OUTPUT_PATH = path.join(MINT_DIR, "metadata", "42-ouroboros.json");
const CID_RECORD_PATH = path.join(MINT_DIR, "ipfs-cids.json");

const PINATA_UPLOAD_URL = "https://uploads.pinata.cloud/v3/files";
// Public gateways used to prove the files are retrievable from IPFS.
const VERIFICATION_GATEWAYS = ["https://gateway.pinata.cloud/ipfs/", "https://ipfs.io/ipfs/"];

const REQUIRED_ARTIST = "abasante";

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const sha256 = (buffer) => crypto.createHash("sha256").update(buffer).digest("hex");

/** Pins one file on IPFS through the Pinata v3 API and returns its CID. */
async function pinFileToIpfs(fileName, contents, mimeType, pinataJwt) {
  const form = new FormData();
  form.append("file", new Blob([contents], { type: mimeType }), fileName);
  form.append("network", "public"); // public IPFS, readable through any gateway
  form.append("name", fileName);

  const response = await fetch(PINATA_UPLOAD_URL, {
    method: "POST",
    headers: { Authorization: `Bearer ${pinataJwt}` },
    body: form,
  });
  const responseText = await response.text();
  if (!response.ok) {
    throw new Error(`Pinata upload of ${fileName} failed (${response.status}): ${responseText}`);
  }
  const cid = JSON.parse(responseText)?.data?.cid;
  if (!cid) throw new Error(`Pinata response for ${fileName} has no CID: ${responseText}`);
  return cid;
}

/**
 * Downloads `cid` from public gateways (with retries, new content can take a
 * moment to propagate) and checks that its SHA-256 matches the local file.
 */
async function verifyOnIpfs(label, cid, expectedHash) {
  for (let attempt = 1; attempt <= 3; attempt++) {
    for (const gateway of VERIFICATION_GATEWAYS) {
      try {
        const response = await fetch(gateway + cid, { signal: AbortSignal.timeout(30_000) });
        if (!response.ok) continue;
        const downloadedHash = sha256(Buffer.from(await response.arrayBuffer()));
        if (downloadedHash !== expectedHash) {
          throw new Error(`${label}: content served for ${cid} does not match the local file!`);
        }
        console.log(`  ✔ ${label} retrieved from ${gateway} and matches the local file`);
        return;
      } catch (error) {
        if (error.message.includes("does not match")) throw error;
        // Network error or timeout: try the next gateway.
      }
    }
    await new Promise((resolve) => setTimeout(resolve, 5_000 * attempt));
  }
  console.warn(`  ⚠ ${label}: could not be fetched from a public gateway yet (it is pinned; retry later).`);
}

/** Fills the template and checks the metadata respects the subject's rules. */
function buildMetadata(imagePngCid, imageSvgCid) {
  const template = fs.readFileSync(METADATA_TEMPLATE_PATH, "utf8");
  const metadata = JSON.parse(
    template.replaceAll("{{IMAGE_PNG_CID}}", imagePngCid).replaceAll("{{IMAGE_SVG_CID}}", imageSvgCid)
  );

  if (!metadata.name.includes("42")) throw new Error('Metadata "name" must include 42.');
  if (metadata.name.replace("42", "").replace(/[\s\-–]/g, "").length === 0) {
    throw new Error('Metadata "name" must include a title besides 42.');
  }
  if (metadata.artist !== REQUIRED_ARTIST) {
    throw new Error(`Metadata "artist" must be the 42 login "${REQUIRED_ARTIST}".`);
  }
  if (!metadata.image.startsWith("ipfs://")) throw new Error('Metadata "image" must be an ipfs:// URI.');
  return metadata;
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------

async function main() {
  const isDryRun = process.argv.includes("--dry-run");
  const pinataJwt = process.env.PINATA_JWT;
  if (!isDryRun && !pinataJwt) {
    throw new Error("PINATA_JWT is missing: copy deployment/.env.example to deployment/.env and fill it in.");
  }

  const imagePng = fs.readFileSync(IMAGE_PNG_PATH);
  const imageSvg = fs.readFileSync(IMAGE_SVG_PATH);

  if (isDryRun) {
    const preview = buildMetadata("<PNG_CID>", "<SVG_CID>");
    console.log("Dry run: metadata is valid. Preview:\n");
    console.log(JSON.stringify(preview, null, 2));
    console.log(`\nWould upload: ${path.basename(IMAGE_PNG_PATH)} (${imagePng.length} bytes), ` +
      `${path.basename(IMAGE_SVG_PATH)} (${imageSvg.length} bytes), and the metadata JSON.`);
    return;
  }

  console.log("1/4 Pinning images on IPFS...");
  const imagePngCid = await pinFileToIpfs("42-ouroboros.png", imagePng, "image/png", pinataJwt);
  console.log(`  PNG -> ipfs://${imagePngCid}`);
  const imageSvgCid = await pinFileToIpfs("42-ouroboros.svg", imageSvg, "image/svg+xml", pinataJwt);
  console.log(`  SVG -> ipfs://${imageSvgCid}`);

  console.log("2/4 Building and pinning metadata...");
  const metadata = buildMetadata(imagePngCid, imageSvgCid);
  const metadataJson = JSON.stringify(metadata, null, 2) + "\n";
  const metadataCid = await pinFileToIpfs(
    "42-ouroboros.json",
    Buffer.from(metadataJson),
    "application/json",
    pinataJwt
  );
  console.log(`  metadata -> ipfs://${metadataCid}`);

  console.log("3/4 Verifying the files are retrievable from IPFS...");
  await verifyOnIpfs("PNG image", imagePngCid, sha256(imagePng));
  await verifyOnIpfs("SVG image", imageSvgCid, sha256(imageSvg));
  await verifyOnIpfs("metadata", metadataCid, sha256(Buffer.from(metadataJson)));

  console.log("4/4 Saving results...");
  fs.writeFileSync(METADATA_OUTPUT_PATH, metadataJson);
  const record = {
    uploadedAt: new Date().toISOString(),
    imagePng: { cid: imagePngCid, uri: `ipfs://${imagePngCid}`, gateway: VERIFICATION_GATEWAYS[1] + imagePngCid },
    imageSvg: { cid: imageSvgCid, uri: `ipfs://${imageSvgCid}`, gateway: VERIFICATION_GATEWAYS[1] + imageSvgCid },
    metadata: { cid: metadataCid, uri: `ipfs://${metadataCid}`, gateway: VERIFICATION_GATEWAYS[1] + metadataCid },
  };
  fs.writeFileSync(CID_RECORD_PATH, JSON.stringify(record, null, 2) + "\n");
  console.log(`  ${path.relative(process.cwd(), METADATA_OUTPUT_PATH)}`);
  console.log(`  ${path.relative(process.cwd(), CID_RECORD_PATH)}`);

  console.log(`\nDone. Token URI to use when minting:\n  ipfs://${metadataCid}`);
}

main().catch((error) => {
  console.error(`\n✖ ${error.message}`);
  process.exit(1);
});
