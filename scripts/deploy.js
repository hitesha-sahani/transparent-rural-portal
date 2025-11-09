const { writeFileSync, mkdirSync, existsSync } = require("fs");
const path = require("path");

async function main() {
  const ReportRegistry = await ethers.getContractFactory("ReportRegistry");
  const contract = await ReportRegistry.deploy();
  await contract.waitForDeployment();

  const address = await contract.getAddress();
  console.log("✅ ReportRegistry deployed to:", address);

  const artifact = await hre.artifacts.readArtifact("ReportRegistry");
  const abi = artifact.abi;

  // Writes files your frontend can fetch
  const outDir = path.join(__dirname, "..", "public", "contract");
  if (!existsSync(outDir)) mkdirSync(outDir, { recursive: true });

  writeFileSync(path.join(outDir, "contractAddress.json"), JSON.stringify({ address }, null, 2));
  writeFileSync(path.join(outDir, "contractABI.json"), JSON.stringify(abi, null, 2));

  console.log("✅ Saved public/contract/contractAddress.json and contractABI.json");
}

main().catch((e) => { console.error(e); process.exit(1); });
