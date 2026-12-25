// Shared test double: a small stateful stand-in for the command-centre tables,
// for tests about what is left behind when one write lands and the next does not.
//
// It copies the database behaviour those tests rest on: updated_at changes on
// every cc_tasks update, every filter is applied, a repeated primary key is
// 23505, .single() on no row is PGRST116, the approval and event tables cannot
// be updated, and rows are returned as copies. Anything it does not know throws.
//
// It does NOT model row-level security, real trigger timing or PostgREST.

import { randomUUID } from 'node:crypto'

type Row = Record<string, unknown>
type DbError = { code?: string; message: string }
type Result = { data: unknown; error: DbError | null }
type Op = 'select' | 'insert' | 'update'

const COLUMNS: Record<string, readonly string[]> = {
  cc_tasks: [
    'id', 'founder_id', 'external_ref', 'queue_id', 'project_id', 'project_key', 'title', 'objective',
    'priority', 'status', 'agent_owner', 'risk_level', 'execution_mode', 'origin', 'dependencies',
    'human_approval_required', 'evidence_path', 'validation_required', 'linear_id', 'preview_url',
    'metadata', 'claimed_by', 'claimed_at', 'created_at', 'updated_at',
  ],
  cc_approvals: ['id', 'founder_id', 'task_id', 'decision', 'approver', 'note', 'at'],
  cc_task_events: ['id', 'founder_id', 'task_id', 'type', 'actor', 'payload', 'at'],
  cc_execution_sessions: ['id', 'founder_id', 'task_id', 'surface', 'status', 'logs_ref', 'started_at'],
}
const APPEND_ONLY = new Set(['cc_approvals', 'cc_task_events'])
const TIMESTAMPS = new Set(['at', 'created_at', 'updated_at', 'claimed_at', 'started_at'])

interface Fault {
  table: string
  op: Op
  /** The write lands and only the reply is lost. */
  afterWrite: boolean
  error: DbError
  matches: (values: Row) => boolean
}
interface Pause {
  table: string
  op: Op
  run: () => Promise<unknown>
}

function readPath(row: Row, path: string): unknown {
  const asText = path.includes('->>')
  const value = path.split(/->>?/).reduce<unknown>((at, key) => (at as Row | null | undefined)?.[key], row)
  return asText && value !== undefined && value !== null ? String(value) : value
}

/** Postgres answers with +00:00, never the Z the application wrote. */
function stamp(value: unknown): unknown {
  return typeof value === 'string' ? new Date(value).toISOString().replace('Z', '+00:00') : value
}

