/**
 * Where the water goes after a hose bursts under the kitchen sink of the see-through house, and when it gets there
 * (UNI-4362). Water is a thin sheet on a nearly level floor: it runs from high to low, a dry floor holds it back until it
 * stands as deep as a puddle does, and a wall lets a little through under its bottom plate.
 *
 * ILLUSTRATIVE. The physics and the burst rate have named sources (FACTS). How carpet, walls and cabinets hold the water up
 * does not (ASSUMPTIONS), so the whole answer carries the label until every assumption has a source. No figure from it may
 * be shown to a player as a measurement.
 *
 * Reads nothing, keeps nothing and changes no world state. Only + - * / and Math.sqrt are used on the numbers, which every
 * JavaScript engine rounds the same way, so the same path comes out everywhere.
 */

export interface Fact {
  readonly value: number
  readonly unit: string
  readonly source: string
  readonly url: string
}

export interface Assumption {
  readonly value: number
  readonly unit: string
  /** What the number stands for and why it was chosen. Not evidence. */
  readonly why: string
}

const fact = (value: number, unit: string, source: string, url: string): Fact => Object.freeze({ value, unit, source, url })
const assume = (value: number, unit: string, why: string): Assumption => Object.freeze({ value, unit, why })

const WATER = 'https://saylordotorg.github.io/text_general-chemistry-principles-patterns-and-applications-v1.0/s34-appendix-f-properties-of-water.html'

/** Read 30/12/2026. */
export const FACTS = Object.freeze({
  burstLitresPerDay: fact(61_000, 'L in 24 hours', 'Suncorp Group, Money down the drain: a licensed plumber\'s estimate for a burst flexi hose, not a test',
    'https://www.suncorpgroup.com.au/news/news/flexihose-study'),
  viscosity: fact(0.890e-3, 'Pa s at 25 C', 'Saylor Academy, General Chemistry, Appendix F (from the CRC Handbook, 84th edition)', WATER),
  density: fact(998.21, 'kg/m3 at 20 C', 'Saylor Academy, General Chemistry, Appendix F (from the CRC Handbook, 84th edition)', WATER),
  surfaceTension: fact(71.97e-3, 'N/m at 25 C', 'Wikipedia, Surface tension, table of values', 'https://en.wikipedia.org/wiki/Surface_tension'),
})

/** Where each part of the method comes from. Read 30/12/2026. */
export const METHOD = Object.freeze([
  Object.freeze({ what: 'How deep a wide puddle stands', source: 'Wikipedia, Surface tension, Puddles on a surface', url: 'https://en.wikipedia.org/wiki/Surface_tension' }),
  Object.freeze({ what: 'How a thin sheet of water spreads under its own weight', source: 'Huppert 1982, J. Fluid Mech. 121, 43-58',
    url: 'https://www.cambridge.org/core/journals/journal-of-fluid-mechanics/article/propagation-of-twodimensional-and-axisymmetric-viscous-gravity-currents-over-a-rigid-horizontal-surface/84F12436224D90DC80344AEFC94427F8' }),
])

export const ASSUMPTIONS = Object.freeze({
  contactAngleHalfSine: assume(0.5, 'sine of half the contact angle', 'Water meets a sealed timber floor at 60 degrees'),
  carpetHolds: assume(3e-3, 'm of water', 'Water runs on along the slab under the underlay before the pile is soaked. Another guess the study depends on: 6 mm gives 1.3 square metres'),
  carpetEase: assume(0.35, 'share of open-floor flow', 'Pile and underlay slow the sheet'),
  plateGap: assume(0.7e-3, 'm', 'The gap between every inside or outside bottom plate and the slab. A guess that decides how wet the study gets: 0.35 mm gives 0.7 square metres, 1.4 mm gives 5.9'),
  coveredEase: assume(0.55, 'share of open-floor flow', 'Cabinets and the refrigerator stand in the way'),
  timberAbove: assume(7.5e-3, 'm above the carpet base', 'The house draws its timber boards this thick, laid straight on the slab'),
  unevenFloor: assume(0.9e-3, 'm, typical', 'No floor is dead level'),
  unevenHold: assume(0.1, 'share, typical', 'A puddle\'s edge is never even'),
  tapOffLine: assume(4.2, 'm from the back wall', 'The tap goes off when water reaches the near edge of the dining table'),
  followed: assume(8, 'times as long again', 'How long the water is followed after the tap goes off. The living room has all but stopped by then; the study is still slowly getting wetter'),
})

