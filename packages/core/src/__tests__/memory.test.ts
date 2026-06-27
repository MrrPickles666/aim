import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { mkdtempSync, rmSync } from 'fs'
import { join } from 'path'
import { tmpdir } from 'os'
import {
  scaffoldAimFolder,
  writeMemory,
  readAllMemories,
  findProjectRoot,
  getMemoryDir,
} from '../memory.js'

describe('scaffoldAimFolder', () => {
  let tmp: string

  beforeEach(() => {
    tmp = mkdtempSync(join(tmpdir(), 'aim-test-'))
  })

  afterEach(() => {
    rmSync(tmp, { recursive: true, force: true })
  })

  it('creates required files', () => {
    const written = scaffoldAimFolder(tmp)
    expect(written.length).toBeGreaterThan(0)
    expect(written.some((f) => f.includes('AGENTS.md'))).toBe(true)
    expect(written.some((f) => f.includes('project.md'))).toBe(true)
    expect(written.some((f) => f.includes('conventions.md'))).toBe(true)
    expect(written.some((f) => f.includes('config.yml'))).toBe(true)
  })

  it('does not overwrite existing files', () => {
    const first = scaffoldAimFolder(tmp)
    const second = scaffoldAimFolder(tmp)
    // Second run should write nothing (everything already exists)
    expect(second.length).toBe(0)
    // First run wrote files
    expect(first.length).toBeGreaterThan(0)
  })
})

describe('writeMemory + readAllMemories', () => {
  let tmp: string

  beforeEach(() => {
    tmp = mkdtempSync(join(tmpdir(), 'aim-test-'))
    scaffoldAimFolder(tmp)
  })

  afterEach(() => {
    rmSync(tmp, { recursive: true, force: true })
  })

  it('writes a project memory and reads it back', () => {
    writeMemory(tmp, 'test-note', 'This is a test note.', {
      scope: 'project',
      priority: 'high',
      tags: ['test'],
    })

    const memories = readAllMemories(tmp, '')
    const found = memories.find((m) => m.name === 'test-note')
    expect(found).toBeDefined()
    expect(found?.content).toContain('This is a test note.')
    expect(found?.scope).toBe('project')
    expect(found?.priority).toBe('high')
    expect(found?.tags).toContain('test')
    expect(found?.tokenCount).toBeGreaterThan(0)
  })

  it('does not read expired memories', () => {
    writeMemory(tmp, 'expired-note', 'I am expired.', {
      scope: 'project',
      expires: new Date(Date.now() - 1000).toISOString(), // 1 second ago
    })

    const memories = readAllMemories(tmp, '')
    const found = memories.find((m) => m.name === 'expired-note')
    expect(found).toBeUndefined()
  })

  it('sanitizes unsafe file names', () => {
    const path = writeMemory(tmp, 'my note with spaces & symbols!', 'content', {
      scope: 'project',
    })
    expect(path).toContain('my-note-with-spaces---symbols-')
  })
})

describe('findProjectRoot', () => {
  let tmp: string

  beforeEach(() => {
    tmp = mkdtempSync(join(tmpdir(), 'aim-test-'))
    scaffoldAimFolder(tmp)
  })

  afterEach(() => {
    rmSync(tmp, { recursive: true, force: true })
  })

  it('finds root from project dir', () => {
    const root = findProjectRoot(tmp)
    expect(root).toBe(tmp)
  })

  it('finds root from a nested directory', () => {
    const nested = join(getMemoryDir(tmp))
    const root = findProjectRoot(nested)
    expect(root).toBe(tmp)
  })
})
