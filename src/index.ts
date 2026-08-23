import "dotenv/config";

import {
  getBlockNumber,
  getLogs,
} from "./rpc.js";

import {
  loadState,
  saveState,
} from "./state.js";

import {
  eventSignatureToTopic,
} from "./events.js";

const DEFAULT_CONTRACT_ADDRESS =
  "0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48";

const DEFAULT_EVENT_SIGNATURE =
  "Transfer(address,address,uint256)";

const CONFIRMATIONS = 6;
const INITIAL_LOOKBACK = 20;
const POLL_INTERVAL_MS = 10_000;

interface EventLog {
  address: string;
  topics: string[];
  data: string;
  blockNumber: string;
  transactionHash: string;
  transactionIndex: string;
  blockHash: string;
  logIndex: string;
}

function getEventId(log: EventLog): string {
  return `${log.transactionHash.toLowerCase()}:${log.logIndex.toLowerCase()}`;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function getConfiguration(): {
  contractAddress: string;
  eventSignature: string;
} {
  const args = process.argv.slice(2);

  const contractAddress =
    args[0] ?? DEFAULT_CONTRACT_ADDRESS;

  const eventSignature =
    args[1] ?? DEFAULT_EVENT_SIGNATURE;

  if (!/^0x[a-fA-F0-9]{40}$/.test(contractAddress)) {
    throw new Error(
      `Invalid contract address: ${contractAddress}`
    );
  }

  if (!eventSignature.trim()) {
    throw new Error(
      "Event signature cannot be empty."
    );
  }

  return {
    contractAddress,
    eventSignature,
  };
}

async function processOnce(
  rpcUrl: string,
  contractAddress: string,
  topic0: string,
  alertedEvents: Set<string>,
  lastProcessedBlock: number | null
): Promise<number> {
  const head = await getBlockNumber(rpcUrl);

  console.log(`\nCurrent chain head: ${head}`);

  const safeHead = head - CONFIRMATIONS;

  console.log(
    `Safe processing height: ${safeHead}`
  );

  if (safeHead < 0) {
    console.log(
      "Not enough blocks for confirmation buffer."
    );

    return lastProcessedBlock ?? 0;
  }

  let fromBlock: number;

  if (lastProcessedBlock !== null) {
    fromBlock = lastProcessedBlock + 1;

    console.log(
      `Resuming from block ${fromBlock}.`
    );
  } else {
    fromBlock = Math.max(
      0,
      safeHead - INITIAL_LOOKBACK
    );

    console.log(
      `No previous checkpoint. Starting from block ${fromBlock}.`
    );
  }

  if (fromBlock > safeHead) {
    console.log(
      `Nothing new to process. Last processed block: ${
        lastProcessedBlock ?? "none"
      }`
    );

    return lastProcessedBlock ?? 0;
  }

  console.log(
    `Processing blocks ${fromBlock} → ${safeHead}...`
  );

  const logs = await getLogs(
    rpcUrl,
    fromBlock,
    safeHead,
    contractAddress,
    topic0
  );

  let newEvents = 0;
  let duplicateEvents = 0;

  for (const log of logs as EventLog[]) {
    const eventId = getEventId(log);

    if (alertedEvents.has(eventId)) {
      duplicateEvents++;

      console.log(
        `Skipping duplicate event: ${eventId}`
      );

      continue;
    }

    /*
     * Alert.
     *
     * A production implementation could call
     * a webhook, Discord bot, Telegram bot, etc.
     */
    console.log("\nEVENT");

    console.log({
      blockNumber: log.blockNumber,
      transactionHash: log.transactionHash,
      logIndex: log.logIndex,
    });

    /*
     * Only remember the event after the alert
     * has been successfully emitted.
     */
    alertedEvents.add(eventId);

    newEvents++;
  }

  /*
   * The entire processed range is checkpointed only
   * after eth_getLogs completed successfully.
   */
  await saveState(
    safeHead,
    alertedEvents
  );

  console.log(
    `Checkpoint saved at block ${safeHead}.`
  );

  console.log(
    `New events alerted: ${newEvents}`
  );

  if (duplicateEvents > 0) {
    console.log(
      `Duplicate events skipped: ${duplicateEvents}`
    );
  }

  return safeHead;
}

async function main(): Promise<void> {
  console.log(
    "On-chain event watcher starting..."
  );

  const rpcUrl = process.env.RPC_URL;

  if (!rpcUrl) {
    throw new Error(
      "Missing RPC_URL. Add it to .env"
    );
  }

  const {
    contractAddress,
    eventSignature,
  } = getConfiguration();

  const topic0 =
    eventSignatureToTopic(eventSignature);

  console.log(
    `\nContract: ${contractAddress}`
  );

  console.log(
    `Event signature: ${eventSignature}`
  );

  console.log(
    `Topic0: ${topic0}`
  );

  console.log(
    `Confirmations: ${CONFIRMATIONS}`
  );

  console.log(
    `Poll interval: ${POLL_INTERVAL_MS / 1000}s`
  );

  const state = await loadState();

  const alertedEvents = new Set<string>(
    state?.alertedEvents ?? []
  );

  let lastProcessedBlock =
    state?.lastProcessedBlock ?? null;

  if (state) {
    console.log(
      `\nLoaded checkpoint: ${state.lastProcessedBlock}`
    );

    console.log(
      `Previously alerted events: ${alertedEvents.size}`
    );
  } else {
    console.log(
      "\nNo previous state found."
    );
  }

  while (true) {
    try {
      lastProcessedBlock =
        await processOnce(
          rpcUrl,
          contractAddress,
          topic0,
          alertedEvents,
          lastProcessedBlock
        );
    } catch (error: unknown) {
      console.error(
        "\nPolling cycle failed:"
      );

      if (error instanceof Error) {
        console.error(error.message);
      } else {
        console.error(error);
      }

      /*
       * Do not advance the checkpoint when a polling
       * cycle fails. The same range will be retried.
       */
    }

    console.log(
      `\nWaiting ${
        POLL_INTERVAL_MS / 1000
      } seconds before next poll...`
    );

    await sleep(POLL_INTERVAL_MS);
  }
}

main().catch((error: unknown) => {
  console.error(
    "\nWatcher failed:"
  );

  if (error instanceof Error) {
    console.error(error.message);
  } else {
    console.error(error);
  }

  process.exit(1);
});