/** What else is left out or taken as read, in words. Goes out with the answer. */
export const SIMPLIFIED: readonly string[] = Object.freeze([
  'No water leaves the house. The cavity flashing is fixed to the outside of the frame and stands above the floor, so it is taken to turn back water that gets under an outside wall. Under outside doors it stops below the floor, so some water could get out there; that is left out.',
  'Outside doors are treated as wall.',
  'Water lands straight on the kitchen floor over a patch 35 cm by 25 cm, not inside the cabinet first.',
  'The dips and rises of the floor are made up. Another made-up floor gives another shape.',
  'Each square of the grid is 5 cm. A finer grid wets about a fifth to a quarter more of the study.',
  'The gap under a wall is taken to be full when the water beside it stands twice as high as a puddle on the timber.',
  'Tile and vinyl finish level with the timber.',
  'Nothing soaks up into plasterboard, timber or cabinets, so this says nothing about how high a wall is wet.',
  'A place counts as wet when it has half the water it can hold before passing any on.',
])

const GRAVITY = 9.80665   // standard gravity, exact by definition

/** How deep a wide puddle stands: the depth at which its weight balances the pull of its edge. Metres. */
export function puddleDepth(surfaceTension: number, density: number, halfSine: number): number {
  return 2 * halfSine * Math.sqrt(surfaceTension / (GRAVITY * density))
}

export type Kind = 'outside' | 'timber' | 'carpet' | 'vinyl' | 'tile' | 'wall'
const KINDS: readonly Kind[] = ['outside', 'timber', 'carpet', 'vinyl', 'tile', 'wall']

/** [x0, z0, x1, z1] in metres. x runs along the street, z from the back wall to the street. */
type Box = readonly [number, number, number, number]

export interface Plan {
  readonly id: string
  readonly width: number
  readonly depth: number
  readonly rooms: Readonly<Record<string, { readonly box: Box; readonly floor: Kind }>>
  readonly doorways: ReadonlyArray<{ readonly box: Box; readonly floor: Kind }>
  /** Things standing on the floor where the water goes. They slow it, and hide it. */
  readonly covered: readonly Box[]
}

/**
 * The see-through house, copied from tools/see_through_house/build_house.py and fitout.py in CleanExpo/Restoration-World at
 * 17ba6bd. If the house changes there, this must change with it.
 */
export const SEE_THROUGH_HOUSE: Plan = Object.freeze({
  id: 'see-through-house',
  width: 12,
  depth: 10,
  rooms: {
    'bed-1': { box: [0.25, 6.55, 3.85, 9.75], floor: 'carpet' },
    bathroom: { box: [0.25, 4.54, 3.85, 6.44], floor: 'tile' },
    laundry: { box: [0.25, 3.05, 3.85, 4.43], floor: 'vinyl' },
    'bed-2': { box: [0.25, 0.25, 3.85, 2.94], floor: 'carpet' },
    hall: { box: [3.96, 1.85, 5.06, 9.75], floor: 'carpet' },
    linen: { box: [3.96, 0.25, 5.06, 1.74], floor: 'carpet' },
    study: { box: [5.17, 0.25, 8.10, 2.94], floor: 'carpet' },
    living: { box: [5.17, 3.05, 11.75, 9.75], floor: 'timber' },
    kitchen: { box: [8.21, 0.25, 11.75, 3.05], floor: 'timber' },
  },
  // Each runs a little past the wall on both sides, so no sliver of wall is left across it.
  doorways: [
    { box: [3.80, 6.73, 4.01, 7.60], floor: 'carpet' }, { box: [3.80, 5.03, 4.01, 5.90], floor: 'tile' },
    { box: [3.80, 3.28, 4.01, 4.15], floor: 'vinyl' }, { box: [3.80, 1.98, 4.01, 2.85], floor: 'carpet' },
    { box: [5.01, 4.80, 5.22, 6.40], floor: 'timber' }, { box: [5.01, 1.98, 5.22, 2.85], floor: 'carpet' },
    { box: [4.07, 1.69, 4.95, 1.90], floor: 'carpet' },
  ],
  covered: [[8.95, 0.25, 11.75, 0.83], [11.17, 0.85, 11.75, 2.85], [8.75, 1.90, 10.55, 2.47], [8.25, 0.25, 8.91, 0.95], [7.70, 1.30, 8.08, 2.90]],
} satisfies Plan)

