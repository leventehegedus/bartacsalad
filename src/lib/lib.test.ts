import { describe, expect, it } from 'vitest'
import { dateProblems, parseDate } from './dates.js'
import { validateAddChild, validateAddPartner, validateNewUnion, type UnionLinks } from './graph.js'
import { ImportError, parseFamilyFile } from './import.js'
import { findFreeSlot, NODE_W } from './placement.js'

describe('parseDate', () => {
  it.each([
    ['1944.06.05', 1944, 6, 5, false],
    ['1983', 1983, null, null, false],
    ['197?.??.??', 1970, null, null, true],
    ['196?.08.14', 1960, 8, 14, true],
    ['2022.08.??', 2022, 8, null, false],
    ['1975???', 1975, null, null, false],
    ['1994.07.16 - 2003.05.09', 1994, 7, 16, false],
  ])('%s', (t, y, m, d, a) => {
    expect(parseDate(t)).toEqual({ sortYear: y, month: m, day: d, approximate: a })
  })
  it.each(['???', 'első házasság', ''])('no year: "%s"', (t) => {
    expect(parseDate(t).sortYear).toBeNull()
  })
  it('flags impossible dates but accepts partial ones', () => {
    expect(dateProblems('1944.13.05')).toHaveLength(1)
    expect(dateProblems('1943.02.29')).toHaveLength(1)
    expect(dateProblems('1944.02.29')).toEqual([])
    expect(dateProblems('197?.??.??')).toEqual([])
  })
})

const u = (id: string, partners: string[], children: string[] = []): UnionLinks => ({
  id,
  partners,
  children,
})

describe('link validation', () => {
  const tree = [u('u1', ['a', 'b'], ['c']), u('u2', ['c', 'd'], ['e'])]
  it('rejects cycles', () => {
    expect(validateAddChild(tree, 'u2', 'a')).toBe('cycle')
    expect(validateAddChild(tree, 'u1', 'e')).toBe('second_parent_union')
    expect(validateAddPartner([u('s', ['a'], ['c']), u('t', ['c'], ['e'])], 's', 'e')).toBe('cycle')
  })
  it('rejects third parent and second parent union', () => {
    expect(validateAddPartner(tree, 'u1', 'x')).toBe('third_parent')
    expect(validateAddChild([...tree, u('u3', ['x'])], 'u3', 'c')).toBe('second_parent_union')
  })
  it('rejects self and duplicates', () => {
    expect(validateAddChild(tree, 'u1', 'a')).toBe('self')
    expect(validateAddChild(tree, 'u1', 'c')).toBe('duplicate')
  })
  it('validates a new union', () => {
    expect(validateNewUnion(tree, ['e'], ['a'])).toBe('cycle')
    expect(validateNewUnion(tree, ['x', 'y'], ['z'])).toBeNull()
    expect(validateNewUnion(tree, ['x', 'y', 'z'], [])).toBe('third_parent')
  })
})

describe('findFreeSlot', () => {
  it('uses the slot below when free', () => {
    expect(findFreeSlot({ x: 0, y: 0 }, [], 'down').x).toBe(0)
  })
  it('skips occupied slots', () => {
    const first = findFreeSlot({ x: 0, y: 0 }, [], 'down')
    const second = findFreeSlot({ x: 0, y: 0 }, [first], 'down')
    expect(Math.abs(second.x - first.x) >= NODE_W || second.y !== first.y).toBe(true)
    expect(second).not.toEqual(first)
  })
})

describe('parseFamilyFile', () => {
  const person = { name: 'Teszt', sex: 'm' }
  const ok = {
    people: { a: person, b: person, c: person },
    unions: { u1: { partners: ['a', 'b'], children: ['c'] } },
  }
  it('accepts a valid file and fills defaults', () => {
    const f = parseFamilyFile(ok)
    expect(f.people.a?.birth).toBe('')
    expect(f.unions.u1?.date).toBe('')
  })
  it('rejects broken references', () => {
    const bad = { ...ok, unions: { u1: { partners: ['a', 'zz'], children: ['c'] } } }
    expect(() => parseFamilyFile(bad)).toThrow(ImportError)
  })
  it('rejects a child in two unions', () => {
    const bad = { ...ok, unions: { ...ok.unions, u2: { partners: ['b'], children: ['c'] } } }
    expect(() => parseFamilyFile(bad)).toThrow(/child of both/)
  })
})
