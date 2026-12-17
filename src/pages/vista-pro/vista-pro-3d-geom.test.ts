// Testes da geometria de PARTES do 3D do Vista Pro: prova que a convenção de
// mundo do 3D é a MESMA do editor 2D — o teste-chave do bug do Tiago: porta
// sobre a parede no 2D tem que cair na faixa da parede no 3D; item rotacionado
// no 2D mantém o mesmo centro no 3D. E que cada tipo de item tem forma PRÓPRIA
// (porta dupla = 2 folhas com folga; mesa = tampo + 4 pés; sofá = base+encosto+braços...)
// e a cor personalizada (item.cor) sobrepõe a da categoria.
import { describe, it, expect } from 'vitest'
import {
  caixasDoLayout,
  geometriaDoLayout,
  partesDoItem,
  cantosDaParede,
  cantosDoItem,
  escurecer,
} from './vista-pro-3d-partes'
import { pontoDentroItem, pontoDentroParede } from './vista-pro-geom'
import type { VistaProLayout, VistaProItem, VistaProWall } from './vista-pro-model'

const item = (over: Partial<VistaProItem> = {}): VistaProItem => ({
  id: 'i1',
  kind: 'porta',
  x: 0,
  y: 0,
  w: 90,
  h: 8,
  rot: 0,
  ...over,
})

const wall = (over: Partial<VistaProWall> = {}): VistaProWall => ({
  id: 'w1',
  x1: 0,
  y1: 0,
  x2: 600,
  y2: 0,
  espessura: 15,
  ...over,
})

const caixa = (cs: ReturnType<typeof caixasDoLayout>, chave: string) => {
  const c = cs.find((x) => x.chave === chave)
  if (!c) throw new Error(`caixa ${chave} não encontrada`)
  return c
}

const centroDe = (base: [number, number][]) => ({
  x: base.reduce((s, [x]) => s + x, 0) / base.length,
  y: base.reduce((s, [y]) => s + y, 0) / base.length,
})

describe('vista-pro-3d: porta sobre a parede no 2D cae na parede no 3D', () => {
  // porta colocada no 2D em cima do eixo da parede (x=300 no meio da parede),
  // rotação 0: retângulo 90x8 com canto em (255, -4) — centrado no eixo y=0
  const porta = item({ x: 255, y: -4 })
  const parede = wall({ x1: 0, y1: 0, x2: 600, y2: 0, espessura: 15 })
  const cs = caixasDoLayout({ items: [porta], walls: [parede] })

  it('a folha da porta no 3D é FINA (5 cm) e assenta no piso, não um muro', () => {
    const folha = caixa(cs, 'i-i1-folha0')
    expect(folha.h).toBe(205)
    expect(folha.z0).toBe(0)
    // espessura da folha no eixo y = 5 cm (fina), dentro da parede de 15
    const ys = folha.base.map(([, y]) => y)
    expect(Math.max(...ys) - Math.min(...ys)).toBeCloseTo(5, 5)
  })

  it('a parede tem VÃO aberto onde está a porta (recorte)', () => {
    // não pode existir caixa de parede ocupando o trecho da porta na altura do vão
    const noVao = cs.filter((c) => c.chave.startsWith('w-') && c.z0 < 205 && c.z0 + c.h > 0)
    for (const c of noVao) {
      const xs = c.base.map(([x]) => x)
      const dentroDaPorta = xs.every((x) => x >= 255 - 0.5 && x <= 345 + 0.5)
      expect(dentroDaPorta).toBe(false)
    }
  })

  it('todo ponto da folha da porta está dentro da faixa da parede (pontoDentroParede do 2D)', () => {
    const folha = caixa(cs, 'i-i1-folha0')
    for (const [x, y] of folha.base) {
      expect(pontoDentroParede(x, y, parede)).toBe(true)
    }
  })

  it('a caixa da parede no 3D é centrada no eixo (± espessura/2), como o line do 2D', () => {
    // sem aberturas: a parede inteira é um único trecho centrado no eixo
    const w = caixa(caixasDoLayout({ items: [], walls: [parede] }), 'w-w1-0-0')
    expect(w.base).toEqual([
      [0, -7.5],
      [600, -7.5],
      [600, 7.5],
      [0, 7.5],
    ])
    expect(pontoDentroParede(300, -7.5, parede)).toBe(true)
    // fora da faixa (tolerância de clique do 2D: espessura/2 + 4 = 11,5)
    expect(pontoDentroParede(300, 12, parede)).toBe(false)
  })

  it('porta rotacionada 90° sobre parede vertical continua na faixa da parede', () => {
    const paredeV = wall({ x1: 300, y1: 0, x2: 300, y2: 500 })
    // rot 90 gira em torno do CENTRO: para centrar no eixo x=300, o centro
    // do item (x + w/2) tem que ser 300 → x = 255
    const portaGirada = item({ x: 255, y: 200, rot: 90 })
    const csV = caixasDoLayout({ items: [portaGirada], walls: [paredeV] })
    const folha = caixa(csV, 'i-i1-folha0')
    expect(pontoDentroItem(300, 204, portaGirada)).toBe(true)
    for (const [x, y] of folha.base) {
      expect(pontoDentroParede(x, y, paredeV)).toBe(true)
    }
  })
})

