import type { Address, Hex, StandardOrder } from "./types";
/**
 * Real order from order-dev.li.fi, opened on Arbitrum, delivered on Base.
 * origin/open:  https://arbiscan.io/tx/0x25bd403d8ad863bf3e51545730dc831ccba433936d3a72942d2d38d18cadfe58
 * https://basescan.org/tx/0xfb9540564a2e2b756b23c3d43e7ed7e69054a161b8cf5b36ed516a1e24cc171f
 * onChainOrderId: 0x82462394d2066d9f09a484cdb1d96e58673fd4bddba4d277c620e14097d53d2c
 */
export const exampleOrder: StandardOrder = {
  user: "0x802667F09d6dE533390b9a9Bc5e6623Fe526bEde" as Address,
  nonce: 2320326411777701n,
  originChainId: 42161n,
  expires: 1782570272,
  fillDeadline: 1782555872,
  inputOracle: "0x0000003E06000007A224AeE90052fA6bb46d43C9" as Address,
  inputs: [[1002124440272863313389528143402176764941454694449n, 100000000n]],
  outputs: [
    {
      oracle: "0x0000000000000000000000000000003e06000007a224aee90052fa6bb46d43c9" as Hex,
      settler: "0x0000000000000000000000000000000000ec36b683c2e6ac89e9a75989c22a2e" as Hex,
      chainId: 8453n,
      token: "0x000000000000000000000000833589fcd6edb6e08f4c7c32d4f71b54bda02913" as Hex,
      amount: 99986565n,
      recipient: "0x000000000000000000000000802667f09d6de533390b9a9bc5e6623fe526bede" as Hex,
      call: "0x" as Hex, // API field name: callbackData
      context:
        "0xe000000000000000000000000094807fe4300d15909c1a4fd39f76c61d68aee11e6a3d3a5c" as Hex,
    },
  ],
};

export const settler = "0x000025c3226c00b2cdc200005a1600509f4e00c0" as Address; // inputSettler

export const STANDARD_ORDER_ABI = [
  {
    name: "order",
    type: "tuple",
    components: [
      {
        name: "user",
        type: "address",
      },
      {
        name: "nonce",
        type: "uint256",
      },
      {
        name: "originChainId",
        type: "uint256",
      },
      {
        name: "expires",
        type: "uint32",
      },
      {
        name: "fillDeadline",
        type: "uint32",
      },
      {
        name: "inputOracle",
        type: "address",
      },
      {
        name: "inputs",
        type: "uint256[2][]",
      },
      {
        name: "outputs",
        type: "tuple[]",
        components: [
          {
            name: "oracle",
            type: "bytes32",
          },
          {
            name: "settler",
            type: "bytes32",
          },
          {
            name: "chainId",
            type: "uint256",
          },
          {
            name: "token",
            type: "bytes32",
          },
          {
            name: "amount",
            type: "uint256",
          },
          {
            name: "recipient",
            type: "bytes32",
          },
          {
            name: "call",
            type: "bytes",
          },
          {
            name: "context",
            type: "bytes",
          },
        ],
      },
    ],
  },
] as const;
