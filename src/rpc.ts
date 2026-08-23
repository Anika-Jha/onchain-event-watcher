export interface RpcLog {
    address: string;
    topics: string[];
    data: string;
    blockNumber: string;
    blockHash: string;
    transactionHash: string;
    transactionIndex: string;
    logIndex: string;
    removed?: boolean;
  }

  interface RpcResponse<T> {
    jsonrpc: string;
    id: number;
    result?: T;
    error?: {
      code: number;
      message: string;
      data?: unknown;
    };
  }

  let requestId = 0;

  export async function rpcCall<T>(
    rpcUrl: string,
    method: string,
    params: unknown[]
  ): Promise<T> {
    const response = await fetch(rpcUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: ++requestId,
        method,
        params,
      }),
    });

    const json = (await response.json()) as RpcResponse<T>;

    if (!response.ok) {
      throw new Error(
        `RPC request failed: HTTP ${response.status} - ${JSON.stringify(
          json
        )}`
      );
    }

    if (json.error) {
      throw new Error(
        `RPC error ${json.error.code}: ${json.error.message}`
      );
    }

    if (json.result === undefined) {
      throw new Error(
        `RPC response missing result for ${method}`
      );
    }

    return json.result;
  }

  export async function getBlockNumber(
    rpcUrl: string
  ): Promise<number> {
    const result = await rpcCall<string>(
      rpcUrl,
      "eth_blockNumber",
      []
    );

    return Number.parseInt(result, 16);
  }

  export async function getBlock(
    rpcUrl: string,
    blockNumber: number
  ): Promise<{
    number: string;
    hash: string;
    parentHash: string;
  }> {
    return rpcCall(
      rpcUrl,
      "eth_getBlockByNumber",
      [`0x${blockNumber.toString(16)}`, false]
    );
  }

  export async function getLogs(
    rpcUrl: string,
    fromBlock: number,
    toBlock: number,
    address: string,
    topic0: string
  ): Promise<RpcLog[]> {
    try {
      return await rpcCall<RpcLog[]>(
        rpcUrl,
        "eth_getLogs",
        [
          {
            fromBlock: `0x${fromBlock.toString(16)}`,
            toBlock: `0x${toBlock.toString(16)}`,
            address,
            topics: [topic0],
          },
        ]
      );
    } catch (error) {
      const message =
        error instanceof Error ? error.message : String(error);

      const isRangeError =
        message.includes("block range") ||
        message.includes("range") ||
        message.includes("too large") ||
        message.includes("up to");

      if (!isRangeError || fromBlock >= toBlock) {
        throw error;
      }

      const midpoint = Math.floor(
        (fromBlock + toBlock) / 2
      );

      console.log(
        `  Range ${fromBlock} → ${toBlock} rejected. Splitting at ${midpoint}...`
      );

      const leftLogs = await getLogs(
        rpcUrl,
        fromBlock,
        midpoint,
        address,
        topic0
      );

      const rightLogs = await getLogs(
        rpcUrl,
        midpoint + 1,
        toBlock,
        address,
        topic0
      );

      return [...leftLogs, ...rightLogs];
    }
  }