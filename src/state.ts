import { promises as fs } from "node:fs";
import path from "node:path";

export interface WatcherState {
  lastProcessedBlock: number;
  alertedEvents: string[];
}

const STATE_FILE = path.resolve("state.json");

export async function loadState(): Promise<WatcherState | null> {
  try {
    const raw = await fs.readFile(STATE_FILE, "utf8");

    const state = JSON.parse(raw) as Partial<WatcherState>;

    if (
      typeof state.lastProcessedBlock !== "number" ||
      !Number.isInteger(state.lastProcessedBlock) ||
      state.lastProcessedBlock < 0
    ) {
      throw new Error("Invalid lastProcessedBlock in watcher state");
    }

    const alertedEvents = Array.isArray(state.alertedEvents)
      ? state.alertedEvents.filter(
          (event): event is string =>
            typeof event === "string"
        )
      : [];

    return {
      lastProcessedBlock: state.lastProcessedBlock,
      alertedEvents,
    };
  } catch (error) {
    const code =
      error &&
      typeof error === "object" &&
      "code" in error
        ? (error as { code?: string }).code
        : undefined;

    if (code === "ENOENT") {
      return null;
    }

    throw error;
  }
}

export async function saveState(
  lastProcessedBlock: number,
  alertedEvents: Set<string> | string[]
): Promise<void> {
  const state: WatcherState = {
    lastProcessedBlock,
    alertedEvents: Array.from(alertedEvents),
  };

  const tempFile = `${STATE_FILE}.tmp`;

  await fs.writeFile(
    tempFile,
    JSON.stringify(state, null, 2) + "\n",
    "utf8"
  );

  await fs.rename(tempFile, STATE_FILE);
}