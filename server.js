import express from "express";
import dotenv from "dotenv";
import fs from "fs/promises";
import path from "path";
import { fileURLToPath } from "url";
import { ethers } from "ethers";

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const app = express();

const PORT = Number(process.env.PORT || 3000);
const RPC_URL = process.env.RPC_URL || process.env.SEPOLIA_RPC_URL || "";
const OWNER_PRIVATE_KEY = process.env.OWNER_PRIVATE_KEY || process.env.PRIVATE_KEY || "";
const CONTRACT_ADDRESS_FROM_ENV = process.env.CONTRACT_ADDRESS || "";
const OPERATOR_API_KEY = process.env.OPERATOR_API_KEY || "";

app.use(express.json({ limit: "1mb" }));

async function readAbi() {
  const abiPath = path.join(__dirname, "abi.json");
  const raw = await fs.readFile(abiPath, "utf8");
  return JSON.parse(raw);
}

async function resolveContractAddress() {
  if (CONTRACT_ADDRESS_FROM_ENV && ethers.isAddress(CONTRACT_ADDRESS_FROM_ENV)) {
    return CONTRACT_ADDRESS_FROM_ENV;
  }
  try {
    const raw = await fs.readFile(path.join(__dirname, "deployed_address.txt"), "utf8");
    const address = raw.trim();
    if (ethers.isAddress(address)) return address;
  } catch {
    // ignore fallback failure
  }
  return "";
}

function getProvider() {
  if (!RPC_URL) {
    throw new Error("Missing RPC_URL or SEPOLIA_RPC_URL in environment");
  }
  return new ethers.JsonRpcProvider(RPC_URL);
}

async function getReadContract() {
  const abi = await readAbi();
  const contractAddress = await resolveContractAddress();
  if (!contractAddress) throw new Error("Missing valid contract address");
  const provider = getProvider();
  return new ethers.Contract(contractAddress, abi, provider);
}

async function getOwnerContract() {
  if (!OWNER_PRIVATE_KEY) {
    throw new Error("Missing OWNER_PRIVATE_KEY or PRIVATE_KEY in environment");
  }
  const abi = await readAbi();
  const contractAddress = await resolveContractAddress();
  if (!contractAddress) throw new Error("Missing valid contract address");
  const provider = getProvider();
  const owner = new ethers.Wallet(OWNER_PRIVATE_KEY, provider);
  return new ethers.Contract(contractAddress, abi, owner);
}

