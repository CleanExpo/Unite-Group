// Well-known discovery documents. They point at the public MCP server and the
// public OpenAPI file. They do not describe the private Mission Control API.

import { DEVELOPERS_PATH, MCP_PATH, OPENAPI_PATH, WHEN_TO_USE } from '@/lib/agent-surface/catalogue'
import { SITE_URL } from '@/lib/public-site'

export const MCP_PROTOCOL_VERSIONS = ['2025-11-25', '2025-06-18', '2025-03-26'] as const

export function mcpServerCard() {
  return {
    $schema: 'https://static.modelcontextprotocol.io/schemas/v1/server-card.schema.json',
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
    specVersion: '1.0',
    entries: [
      {
        identifier: 'urn:air:unite-group.in:mcp:public-catalogue',
        type: 'application/mcp-server-card+json',
        url: `${SITE_URL}/mcp/server-card`,
      },
    ],
  }
}

/** RFC 9727 linkset. */
export function apiCatalog() {
  return {
    linkset: [
      {
        anchor: `${SITE_URL}/`,
        'service-desc': [
          { href: `${SITE_URL}${OPENAPI_PATH}`, type: 'application/vnd.oai.openapi+json' },
        ],
        'service-doc': [
          { href: `${SITE_URL}${DEVELOPERS_PATH}`, type: 'text/html' },
        ],
        status: [
          { href: `${SITE_URL}/api/v1`, type: 'application/json' },
        ],
      },
    ],
  }
}
