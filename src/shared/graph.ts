export interface GraphNode {
  hash: string
  parents: string[]
}

export interface Segment {
  /** Lane at the start and at the end of the segment. */
  from: number
  to: number
  /** `top` ends at the commit dot, `bottom` starts there, `full` passes by. */
  part: 'top' | 'bottom' | 'full'
  color: number
}

export interface GraphRow {
  lane: number
  color: number
  segments: Segment[]
  width: number
}

interface Lane {
  hash: string
  color: number
}

/**
 * Assigns every commit a lane. Commits must come children first. Each lane
 * remembers the commit it is waiting for; lanes waiting for the same commit
 * join when that commit is reached.
 */
export function layoutGraph(commits: GraphNode[]): GraphRow[] {
  const lanes: (Lane | null)[] = []
  let nextColor = 0

  const claim = (hash: string, color?: number): number => {
    const free = lanes.indexOf(null)
    const index = free === -1 ? lanes.length : free
    lanes[index] = { hash, color: color ?? nextColor++ }
    return index
  }

  return commits.map(({ hash, parents }) => {
    const segments: Segment[] = []
    let lane = lanes.findIndex((l) => l?.hash === hash)
    const isTip = lane === -1
    if (isTip) lane = claim(hash)
    const color = lanes[lane]!.color

    lanes.forEach((l, i) => {
      if (!l) return
      if (l.hash !== hash) segments.push({ from: i, to: i, part: 'full', color: l.color })
      else {
        if (!isTip) segments.push({ from: i, to: lane, part: 'top', color: l.color })
        lanes[i] = null
      }
    })
    let width = lanes.length

    parents.forEach((parent, n) => {
      let target: number
      if (n === 0) {
        lanes[lane] = { hash: parent, color }
        target = lane
      } else {
        target = lanes.findIndex((l) => l?.hash === parent)
        if (target === -1) target = claim(parent)
      }
      segments.push({ from: lane, to: target, part: 'bottom', color: lanes[target]!.color })
    })
    width = Math.max(width, lanes.length)
    while (lanes.length && !lanes.at(-1)) lanes.pop()
    return { lane, color, segments, width }
  })
}
