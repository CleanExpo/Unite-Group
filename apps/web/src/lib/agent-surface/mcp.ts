// A small read-only MCP server over Streamable HTTP. One JSON-RPC message per
// POST. No session, no auth, no writes. GET is refused: this server does not
// hold an SSE stream open.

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

function toolPayload(name: string, env: Record<string, string | undefined>) {
  if (name === 'list_services') return servicesDocument(env)
  if (name === 'get_pricing') return pricingDocument(env)
  if (name === 'how_to_start') return startDocument()
  return null
}

function handle(message: Rpc, env: Record<string, string | undefined>): { status: number; body: unknown | null } {
  if (message.jsonrpc !== '2.0' || typeof message.method !== 'string') {
    return { status: 200, body: failure(message.id ?? null, -32600, 'Invalid Request') }
  }
  const method = message.method
  const hasId = Object.prototype.hasOwnProperty.call(message, 'id')
  if (!hasId || method.startsWith('notifications/')) {
    return { status: 202, body: null }
  }
  const id = message.id ?? null
  if (method === 'ping') return { status: 200, body: result(id, {}) }
  if (method === 'initialize') {
    const params = (message.params ?? {}) as { protocolVersion?: unknown }
    const requested = typeof params.protocolVersion === 'string' ? params.protocolVersion : ''
    if (!MCP_PROTOCOL_VERSIONS.includes(requested as typeof MCP_PROTOCOL_VERSIONS[number])) {
      return {
        status: 200,
        body: failure(id, -32602, 'Unsupported protocol version', { supported: [...MCP_PROTOCOL_VERSIONS] }),
      }
    }
    return {
      status: 200,
      body: result(id, {
        protocolVersion: requested,
        capabilities: { tools: { listChanged: false } },
        serverInfo: { name: 'Unite Group public catalogue', version: '1.0.0' },
        instructions: `${WHEN_TO_USE} ${HOW_TO_CALL}`,
      }),
    }
  }
  if (method === 'tools/list') return { status: 200, body: result(id, { tools: TOOLS }) }
  if (method === 'tools/call') {
    const params = (message.params ?? {}) as { name?: unknown }
    const name = typeof params.name === 'string' ? params.name : ''
    const payload = toolPayload(name, env)
    if (!payload) {
      return {
        status: 200,
        body: result(id, {
          content: [{ type: 'text', text: `Unknown tool ${name}. Use list_services, get_pricing or how_to_start.` }],
          isError: true,
        }),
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
            uri: 'unite-group://catalogue',
            name: 'Public catalogue',
            description: 'Services, prices and how to start.',
            mimeType: 'application/json',
          },
        ],
      }),
    }
  }
  if (method === 'resources/read') {
    return {
      status: 200,
      body: result(id, {
        contents: [
          {
            uri: 'unite-group://catalogue',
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
  if (Array.isArray(raw) || !raw || typeof raw !== 'object') {
    return { status: 200, body: failure(null, -32600, 'Invalid Request') }
  }
  return handle(raw as Rpc, env)
}
