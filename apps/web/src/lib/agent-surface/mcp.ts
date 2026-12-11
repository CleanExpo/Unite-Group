// A small read-only MCP server over Streamable HTTP. One JSON-RPC message is
// one response. A JSON-RPC batch, which MCP 2025-03-26 accepts, is one response
// per message and skips notifications. No session, no auth, no writes. GET is
// refused: this server does not hold an SSE stream open.

import {
  HOW_TO_CALL,
  WHEN_TO_USE,
  catalogueIndex,
  pricingDocument,
  servicesDocument,
  startDocument,
} from '@/lib/agent-surface/catalogue'
import { MCP_PROTOCOL_VERSIONS } from '@/lib/agent-surface/discovery'
import { publicOpenApi } from '@/lib/agent-surface/openapi'

type RpcId = string | number | null

type Rpc = {
  jsonrpc?: unknown
  id?: RpcId
  method?: unknown
  params?: unknown
}

const CATALOGUE_URI = 'unite-group://catalogue'

const TOOLS = [
  {
    name: 'list_services',
    description: 'List the Unite Group offers a customer can ask for today, and the pages that are not for sale yet. Read-only. No customer data.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
  },
  {
    name: 'get_pricing',
    description: 'Return Australian dollar prices, GST included. A card price is included only while that card can be paid for. Read-only.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
  },
  {
    name: 'how_to_start',
    description: 'Return the email, the contact form and the card order page. Does not create a lead or store anything.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
  },
] as const

function result(id: RpcId, value: unknown) {
  return { jsonrpc: '2.0', id, result: value }
}

function failure(id: RpcId, code: number, message: string, data?: unknown) {
  return { jsonrpc: '2.0', id, error: { code, message, ...(data === undefined ? {} : { data }) } }
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function toolPayload(name: string, env: Record<string, string | undefined>) {
  if (name === 'list_services') return servicesDocument(env)
  if (name === 'get_pricing') return pricingDocument(env)
  if (name === 'how_to_start') return startDocument()
  return null
}

function handle(message: Rpc, env: Record<string, string | undefined>): { status: number; body: unknown | null } {
  // The body is parsed JSON, so the types are checked here and not trusted.
  // An id is a string or a number. It is absent for a notification, and never null.
  const hasId = Object.prototype.hasOwnProperty.call(message, 'id')
  const idValid = !hasId || typeof message.id === 'string' || (typeof message.id === 'number' && Number.isFinite(message.id))
  if (message.jsonrpc !== '2.0' || typeof message.method !== 'string' || !idValid) {
    const echoed = hasId && idValid ? (message.id as RpcId) : null
    return { status: 200, body: failure(echoed, -32600, 'Invalid Request') }
  }
  const method = message.method
  if (!hasId || method.startsWith('notifications/')) {
    return { status: 202, body: null }
  }
  const id = message.id ?? null
  if (method === 'ping') return { status: 200, body: result(id, {}) }
  if (method === 'initialize') {
    const params = (message.params ?? {}) as { protocolVersion?: unknown }
    const requested = typeof params.protocolVersion === 'string' ? params.protocolVersion : ''
    const protocolVersion = MCP_PROTOCOL_VERSIONS.includes(requested as typeof MCP_PROTOCOL_VERSIONS[number])
      ? requested
      : MCP_PROTOCOL_VERSIONS[0]
    return {
      status: 200,
      body: result(id, {
        protocolVersion,
        capabilities: { tools: { listChanged: false }, resources: {} },
        serverInfo: { name: 'Unite Group public catalogue', version: '1.0.0' },
        instructions: `${WHEN_TO_USE} ${HOW_TO_CALL}`,
      }),
    }
  }
  if (method === 'tools/list') return { status: 200, body: result(id, { tools: TOOLS }) }
  if (method === 'tools/call') {
    const params = (message.params ?? {}) as { name?: unknown; arguments?: unknown }
    const name = typeof params.name === 'string' ? params.name : ''
    const payload = toolPayload(name, env)
    // An unknown tool is a protocol error. result.isError is for a known tool that failed to run.
    if (!payload) {
      return {
        status: 200,
        body: failure(id, -32602, 'Unknown tool. Use list_services, get_pricing or how_to_start.', { tools: TOOLS.map((tool) => tool.name) }),
      }
    }
    // Every tool declares an empty object schema with additionalProperties false.
    if (params.arguments !== undefined && !(isPlainObject(params.arguments) && Object.keys(params.arguments).length === 0)) {
      return {
        status: 200,
        body: failure(id, -32602, `Invalid params: ${name} takes no arguments.`),
      }
    }
    return {
      status: 200,
      body: result(id, {
        content: [{ type: 'text', text: JSON.stringify(payload) }],
        structuredContent: payload,
        isError: false,
      }),
    }
  }
  if (method === 'resources/list') {
    return {
      status: 200,
      body: result(id, {
        resources: [
          {
            uri: CATALOGUE_URI,
            name: 'Public catalogue',
            description: 'Services, prices and how to start.',
            mimeType: 'application/json',
          },
        ],
      }),
    }
  }
  if (method === 'resources/read') {
    const params = (message.params ?? {}) as { uri?: unknown }
    const uri = typeof params.uri === 'string' ? params.uri : ''
    if (uri !== CATALOGUE_URI) {
      return { status: 200, body: failure(id, -32002, 'Resource not found', { uri }) }
    }
    return {
      status: 200,
      body: result(id, {
        contents: [
          {
            uri: CATALOGUE_URI,
            mimeType: 'application/json',
            text: JSON.stringify({ catalogue: catalogueIndex(env), openapi: publicOpenApi(env).info }),
          },
        ],
      }),
    }
  }
  return { status: 200, body: failure(id, -32601, `Method not found: ${method}`) }
}

export function handleMcpMessage(raw: unknown, env: Record<string, string | undefined> = process.env): { status: number; body: unknown | null } {
  if (Array.isArray(raw)) {
    if (raw.length === 0) return { status: 200, body: failure(null, -32600, 'Invalid Request') }
    const responses: unknown[] = []
    for (const item of raw) {
      if (Array.isArray(item) || !item || typeof item !== 'object') {
        responses.push(failure(null, -32600, 'Invalid Request'))
        continue
      }
      const outcome = handle(item as Rpc, env)
      if (outcome.body !== null) responses.push(outcome.body)
    }
    if (responses.length === 0) return { status: 202, body: null }
    return { status: 200, body: responses }
  }
  if (!raw || typeof raw !== 'object') {
    return { status: 200, body: failure(null, -32600, 'Invalid Request') }
  }
  return handle(raw as Rpc, env)
}
