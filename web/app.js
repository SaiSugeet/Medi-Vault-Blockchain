const { ethers } = window;

const state = {
  config: null,
  browserProvider: null,
  signer: null,
  walletAddress: ""
};

const el = {
  health: document.getElementById("health"),
  metricContract: document.getElementById("metric-contract"),
  metricQueries: document.getElementById("metric-queries"),
  metricWallet: document.getElementById("metric-wallet"),
  useProof: document.getElementById("use-proof"),
  proofHash: document.getElementById("proof-hash"),
  resultCount: document.getElementById("result-count"),
  queryForm: document.getElementById("query-form"),
  queryResult: document.getElementById("query-result"),
  patientConnect: document.getElementById("patient-connect"),
  patientAddress: document.getElementById("patient-address"),
  patientEarnings: document.getElementById("patient-earnings"),
  patientRefresh: document.getElementById("patient-refresh"),
  patientWithdraw: document.getElementById("patient-withdraw"),
  patientResult: document.getElementById("patient-result"),
  opDistribute: document.getElementById("op-distribute"),
  opResult: document.getElementById("op-result"),
  inspectBtn: document.getElementById("inspect-btn"),
  inspectResult: document.getElementById("inspect-result"),
  eventsRefresh: document.getElementById("events-refresh"),
  eventsResult: document.getElementById("events-result"),
  checklist: document.getElementById("setup-checklist")
};

const checklistState = {
  backend: false,
  rpc: false,
  contract: false,
  owner: false,
  operatorKey: false,
  wallet: false,
  sepolia: false
};

function writeResult(node, value, isError = false) {
  node.textContent = typeof value === "string" ? value : JSON.stringify(value, null, 2);
  node.classList.toggle("error", isError);
}

function renderChecklist() {
  const items = el.checklist?.querySelectorAll("li[data-check]") || [];
  for (const item of items) {
    const key = item.getAttribute("data-check");
    const ok = Boolean(checklistState[key]);
    item.classList.toggle("ok", ok);
    item.textContent = `${ok ? "OK" : "Pending"} - ${item.getAttribute("data-label") || item.textContent.replace(/^OK - |^Pending - /, "")}`;
  }
}

function seedChecklistLabels() {
  const items = el.checklist?.querySelectorAll("li[data-check]") || [];
  for (const item of items) {
    item.setAttribute("data-label", item.textContent.trim());
  }
}

async function fetchJson(url, init) {
  const res = await fetch(url, init);
  const body = await res.json();
  if (!res.ok) throw new Error(body.error || "Request failed");
  return body;
}

async function connectWallet() {
  if (!window.ethereum) throw new Error("MetaMask is required");
  state.browserProvider = new ethers.BrowserProvider(window.ethereum);
  await state.browserProvider.send("eth_requestAccounts", []);
  state.signer = await state.browserProvider.getSigner();
  state.walletAddress = await state.signer.getAddress();
  el.patientAddress.textContent = `Connected: ${state.walletAddress}`;
  el.metricWallet.textContent = state.walletAddress;
  checklistState.wallet = true;
  const network = await state.browserProvider.getNetwork();
  checklistState.sepolia = Number(network.chainId) === 11155111;
  renderChecklist();
}

async function refreshBackendHealth() {
  try {
    const health = await fetchJson("/api/health");
    el.health.textContent = `Backend OK | Chain ${health.chainId}`;
    el.health.style.borderColor = "#2f5c95";
    checklistState.backend = true;
  } catch (error) {
    el.health.textContent = `Backend error: ${error.message}`;
    el.health.style.borderColor = "#b42318";
    checklistState.backend = false;
  }
  renderChecklist();
}

async function refreshGlobalMetrics() {
  try {
    const counter = await fetchJson("/api/query-counter");
    el.metricQueries.textContent = counter.queryCounter;
  } catch {
    el.metricQueries.textContent = "n/a";
  }
}

async function refreshPatientEarnings() {
  if (!state.walletAddress) {
    writeResult(el.patientResult, "Connect wallet first.", true);
    return;
  }
  try {
    const data = await fetchJson(`/api/earnings/${state.walletAddress}`);
    el.patientEarnings.textContent = `${Number(data.earningsEth).toFixed(6)} ETH`;
    writeResult(el.patientResult, data);
  } catch (error) {
    writeResult(el.patientResult, error.message, true);
  }
}

