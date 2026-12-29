/** The source `card_intake_to_client` gives a contact made by a Stripe TEST payment. A real purchase changes it to `card_order`. */
export const TEST_CONTACT_SOURCE = 'card_order_test'

/** A contact made by a test payment stays visible in the CRM, labelled, and is never counted in a figure. */
export const isTestContact = (c: { source?: string | null }): boolean => c.source === TEST_CONTACT_SOURCE

/** The same rule as a database filter: a contact with no source is an ordinary one. */
export const NOT_A_TEST_CONTACT = `source.is.null,source.neq.${TEST_CONTACT_SOURCE}`
