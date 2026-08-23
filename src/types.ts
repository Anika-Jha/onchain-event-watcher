export interface JsonRpcResponse<T> {
    jsonrpc: "2.0";
    id: number;
    result?: T;
    error?: {
      code: number;
      message: string;
      data?: unknown;
    };
  }

  export interface RpcLog {
    address: string;
    topics: string[];
    data: string;
    blockNumber: string;
    transactionHash: string;
    transactionIndex: string;
    blockHash: string;
    logIndex: string;
    removed?: boolean;
  }

  export interface RpcBlock {
    number: string;
    hash: string;
    parentHash: string;
  }