async function submitQuery(event) {
  event.preventDefault();
  try {
    await connectWallet();
    const signer = state.signer;
    const contract = new ethers.Contract(state.config.contractAddress, state.config.abi, signer);

    const patientCount = Number(document.getElementById("patient-count").value);
    const paymentEth = document.getElementById("payment-eth").value;
    const useProof = el.useProof.checked;

    let tx;
    if (useProof) {
      const proofHash = el.proofHash.value.trim();
      const resultCount = Number(el.resultCount.value);
      tx = await contract.submitQueryWithProof(patientCount, proofHash, resultCount, {
        value: ethers.parseEther(paymentEth)
      });
    } else {
      tx = await contract.submitQuery(patientCount, {
        value: ethers.parseEther(paymentEth)
      });
    }

    writeResult(el.queryResult, `Tx sent: ${tx.hash}\nWaiting for confirmation...`);
    const receipt = await tx.wait();
    writeResult(el.queryResult, {
      status: "confirmed",
      txHash: receipt.hash,
      blockNumber: receipt.blockNumber
    });
    await loadRecentEvents();
    await refreshGlobalMetrics();
  } catch (error) {
    writeResult(el.queryResult, error.message, true);
  }
}

async function withdrawEarnings() {
  try {
    await connectWallet();
    const contract = new ethers.Contract(state.config.contractAddress, state.config.abi, state.signer);
    const tx = await contract.withdrawEarnings();
    writeResult(el.patientResult, `Withdraw tx: ${tx.hash}`);
    await tx.wait();
    await refreshPatientEarnings();
  } catch (error) {
    writeResult(el.patientResult, error.message, true);
  }
}

async function runDistribution() {
  try {
    const queryId = Number(document.getElementById("op-query-id").value);
    const batchSize = Number(document.getElementById("op-batch-size").value);
    const raw = document.getElementById("op-addresses").value;
    const patientAddresses = raw
      .split(/[\n,]+/)
      .map((v) => v.trim())
      .filter(Boolean);

    const operatorApiKey = document.getElementById("op-api-key").value.trim();
    if (!operatorApiKey) {
      throw new Error("Operator API key is required for distribution");
    }

    const result = await fetchJson("/api/distribute", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-operator-key": operatorApiKey
      },
      body: JSON.stringify({ queryId, batchSize, patientAddresses })
    });
    writeResult(el.opResult, result);
    await loadRecentEvents();
    await refreshGlobalMetrics();
  } catch (error) {
    writeResult(el.opResult, error.message, true);
  }
}

async function inspectQuery() {
  try {
    const id = Number(document.getElementById("inspect-id").value);
    const result = await fetchJson(`/api/query/${id}`);
    writeResult(el.inspectResult, result);
  } catch (error) {
    writeResult(el.inspectResult, error.message, true);
  }
}

async function loadRecentEvents() {
  try {
    const { submitted, paid, proofs } = await fetchJson("/api/events");

    const rows = [];
    for (const ev of submitted.slice(-8)) {
      rows.push(`QuerySubmitted #${ev.queryId} | researcher=${ev.researcher} | patients=${ev.patientCount}`);
    }
    for (const ev of paid.slice(-8)) {
      rows.push(`PaymentDistributed #${ev.queryId} | patient=${ev.patient} | amountWei=${ev.amountWei}`);
    }
    for (const ev of proofs.slice(-8)) {
      rows.push(`ProofVerified #${ev.queryId} | resultCount=${ev.resultCount}`);
    }
    writeResult(el.eventsResult, rows.length ? rows.join("\n") : "No recent events found.");
  } catch (error) {
    writeResult(el.eventsResult, error.message, true);
  }
}

async function init() {
  seedChecklistLabels();
  try {
    const cfg = await fetchJson("/api/config");
    if (!cfg.contractAddress || !cfg.rpcConfigured) {
      writeResult(
        el.queryResult,
        "Missing CONTRACT_ADDRESS or RPC_URL in backend environment. Update .env and restart.",
        true
      );
    }
    state.config = {
      contractAddress: cfg.contractAddress,
      abi: cfg.abi
    };
    el.metricContract.textContent = cfg.contractAddress || "not set";
    checklistState.rpc = cfg.rpcConfigured;
    checklistState.contract = Boolean(cfg.contractAddress);
    checklistState.owner = cfg.ownerConfigured;
    checklistState.operatorKey = cfg.operatorApiKeyConfigured;
  } catch (error) {
    writeResult(el.queryResult, error.message, true);
  }
  renderChecklist();

  el.useProof.addEventListener("change", () => {
    const enabled = el.useProof.checked;
    el.proofHash.disabled = !enabled;
    el.resultCount.disabled = !enabled;
  });

  el.queryForm.addEventListener("submit", submitQuery);
  el.patientConnect.addEventListener("click", async () => {
    try {
      await connectWallet();
      await refreshPatientEarnings();
    } catch (error) {
      writeResult(el.patientResult, error.message, true);
    }
  });
  el.patientRefresh.addEventListener("click", refreshPatientEarnings);
  el.patientWithdraw.addEventListener("click", withdrawEarnings);
  el.opDistribute.addEventListener("click", runDistribution);
  el.inspectBtn.addEventListener("click", inspectQuery);
  el.eventsRefresh.addEventListener("click", loadRecentEvents);

  await refreshBackendHealth();
  await refreshGlobalMetrics();
  await loadRecentEvents();
}

init();
