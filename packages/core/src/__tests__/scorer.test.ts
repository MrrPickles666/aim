import { describe, it, expect } from 'vitest'
import { scoreMemory, rankMemories } from '../scorer.js'
import type { MemoryFile } from '../types.js'

function makeMemory(overrides: Partial<MemoryFile> = {}): MemoryFile {
  return {
    path: '/project/.ai/memory/test.md',
    name: 'test',
    scope: 'project',
    priority: 'normal',
    tags: [],
    pinned: false,
    updatedAt: new Date(),
    expiresAt: null,
    content: 'Test memory content.',
    charCount: 20,
    related: [],
    ...overrides,
  }
}

describe('scoreMemory', () => {
  it('gives critical priority a higher score than low', () => {
    const critical = scoreMemory(makeMemory({ priority: 'critical' }))
    const low = scoreMemory(makeMemory({ priority: 'low' }))
    expect(critical.score).toBeGreaterThan(low.score)
  })

  it('boosts score when tags match context', () => {
    const matched = scoreMemory(makeMemory({ tags: ['auth', 'api'] }), {
      contextTags: ['auth'],
    })
    const unmatched = scoreMemory(makeMemory({ tags: ['unrelated'] }), {
      contextTags: ['auth'],
    })
    expect(matched.score).toBeGreaterThan(unmatched.score)
  })

  it('boosts score when query keywords match content', () => {
    const relevant = scoreMemory(
      makeMemory({ content: 'Authentication is handled via JWT tokens.' }),
      { query: 'authentication JWT' },
    )
    const irrelevant = scoreMemory(
      makeMemory({ content: 'Unrelated database schema notes.' }),
      { query: 'authentication JWT' },
    )
    expect(relevant.score).toBeGreaterThan(irrelevant.score)
  })

  it('score is always between 0 and 1', () => {
    const s = scoreMemory(makeMemory(), { contextTags: ['x'], query: 'test' })
    expect(s.score).toBeGreaterThanOrEqual(0)
    expect(s.score).toBeLessThanOrEqual(1)
  })

  it('deprioritizes memory when activeFile does not match paths glob', () => {
    const pathScoped = scoreMemory(
      makeMemory({ paths: ['src/api/**'], priority: 'critical' }),
      { activeFile: '/project/src/frontend/App.tsx' },
    )
    const notScoped = scoreMemory(
      makeMemory({ priority: 'critical' }),
      { activeFile: '/project/src/frontend/App.tsx' },
    )
    expect(pathScoped.score).toBeLessThan(notScoped.score)
  })

  it('does not deprioritize when activeFile matches paths glob', () => {
    const pathScoped = scoreMemory(
      makeMemory({ paths: ['src/api/**'], priority: 'normal' }),
      { activeFile: '/project/src/api/routes.ts' },
    )
    expect(pathScoped.score).toBeGreaterThan(0)
    expect(pathScoped.reason).toContain('path-scoped(matched)')
  })
})

describe('rankMemories', () => {
  it('places pinned memories first regardless of score', () => {
    const pinned = makeMemory({ pinned: true, priority: 'low', name: 'pinned-low' })
    const critical = makeMemory({ priority: 'critical', name: 'critical-unpinned' })
    const ranked = rankMemories([critical, pinned])
    expect(ranked[0]!.memory.name).toBe('pinned-low')
  })

  it('returns all memories — no budget cutting', () => {
    const memories = Array.from({ length: 20 }, (_, i) =>
      makeMemory({ name: `mem-${i}`, charCount: 5000 }),
    )
    const ranked = rankMemories(memories)
    expect(ranked).toHaveLength(20)
  })

  it('sorts non-pinned memories by score descending', () => {
    const memories = [
      makeMemory({ name: 'low', priority: 'low' }),
      makeMemory({ name: 'critical', priority: 'critical' }),
      makeMemory({ name: 'high', priority: 'high' }),
    ]
    const ranked = rankMemories(memories)
    const names = ranked.map((s) => s.memory.name)
    expect(names.indexOf('critical')).toBeLessThan(names.indexOf('high'))
    expect(names.indexOf('high')).toBeLessThan(names.indexOf('low'))
  })
})