export function createMemoryDb() {
  const tables = new Map<string, Row[]>(Object.keys(COLUMNS).map((name) => [name, []]))
  const faults: Fault[] = []
  const pauses: Pause[] = []
  const calls: Array<{ table: string; op: Op }> = []
  let tick = Date.parse('2026-12-25T00:00:00.000Z')
  const now = () => stamp(new Date((tick += 1000)).toISOString())

  const table = (name: string): Row[] => {
    const rows = tables.get(name)
    if (!rows) throw new Error(`memory db: unknown table ${name}`)
    return rows
  }
  const checkColumns = (name: string, columns: string[]) => {
    for (const column of columns) {
      if (!COLUMNS[name].includes(column.split('->')[0])) {
        throw new Error(`memory db: unknown column ${name}.${column}`)
      }
    }
  }
  const store = (name: string, values: Row): Row => {
    checkColumns(name, Object.keys(values))
    const row: Row = { id: randomUUID() }
    if (name === 'cc_tasks') Object.assign(row, { created_at: now(), updated_at: now(), claimed_by: null, claimed_at: null })
    else if (name === 'cc_execution_sessions') row.started_at = now()
    else row.at = now()
    for (const [column, value] of Object.entries(structuredClone(values))) {
      row[column] = TIMESTAMPS.has(column) ? stamp(value) : value
    }
    return row
  }

  async function run(name: string, op: Op, values: Row, work: () => Result): Promise<Result> {
    calls.push({ table: name, op })
    const pauseAt = pauses.findIndex((pause) => pause.table === name && pause.op === op)
    if (pauseAt >= 0) await pauses.splice(pauseAt, 1)[0].run()
    const faultAt = faults.findIndex((fault) => fault.table === name && fault.op === op && fault.matches(values))
    const fault = faultAt >= 0 ? faults.splice(faultAt, 1)[0] : null
    if (fault && !fault.afterWrite) return { data: null, error: fault.error }
    const result = work()
    return structuredClone(fault ? { data: null, error: fault.error } : result)
  }

  const one = (result: Result): Result => {
    if (result.error) return result
    const rows = result.data as Row[]
    return rows.length === 1
      ? { data: rows[0], error: null }
      : { data: null, error: { code: 'PGRST116', message: `expected one row, found ${rows.length}` } }
  }

  /** A filterable query. Runs only when awaited, once every filter is known. */
  function query(
    name: string,
    op: Op,
    values: Row,
    work: (matches: (row: Row) => boolean, page: (rows: Row[]) => Row[]) => Result,
  ) {
    const filters: Array<(row: Row) => boolean> = []
    const orders: Array<{ column: string; ascending: boolean }> = []
    let max = Number.POSITIVE_INFINITY
    const execute = () =>
      run(name, op, values, () =>
        work(
          (row) => filters.every((filter) => filter(row)),
          (rows) =>
            [...rows]
              .sort((a, b) => {
                for (const { column, ascending } of orders) {
                  const [left, right] = [String(a[column] ?? ''), String(b[column] ?? '')]
                  if (left !== right) return (left < right ? -1 : 1) * (ascending ? 1 : -1)
                }
                return 0
              })
              .slice(0, max),
        ),
      )
    const chain = {
      eq(column: string, value: unknown) {
        checkColumns(name, [column])
        filters.push((row) => readPath(row, column) === value)
        return chain
      },
      in(column: string, values: readonly unknown[]) {
        checkColumns(name, [column])
        filters.push((row) => values.includes(readPath(row, column)))
        return chain
      },
      order(column: string, opts: { ascending: boolean }) {
        checkColumns(name, [column])
        orders.push({ column, ascending: opts.ascending })
        return chain
      },
      limit(count: number) {
        max = count
        return chain
      },
      select() {
        return chain
      },
      single: async () => one(await execute()),
      then<A, B>(resolve: (value: Result) => A, reject?: (reason: unknown) => B) {
        return execute().then(resolve, reject)
      },
    }
    return chain
  }

  const client = {
    from(name: string) {
      const rows = table(name)
      return {
        select: () => query(name, 'select', {}, (matches, page) => ({ data: page(rows.filter(matches)), error: null })),
        insert: (values: Row) =>
          query(name, 'insert', values, () => {
            if (values.id !== undefined && rows.some((row) => row.id === values.id)) {
              return { data: null, error: { code: '23505', message: 'duplicate key value violates unique constraint' } }
            }
            const row = store(name, values)
            rows.push(row)
            return { data: [row], error: null }
          }),
        update: (values: Row) => {
          if (APPEND_ONLY.has(name)) throw new Error(`memory db: ${name} cannot be updated`)
          checkColumns(name, Object.keys(values))
          return query(name, 'update', values, (matches) => {
            const changed = rows.filter(matches)
            for (const row of changed) {
              Object.assign(row, structuredClone(values))
              if (name === 'cc_tasks') row.updated_at = now()
            }
            return { data: changed, error: null }
          })
        },
      }
    },
  }

  return {
    /** Cast at the call site: the stores each declare their own minimal client type. */
    client: client as never,
    calls,
    /** Put a row in place directly, as if it was there before the test. */
    seed(name: string, values: Row): Row {
      const row = store(name, values)
      table(name).push(row)
      return structuredClone(row)
    },
    rows: (name: string): Row[] => structuredClone(table(name)),
    /** The next matching call returns an error. `matches` narrows it to one written row. */
    failNext(
      name: string,
      op: Op,
      opts: { afterWrite?: boolean; error?: DbError; matches?: (values: Row) => boolean } = {},
    ) {
      faults.push({
        table: name,
        op,
        afterWrite: opts.afterWrite ?? false,
        error: opts.error ?? { message: 'connection reset' },
        matches: opts.matches ?? (() => true),
      })
    },
    /** Run something just before the next matching call. Assert the returned flag: a pause that never fired proves nothing. */
    pauseNext(name: string, op: Op, work: () => Promise<unknown>): { fired: boolean } {
      const flag = { fired: false }
      pauses.push({ table: name, op, run: async () => { flag.fired = true; await work() } })
      return flag
    },
  }
}

export type MemoryDb = ReturnType<typeof createMemoryDb>
