import { afterEach, describe, expect, it } from 'vitest'
import { createHash } from 'node:crypto'
import {
  ASSUMPTIONS, CELL, FACTS, groundOf, LABEL, METHOD, puddleDepth, SEE_THROUGH_HOUSE, SIMPLIFIED, spread, STEP, waterPath, type Ground, type Pour,
} from './water-path'
import { startWorldServer, type RunningWorldServer } from './service/http-server'

const RATE = FACTS.burstLitresPerDay.value / 1000 / 86_400

/** A bare level plate, n cells square, that holds the same everywhere. */
function plate(n: number, holds: number): Ground {
  const zeros = () => new Float64Array(n * n)
  return { nx: n, nz: n, cell: CELL, kind: new Uint8Array(n * n), holds: zeros().fill(holds), ease: zeros().fill(1), gap: zeros(), level: zeros(), takes: zeros().fill(1), covered: new Uint8Array(n * n) }
}

function centre(n: number): number[] {
  const c = Math.floor(n / 2) * (n + 1)
  return [-n - 1, -n, -n + 1, -1, 0, 1, n - 1, n, n + 1].map(d => c + d)
}

const pourFor = (n: number, seconds: number, followed = 0): Pour => ({ rate: RATE, cells: centre(n), offWhenWet: [], offAfter: seconds, followed })
const sum = (v: Float64Array) => v.reduce((a, b) => a + b, 0)
const radius = (depth: Float64Array) => Math.sqrt(depth.filter(d => d > 1e-4).length * CELL * CELL / Math.PI)

function read(text: string): number[] {
  const bytes = Buffer.from(text, 'base64')
  return Array.from({ length: bytes.length / 4 }, (_, i) => bytes.readFloatLE(i * 4))
}

const path = waterPath('kitchen-hose')!
const arrival = read(path.arrival)
const depth = read(path.depth)
const at = (x: number, z: number) => Math.floor(z / CELL) * path.grid.columns + Math.floor(x / CELL)
const room = (id: string) => path.rooms.find(r => r.room === id)!

describe('the physics agrees with published results', () => {
  it('a puddle is as deep as the two worked examples in its source: water on paraffin 0.44 cm, mercury on glass 0.36 cm', () => {
    const half = (degrees: number) => Math.sin(degrees * Math.PI / 360)
    expect(puddleDepth(0.072, 1000, half(107)) * 100).toBeCloseTo(0.44, 2)
    expect(puddleDepth(0.487, 13_500, half(140)) * 100).toBeCloseTo(0.36, 2)
  })

  it('a sheet fed at a steady rate spreads as Huppert 1982 found (table 1b: 0.715 in theory), within 8 per cent', () => {
    const viscosity = FACTS.viscosity.value / FACTS.density.value
    for (const seconds of [10, 20, 40]) {
      const expected = 0.715 * (9.80665 * RATE ** 3 / (3 * viscosity)) ** (1 / 8) * Math.sqrt(seconds)
      const found = radius(spread(plate(121, 0), pourFor(121, seconds)).depth)
      expect(Math.abs(found / expected - 1)).toBeLessThan(0.08)
    }
  })

  it('left alone, water on a level floor settles close to puddle depth and covers the area that depth gives', () => {
    const holds = 2.7e-3
    const flow = spread(plate(121, holds), pourFor(121, 40, 10))
    const wet = flow.depth.filter(d => d >= holds / 2).length * CELL * CELL
    expect(wet / (flow.poured / holds)).toBeGreaterThan(0.85)
    expect(wet / (flow.poured / holds)).toBeLessThan(1.1)
  })
})