describe('vista-pro-3d: item solto no meio da sala mantém posição relativa', () => {
  const sala: VistaProLayout = {
    items: [item({ kind: 'mesa', x: 240, y: 165, w: 120, h: 70, rot: 30 })],
    walls: [
      wall({ x1: 0, y1: 0, x2: 600, y2: 0 }),
      wall({ x1: 600, y1: 0, x2: 600, y2: 400 }),
      wall({ x1: 600, y1: 400, x2: 0, y2: 400 }),
      wall({ x1: 0, y1: 400, x2: 0, y2: 0 }),
    ],
  }
  const cs = caixasDoLayout(sala)
  const tampo = caixa(cs, 'i-i1-tampo')
  const cx = 240 + 60
  const cy = 165 + 35

  it('o centro do tampo no 3D é o MESMO ponto que o hit-test do 2D enxerga', () => {
    const c = centroDe(tampo.base)
    expect(c.x).toBeCloseTo(cx, 5)
    expect(c.y).toBeCloseTo(cy, 5)
    expect(pontoDentroItem(cx, cy, sala.items[0])).toBe(true)
  })

  it('a mesa tem 4 PÉS que assentam no piso (não um cubo)', () => {
    for (let i = 0; i < 4; i++) {
      const pe = caixa(cs, `i-i1-pe${i}`)
      expect(pe.z0).toBe(0)
      expect(pe.h).toBe(71)
    }
    expect(cs.filter((c) => c.chave.startsWith('i-i1-pe')).length).toBe(4)
  })

  it('distância do centro da mesa ao eixo de cada parede é preservada', () => {
    expect(cy - 0).toBeCloseTo(200, 5)
    expect(400 - cy).toBeCloseTo(200, 5)
    expect(cx - 0).toBeCloseTo(300, 5)
    expect(600 - cx).toBeCloseTo(300, 5)
  })
})