app.get("/api/health", async (_req, res) => {
  try {
    const provider = getProvider();
    const network = await provider.getNetwork();
    res.json({
      ok: true,
      chainId: Number(network.chainId),
      name: network.name,
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    res.status(500).json({ ok: false, error: error.message });
  }
});

app.get("/api/config", async (_req, res) => {
  try {
    const contractAddress = await resolveContractAddress();
    const abi = await readAbi();
    res.json({
      contractAddress,
      rpcConfigured: Boolean(RPC_URL),
      ownerConfigured: Boolean(OWNER_PRIVATE_KEY),
      operatorApiKeyConfigured: Boolean(OPERATOR_API_KEY),
      etherscanBase: "https://sepolia.etherscan.io",
      abi
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.get("/api/events", async (req, res) => {
  try {
    const fromBlockRaw = req.query.fromBlock ? Number(req.query.fromBlock) : null;
    const contract = await getReadContract();
    const provider = getProvider();
    const latest = await provider.getBlockNumber();
    const fromBlock = Number.isInteger(fromBlockRaw) && fromBlockRaw >= 0
      ? fromBlockRaw
      : Math.max(0, latest - 4000);

    const [submitted, paid, proofs] = await Promise.all([
      contract.queryFilter(contract.filters.QuerySubmitted(), fromBlock, latest),
      contract.queryFilter(contract.filters.PaymentDistributed(), fromBlock, latest),
      contract.queryFilter(contract.filters.ProofVerified(), fromBlock, latest)
    ]);

    return res.json({
      fromBlock,
      latest,
      submitted: submitted.slice(-20).map((ev) => ({
        queryId: ev.args.queryId.toString(),
        researcher: ev.args.researcher,
        patientCount: ev.args.patientCount.toString(),
        paymentAmountWei: ev.args.paymentAmount.toString(),
        txHash: ev.transactionHash
      })),
      paid: paid.slice(-20).map((ev) => ({
        queryId: ev.args.queryId.toString(),
        patient: ev.args.patient,
        amountWei: ev.args.amount.toString(),
        txHash: ev.transactionHash
      })),
      proofs: proofs.slice(-20).map((ev) => ({
        queryId: ev.args.queryId.toString(),
        proofHash: ev.args.proofHash,
        resultCount: ev.args.resultCount.toString(),
        txHash: ev.transactionHash
      }))
    });
  } catch (error) {
    return res.status(500).json({ error: error.message });
  }
});

app.get("/api/query-counter", async (_req, res) => {
  try {
    const contract = await getReadContract();
    const count = await contract.queryCounter();
    res.json({ queryCounter: count.toString() });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.get("/api/query/:queryId", async (req, res) => {
  try {
    const queryId = Number(req.params.queryId);
    if (!Number.isInteger(queryId) || queryId < 0) {
      return res.status(400).json({ error: "Invalid query id" });
    }

    const contract = await getReadContract();
    const [query, proof] = await Promise.all([
      contract.getQueryDetails(queryId),
      contract.getProofDetails(queryId)
    ]);

    return res.json({
      queryId,
      query: {
        researcher: query.researcher,
        paymentAmountWei: query.paymentAmount.toString(),
        paymentAmountEth: ethers.formatEther(query.paymentAmount),
        patientCount: Number(query.patientCount),
        timestamp: Number(query.timestamp),
        executed: query.executed
      },
      proof: {
        proofHash: proof.proofHash,
        resultCount: Number(proof.resultCount),
        verified: proof.verified
      }
    });
  } catch (error) {
    return res.status(500).json({ error: error.message });
  }
});

app.get("/api/earnings/:address", async (req, res) => {
  try {
    const { address } = req.params;
    if (!ethers.isAddress(address)) {
      return res.status(400).json({ error: "Invalid address" });
    }
    const contract = await getReadContract();
    const earnings = await contract.patientEarnings(address);
    return res.json({
      address,
      earningsWei: earnings.toString(),
      earningsEth: ethers.formatEther(earnings)
    });
  } catch (error) {
    return res.status(500).json({ error: error.message });
  }
});

app.post("/api/distribute", async (req, res) => {
  try {
    const providedApiKey = req.header("x-operator-key");
    if (!OPERATOR_API_KEY) {
      return res.status(500).json({ ok: false, error: "Server missing OPERATOR_API_KEY" });
    }
    if (!providedApiKey || providedApiKey !== OPERATOR_API_KEY) {
      return res.status(401).json({ ok: false, error: "Unauthorized operator request" });
    }

    const { queryId, patientAddresses, batchSize } = req.body;
    if (!Number.isInteger(queryId) || queryId < 0) {
      return res.status(400).json({ error: "queryId must be a non-negative integer" });
    }
    if (!Array.isArray(patientAddresses) || patientAddresses.length === 0) {
      return res.status(400).json({ error: "patientAddresses must be a non-empty array" });
    }
    if (!Number.isInteger(batchSize) || batchSize <= 0) {
      return res.status(400).json({ error: "batchSize must be a positive integer" });
    }
    for (const address of patientAddresses) {
      if (!ethers.isAddress(address)) {
        return res.status(400).json({ error: `Invalid address in patientAddresses: ${address}` });
      }
    }

    const contract = await getOwnerContract();
    const tx = await contract.distributePaymentsBatch(queryId, patientAddresses, batchSize);
    const receipt = await tx.wait();

    return res.json({
      ok: true,
      txHash: tx.hash,
      blockNumber: receipt.blockNumber,
      gasUsed: receipt.gasUsed.toString()
    });
  } catch (error) {
    return res.status(500).json({ ok: false, error: error.message });
  }
});

const webDir = path.join(__dirname, "web");
app.use(express.static(webDir));
app.get(/.*/, (_req, res) => res.sendFile(path.join(webDir, "index.html")));

app.listen(PORT, () => {
  console.log(`MediVault web app running on http://localhost:${PORT}`);
});
