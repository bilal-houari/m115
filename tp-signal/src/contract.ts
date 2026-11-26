import { createPublicClient, defineChain, http, isAddress, type Address } from 'viem'

const issueComponents = [
  { name: 'id', type: 'uint256' },
  { name: 'issueId', type: 'string' },
  { name: 'issueType', type: 'uint8' },
  { name: 'location', type: 'string' },
  { name: 'description', type: 'string' },
  { name: 'reportDate', type: 'string' },
  { name: 'priority', type: 'uint8' },
  { name: 'reportedBy', type: 'string' },
  { name: 'reporter', type: 'address' },
  { name: 'assignedTo', type: 'string' },
  { name: 'status', type: 'uint8' },
  { name: 'createdAt', type: 'uint256' },
  { name: 'updatedAt', type: 'uint256' },
] as const

const historyComponents = [
  { name: 'timestamp', type: 'uint256' },
  { name: 'actor', type: 'address' },
  { name: 'status', type: 'uint8' },
  { name: 'assignedTo', type: 'string' },
  { name: 'comment', type: 'string' },
] as const

const issueInputComponents = [
  { name: 'issueId', type: 'string' },
  { name: 'issueType', type: 'uint8' },
  { name: 'location', type: 'string' },
  { name: 'description', type: 'string' },
  { name: 'reportDate', type: 'string' },
  { name: 'priority', type: 'uint8' },
  { name: 'reportedBy', type: 'string' },
  { name: 'assignedTo', type: 'string' },
  { name: 'status', type: 'uint8' },
] as const

export const abi = [
  { type: 'function', name: 'owner', stateMutability: 'view', inputs: [], outputs: [{ type: 'address' }] },
  { type: 'function', name: 'issueCount', stateMutability: 'view', inputs: [], outputs: [{ type: 'uint256' }] },
  {
    type: 'function',
    name: 'createIssue',
    stateMutability: 'nonpayable',
    inputs: [
      { name: 'issueId', type: 'string' },
      { name: 'issueType', type: 'uint8' },
      { name: 'location', type: 'string' },
      { name: 'description', type: 'string' },
      { name: 'reportDate', type: 'string' },
      { name: 'priority', type: 'uint8' },
      { name: 'reportedBy', type: 'string' },
    ],
    outputs: [{ name: 'id', type: 'uint256' }],
  },
  {
    type: 'function',
    name: 'createIssues',
    stateMutability: 'nonpayable',
    inputs: [{ name: 'inputs', type: 'tuple[]', components: issueInputComponents }],
    outputs: [],
  },
  {
    type: 'function',
    name: 'updateIssue',
    stateMutability: 'nonpayable',
    inputs: [
      { name: 'id', type: 'uint256' },
      { name: 'team', type: 'string' },
      { name: 'status', type: 'uint8' },
      { name: 'comment', type: 'string' },
    ],
    outputs: [],
  },
  {
    type: 'function',
    name: 'assignTeam',
    stateMutability: 'nonpayable',
    inputs: [{ name: 'id', type: 'uint256' }, { name: 'team', type: 'string' }],
    outputs: [],
  },
  {
    type: 'function',
    name: 'updateStatus',
    stateMutability: 'nonpayable',
    inputs: [
      { name: 'id', type: 'uint256' },
      { name: 'status', type: 'uint8' },
      { name: 'comment', type: 'string' },
    ],
    outputs: [],
  },
  {
    type: 'function',
    name: 'getIssues',
    stateMutability: 'view',
    inputs: [],
    outputs: [{ type: 'tuple[]', components: issueComponents }],
  },
  {
    type: 'function',
    name: 'getIssueById',
    stateMutability: 'view',
    inputs: [{ name: 'id', type: 'uint256' }],
    outputs: [{ type: 'tuple', components: issueComponents }],
  },
  {
    type: 'function',
    name: 'getIssueByCode',
    stateMutability: 'view',
    inputs: [{ name: 'issueId', type: 'string' }],
    outputs: [{ type: 'tuple', components: issueComponents }],
  },
  {
    type: 'function',
    name: 'getHistory',
    stateMutability: 'view',
    inputs: [{ name: 'id', type: 'uint256' }],
    outputs: [{ type: 'tuple[]', components: historyComponents }],
  },
] as const

export type ChainIssue = {
  id: bigint
  issueId: string
  issueType: number
  location: string
  description: string
  reportDate: string
  priority: number
  reportedBy: string
  reporter: Address
  assignedTo: string
  status: number
  createdAt: bigint
  updatedAt: bigint
}

export type ChainHistory = {
  timestamp: bigint
  actor: Address
  status: number
  assignedTo: string
  comment: string
}

export const contractAddress = import.meta.env.VITE_CONTRACT_ADDRESS as Address | undefined
export const configured = !!contractAddress && isAddress(contractAddress)
export const rpcUrl = import.meta.env.VITE_RPC_URL || 'http://127.0.0.1:8545'

export const anvil = defineChain({
  id: 31337,
  name: 'Anvil Local',
  nativeCurrency: { name: 'Ether', symbol: 'ETH', decimals: 18 },
  rpcUrls: { default: { http: [rpcUrl] } },
})

export const publicClient = createPublicClient({
  chain: anvil,
  transport: http(rpcUrl),
})