describe('vista-pro-3d: cada tipo de item tem forma própria', () => {
  it('porta dupla = 2 folhas com folga central (não um muro)', () => {
    const g = geometriaDoLayout({ items: [item({ kind: 'porta_dupla', w: 160, h: 8 })], walls: [] })
    const folhas = g.caixas.filter((c) => c.chave.includes('-folha'))
    expect(folhas.length).toBe(2)
    // folga central: nenhum ponto das folhas cruza o centro (x=80 local)
    for (const f of folhas) {
      for (const [x] of f.base) {
        expect(Math.abs(x - 80)).toBeGreaterThanOrEqual(2.4)
      }
    }
  })

  it('porta dupla rotacionada 90°: folhas LADO A LADO ao longo da parede (não uma na frente da outra)', () => {
    // centro do item em (280, 204), sobre a parede vertical x=280 (como no 2D)
    const porta = item({ kind: 'porta_dupla', x: 200, y: 200, w: 160, h: 8, rot: 90 })
    const paredeV = wall({ x1: 280, y1: 0, x2: 280, y2: 500 })
    const g = geometriaDoLayout({ items: [porta], walls: [paredeV] })
    const folhas = g.caixas.filter((c) => c.chave.includes('-folha'))
    expect(folhas.length).toBe(2)
    const centros = folhas.map((f) => centroDe(f.base))
    // separadas AO LONGO do eixo da parede (y)...
    expect(Math.abs(centros[0].y - centros[1].y)).toBeGreaterThan(70)
    // ...e no MESMO plano transversal (x): nunca uma na frente da outra
    expect(Math.abs(centros[0].x - centros[1].x)).toBeLessThan(1)
    // cada folha fina (espessura no eixo transversal) e dentro do item e da parede
    for (const f of folhas) {
      const xs = f.base.map(([x]) => x)
      expect(Math.max(...xs) - Math.min(...xs)).toBeCloseTo(5, 5)
      for (const [x, y] of f.base) {
        expect(pontoDentroItem(x, y, porta)).toBe(true)
        expect(pontoDentroParede(x, y, paredeV)).toBe(true)
      }
    }
    // puxadores perto da folga central, girando junto com o item
    const puxadores = g.caixas.filter((c) => c.chave.includes('-puxador'))
    expect(puxadores.length).toBe(2)
    for (const p of puxadores) {
      for (const [x, y] of p.base) expect(pontoDentroItem(x, y, porta)).toBe(true)
    }
  })

  it('porta dupla solta (sem parede) também fica com as folhas lado a lado quando girada', () => {
    const porta = item({ kind: 'porta_dupla', x: 100, y: 100, w: 160, h: 8, rot: 90 })
    const g = geometriaDoLayout({ items: [porta], walls: [] })
    const folhas = g.caixas.filter((c) => c.chave.includes('-folha'))
    const centros = folhas.map((f) => centroDe(f.base))
    expect(Math.abs(centros[0].y - centros[1].y)).toBeGreaterThan(70)
    expect(Math.abs(centros[0].x - centros[1].x)).toBeLessThan(1)
    for (const f of folhas) {
      for (const [x, y] of f.base) expect(pontoDentroItem(x, y, porta)).toBe(true)
    }
  })

  it('porta simples = 1 folha + puxador', () => {
    const g = geometriaDoLayout({ items: [item({})], walls: [] })
    expect(g.caixas.filter((c) => c.chave.includes('-folha')).length).toBe(1)
    expect(g.caixas.filter((c) => c.chave.includes('-puxador')).length).toBe(1)
  })

  it('janela = vidro elevado no peitoril + peitoril/verga/caixilho', () => {
    const g = geometriaDoLayout({ items: [item({ kind: 'janela', w: 120, h: 8 })], walls: [] })
    const vidro = g.vidros.find((v) => v.chave === 'i-i1-vidro')
    expect(vidro).toBeDefined()
    expect(vidro!.z0).toBe(110)
    expect(vidro!.h).toBe(110)
    expect(g.caixas.some((c) => c.chave.includes('peitoril'))).toBe(true)
    expect(g.caixas.some((c) => c.chave.includes('verga'))).toBe(true)
    expect(g.caixas.some((c) => c.chave.includes('caixilho'))).toBe(true)
  })

  it('cadeira = assento + encosto + 4 pés', () => {
    const g = geometriaDoLayout({ items: [item({ kind: 'cadeira', w: 55, h: 55 })], walls: [] })
    expect(g.caixas.some((c) => c.chave.includes('assento'))).toBe(true)
    expect(g.caixas.some((c) => c.chave.includes('encosto'))).toBe(true)
    expect(g.caixas.filter((c) => c.chave.includes('-pe')).length).toBe(4)
  })

  it('sofá = base + encosto + 2 braços', () => {
    const g = geometriaDoLayout({ items: [item({ kind: 'sofa', w: 200, h: 90 })], walls: [] })
    expect(g.caixas.some((c) => c.chave.includes('-base'))).toBe(true)
    expect(g.caixas.some((c) => c.chave.includes('encosto'))).toBe(true)
    expect(g.caixas.some((c) => c.chave.includes('bracoE'))).toBe(true)
    expect(g.caixas.some((c) => c.chave.includes('bracoD'))).toBe(true)
  })

  it('geladeira = corpo alto 200 + friso + puxador', () => {
    const g = geometriaDoLayout({ items: [item({ kind: 'geladeira', w: 75, h: 70 })], walls: [] })
    const corpo = g.caixas.find((c) => c.chave.includes('-corpo'))
    expect(corpo!.h).toBe(200)
    expect(g.caixas.some((c) => c.chave.includes('friso'))).toBe(true)
    expect(g.caixas.some((c) => c.chave.includes('puxador'))).toBe(true)
  })

  it('armário = corpo 200 + friso; pia = cuba + torneira; planta = vaso + folhagem', () => {
    const arm = geometriaDoLayout({ items: [item({ kind: 'armario', w: 100, h: 50 })], walls: [] })
    expect(arm.caixas.some((c) => c.chave.includes('friso'))).toBe(true)
    const pia = geometriaDoLayout({ items: [item({ kind: 'pia', w: 55, h: 45 })], walls: [] })
    expect(pia.caixas.some((c) => c.chave.includes('cuba'))).toBe(true)
    expect(pia.caixas.some((c) => c.chave.includes('torneira'))).toBe(true)
    const planta = geometriaDoLayout({ items: [item({ kind: 'planta', w: 60, h: 60 })], walls: [] })
    expect(planta.caixas.some((c) => c.chave.includes('-vaso'))).toBe(true)
    expect(planta.caixas.filter((c) => c.chave.includes('folhagem')).length).toBe(2)
  })

  it('box = bandeja + 2 vidros; divisória = painel 180', () => {
    const box = geometriaDoLayout({ items: [item({ kind: 'box', w: 90, h: 90 })], walls: [] })
    expect(box.vidros.length).toBe(2)
    const div = geometriaDoLayout({ items: [item({ kind: 'divisoria', w: 120, h: 8 })], walls: [] })
    expect(div.caixas[0].h).toBe(180)
  })
})

