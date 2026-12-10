// Invented family for tests. Never put real data here.
export const inventedFamily = {
  people: {
    gy: { name: 'Minta Gyula', sex: 'm', birth: '1940.03.02', death: '2015', job: 'asztalos', x: 0, y: 0 },
    ju: {
      name: 'Példa Julianna',
      sex: 'f',
      birth: '1943',
      job: 'tanár',
      note: 'Lásd https://example.org/julia',
      x: 240,
      y: 0,
    },
    pe: { name: 'Minta Péter', sex: 'm', birth: '1968.05.14', job: 'mérnök', x: -120, y: 400 },
    an: { name: 'Teszt Anna', sex: 'f', birth: '197?.??.??', job: 'orvos', x: 120, y: 400 },
    zo: { name: 'Minta Zoltán', sex: 'm', birth: '1995', x: 360, y: 400 },
    ev: { name: 'Minta Éva', sex: 'f', birth: '1998.11.30', x: 0, y: 800 },
  },
  unions: {
    u1: { partners: ['gy', 'ju'], date: '1965.06.12', children: ['pe', 'zo'] },
    u2: { partners: ['pe', 'an'], date: 'első házasság', children: ['ev'] },
  },
}
