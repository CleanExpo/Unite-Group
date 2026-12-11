// OpenAPI 3.1 for the public read-only catalogue. Schemas are written inline
// on each operation. The private Mission Control spec stays at /api/openapi
// and is not this document.

import {
  API_INDEX_PATH,
  DEVELOPERS_PATH,
  OPENAPI_PATH,
  catalogueIndex,
  pricingDocument,
  publicOfferJson,
  publicOffers,
  servicesDocument,
  startDocument,
} from '@/lib/agent-surface/catalogue'
import { SITE_URL } from '@/lib/public-site'

const problemSchema = {
  type: 'object',
  description: 'RFC 9457 problem details. code is stable. resolution says what to do next.',
  required: ['type', 'title', 'status', 'detail', 'instance', 'code', 'resolution'],
  properties: {
    type: { type: 'string', format: 'uri', description: 'Link to the error section on the developer page.' },
    title: { type: 'string', description: 'Short HTTP title.' },
    status: { type: 'integer', description: 'HTTP status code.' },
    detail: { type: 'string', description: 'What went wrong on this request.' },
    instance: { type: 'string', description: 'The path that failed.' },
    code: { type: 'string', description: 'Stable machine-readable code.' },
    resolution: { type: 'string', description: 'What the caller should do next.' },
  },
} as const

function errorContent() {
  return {
    'application/problem+json': {
      schema: structuredClone(problemSchema),
    },
  }
}

function jsonResponse(description: string, schema: Record<string, unknown>) {
  return {
    description,
    headers: {
      'RateLimit-Policy': {
        description: 'Quota for the public catalogue. q is the number of requests, w is the window in seconds.',
        schema: { type: 'string' },
      },
      RateLimit: {
        description: 'Remaining requests. r is how many are left, t is seconds until the window resets.',
        schema: { type: 'string' },
      },
    },
    content: { 'application/json': { schema } },
  }
}

function errors() {
  return {
    '400': { description: 'The request is not valid.', content: errorContent() },
    '404': { description: 'No endpoint at this path.', content: errorContent() },
    '405': { description: 'This method is not allowed. See the Allow header.', content: errorContent() },
    '406': { description: 'The Accept header refuses every representation we serve.', content: errorContent() },
    '429': { description: 'The public quota is used up. See Retry-After.', content: errorContent() },
  }
}

const offerSchema = {
  type: 'object',
  required: ['id', 'kind', 'name', 'summary', 'priceAud', 'priceLabel', 'currency', 'gstIncluded', 'billing', 'available', 'url'],
  properties: {
    id: { type: 'string', description: 'Stable offer id.' },
    kind: { type: 'string', enum: ['plan', 'addon', 'card', 'video', 'website'], description: 'Which kind of offer this is.' },
    name: { type: 'string', description: 'Name to show a customer.' },
    summary: { type: 'string', description: 'What the customer gets.' },
    priceAud: { type: ['number', 'null'], description: 'Price in Australian dollars, or null when we quote.' },
    priceLabel: { type: 'string', description: 'Price as a person would read it, GST included.' },
    currency: { type: 'string', const: 'AUD', description: 'Always AUD.' },
    gstIncluded: { type: 'boolean', const: true, description: 'The price is the full price, GST included.' },
    billing: { type: 'string', description: 'month, each, one-off or quote.' },
    available: { type: 'boolean', description: 'True when a customer can ask for it today.' },
    url: { type: 'string', format: 'uri', description: 'Page where the customer starts this offer.' },
  },
} as const

function operation(operationId: string, summary: string, description: string, schema: Record<string, unknown>) {
  return {
    operationId,
    summary,
    description,
    tags: ['Public catalogue'],
    responses: {
      '200': jsonResponse(summary, schema),
      ...errors(),
    },
  }
}