describe('the house', () => {
  it('no water is made or lost: what was poured stands on the floor', () => {
    const standing = depth.reduce((a, b) => a + b, 0) / 1000 * CELL * CELL * 1000
    expect(standing).toBeCloseTo(path.litresPoured, 3)
    expect(path.litresPoured).toBeCloseTo(RATE * 1000 * path.tapOffAtSeconds, 6)
  })

  it('reaches the kitchen first, then the living room and, through the wall, the study, and no other room', () => {
    expect(path.rooms.filter(r => r.reached).map(r => r.room).sort()).toEqual(['kitchen', 'living', 'study'])
    expect(room('kitchen').firstAtSeconds!).toBeLessThan(room('living').firstAtSeconds!)
    expect(room('kitchen').firstAtSeconds!).toBeLessThan(room('study').firstAtSeconds!)
    for (const r of path.rooms) expect([r.firstAtSeconds === null, r.wetSquareMetres === 0]).toEqual([!r.reached, !r.reached])
  })

  it('gives each room the first arrival and wet area its own grid shows', () => {
    const { rooms } = SEE_THROUGH_HOUSE
    const centreOf = (i: number) => [(i % path.grid.columns + 0.5) * CELL, (Math.floor(i / path.grid.columns) + 0.5) * CELL]
    const inside = ([x0, z0, x1, z1]: readonly number[], i: number) => {
      const [x, z] = centreOf(i)
      return x > x0 && x < x1 && z > z0 && z < z1
    }
    for (const r of path.rooms) {
      const wet = arrival.map((_, i) => i).filter(i => arrival[i] >= 0 && inside(rooms[r.room].box, i))
      const hidden = wet.filter(i => SEE_THROUGH_HOUSE.covered.some(box => inside(box, i)))
      expect(r.wetSquareMetres).toBeCloseTo(wet.length * 0.0025, 4)
      expect(r.hiddenSquareMetres).toBeCloseTo(hidden.length * 0.0025, 4)
      if (r.firstAtSeconds !== null) expect(r.firstAtSeconds).toBeCloseTo(wet.reduce((least, i) => Math.min(least, arrival[i]), Infinity), 3)
    }
    // The study cupboard hides some of the wet carpet.
    expect(room('study').hiddenSquareMetres).toBeGreaterThan(0)
  })

  it('turns the tap off when water first touches the near edge of the table, 4.2 m from the back wall', () => {
    const edge = arrival.filter((when, i) => when >= 0 && Math.floor(i / path.grid.columns) === 84)
    expect(edge.reduce((least, when) => Math.min(least, when), Infinity)).toBeCloseTo(path.tapOffAtSeconds, 3)
    expect(path.followedForSeconds / path.tapOffAtSeconds).toBeCloseTo(ASSUMPTIONS.followed.value, 1)
  })

  it('starts where the hose split and wets each other place after one beside it, never by jumping a dry one', () => {
    const { columns, rows } = path.grid
    const first = arrival.reduce((best, when, i) => (when >= 0 && (best < 0 || when < arrival[best]) ? i : best), -1)
    expect(Math.abs(first % columns - path.source.x / CELL)).toBeLessThan(5)
    expect(Math.abs(Math.floor(first / columns) - path.source.z / CELL)).toBeLessThan(4)
    arrival.forEach((when, i) => {
      if (when < 0 || when <= arrival[first] + 0.31) return   // still landing under the split
      const x = i % columns
      const beside = [x > 0 ? i - 1 : -1, x < columns - 1 ? i + 1 : -1, i - columns, i + columns < columns * rows ? i + columns : -1]
      expect(beside.some(j => j >= 0 && arrival[j] >= 0 && arrival[j] <= when)).toBe(true)
    })
  })

  it('no water gets past the frame, and none stands deeper under a wall than the gap there', () => {
    const ground = groundOf(SEE_THROUGH_HOUSE)
    let under = 0
    ground.ease.forEach((ease, i) => { if (ease === 0) expect(depth[i]).toBe(0) })
    ground.gap.forEach((gap, i) => { if (gap > 0) { under = Math.max(under, depth[i]); expect(depth[i] / 1000).toBeLessThanOrEqual(gap) } })
    expect(under).toBeGreaterThan(0)
  })

  it('has a way through every doorway: with no water able to pass under a wall, every room is still joined to the rest', () => {
    const ground = groundOf(SEE_THROUGH_HOUSE)
    const reached = new Set([at(10, 0.4)])
    for (const i of reached) {
      for (const j of [i - 1, i + 1, i - ground.nx, i + ground.nx]) if (ground.ease[j] > 0 && ground.gap[j] === 0) reached.add(j)
    }
    for (const [name, { box: [x0, z0, x1, z1] }] of Object.entries(SEE_THROUGH_HOUSE.rooms)) {
      expect([name, reached.has(at((x0 + x1) / 2, (z0 + z1) / 2))]).toEqual([name, true])
    }
  })

  it('keeps every doorway as wide as the house has it, and the split under the sink', () => {
    const widths = SEE_THROUGH_HOUSE.doorways.map(({ box: [x0, z0, x1, z1] }) => Math.max(x1 - x0, z1 - z0).toFixed(2))
    expect(widths).toEqual(['0.87', '0.87', '0.87', '0.87', '1.60', '0.87', '0.88'])
    expect(path.source).toEqual({ x: 10, z: 0.4 })
    expect(SEE_THROUGH_HOUSE.covered.at(-1)).toEqual([7.70, 1.30, 8.08, 2.90])   // the study cupboard
  })

  it('gets into the study only under the wall, and a wider gap wets more of it', () => {
    const ground = groundOf(SEE_THROUGH_HOUSE)
    const pour: Pour = { rate: RATE, cells: [at(10, 0.4)], offWhenWet: [], offAfter: 75, followed: 1 }
    const through = (gap: number) => {
      const flow = spread({
        ...ground, gap: ground.gap.map(g => (g > 0 ? gap : 0)), ease: ground.ease.map((e, i) => (ground.gap[i] > 0 && gap === 0 ? 0 : e)),
      }, pour)
      let study = 0
      for (let z = 0.3; z < 2.9; z += CELL) for (let x = 5.2; x < 8.05; x += CELL) study += flow.depth[at(x, z)]
      return study
    }
    const [none, tight, usual, wide] = [0, 0.4e-3, ASSUMPTIONS.plateGap.value, 1e-3].map(through)
    expect(none).toBe(0)
    expect(usual).toBeGreaterThan(tight)
    expect(wide).toBeGreaterThan(usual)
  })

  it('halving the step moves the tap-off time by under 3 per cent and the wet area by under 3 per cent', () => {
    const ground = groundOf(SEE_THROUGH_HOUSE)
    const table = Array.from({ length: 40 }, (_, i) => at(8.92 + i * CELL, 4.2))
    const pour: Pour = { rate: RATE, cells: [at(10, 0.4)], offWhenWet: table, offAfter: 3600, followed: 2 }
    const [long, short] = [spread(ground, pour), spread(ground, pour, STEP / 2)]
    const wet = (a: Float64Array) => a.filter(v => v !== Infinity).length
    expect(Math.abs(long.offAt / short.offAt - 1)).toBeLessThan(0.03)
    expect(Math.abs(wet(long.arrival) / wet(short.arrival) - 1)).toBeLessThan(0.03)
    expect(sum(long.depth) * CELL * CELL).toBeCloseTo(long.poured, 9)
  })

  it('refuses to pour where no water can go, or for ever', () => {
    expect(() => spread(groundOf(SEE_THROUGH_HOUSE), { rate: RATE, cells: [0], offWhenWet: [], offAfter: 1, followed: 0 })).toThrow('where none can go')
    expect(() => spread(plate(9, 0), pourFor(9, Infinity))).toThrow('must go off')
  })

  it('is the same path every time and on every machine', () => {
    // Changing a fact, an assumption, the house or the method changes this. Read the new path before changing it here.
    expect(createHash('sha256').update(path.arrival).update(path.depth).digest('hex')).toBe('5f14f7445f08951c3779b92396b531a02ae5e35f4477705db3866b9b3a6c77d4')
  })
})