export const CELL = 0.05

export interface Ground {
  readonly nx: number
  readonly nz: number
  readonly cell: number
  /** Index into KINDS for each cell, back row first. */
  readonly kind: Uint8Array
  /** Depth of water a cell keeps before any moves on, metres. */
  readonly holds: Float64Array
  /** 1 on open floor, less where something slows the water, 0 where none can go. */
  readonly ease: Float64Array
  /** Where water can only get through a narrow gap, how wide the gap is, metres; 0 where it runs open. */
  readonly gap: Float64Array
  /** Height of the floor, metres. */
  readonly level: Float64Array
  /**
   * Metres of water that raise the water level in the cell by a metre: 1 on open floor. A gap under a plate is soon full,
   * and after that the level is a pressure, so there it is far less.
   */
  readonly takes: Float64Array
  /** 1 where something stands on the floor. */
  readonly covered: Uint8Array
}

/** Repeatable unevenness: smoothed noise with a typical size of 1, made from whole-number arithmetic. */
function uneven(nx: number, nz: number, reach: number, seed: number): Float64Array {
  let from = new Float64Array(nx * nz)
  for (let i = 0; i < from.length; i++) {
    let h = Math.imul(i + 1, 0x9e3779b1) ^ seed
    h = Math.imul(h ^ (h >>> 15), 0x85ebca6b)
    h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35)
    from[i] = ((h ^ (h >>> 16)) >>> 0) / 0x100000000 - 0.5
  }
  // Two passes of a plain average each way, wrapping at the edges.
  for (let pass = 0; pass < 4; pass++) {
    const to = new Float64Array(nx * nz)
    for (let z = 0; z < nz; z++) {
      for (let x = 0; x < nx; x++) {
        let sum = 0
        for (let d = -reach; d <= reach; d++) {
          sum += pass % 2 === 0 ? from[z * nx + ((x + d + nx) % nx)] : from[((z + d + nz) % nz) * nx + x]
        }
        to[z * nx + x] = sum / (2 * reach + 1)
      }
    }
    from = to
  }
  let square = 0
  for (const v of from) square += v * v
  const size = Math.sqrt(square / from.length)
  return from.map(v => v / size)
}

export function groundOf(plan: Plan): Ground {
  const A = ASSUMPTIONS
  const nx = Math.round(plan.width / CELL)
  const nz = Math.round(plan.depth / CELL)
  const kind = new Uint8Array(nx * nz)
  const covered = new Uint8Array(nx * nz)
  const fill = (into: Uint8Array, [x0, z0, x1, z1]: Box, value: number) => {
    for (let z = 0; z < nz; z++) {
      for (let x = 0; x < nx; x++) {
        const cx = (x + 0.5) * CELL
        const cz = (z + 0.5) * CELL
        if (cx >= x0 && cx <= x1 && cz >= z0 && cz <= z1) into[z * nx + x] = value
      }
    }
  }
  const shell = (inset: number): Box => [inset, inset, plan.width - inset, plan.depth - inset]
  fill(kind, shell(0.15), KINDS.indexOf('wall'))   // the frame, and every inside wall not replaced by a room below
  for (const room of Object.values(plan.rooms)) fill(kind, room.box, KINDS.indexOf(room.floor))
  for (const door of plan.doorways) fill(kind, door.box, KINDS.indexOf(door.floor))
  for (const box of plan.covered) fill(covered, box, 1)

  const puddle = puddleDepth(FACTS.surfaceTension.value, FACTS.density.value, A.contactAngleHalfSine.value)
  const of: Record<Kind, readonly [holds: number, ease: number, level: number]> = {
    outside: [0, 0, 0],
    timber: [puddle, 1, A.timberAbove.value],
    vinyl: [puddle, 1, A.timberAbove.value],
    tile: [puddle, 1, A.timberAbove.value],
    carpet: [A.carpetHolds.value, A.carpetEase.value, 0],
    wall: [A.plateGap.value, 1, 0],   // passes on once the level there is above the top of the gap
  }
  const edge = uneven(nx, nz, 3, 27)
  const floor = uneven(nx, nz, 11, 28)
  const holds = new Float64Array(nx * nz)
  const ease = new Float64Array(nx * nz)
  const level = new Float64Array(nx * nz)
  for (let i = 0; i < kind.length; i++) {
    const [h, e, l] = of[KINDS[kind[i]]]
    holds[i] = h * Math.min(1.4, Math.max(0.7, 1 + A.unevenHold.value * edge[i]))
    ease[i] = e * (covered[i] ? A.coveredEase.value : 1)
    level[i] = l + A.unevenFloor.value * floor[i]
  }
  const gap = Float64Array.from(kind, k => (KINDS[k] === 'wall' ? A.plateGap.value : 0))
  const takes = gap.map(b => (b > 0 ? b / (2 * (A.timberAbove.value + puddle)) : 1))
  return { nx, nz, cell: CELL, kind, holds, ease, gap, level, takes, covered }
}