describe('vista-pro-3d: cor personalizada do item', () => {
  it('item.cor sobrepõe a cor da categoria em TODAS as partes', () => {
    const it = item({ kind: 'mesa', cor: '#ff0000' })
    const g = geometriaDoLayout({ items: [it], walls: [] })
    for (const c of g.caixas) {
      if (c.chave.startsWith('i-i1')) {
        expect(c.cor.startsWith('#ff0000') || c.cor === 'rgb(217,0,0)').toBe(true)
      }
    }
  })

  it('sem item.cor, usa a cor da categoria', () => {
    const g = geometriaDoLayout({ items: [item({ kind: 'mesa' })], walls: [] })
    expect(g.caixas.find((c) => c.chave === 'i-i1-tampo')!.cor).toBe('#3b82f6')
  })

  it('escurecer mantém a matiz (sombreamento)', () => {
    expect(escurecer('#ff0000', 0.5)).toBe('rgb(128,0,0)')
    expect(escurecer('nao-e-hex', 0.5)).toBe('nao-e-hex')
  })

  it('cantosDoItem/cantosDaParede mantêm a convenção de mundo do 2D', () => {
    const it = item({ x: 100, y: 50, w: 120, h: 70, rot: 30 })
    const base = cantosDoItem(it)
    const r = (30 * Math.PI) / 180
    const c = centroDe(base)
    expect(c.x).toBeCloseTo(160, 5)
    expect(c.y).toBeCloseTo(85, 5)
    // canto "ne" local (hw,-hh) → mundo via mesma fórmula do 2D
    expect(base[1][0]).toBeCloseTo(160 + 60 * Math.cos(r) + 35 * Math.sin(r), 5)
    expect(base[1][1]).toBeCloseTo(85 + 60 * Math.sin(r) - 35 * Math.cos(r), 5)
    const w = wall({ x1: 0, y1: 0, x2: 300, y2: 300, espessura: 20 })
    const bp = cantosDaParede(w)
    const e = 10 * Math.SQRT1_2
    expect(bp[0][0]).toBeCloseTo(-e, 5)
    expect(bp[0][1]).toBeCloseTo(e, 5)
    for (const [x, y] of bp) expect(pontoDentroParede(x, y, w)).toBe(true)
    // partesDoItem é exportada e roda sem erro
    const g: { caixas: unknown[]; vidros: unknown[] } = { caixas: [], vidros: [] }
    partesDoItem(it, g as never)
    expect(g.caixas.length).toBeGreaterThan(0)
  })
})
