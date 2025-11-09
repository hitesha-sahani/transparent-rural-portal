// backend/onchain.js
import dotenv from "dotenv";
import { ethers } from "ethers";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

dotenv.config();
const __filename = fileURLToPath(import.meta.url);
const __dirname  = path.dirname(__filename);

// path to ABI/address (project root /public/contract)
const CONTRACT_DIR = path.join(__dirname, "..", "public", "contract");
const ABI = JSON.parse(fs.readFileSync(path.join(CONTRACT_DIR, "contractABI.json"), "utf8"));
const CONTRACT_ADDRESS = JSON.parse(fs.readFileSync(path.join(CONTRACT_DIR, "contractAddress.json"), "utf8")).address;

// provider & signer
if (!process.env.SEPOLIA_URL) throw new Error("SEPOLIA_URL missing in .env");
if (!process.env.PRIVATE_KEY) throw new Error("PRIVATE_KEY missing in .env");

const provider = new ethers.JsonRpcProvider(process.env.SEPOLIA_URL);
const wallet = new ethers.Wallet(process.env.PRIVATE_KEY, provider);
const contract = new ethers.Contract(CONTRACT_ADDRESS, ABI, wallet);

// canonicalize and hash the issue (so frontend + backend produce same bytes32)
function canonicalIssueString(issue) {
  const attachments = Array.isArray(issue?.attachments) ? issue.attachments : [];
  const canonical = {
    category: issue?.category || "",
    description: issue?.description || "",
    lat: typeof issue?.coords?.lat === "number" ? Number(issue.coords.lat.toFixed(6)) : null,
    lng: typeof issue?.coords?.lng === "number" ? Number(issue.coords.lng.toFixed(6)) : null,
    attachments: attachments.map(a => ({ filename: a.filename || "", size: Number(a.size||0), mime: a.mime || "" }))
  };
  return JSON.stringify(canonical);
}

function computeIssueHash(issue) {
  return ethers.keccak256(ethers.toUtf8Bytes(canonicalIssueString(issue)));
}

/**
 * submitIssueHash(issue)
 * - issue: {category, description, coords:{lat,lng}, attachments: [...]}
 * returns { hash, txHash, receipt, reportId }
 */
export async function submitIssueHash(issue) {
  const hash = computeIssueHash(issue); // bytes32 string (0x...)
  console.log("[onchain] computed hash:", hash);

  // NOTE: change function name to whatever your contract uses:
  // e.g. contract.submitReport(hash) OR contract.addReport(hash)
  const functionName = "submitReport"; // <<<< change if your contract uses different name

  try {
    // optional: estimate gas
    let gasLimit;
    try {
      gasLimit = await contract.estimateGas[functionName](hash);
      // add safety margin
      gasLimit = gasLimit.mul(ethers.BigInt(120)).div(ethers.BigInt(100));
    } catch (e) {
      // estimation may fail if revert conditions exist; ignore and let send fail with clearer error
      gasLimit = undefined;
    }

    // send tx
    const txRequest = (gasLimit) ? await contract[functionName](hash, { gasLimit }) : await contract[functionName](hash);
    console.log("[onchain] tx sent:", txRequest.hash);

    // wait for mining
    const receipt = await txRequest.wait();
    console.log("[onchain] tx mined:", receipt.transactionHash, "block:", receipt.blockNumber);

    // try to parse ReportSubmitted event from receipt logs
    let reportId = null;
    try {
      for (const log of receipt.logs) {
        try {
          const parsed = contract.interface.parseLog(log);
          if (parsed && parsed.name && parsed.name === "ReportSubmitted") {
            // adapt the index if your event has different arg order/names
            reportId = parsed.args.reportId?.toString?.() ?? null;
            break;
          }
        } catch (e) { /* ignore logs that aren't parseable */ }
      }
    } catch (e) { console.error("[onchain] parse event err:", e.message || e); }

    return { hash, txHash: receipt.transactionHash, receipt, reportId };
  } catch (err) {
    console.error("[onchain] send error:", err?.shortMessage || err?.message || err);
    // return info to caller so frontend can show reason
    return { hash, txHash: null, error: err?.shortMessage || err?.message || String(err) };
  }
}
