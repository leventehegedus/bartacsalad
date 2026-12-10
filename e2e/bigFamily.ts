// Invented ~500-person family for performance checks. Never real data.
type P = { name: string; sex: 'm' | 'f'; birth: string; job?: string; x: number; y: number }
type U = { partners: string[]; date: string; children: string[] }

export function bigFamily(target = 500) {
  const people: Record<string, P> = {}
  const unions: Record<string, U> = {}
  let n = 0
  let gen: string[] = []
  const add = (sex: 'm' | 'f', g: number, x: number) => {
    const id = `p${n++}`
    people[id] = {
      name: `Teszt ${sex === 'm' ? 'Ádám' : 'Éva'} ${n}`,
      sex,
      birth: `${1800 + g * 25}`,
      job: 'próbafoglalkozás',
      x,
      y: g * 500,
    }
    return id
  }
  gen = [add('m', 0, 0)]
  for (let g = 1; n < target; g++) {
    const next: string[] = []
    let x = 0
    for (const parent of gen) {
      if (n >= target) break
      const partner = add(people[parent]!.sex === 'm' ? 'f' : 'm', g - 1, people[parent]!.x + 220)
      const kids: string[] = []
      for (let k = 0; k < 3 && n < target; k++) {
        kids.push(add(k % 2 ? 'f' : 'm', g, x))
        x += 440
      }
      unions[`u${parent}`] = { partners: [parent, partner], date: '', children: kids }
      next.push(...kids)
    }
    gen = next
  }
  return { people, unions }
}
