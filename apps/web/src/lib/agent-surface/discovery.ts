// Well-known discovery documents. They point at the public MCP server and the
// public OpenAPI file. They do not describe the private Mission Control API.

import { DEVELOPERS_PATH, MCP_PATH, OPENAPI_PATH, WHEN_TO_USE } from '@/lib/agent-surface/catalogue'
import { matchMedia } from '@/lib/agent-surface/negotiate'
import { SITE_URL } from '@/lib/public-site'

export const MCP_PROTOCOL_VERSIONS = ['2025-11-25', '2025-06-18', '2025-03-26'] as const

export function mcpServerCard() {
  return {
    name: 'in.unite-group/public-catalogue',
    title: 'Unite Group public catalogue',
    description: WHEN_TO_USE,
    version: '1.0.0',
    websiteUrl: `${SITE_URL}/`,
    remotes: [
      {
        type: 'streamable-http',
        url: `${SITE_URL}${MCP_PATH}`,
        supportedProtocolVersions: [...MCP_PROTOCOL_VERSIONS],
      },
    ],
  }
}

/** A short copy with the fields an MCP client pastes into its config. */
export function mcpWellKnown() {
  return {
    ...mcpServerCard(),
    url: `${SITE_URL}${MCP_PATH}`,
    transport: 'streamable-http',
    protocolVersion: MCP_PROTOCOL_VERSIONS[0],
    serverCard: `${SITE_URL}/mcp/server-card`,
    mcpServers: {
      'unite-group': { type: 'http', url: `${SITE_URL}${MCP_PATH}` },
    },
  }
}

export function aiCatalog() {
  return {
    specVersion: '0.9',
    entries: [
      {
        identifier: 'urn:air:unite-group.in:mcp:public-catalogue',
        type: 'application/mcp-server-card+json',
        url: `${SITE_URL}/mcp/server-card`,
      },
    ],
  }
}

/** RFC 9727 linkset. The catalogue is the linkset anchor. The API is an item, and the description links hang off the API. */
export function apiCatalog() {
  const catalogue = `${SITE_URL}/.well-known/api-catalog`
  const api = `${SITE_URL}/api/v1`
  return {
    linkset: [
      {
        anchor: catalogue,
        item: [{ href: api, type: 'application/json' }],
      },
      {
        anchor: api,
        'service-desc': [
          { href: `${SITE_URL}${OPENAPI_PATH}`, type: 'application/json' },
        ],
        'service-doc': [
          { href: `${SITE_URL}${DEVELOPERS_PATH}`, type: 'text/html' },
        ],
        status: [
          { href: api, type: 'application/json' },
        ],
      },
    ],
  }
}

/**
 * Linkset is the default when Accept is absent. A higher-q application/json range selects the plain JSON copy.
 * Null means the caller refused or did not list either representation: the route sends 406.
 */
export function catalogueContentType(accept: string | null): 'application/linkset+json' | 'application/json' | null {
  if (!accept || !accept.trim()) return 'application/linkset+json'
  const json = matchMedia(accept, 'application/json')
  const linkset = matchMedia(accept, 'application/linkset+json')
  const jsonOk = json.specificity > 0 && json.q > 0
  const linkOk = linkset.specificity > 0 && linkset.q > 0
  if (!jsonOk && !linkOk) return null
  if (jsonOk && (!linkOk || json.q > linkset.q)) return 'application/json'
  return 'application/linkset+json'
}
