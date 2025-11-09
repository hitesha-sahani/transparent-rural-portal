const statusEl  = document.getElementById("status");
const accountEl = document.getElementById("account");
const hashOut   = document.getElementById("hashOut");
let provider, signer, contract;

function ui(msg, ok=false) {
  statusEl.textContent = msg;
  statusEl.style.color = ok ? "green" : "crimson";
}

async function loadContract() {
  const [addr, abi] = await Promise.all([
    fetch("/contract/contractAddress.json").then(r => r.json()),
    fetch("/contract/contractABI.json").then(r => r.json())
  ]);
  return new ethers.Contract(addr.address, abi, signer);
}

document.getElementById("connectBtn").addEventListener("click", async () => {
  try {
    if (!window.ethereum) { ui("Install MetaMask.", false); return; }
    await window.ethereum.request({ method: "eth_requestAccounts" });
    provider = new ethers.BrowserProvider(window.ethereum);
    signer = await provider.getSigner();
    accountEl.textContent = await signer.getAddress();

    const net = await provider.getNetwork();
    if (net.chainId !== 11155111n) { ui("Switch MetaMask to Sepolia.", false); return; }

    contract = await loadContract();
    ui("Wallet connected. Ready.", true);
  } catch (e) {
    console.error(e); ui("Failed to connect wallet.", false);
  }
});

document.getElementById("hashBtn").addEventListener("click", () => {
  const text = document.getElementById("issueText").value.trim();
  if (!text) { ui("Write a description first.", false); return; }
  const h = ethers.keccak256(ethers.toUtf8Bytes(text));
  hashOut.textContent = h;
  ui("Hash created. You can submit now.", true);
});

document.getElementById("submitBtn").addEventListener("click", async () => {
  if (!contract) { ui("Connect wallet first.", false); return; }
  const h = hashOut.textContent.trim();
  if (!h || h.length !== 66) { ui("Click 'Make Hash' first.", false); return; }
  try {
    ui("Sending tx...");
    const tx = await contract.submitReport(h);
    const rc = await tx.wait();

    let rid = null;
    for (const log of rc.logs) {
      try {
        const parsed = contract.interface.parseLog(log);
        if (parsed?.name === "ReportSubmitted") rid = parsed.args.reportId.toString();
      } catch {}
    }
    ui(rid ? `Submitted! Report ID: ${rid}` : "Submitted! (check explorer).", true);
  } catch (e) {
    console.error(e);
    ui(e.shortMessage || e.message || "Transaction failed.", false);
  }
});

document.getElementById("getBtn").addEventListener("click", async () => {
  if (!contract) { ui("Connect wallet first.", false); return; }
  const idStr = document.getElementById("reportId").value.trim();
  if (!idStr) { ui("Enter an ID.", false); return; }
  try {
    const r = await contract.getReport(BigInt(idStr));
    const when = new Date(Number(r[2]) * 1000).toISOString();
    document.getElementById("getOut").textContent =
      `reporter: ${r[0]}\nhash: ${r[1]}\ntimestamp: ${r[2]} (${when})`;
    ui("Fetched.", true);
  } catch (e) {
    console.error(e);
    ui("Not found or invalid ID.", false);
  }
});

