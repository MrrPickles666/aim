import { describe, it, expect } from 'vitest'
import { scoreMemory, buildContext } from '../scorer.js'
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
    tokenCount: 10,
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
})

describe('buildContext', () => {
  it('includes pinned memories regardless of budget', () => {
    const pinned = makeMemory({ pinned: true, priority: 'low', tokenCount: 900 })
    const normal = makeMemory({ name: 'normal', tokenCount: 200 })
    const { included } = buildContext([pinned, normal], 500)
    expect(included.some((s) => s.memory.pinned)).toBe(true)
  })

  it('excludes memories that exceed the token budget', () => {
    const big = makeMemory({ name: 'big', tokenCount: 9000 })
    const small = makeMemory({ name: 'small', tokenCount: 100 })
    const { included, excluded } = buildContext([big, small], 500)
    expect(included.some((s) => s.memory.name === 'small')).toBe(true)
    expect(excluded.some((s) => s.memory.name === 'big')).toBe(true)
  })

  it('sorts by score — higher priority memories included first', () => {
    const memories = [
      makeMemory({ name: 'low', priority: 'low', tokenCount: 100 }),
      makeMemory({ name: 'critical', priority: 'critical', tokenCount: 100 }),
      makeMemory({ name: 'high', priority: 'high', tokenCount: 100 }),
    ]
    const { included } = buildContext(memories, 1000)
    const names = included.map((s) => s.memory.name)
    expect(names.indexOf('critical')).toBeLessThan(names.indexOf('high'))
  })
})