export interface Pour {
  /** Cubic metres a second. */
  readonly rate: number
  /** The cells the water lands on. */
  readonly cells: readonly number[]
  /** The tap goes off when any of these cells is wet, or after `offAfter` seconds. */
  readonly offWhenWet: readonly number[]
  readonly offAfter: number
  /** How long the water is followed after that, as a multiple of the time to the tap going off. */
  readonly followed: number
}

export interface Spread {
  readonly offAt: number
  readonly seconds: number
  /** Cubic metres. */
  readonly poured: number
  /** Seconds until water stands in each cell; Infinity where none ever does. */
  readonly arrival: Float64Array
  /** Metres of water in each cell at the end. */
  readonly depth: Float64Array
}

/** Seconds. Once the tap is off the water only creeps, and each step is four times as long. */
export const STEP = 0.1

/**
 * Follows the water. Between two cells the flow is that of a thin sheet running downhill under its own weight,
 * g h^3 / (3 v) times the slope of the surface (Huppert 1982, J. Fluid Mech. 121, 43-58), with h the depth where it comes
 * from. Only the water a cell does not hold can leave it, so h^3 is h^2 times that share.
 *
 * Each step levels every row and then every column (the next step the other way round), each solved as a whole, so a long
 * step stays steady; the tests check that halving it changes little. Water is only ever moved from one cell to its
 * neighbour, so none is made or lost.
 */
