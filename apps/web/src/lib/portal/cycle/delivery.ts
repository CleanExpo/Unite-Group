// Phill's recorded direction, 14/12/2026, UNI-3981. No general transport.
// The database limits recipient, template, phase and run. There is no client route.
export async function dispatch(
  enabled: boolean,
  route: string,
  state: string,
  notice: () => Promise<void>,
) {
  if (enabled !== true || route !== 'founder_failure' || !['failed', 'missing'].includes(state))
    throw Error('Delivery disabled')
  await notice()
}
