import { describe, expect, it } from 'vitest'
import { dateProblems, parseDate } from './dates.js'
import { validateAddChild, validateAddPartner, validateNewUnion, type UnionLinks } from './graph.js'
import { ImportError, parseFamilyFile } from './import.js'
import { cardsOverlap, findFreeSlot, GRID, NODE_H, NODE_W, snapToFreeCells } from './placement.js'
import { otherTheme, parseTheme, resolveTheme } from './theme.js'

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
  it('refuses the same couple twice', () => {
    expect(validateNewUnion(tree, ['b', 'a'], [])).toBe('duplicate')
    expect(validateAddPartner([...tree, u('u3', ['a'], ['z'])], 'u3', 'b')).toBe('duplicate')
  })
  it('refuses a parent or descendant as partner', () => {
    expect(validateNewUnion(tree, ['a', 'e'], [])).toBe('kin')
    expect(validateAddPartner([...tree, u('u3', ['e'])], 'u3', 'b')).toBe('kin')
    // making c's partner d also c's child
    expect(validateAddChild([u('u1', ['c', 'd']), u('u2', ['c'])], 'u2', 'd')).toBe('kin')
  })
  it('does not block edits because of problems already in the data', () => {
    const bad = [...tree, u('u3', ['a', 'b'])]
    expect(validateAddChild(bad, 'u3', 'z')).toBeNull()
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

import { buildFlow, dragFlow } from './flow.js'
import { kinSet } from './graph.js'
import { byName, lifeText, noteLinks, searchPeople } from './people.js'

describe('kinSet', () => {
  it('keeps lineage and partners, drops siblings', () => {
    const us = [u('u1', ['a', 'b'], ['c', 's']), u('u2', ['c', 'd'], ['e'])]
    expect([...kinSet(us, 'c')].sort()).toEqual(['a', 'b', 'c', 'd', 'e'])
  })
})

describe('people helpers', () => {
  it('formats life text', () => {
    expect(lifeText({ birthDate: '1944', deathDate: '' })).toBe('1944')
    expect(lifeText({ birthDate: '', deathDate: '2001' })).toBe('† 2001')
    expect(lifeText({ birthDate: '1900', deathDate: '1980' })).toBe('1900 – 1980')
  })
  it('searches accent-insensitively', () => {
    const ppl = [{ name: 'Hegedüs Levente' }, { name: 'Barta Antal' }]
    expect(searchPeople(ppl, 'hegedus lev')).toEqual([ppl[0]])
    expect(searchPeople(ppl, '')).toEqual([])
  })
  it('only extracts https links', () => {
    expect(noteLinks('x http://a https://b.c/d y')).toEqual(['https://b.c/d'])
  })
})

describe('buildFlow', () => {
  const mk = (id: string, x: number, y = 0) => ({
    id,
    name: id,
    sex: 'u' as const,
    birthDate: '',
    birthPlace: '',
    deathDate: '',
    deathPlace: '',
    occupation: '',
    note: '',
    x,
    y,
    profilePhotoId: null,
    version: 1,
  })
  it('makes union nodes and edges, dims outside the kin set', () => {
    const people = [mk('a', 0), mk('b', 300), mk('c', 100), mk('z', 900)]
    const { nodes, edges } = buildFlow(
      people,
      [{ id: 'u1', dateText: '1990', version: 1, partners: ['a', 'b'], children: ['c'] }],
      'c',
    )
    expect(nodes.filter((n) => n.type === 'union')).toHaveLength(1)
    expect(edges.map((e) => e.id).sort()).toEqual(['u:u1:a', 'u:u1:b', 'u:u1>c'])
    expect(nodes.find((n) => n.id === 'z')?.data).toMatchObject({ dim: true })
    expect(nodes.find((n) => n.id === 'a')?.data).toMatchObject({ dim: false })
  })
  it('drag moves only the person and its union dots, keeping other node objects', () => {
    const people = [mk('a', 0), mk('b', 300), mk('c', 100), mk('z', 900)]
    const unions = [{ id: 'u1', dateText: '', version: 1, partners: ['a', 'b'], children: ['c'] }]
    const { nodes } = buildFlow(people, unions, null)
    const moved = dragFlow(nodes, people, unions, new Map([['b', { x: 500, y: 0 }]]))
    const at = (id: string) => moved.find((n) => n.id === id)!
    expect(at('b').position).toEqual({ x: 500, y: 0 })
    const fresh = buildFlow([mk('a', 0), mk('b', 500), mk('c', 100)], unions, null).nodes
    expect(at('u:u1').position).toEqual(fresh.find((n) => n.id === 'u:u1')?.position)
    for (const id of ['a', 'c', 'z']) expect(at(id)).toBe(nodes.find((n) => n.id === id))
  })
  it('moves several people together and keeps the rest', () => {
    const people = [mk('a', 0), mk('b', 300), mk('c', 100), mk('z', 900)]
    const unions = [{ id: 'u1', dateText: '', version: 1, partners: ['a', 'b'], children: ['c'] }]
    const { nodes } = buildFlow(people, unions, null, new Set(['a', 'b']))
    expect(nodes.filter((n) => n.draggable).map((n) => n.id)).toEqual(['a', 'b'])
    const moves = new Map([
      ['a', { x: 50, y: 40 }],
      ['b', { x: 350, y: 40 }],
    ])
    const moved = dragFlow(nodes, people, unions, moves)
    const at = (id: string) => moved.find((n) => n.id === id)!
    expect(at('a').position).toEqual({ x: 50, y: 40 })
    expect(at('b').position).toEqual({ x: 350, y: 40 })
    const fresh = buildFlow([mk('a', 50, 40), mk('b', 350, 40)], unions, null).nodes
    expect(at('u:u1').position).toEqual(fresh.find((n) => n.id === 'u:u1')?.position)
    for (const id of ['c', 'z']) expect(at(id)).toBe(nodes.find((n) => n.id === id))
  })
})

import { treeToSvg } from './svg.js'
import { childPath, partnerPath } from './connectors.js'

describe('connectors', () => {
  it('draws straight partner and child lines', () => {
    expect(partnerPath({ x: 0, y: 10 }, { x: 100, y: 30 })).toBe('M0 10L100 30')
    expect(childPath({ x: 50, y: 64 }, { x: 200, y: 272 })).toBe('M50 64L200 272')
  })
})
import { UndoStack } from './history.js'
import { relativePosition } from './placement.js'

describe('UndoStack', () => {
  it('keeps only the last 20', () => {
    const s = new UndoStack<number>(20)
    for (let i = 0; i < 25; i++) s.push(i)
    expect(s.size).toBe(20)
    expect(s.pop()).toBe(24)
    for (let i = 0; i < 19; i++) s.pop()
    expect(s.pop()).toBeUndefined()
  })
})

describe('treeToSvg', () => {
  it('escapes user text', () => {
    const p = {
      id: 'a',
      name: '<script>"&',
      sex: 'm' as const,
      birthDate: '',
      birthPlace: '',
      deathDate: '',
      deathPlace: '',
      occupation: '',
      note: '',
      x: 0,
      y: 0,
      profilePhotoId: null,
      version: 1,
    }
    const svg = treeToSvg([p], [])
    expect(svg).not.toContain('<script>')
    expect(treeToSvg([p], [], '@font-face{x}')).toContain('<style>@font-face{x}text{')
    expect(svg).toContain('&lt;script&gt;&quot;&amp;')
  })
})

describe('relativePosition', () => {
  it('puts parents above and children below', () => {
    expect(relativePosition('father', { x: 0, y: 0 }, []).y).toBeLessThan(0)
    expect(relativePosition('child', { x: 0, y: 0 }, []).y).toBeGreaterThan(0)
  })
})

import { fitWithin, galleryPhotos, isAcceptedFile, parseYear, photoDate, sortPhotos } from './photos.js'

describe('photo helpers', () => {
  it('fits within the longest side without upscaling', () => {
    expect(fitWithin(4800, 3600, 2400)).toEqual({ width: 2400, height: 1800 })
    expect(fitWithin(1000, 3000, 320)).toEqual({ width: 107, height: 320 })
    expect(fitWithin(100, 50, 2400)).toEqual({ width: 100, height: 50 })
  })
  it('sorts by year with unknown last', () => {
    const ps = [
      { year: null, position: 0 },
      { year: 1990, position: 2 },
      { year: 1950, position: 1 },
      { year: 1990, position: 1 },
    ]
    expect(sortPhotos(ps)).toEqual([ps[2], ps[3], ps[1], ps[0]])
  })
  it('validates years', () => {
    const now = new Date('2026-06-01')
    expect(parseYear('', now)).toBeNull()
    expect(parseYear('1799', now)).toBeUndefined()
    expect(parseYear('2027', now)).toBeUndefined()
    expect(parseYear('1956', now)).toBe(1956)
    expect(parseYear('19x6', now)).toBeUndefined()
  })
  it('accepts images including HEIC by name', () => {
    expect(isAcceptedFile({ type: '', name: 'IMG_1.HEIC' })).toBe(true)
    expect(isAcceptedFile({ type: 'image/gif', name: 'a.gif' })).toBe(false)
  })
})

import { estimateBirthYears, newestFirst, timelineGroups, withEvents } from './timeline.js'

describe('timelineGroups', () => {
  const p = (name: string, birthDate: string, deathDate = '') => ({ id: name, name, birthDate, deathDate })
  it('orders by birth date, groups by decade, unknown births last', () => {
    const groups = timelineGroups(
      [
        p('Cecil', ''),
        p('Dóra', '1968.05.14'),
        p('Ábel', '1968'),
        p('Edit', '197?.??.??'),
        p('Béla', '1943.12.01'),
        p('Anna', 'ismeretlen'),
        p('Feri', '1968.01.30 - 1970'),
      ],
      [],
    )
    expect(groups.map((g) => [g.decade, g.people.map((x) => x.person.name)])).toEqual([
      [1940, ['Béla']],
      [1960, ['Ábel', 'Feri', 'Dóra']],
      [1970, ['Edit']],
      [null, ['Anna', 'Cecil']],
    ])
  })
  it('estimates missing birth years from relatives, nearest known relatives first', () => {
    const people = [
      p('apa', '1900'),
      p('anya', ''),
      p('fiu', ''),
      p('lany', '1930'),
      p('unoka', ''),
      p('magany', ''),
      p('halott', '', '1950'),
    ]
    const unions = [u('u1', ['apa', 'anya'], ['fiu', 'lany']), u('u2', ['fiu'], ['unoka'])]
    const est = estimateBirthYears(people, unions)
    expect(est.get('anya')).toBe(1901) // partner 1900, child 1930 - 28 = 1902
    expect(est.get('fiu')).toBe(1929) // parent 1900 + 28, sibling 1930
    expect(est.get('unoka')).toBe(1957) // only through the estimated parent
    expect(est.get('magany')).toBeUndefined()
    expect(est.get('halott')).toBe(1880)
    expect(est.has('apa')).toBe(false)
    const groups = timelineGroups(people, unions)
    expect(groups.find((g) => g.decade === 1920)?.people).toEqual([
      { person: people[2], estimated: true, year: 1929 },
    ])
    expect(groups.at(-1)).toEqual({
      decade: null,
      people: [{ person: people[5], estimated: false, year: null }],
    })
  })
})

describe('withEvents', () => {
  const p = (name: string, birthDate: string) => ({ id: name, name, birthDate, deathDate: '' })
  it('merges dated events into decades by year, after people born the same year', () => {
    const groups = timelineGroups([p('Béla', '1943'), p('Dóra', '1968'), p('Anna', '')], [])
    const rows = withEvents(groups, [
      { year: 1968, event: 'esküvő' },
      { year: 1950, event: 'költözés' },
      { year: 1941, event: 'háború' },
      { year: null, event: 'év nélkül' },
    ])
    const label = (r: (typeof rows)[number]['rows'][number]) =>
      r.kind === 'event' ? r.event : r.entry.person.name
    expect(rows.map((s) => [s.decade, s.rows.map(label)])).toEqual([
      [1940, ['háború', 'Béla']],
      [1950, ['költözés']],
      [1960, ['Dóra', 'esküvő']],
      [null, ['Anna']],
    ])
  })
})

import type { Tree } from '../../shared/schemas.js'
import { familyLine, restrictTree } from './lineage.js'

describe('familyLine', () => {
  // nagyapa+nagyanya -> apa (+anya) -> en, testver ; apa+mostoha -> feltestver ; en (+par) -> gyerek
  // par's parents (apos+anyos) and par's child from another union (mostohagyerek) stay out
  const unions = [
    u('u1', ['nagyapa', 'nagyanya'], ['apa', 'nagybacsi']),
    u('u2', ['apa', 'anya'], ['en', 'testver']),
    u('u3', ['en', 'par'], ['gyerek']),
    u('u4', ['nagybacsi'], ['unokatestver']),
    u('u5', ['testver', 'sogor'], ['unokaocs']),
    u('u6', ['apa', 'mostoha'], ['feltestver']),
    u('u7', ['apos', 'anyos'], ['par']),
    u('u8', ['par', 'elozo'], ['mostohagyerek']),
    u('u9', ['gyerek', 'meny'], []),
  ]
  it("keeps line, siblings with descendants, ancestors' siblings, and partners of all", () => {
    expect([...familyLine(unions, 'en')].sort()).toEqual(
      [
        ...['nagyapa', 'nagyanya', 'apa', 'anya', 'mostoha', 'en', 'par', 'gyerek', 'meny'],
        ...['testver', 'sogor', 'unokaocs', 'feltestver', 'nagybacsi'],
      ].sort(),
    )
    // not: unokatestver (cousin), apos/anyos (partner's parents), mostohagyerek (partner's other child)
  })
  it('cuts the tree to the line, keeping drawable unions', () => {
    const people = [
      'nagyapa',
      'nagyanya',
      'apa',
      'anya',
      'en',
      'testver',
      'par',
      'gyerek',
      'nagybacsi',
      'unokatestver',
      'sogor',
    ].map((id) => ({ id }))
    const tree = {
      people,
      unions: unions.map((x) => ({ ...x, dateText: '', version: 1 })),
    } as unknown as Tree
    const cut = restrictTree(tree, new Set(['nagyapa', 'nagyanya', 'apa', 'anya', 'en', 'gyerek']))
    expect(cut.people.map((p) => p.id)).toHaveLength(6)
    expect(cut.unions.map((x) => [x.id, x.partners, x.children])).toEqual([
      ['u1', ['nagyapa', 'nagyanya'], ['apa']],
      ['u2', ['apa', 'anya'], ['en']],
      ['u3', ['en'], ['gyerek']],
    ])
  })
})

import { insidePolygon, lassoPick } from './lasso.js'

describe('lasso', () => {
  // an L shape: the notch at the top right is outside
  const L = [
    { x: 0, y: 0 },
    { x: 100, y: 0 },
    { x: 100, y: 100 },
    { x: 300, y: 100 },
    { x: 300, y: 200 },
    { x: 0, y: 200 },
  ]
  it('tests points against a free-form outline', () => {
    expect(insidePolygon({ x: 50, y: 50 }, L)).toBe(true)
    expect(insidePolygon({ x: 200, y: 150 }, L)).toBe(true)
    expect(insidePolygon({ x: 200, y: 50 }, L)).toBe(false)
    expect(insidePolygon({ x: -1, y: 50 }, L)).toBe(false)
  })
  it('picks cards whose centre is inside', () => {
    const cards = [
      { id: 'in', x: 40, y: 40 }, // centre 50,50
      { id: 'notch', x: 190, y: 40 }, // centre 200,50
      { id: 'foot', x: 190, y: 140 }, // centre 200,150
    ]
    expect(lassoPick(cards, L, 20, 20)).toEqual(['in', 'foot'])
    expect(lassoPick(cards, L.slice(0, 2), 20, 20)).toEqual([])
  })
})

import { nameLookup } from './people.js'

describe('nameLookup', () => {
  it('names unnamed and unknown people', () => {
    const nameOf = nameLookup(
      [
        { id: 'a', name: 'Anna' },
        { id: 'b', name: '' },
      ],
      'Névtelen',
    )
    expect([nameOf('a'), nameOf('b'), nameOf('x')]).toEqual(['Anna', 'Névtelen', 'Névtelen'])
  })
})

import { formatStoryDate, parseStoryDate } from './dates.js'

describe('parseStoryDate', () => {
  const now = new Date('2026-12-11')
  it('reads a year, a month or an exact day', () => {
    expect(parseStoryDate('', now)).toEqual({ year: null, month: null, day: null })
    expect(parseStoryDate('1975', now)).toEqual({ year: 1975, month: null, day: null })
    expect(parseStoryDate('1975.6', now)).toEqual({ year: 1975, month: 6, day: null })
    expect(parseStoryDate(' 1975-06-12. ', now)).toEqual({ year: 1975, month: 6, day: 12 })
    expect(parseStoryDate('2024.02.29', now)).toEqual({ year: 2024, month: 2, day: 29 })
  })
  it('rejects impossible or unknown dates', () => {
    for (const t of ['1700', '2030', '1975.13', '1975.02.30', '2023.02.29', '75', 'nyár', '197?'])
      expect(parseStoryDate(t, now)).toBeUndefined()
  })
  it('formats back with zero padding', () => {
    expect(formatStoryDate({ year: 1975, month: 6, day: 2 })).toBe('1975.06.02')
    expect(formatStoryDate({ year: 1975, month: 6, day: null })).toBe('1975.06')
    expect(formatStoryDate({ year: null, month: null, day: null })).toBe('')
  })
})

describe('galleryPhotos', () => {
  it('keeps own photos outside stories and photos the person is tagged on', () => {
    const ph = (id: string, personId: string, storyId: string | null, people: string[]) => ({
      id,
      personId,
      storyId,
      people,
    })
    const photos = [
      ph('own', 'me', null, []),
      ph('own-story-untagged', 'me', 's1', ['sis']),
      ph('own-story-tagged', 'me', 's1', ['me']),
      ph('other-tagged', 'sis', null, ['me']),
      ph('other', 'sis', null, []),
    ]
    expect(galleryPhotos(photos, 'me').map((p) => p.id)).toEqual(['own', 'own-story-tagged', 'other-tagged'])
  })
})

describe('snapToFreeCells', () => {
  const one = (raw: { x: number; y: number }, others: { x: number; y: number }[], rings?: number) =>
    snapToFreeCells([raw], others, rings)?.[0] ?? null
  it('snaps to the grid on empty ground', () => {
    expect(one({ x: 133, y: -47 }, [])).toEqual({ x: 140, y: -40 })
  })
  it('never lands on another card and stays on the grid', () => {
    const others = [{ x: 0, y: 0 }]
    const p = one({ x: 30, y: 10 }, others)!
    expect(cardsOverlap(p, others[0]!)).toBe(false)
    expect(p.x % GRID).toBe(0)
    expect(p.y % GRID).toBe(0)
  })
  it('allows cards that only touch', () => {
    expect(one({ x: NODE_W + 1, y: 0 }, [{ x: 0, y: 0 }])).toEqual({ x: 180, y: 0 })
    expect(one({ x: 0, y: NODE_H }, [{ x: 0, y: 0 }])).toEqual({ x: 0, y: 140 })
  })
  it('returns null when nothing is free in range', () => {
    expect(one({ x: 0, y: 0 }, [{ x: 0, y: 0 }], 2)).toBeNull()
  })
  it('moves a group together and keeps its shape', () => {
    const raw = [
      { x: 103, y: 0 },
      { x: 303, y: 7 },
    ]
    const out = snapToFreeCells(raw, [])!
    expect(out[0]).toEqual({ x: 100, y: 0 })
    expect(out[1]!.x - out[0]!.x).toBe(200)
    expect(out[1]!.y - out[0]!.y).toBe(7)
  })
  it('shifts the whole group when one member would cover a card that stays', () => {
    const others = [{ x: 300, y: 0 }]
    const out = snapToFreeCells(
      [
        { x: 100, y: 0 },
        { x: 300, y: 0 },
      ],
      others,
    )!
    expect(out.every((c) => !cardsOverlap(c, others[0]!))).toBe(true)
    expect(out[1]!.x - out[0]!.x).toBe(200)
  })
})

describe('theme', () => {
  it('accepts only known stored values', () => {
    expect(parseTheme('dark')).toBe('dark')
    expect(parseTheme('light')).toBe('light')
    expect(parseTheme('<script>')).toBeNull()
    expect(parseTheme(null)).toBeNull()
  })
  it('prefers the saved choice over the OS', () => {
    expect(resolveTheme('light', true)).toBe('light')
    expect(resolveTheme(null, true)).toBe('dark')
    expect(resolveTheme(null, false)).toBe('light')
  })
  it('toggles', () => {
    expect(otherTheme('dark')).toBe('light')
    expect(otherTheme('light')).toBe('dark')
  })
})

describe('byName and photoDate', () => {
  it('orders ids by name in Hungarian order', () => {
    const names: Record<string, string> = { a: 'Zoltán', b: 'Ágnes', c: 'Csaba', d: 'Cecília' }
    expect(byName(['a', 'b', 'c', 'd'], (id) => names[id]!)).toEqual(['b', 'd', 'c', 'a'])
  })
  it("uses the story's date for story photos", () => {
    const st = { id: 's', personId: 'p', title: 't', year: 1975, month: 6, day: 12, text: '', people: [] }
    expect(photoDate({ year: 1970, storyId: 's' }, [st])).toBe('1975.06.12')
    expect(photoDate({ year: 1970, storyId: null }, [st])).toBe('1970')
    expect(photoDate({ year: null, storyId: null })).toBe('')
  })
})

describe('newestFirst', () => {
  it('reverses decades and rows, keeps the unknown section last', () => {
    const sections = [
      { decade: 1950, rows: [1, 2] },
      { decade: 1960, rows: [3] },
      { decade: null, rows: [4, 5] },
    ]
    expect(newestFirst(sections)).toEqual([
      { decade: 1960, rows: [3] },
      { decade: 1950, rows: [2, 1] },
      { decade: null, rows: [4, 5] },
    ])
  })
})

import { excerpt } from './text.js'

describe('excerpt', () => {
  it('keeps short text, cuts long text at 160 characters', () => {
    expect(excerpt('rövid')).toBe('rövid')
    expect(excerpt('a'.repeat(160))).toBe('a'.repeat(160))
    expect(excerpt('a'.repeat(158) + '  b')).toBe('a'.repeat(158) + '…')
  })
})

import { HOME, parseRoute, routePath, storyPath } from './route.js'

describe('routes', () => {
  it('round-trips every route', () => {
    for (const path of ['/', '/idovonal', '/szemely/a%20b', '/idovonal/szemely/x', '/tortenet/s1'])
      expect(routePath(parseRoute(path))).toBe(path)
  })
  it('reads the parts', () => {
    expect(parseRoute('/idovonal/szemely/p1')).toEqual({ view: 'timeline', personId: 'p1', storyId: null })
    expect(parseRoute(storyPath('s1'))).toEqual({ ...HOME, storyId: 's1' })
  })
  it('falls back to home on unknown or broken paths', () => {
    for (const path of ['/valami', '/szemely', '/tortenet/a/b', '/szemely/%E0'])
      expect(parseRoute(path)).toEqual(HOME)
  })
})