export function spread(ground: Ground, pour: Pour, step: number = STEP): Spread {
  const { nx, nz, cell, holds, ease, gap, level, takes } = ground
  if (pour.cells.some(i => !(ease[i] > 0))) throw new Error('water is poured where none can go')
  if (!Number.isFinite(pour.offAfter)) throw new Error('the tap must go off some time')
  const size = nx * nz
  const depth = new Float64Array(size)   // how high water stands above the floor of each cell
  const arrival = new Float64Array(size).fill(Infinity)
  const carry = GRAVITY * FACTS.density.value / (3 * FACTS.viscosity.value) / (cell * cell)
  const each = pour.rate * step / (cell * cell) / pour.cells.length
  // How easily water passes in a second from each cell to the next one along its row, and to the one in the next row.
  const along = new Float64Array(size)
  const across = new Float64Array(size)
  for (let i = 0; i < size; i++) {
    if (i % nx < nx - 1) along[i] = carry * Math.sqrt(ease[i] * ease[i + 1])
    if (i + nx < size) across[i] = carry * Math.sqrt(ease[i] * ease[i + nx])
  }
  // Through a gap the sheet drags on both sides, g b^3 / (12 v), and how deep it stands outside makes no difference.
  const slit = gap.map(b => b * b * b / 4)
  // Only the part of the floor with water in it is worked out, and one cell round it.
  let x0 = nx, x1 = 0, z0 = nz, z1 = 0
  const include = (i: number) => {
    const x = i % nx
    const z = (i - x) / nx
    x0 = Math.min(x0, Math.max(0, x - 1)); x1 = Math.max(x1, Math.min(nx - 1, x + 1))
    z0 = Math.min(z0, Math.max(0, z - 1)); z1 = Math.max(z1, Math.min(nz - 1, z + 1))
  }
  pour.cells.forEach(include)

  const most = Math.max(nx, nz)
  const open = new Float64Array(most)    // how open the way from each cell to the next is, for the water there now
  const ahead = new Float64Array(most)
  const top = new Float64Array(most)     // the water surface at the end of the step
  /** Levels one row or column of n cells, `next` apart, starting at `first`. */
  const levelLine = (first: number, next: number, n: number, way: Float64Array, seconds: number) => {
    let any = false
    for (let k = 0, i = first; k < n - 1; k++, i += next) {
      open[k] = 0
      if (way[i] === 0) continue
      const from = level[i] + depth[i] > level[i + next] + depth[i + next] ? i : i + next
      const loose = depth[from] - holds[from]
      if (loose <= 0) continue
      const narrow = Math.max(slit[i], slit[i + next])
      open[k] = seconds * way[i] * (narrow > 0 ? narrow : depth[from] * depth[from] * loose)
      any = true
    }
    if (!any) return
    open[n - 1] = 0
    for (let k = 0, i = first; k < n; k++, i += next) {
      const before = k > 0 ? open[k - 1] : 0
      const share = takes[i] + before + open[k] - (k > 0 ? before * ahead[k - 1] : 0)
      ahead[k] = open[k] / share
      top[k] = (takes[i] * (level[i] + depth[i]) + (k > 0 ? before * top[k - 1] : 0)) / share
    }
    for (let k = n - 2; k >= 0; k--) top[k] += ahead[k] * top[k + 1]
    let came = 0
    for (let k = 0, i = first; k < n; k++, i += next) {
      let goes = open[k] === 0 ? 0 : open[k] * (top[k] - top[k + 1])
      // A cell never gives more than half of what is loose to either side.
      if (goes > 0) goes = Math.min(goes, takes[i] * Math.max(0, depth[i] - holds[i]) / 2)
      else if (goes < 0) goes = -Math.min(-goes, takes[i + next] * Math.max(0, depth[i + next] - holds[i + next]) / 2)
      const now = depth[i] + (came - goes) / takes[i]
      came = goes
      // The next cell is still untouched, so the limit above reads the depth it started with.
      depth[i] = now
    }
  }

  let offAt = Infinity
  let end = Infinity
  let time = 0
  // Time is counted in whole steps, so that adding many small numbers does not drift.
  for (let steps = 0, turn = 0; time < end; turn++) {
    const long = offAt === Infinity ? 1 : 4
    if (offAt === Infinity) for (const i of pour.cells) depth[i] += each
    for (const rows of turn % 2 === 0 ? [true, false] : [false, true]) {
      if (rows) for (let z = z0; z <= z1; z++) levelLine(z * nx + x0, 1, x1 - x0 + 1, along, long * step)
      else for (let x = x0; x <= x1; x++) levelLine(z0 * nx + x, nx, z1 - z0 + 1, across, long * step)
    }
    steps += long
    time = steps * step
    for (let z = z0, bottom = z1; z <= bottom; z++) {
      for (let x = x0, right = x1; x <= right; x++) {
        const i = z * nx + x
        if (depth[i] === 0) continue
        // Half of what a cell holds is standing water; less is a film at the edge.
        if (arrival[i] === Infinity && depth[i] >= holds[i] / 2) arrival[i] = time
        if (x === x0 || x === right || z === z0 || z === bottom) include(i)
      }
    }
    if (offAt === Infinity && (time >= pour.offAfter || pour.offWhenWet.some(i => arrival[i] !== Infinity))) {
      offAt = time
      end = time * (1 + pour.followed)
    }
  }
  return { offAt, seconds: time, poured: offAt * pour.rate, arrival, depth: depth.map((d, i) => d * takes[i]) }
}

export interface RoomReached {
  readonly room: string
  readonly floor: Kind
  readonly reached: boolean
  readonly firstAtSeconds: number | null
  readonly wetSquareMetres: number
  /** How much of that is under something standing on the floor, where it cannot be seen. */
  readonly hiddenSquareMetres: number
}