describe('what the answer says about itself', () => {
  it('is labelled illustrative while anything it rests on is an assumption', () => {
    expect(Object.keys(ASSUMPTIONS).length).toBeGreaterThan(0)
    expect([path.basis, path.label]).toEqual(['illustrative', LABEL])
    expect(LABEL).toContain('Illustrative')
  })

  it('gives every fact and method a source and address, and every assumption its reason', () => {
    for (const f of Object.values(FACTS)) {
      expect(f.source.trim()).not.toBe('')
      expect(f.url).toMatch(/^https:\/\//)
    }
    for (const m of METHOD) expect([m.source.trim() !== '', m.url.startsWith('https://')]).toEqual([true, true])
    for (const a of Object.values(ASSUMPTIONS)) expect(a.why.trim()).not.toBe('')
    expect([path.facts, path.method, path.assumptions, path.simplified]).toEqual([FACTS, METHOD, ASSUMPTIONS, SIMPLIFIED])
    expect(FACTS.burstLitresPerDay.source).toContain('estimate for a burst flexi hose, not a test')
    expect([FACTS.burstLitresPerDay.value, FACTS.viscosity.value, FACTS.density.value, FACTS.surfaceTension.value]).toEqual([61_000, 0.890e-3, 998.21, 71.97e-3])
  })

  it('fills the grid it describes', () => {
    expect(path.grid).toMatchObject({ columns: 240, rows: 200, cellMetres: 0.05, order: 'back row first, x rising along each row' })
    expect(path.grid.dry).toContain('-1')
    expect([arrival.length, depth.length]).toEqual([path.grid.columns * path.grid.rows, path.grid.columns * path.grid.rows])
    expect(arrival.every(v => v === -1 || v > 0)).toBe(true)
    expect(depth.every(v => v >= 0)).toBe(true)
  })
})

describe('GET /water-path/<id>', () => {
  let running: RunningWorldServer | null = null
  afterEach(async () => { await running?.close(); running = null })

  it('answers in both modes, leaves the world alone, and knows no other path', async () => {
    for (const mode of ['live', 'test'] as const) {
      running = await startWorldServer({ mode, port: 0 })
      const before = JSON.stringify(running.service.current)
      const found = await fetch(`${running.url}/water-path/kitchen-hose`)
      expect([found.status, await found.json()]).toEqual([200, { ok: true, path: JSON.parse(JSON.stringify(path)) }])
      for (const id of ['bathroom', 'constructor', '__proto__', 'KITCHEN-HOSE', '']) {
        expect((await fetch(`${running.url}/water-path/${id}`)).status).toBe(404)
      }
      expect((await fetch(`${running.url}/water-path/kitchen-hose`, { method: 'POST', body: '{}' })).status).toBe(404)
      expect([JSON.stringify(running.service.current), running.service.attempts.length]).toEqual([before, 0])
      await running.close()
      running = null
    }
  })
})
