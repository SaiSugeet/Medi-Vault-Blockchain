# MediVault Blockchain

MediVault Blockchain is a student engineering project that demonstrates how blockchain can be used to coordinate transparent payments in a privacy-aware medical research workflow.

The project combines a Solidity smart contract, a Hardhat testing environment, an Express backend, and a browser dashboard. A researcher can submit a paid query, an operator can distribute rewards to matched patient wallets in batches, and a patient can connect a wallet and withdraw earnings directly from the contract.

## Why This Project Exists

Medical research often depends on access to patient data, but compensation and auditability are usually handled off-chain and are difficult to verify. This project explores a simpler model:

- researchers submit paid requests on-chain
- payments are split and tracked transparently
- patient earnings accumulate in the contract
- patients withdraw directly from their own wallets
- operators handle batched distribution to reduce gas cost

This is built as a resume-quality engineering project, not as a production healthcare platform.

## Current Architecture

### Smart contract

The core contract is [`contracts/MediVaultPayments.sol`](/home/saisugeet/Desktop/Medivault%20Project/contracts/MediVaultPayments.sol). It supports:

- query submission with ETH payment
- optional proof metadata submission
- owner-only batched patient distribution
- patient withdrawal of accumulated earnings
- pause/unpause controls
- protections against duplicate payouts and over-processing

### Backend

The backend entry point is [`server.js`](/home/saisugeet/Desktop/Medivault%20Project/server.js). It:

- serves the dashboard from `web/`
- exposes API endpoints for contract reads
- performs owner-signed distribution batches
- protects operator distribution with `OPERATOR_API_KEY`

### Frontend

The dashboard lives in:

- [`web/index.html`](/home/saisugeet/Desktop/Medivault%20Project/web/index.html)
- [`web/styles.css`](/home/saisugeet/Desktop/Medivault%20Project/web/styles.css)
- [`web/app.js`](/home/saisugeet/Desktop/Medivault%20Project/web/app.js)

The UI includes:

- Setup Checklist
- Researcher Portal
- Patient Portal
- Operator Distribution panel
- Query Explorer
- Recent Events panel

### Testing

Contract tests live in [`test/MediVaultPayments.test.cjs`](/home/saisugeet/Desktop/Medivault%20Project/test/MediVaultPayments.test.cjs).

The current test suite covers:

- query submission validation
- payment distribution permissions
- withdrawals
- proof submission
- multi-batch distribution safety
- duplicate payout prevention
- over-count rejection

## Tech Stack

- Solidity `0.8.20`
- Ethereum Sepolia
- OpenZeppelin Contracts
- Hardhat
- Node.js
- Express `5`
- ethers `6`
- dotenv
- MetaMask
- HTML, CSS, JavaScript

## Main Features

- On-chain research payment submission
- Optional proof metadata recording
- Batched payout distribution to patient wallets
- Wallet-based patient withdrawal flow
- Protected operator action via API key
- Setup checklist for quick demo readiness
- Dashboard-first demo experience for a portfolio/recruiter audience

## Project Structure

```text
.
├── contracts/
│   └── MediVaultPayments.sol
├── scripts/
│   ├── deploy.js
│   ├── submit_query.js
│   ├── distribute_payments_batch.js
│   ├── fund_wallets.js
│   └── ...
├── test/
│   └── MediVaultPayments.test.cjs
├── web/
│   ├── index.html
│   ├── styles.css
│   └── app.js
├── server.js
├── hardhat.config.cjs
├── package.json
├── .env.example
├── CONTRACT_DOCS.md
└── GAS_ANALYSIS.md
```

## Environment Variables

Create a `.env` file in the project root.

Minimum required values:

```env
RPC_URL=https://eth-sepolia.g.alchemy.com/v2/YOUR_KEY
OWNER_PRIVATE_KEY=0xYOUR_OWNER_PRIVATE_KEY
CONTRACT_ADDRESS=0xYOUR_DEPLOYED_CONTRACT_ADDRESS
OPERATOR_API_KEY=YOUR_RANDOM_SECRET
```

Optional aliases:

```env
NETWORK=sepolia
SEPOLIA_RPC_URL=https://eth-sepolia.g.alchemy.com/v2/YOUR_KEY
PRIVATE_KEY=0xYOUR_OWNER_PRIVATE_KEY
ETHERSCAN_API_KEY=YOUR_ETHERSCAN_API_KEY
```

## How To Run Locally

Install dependencies:

```bash
npm install
```

Run tests:

```bash
npm test
```

Start the app:

```bash
npm start
```

Open:

```text
http://localhost:3000
```

## How To Use The Dashboard

1. Start the server and open the dashboard.
2. Check the Setup Checklist.
3. Connect MetaMask and switch to Sepolia.
4. Submit a query from the Researcher panel.
5. Enter operator API key and patient addresses in the Operator panel.
6. Run a distribution batch.
7. Connect a patient wallet and withdraw earnings.
8. Use Query Explorer and Events to demonstrate contract activity.

## Available NPM Scripts

- `npm test` runs the Hardhat contract tests
- `npm run compile` compiles Solidity contracts
- `npm run deploy:sepolia` deploys the contract to Sepolia
- `npm start` starts the Express server and dashboard
- `npm run dev` starts the same local server

## Public GitHub Repository Guidance

You can push this project to GitHub, but only the clean project source should go into the public repository.

### Safe to push

- `contracts/`
- `scripts/`
- `test/`
- `web/`
- `server.js`
- `package.json`
- `package-lock.json`
- `hardhat.config.cjs`
- `.env.example`
- `README.md`
- `CONTRACT_DOCS.md`
- `GAS_ANALYSIS.md`

### Do not push

- `.env`
- `.env.bak`
- `node_modules/`
- `test-wallets/`
- `demo/`
- `deployment-info.json`
- `deployment-proof.txt`
- `deployed_address.txt`
- `abi.json`
- `artifacts/`
- `cache/`
- `*.bak`
- bundled archives like `kubo_v0.24.0_linux-amd64.tar.gz`

### Important note

If real private keys or RPC secrets were ever committed before GitHub push, rotate them first. Ignoring the files now does not erase previously published secrets.

## Resume Positioning

This project is best presented as:

> A blockchain-based medical research payment prototype built with Solidity, Hardhat, Express, ethers, and MetaMask, featuring batched patient payouts, wallet withdrawals, protected operator actions, and a custom dashboard.

## Repository

Planned GitHub repository:

`https://github.com/SaiSugeet/Medi-Vault-Blockchain.git`

## Author

Sai Sugeet  
GitHub: `SaiSugeet`  
Contact: `saisugeet20044@gmail.com`
