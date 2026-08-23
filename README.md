# On-Chain Event Watcher

A TypeScript service that reliably watches for smart-contract events using Ethereum JSON-RPC and `eth_getLogs`, with persistent checkpoints, duplicate protection, range splitting, and reorg safety.

## What it does

Given a contract address and event signature, the watcher:

1. Computes the event's `topic0` using Keccak-256.
2. Filters logs server-side using `eth_getLogs`.
3. Tracks the real Ethereum chain head with `eth_blockNumber`.
4. Processes only blocks behind a confirmation safety margin.
5. Persists the last processed block across restarts.
6. Identifies events using `transactionHash + logIndex`.
7. Prevents duplicate alerts using persisted event IDs.
8. Splits rejected `eth_getLogs` ranges into smaller requests automatically.

## Watched contract

The default configuration watches Circle's USDC contract on Ethereum mainnet:

```text
0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48
```

## Event

```text
Transfer(address,address,uint256)
```
## Topic

```text
0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef
```
## Requirements

- Node.js 20.12+
- An Ethereum JSON-RPC endpoint

## Setup

Install dependencies:
```bash
npm install
```
Create a local environment file:
```bash
cp .env.example .env
```
Add your RPC endpoint:
```bash
RPC_URL=https://your-ethereum-rpc-endpoint
```
The .env file is ignored by Git and must never be committed.

## Run

Build the project:

```bash
npm run build
```

Run the CLI with a wallet address:

```bash
npm run dev -- \
  0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48 \
  "Transfer(address,address,uint256)"
```

The watcher polls the chain, processes confirmed blocks, emits matching events, and persists its checkpoint in `watcher-state.json`.

## Restart Safety

The watcher stores:

- `lastProcessedBlock`
- Previously alerted event IDs

When restarted, it resumes from:

```text
lastProcessedBlock + 1
```
This prevents previously processed blocks from being skipped or unnecessarily replayed.

## Reorg Safety

The watcher does not immediately process the latest chain head.

Instead, it waits for a configurable confirmation buffer before treating blocks as safe to alert on. This reduces the chance of emitting alerts for logs from blocks that are later removed by a chain reorganization.

## Range Handling

Some RPC providers impose a maximum `eth_getLogs` block range.

If a request is rejected because the range is too large, the watcher recursively splits the range and retries the smaller sub-ranges instead of dropping the request.

## Duplicate Prevention

Every matching log receives a unique identifier:

```text
transactionHash:logIndex
```
The identifier is persisted and checked before an alert is emitted. This prevents the same log from generating multiple alerts.

## Project Structure

```text
src/
├── index.ts       # Watcher entry point and polling logic
├── rpc.ts         # Ethereum JSON-RPC calls and log-range splitting
├── events.ts      # Event signature → topic0 conversion
├── state.ts       # Persistent checkpoint and deduplication state
└── types.ts       # Shared types
```
## Security

No RPC credentials are committed to the repository.

Credentials are loaded from:

```text
RPC_URL
```
Runtime state is also excluded from Git.

## Challenge

Built for the **Road to Devcon I** challenge:

**The Alert That Fired Twice (Or Never)**