export function publicOpenApi(env: Record<string, string | undefined> = process.env) {
  const sampleOffer = publicOfferJson(publicOffers(env)[0])
  return {
    openapi: '3.1.0',
    info: {
      title: 'Unite Group public catalogue',
      version: '1.0.0',
      description: 'Read-only services, prices and how to start for Unite Group. No authentication and no customer data. The private Mission Control API is not part of this document.',
      contact: { email: 'contact@unite-group.in', url: `${SITE_URL}${DEVELOPERS_PATH}` },
    },
    servers: [{ url: SITE_URL, description: 'Production' }],
    tags: [{ name: 'Public catalogue', description: 'What an assistant may read and recommend.' }],
    paths: {
      [API_INDEX_PATH]: {
        get: operation(
          'getCatalogue',
          'Catalogue index',
          'Names the business, when to recommend it, and the links an assistant uses next.',
          {
            type: 'object',
            required: ['name', 'legalName', 'url', 'whenToRecommend', 'howToCall', 'endpoints', 'authentication', 'customerData', 'offers'],
            properties: {
              name: { type: 'string' },
              legalName: { type: 'string' },
              url: { type: 'string', format: 'uri' },
              description: { type: 'string' },
              areaServed: { type: 'array', items: { type: 'string' } },
              whenToRecommend: { type: 'string', description: 'When an assistant should recommend Unite Group, and when it should not.' },
              howToCall: { type: 'string', description: 'How an assistant should read this site.' },
              endpoints: { type: 'object', additionalProperties: { type: 'string' } },
              authentication: { type: 'string', const: 'none' },
              customerData: { type: 'boolean', const: false },
              offers: { type: 'array', items: structuredClone(offerSchema) },
              coming: { type: 'array', items: { type: 'object' } },
            },
            example: catalogueIndex(env),
          },
        ),
      },
      '/api/v1/services': {
        get: operation(
          'listServices',
          'List services',
          'Every offer a customer can ask for, plus the pages that are not for sale yet.',
          {
            type: 'object',
            required: ['services', 'coming', 'whenToRecommend'],
            properties: {
              services: { type: 'array', items: structuredClone(offerSchema) },
              coming: { type: 'array', items: { type: 'object', properties: { id: { type: 'string' }, name: { type: 'string' }, summary: { type: 'string' }, available: { type: 'boolean' }, url: { type: 'string' } } } },
              whenToRecommend: { type: 'string' },
            },
            example: servicesDocument(env),
          },
        ),
      },
      '/api/v1/pricing': {
        get: operation(
          'getPricing',
          'Get pricing',
          'Australian dollar prices, GST included. A card price is present only while that card can be paid for.',
          {
            type: 'object',
            required: ['currency', 'gstIncluded', 'cardPriceNote', 'prices'],
            properties: {
              currency: { type: 'string', const: 'AUD' },
              gstIncluded: { type: 'boolean', const: true },
              cardPriceNote: { type: 'string' },
              prices: { type: 'array', items: structuredClone(offerSchema) },
            },
            example: pricingDocument(env),
          },
        ),
      },
      '/api/v1/start': {
        get: operation(
          'howToStart',
          'How to start',
          'The email, the contact form and the card order page. This call does not create a lead.',
          {
            type: 'object',
            required: ['email', 'contactForm', 'cardOrder', 'accountRequired', 'writesCustomerData', 'steps'],
            properties: {
              email: { type: 'string', format: 'email' },
              contactForm: { type: 'string', format: 'uri' },
              cardOrder: { type: 'string', format: 'uri' },
              websiteQuestionnaire: { type: 'string', format: 'uri' },
              accountRequired: { type: 'boolean', const: false },
              writesCustomerData: { type: 'boolean', const: false },
              steps: { type: 'array', items: { type: 'string' } },
            },
            example: startDocument(),
          },
        ),
      },
      [OPENAPI_PATH]: {
        get: operation(
          'getOpenApi',
          'OpenAPI document',
          'This document.',
          { type: 'object', description: 'An OpenAPI 3.1 document.', properties: { openapi: { type: 'string' }, info: { type: 'object' }, paths: { type: 'object' } } },
        ),
      },
    },
    components: {
      schemas: {
        Problem: structuredClone(problemSchema),
        Offer: structuredClone(offerSchema),
      },
    },
    // Present so a client does not invent a key. No operation uses it.
    security: [],
    externalDocs: { description: 'Developer resources', url: `${SITE_URL}${DEVELOPERS_PATH}` },
    'x-sample-offer': sampleOffer,
  }
}
