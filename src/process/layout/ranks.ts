import { stronglyConnectedComponents } from '../../visualization/geometry/graph'
import type { Edge, Id, Node } from '../types'

export function isBoundary(node: Node): node is Node & { kind: 'event'; phase: 'boundary' } {
  return node.kind === 'event' && node.phase === 'boundary'
}

type Constraint = { from: Id; to: Id; gap: number }

function ownerId(node: Node): Id {
  return isBoundary(node) ? node.attachedTo! : node.id
}

/** Sequence order, with a message placed on the same shared timeline. */
export function rankNodes(nodes: Node[], edges: Edge[]): Map<Id, number> {
  const owners = new Map(nodes.map(node => [node.id, ownerId(node)]))
  const sequenceRank = rankSequence(nodes, edges, owners)
  const rank = new Map(sequenceRank)
  if (relax(rank, timelineConstraints(edges, owners, sequenceRank))) {
    for (const node of nodes) if (isBoundary(node)) rank.set(node.id, rank.get(node.attachedTo!)!)
    return rank
  }
  return sequenceRank
}

function rankSequence(nodes: Node[], edges: Edge[], owners: Map<Id, Id>): Map<Id, number> {
  const main = nodes.filter(node => !isBoundary(node))
  const sequence = edges.filter(edge => edge.kind === 'sequence').map(edge => ({
    from: owners.get(edge.from)!, to: owners.get(edge.to)!,
  }))
  const { groups, componentOf } = stronglyConnectedComponents(main, sequence)
  const successors = groups.map(() => new Set<number>())
  const entrances = new Set<Id>()
  const indegree = groups.map(() => 0)
  for (const edge of sequence) {
    const from = componentOf.get(edge.from)!
    const to = componentOf.get(edge.to)!
    if (from === to) continue
    entrances.add(edge.to)
    if (!successors[from].has(to)) {
      successors[from].add(to)
      indegree[to]++
    }
  }
  const ready = indegree.flatMap((count, index) => count === 0 ? [index] : [])
  const starts = groups.map(() => 0)
  const rank = new Map<Id, number>()
  for (const current of ready) {
    // The shared SCC utility preserves author order within each component.
    const ordered = groups[current].slice().sort((a, b) => Number(entrances.has(b)) - Number(entrances.has(a)))
    ordered.forEach((id, slot) => rank.set(id, starts[current] + slot))
    for (const successor of successors[current]) {
      starts[successor] = Math.max(starts[successor], starts[current] + ordered.length)
      indegree[successor]--
      if (indegree[successor] === 0) ready.push(successor)
    }
  }
  for (const node of nodes) if (isBoundary(node)) rank.set(node.id, rank.get(node.attachedTo!)!)
  return rank
}

function timelineConstraints(edges: Edge[], owners: Map<Id, Id>, sequenceRank: Map<Id, number>): Constraint[] {
  const sequenceOut = new Set<Id>()
  const constraints: Constraint[] = []
  for (const edge of edges) {
    if (edge.kind !== 'sequence' || edge.from === edge.to) continue
    const from = owners.get(edge.from)!
    const to = owners.get(edge.to)!
    if (from === to) continue
    sequenceOut.add(from)
    const gap = (sequenceRank.get(to) ?? 0) - (sequenceRank.get(from) ?? 0)
    if (gap > 0) constraints.push({ from, to, gap })
  }
  for (const edge of edges) {
    if (edge.kind !== 'message') continue
    const from = owners.get(edge.from)!
    const to = owners.get(edge.to)!
    if (from === to) continue
    // A step that also continues inside its role hands sideways on the same row.
    // A message that is the way forward starts the next row.
    constraints.push({ from, to, gap: sequenceOut.has(from) ? 0 : 1 })
  }
  return constraints
}

function relax(rank: Map<Id, number>, constraints: Constraint[]): boolean {
  const limit = rank.size + 1
  for (let iteration = 0; iteration < limit; iteration += 1) {
    let changed = false
    for (const constraint of constraints) {
      const next = (rank.get(constraint.from) ?? 0) + constraint.gap
      if ((rank.get(constraint.to) ?? 0) < next) {
        rank.set(constraint.to, next)
        changed = true
      }
    }
    if (!changed) return true
  }
  return false
}