export interface WaterPath {
  readonly id: string
  readonly planId: string
  /** 'illustrative' while anything it rests on is an assumption. */
  readonly basis: 'illustrative' | 'sourced'
  readonly label: string
  readonly grid: Readonly<{ columns: number; rows: number; cellMetres: number; order: string; dry: string }>
  readonly source: Readonly<{ x: number; z: number }>
  readonly tapOffAtSeconds: number
  /** How long after that the water was followed. */
  readonly followedForSeconds: number
  readonly litresPoured: number
  readonly rooms: readonly RoomReached[]
  /** Little-endian 32-bit floats in base64, one for each cell: seconds until water stands there; -1 where none does. */
  readonly arrival: string
  /** The same for the millimetres of water in the cell at the end. */
  readonly depth: string
  readonly facts: typeof FACTS
  readonly method: typeof METHOD
  readonly assumptions: typeof ASSUMPTIONS
  readonly simplified: typeof SIMPLIFIED
}

export const LABEL = 'Illustrative, not a measurement'

function base64(values: readonly number[]): string {
  const bytes = new DataView(new ArrayBuffer(values.length * 4))
  values.forEach((v, i) => bytes.setFloat32(i * 4, v, true))
  return Buffer.from(bytes.buffer).toString('base64')
}

/** Where the hose has split, under the kitchen sink. */
const SPLIT = Object.freeze({ x: 10, z: 0.4 })

function kitchenHose(): WaterPath {
  const plan = SEE_THROUGH_HOUSE
  const ground = groundOf(plan)
  const { nx, nz } = ground
  const at = (x: number, z: number) => Math.floor(z / CELL) * nx + Math.floor(x / CELL)
  const middle = at(SPLIT.x, SPLIT.z)
  const cells: number[] = []
  for (let z = -2; z <= 2; z++) for (let x = -3; x <= 3; x++) cells.push(middle + z * nx + x)
  const table: number[] = []
  for (let x = 8.975; x < 10.75; x += CELL) table.push(at(x, ASSUMPTIONS.tapOffLine.value))
  const flow = spread(ground, {
    rate: FACTS.burstLitresPerDay.value / 1000 / 86_400, cells, offWhenWet: table, offAfter: 3600, followed: ASSUMPTIONS.followed.value,
  })
  const tidy = (seconds: number) => Math.round(seconds * 10) / 10
  const area = (cells: number) => Math.round(cells * CELL * CELL * 1e4) / 1e4
  const rooms = Object.entries(plan.rooms).map(([room, { box, floor }]): RoomReached => {
    let first = Infinity
    let wet = 0
    let hidden = 0
    for (let i = 0; i < flow.arrival.length; i++) {
      const x = (i % nx + 0.5) * CELL
      const z = (Math.floor(i / nx) + 0.5) * CELL
      if (x < box[0] || x > box[2] || z < box[1] || z > box[3] || flow.arrival[i] === Infinity) continue
      first = Math.min(first, flow.arrival[i])
      wet++
      hidden += ground.covered[i]
    }
    return { room, floor, reached: wet > 0, firstAtSeconds: wet > 0 ? tidy(first) : null, wetSquareMetres: area(wet), hiddenSquareMetres: area(hidden) }
  })
  return Object.freeze({
    id: 'kitchen-hose', planId: plan.id,
    basis: Object.keys(ASSUMPTIONS).length > 0 ? 'illustrative' : 'sourced', label: LABEL,
    grid: { columns: nx, rows: nz, cellMetres: CELL, order: 'back row first, x rising along each row',
      dry: 'arrival is -1 where no water came: fill those cells before blending between neighbours' },
    source: SPLIT, tapOffAtSeconds: tidy(flow.offAt), followedForSeconds: tidy(flow.seconds - flow.offAt), litresPoured: flow.poured * 1000,
    rooms,
    arrival: base64(Array.from(flow.arrival, v => (v === Infinity ? -1 : v))),
    depth: base64(Array.from(flow.depth, v => v * 1000)),
    facts: FACTS, method: METHOD, assumptions: ASSUMPTIONS, simplified: SIMPLIFIED,
  } satisfies WaterPath)
}

const MADE: Readonly<Record<string, () => WaterPath>> = Object.freeze({ 'kitchen-hose': kitchenHose })
const kept = new Map<string, WaterPath>()

/** The path by its id, worked out once and kept; null when there is no such path. */
export function waterPath(id: string): WaterPath | null {
  if (!Object.hasOwn(MADE, id)) return null
  let path = kept.get(id)
  if (!path) {
    path = MADE[id]()
    kept.set(id, path)
  }
  return path
}
