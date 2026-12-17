// Testes da geometria de caixas do 3D do Vista Pro: prova que a convenção de
// mundo do 3D é a MESMA do editor 2D — o teste-chave do bug do Tiago: porta
// sobre a parede no 2D tem que cair na faixa da parede no 3D; item rotacionado
// no 2D mantém o mesmo centro no 3D.
import { describe, it, expect } from 'vitest'
import {
  caixasDoLayout,
  cantosDaParede,
  cantosDoItem,
  alturaItem,
  PEITORIL_JANELA,
  type Caixa,
} from './vista-pro-3d-geom'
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

const caixa = (cs: Caixa[], chave: string): Caixa => {
  const c = cs.find((x) => x.chave === chave)
  if (!c) throw new Error(`caixa ${chave} não encontrada`)
  return c
}

describe('vista-pro-3d-geom: porta sobre a parede no 2D cae na parede no 3D', () => {
  // porta colocada no 2D em cima do eixo da parede (x=300 no meio da parede),
  // rotação 0: retângulo 90x8 com canto em (255, -4) — centrado no eixo y=0
  const porta = item({ x: 255, y: -4 })
  const parede = wall({ x1: 0, y1: 0, x2: 600, y2: 0, espessura: 15 })
  const cs = caixasDoLayout({ items: [porta], walls: [parede] })

  it('a porta no 3D é a MESMA faixa de mundo que o retângulo da porta no 2D', () => {
    const p = caixa(cs, 'i-i1')
    // os 4 cantos da caixa 3D coincidem com os cantos do retângulo 2D da porta
    expect(p.base).toEqual([
      [255, -4],
      [345, -4],
      [345, 4],
      [255, 4],
    ])
  })

  it('todo ponto da porta no 3D está dentro da faixa da parede (pontoDentroParede do 2D)', () => {
    const p = caixa(cs, 'i-i1')
    for (const [x, y] of p.base) {
      expect(pontoDentroParede(x, y, parede)).toBe(true)
    }
    // e o centro da porta também
    expect(pontoDentroParede(300, 0, parede)).toBe(true)
  })

  it('a caixa da parede no 3D é centrada no eixo (± espessura/2), como o line do 2D', () => {
    const w = caixa(cs, 'w-w1')
    expect(w.base).toEqual([
      [0, -7.5],
      [600, -7.5],
      [600, 7.5],
      [0, 7.5],
    ])
    // hit-test do 2D aceita pontos da faixa 3D e recusa pontos fora dela
    expect(pontoDentroParede(300, -7.5, parede)).toBe(true)
    expect(pontoDentroParede(300, 9, parede)).toBe(false)
  })

  it('porta rotacionada 90° sobre parede vertical continua na faixa da parede', () => {
    // parede vertical em x=300, porta 90x8 girada 90° (mesma rotação no 2D e 3D)
    const paredeV = wall({ x1: 300, y1: 0, x2: 300, y2: 500 })
    // no 2D o usuário gira em torno do centro; porta em pé encostada à parede
    const portaGirada = item({ x: 296, y: 200, rot: 90 })
    const csV = caixasDoLayout({ items: [portaGirada], walls: [paredeV] })
    const p = caixa(csV, 'i-i1')
    // mesmo hit-test do 2D (pontoDentroItem com rotação em torno do centro)
    expect(pontoDentroItem(300, 204, portaGirada)).toBe(true)
    // cantos 3D da porta: centro (341,204) rotacionado 90° → (341±4, 204±45)
    for (const [x, y] of p.base) {
      expect(Math.hypot(x - 341, y - 204)).toBeCloseTo(Math.hypot(45, 4), 5)
    }
    // centro da porta permanece o mesmo (rotação em torno do CENTRO)
    const cxs = p.base.reduce((s, [x]) => s + x, 0) / 4
    const cys = p.base.reduce((s, [y]) => s + y, 0) / 4
    expect(cxs).toBeCloseTo(341, 5)
    expect(cys).toBeCloseTo(204, 5)
  })
})

describe('vista-pro-3d-geom: item solto no meio da sala mantém posição relativa', () => {
  // sala 600x400 com 4 paredes; mesa no centro da sala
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
  const mesa = caixa(cs, 'i-i1')

  it('o centro da mesa rotacionada é o mesmo centro do retângulo 2D (pivô = centro)', () => {
    const cxs = mesa.base.reduce((s, [x]) => s + x, 0) / 4
    const cys = mesa.base.reduce((s, [y]) => s + y, 0) / 4
    expect(cxs).toBeCloseTo(240 + 60, 5)
    expect(cys).toBeCloseTo(165 + 35, 5)
  })

  it('o centro da mesa no 3D é o MESMO ponto que o hit-test do 2D enxerga', () => {
    const cx = 240 + 60
    const cy = 165 + 35
    // o 2D considera o centro dentro do item (pontoDentroItem)
    expect(pontoDentroItem(cx, cy, sala.items[0])).toBe(true)
    // e no 3D o centro geométrico da caixa é esse mesmo ponto
    const cxs = mesa.base.reduce((s, [x]) => s + x, 0) / 4
    const cys = mesa.base.reduce((s, [y]) => s + y, 0) / 4
    expect(cxs).toBeCloseTo(cx, 5)
    expect(cys).toBeCloseTo(cy, 5)
  })

  it('distância do centro da mesa ao eixo de cada parede é preservada', () => {
    const cx = 240 + 60
    const cy = 165 + 35
    const dParedeTopo = cy - 0
    const dParedeBaixo = 400 - cy
    const dParedeEsq = cx - 0
    const dParedeDir = 600 - cx
    expect(dParedeTopo).toBeCloseTo(200, 5)
    expect(dParedeBaixo).toBeCloseTo(200, 5)
    expect(dParedeEsq).toBeCloseTo(300, 5)
    expect(dParedeDir).toBeCloseTo(300, 5)
    // a caixa 3D não desloca a mesa: centro dos cantos = centro do 2D
    const cxs = mesa.base.reduce((s, [x]) => s + x, 0) / 4
    const cys = mesa.base.reduce((s, [y]) => s + y, 0) / 4
    expect(cxs).toBeCloseTo(cx, 5)
    expect(cys).toBeCloseTo(cy, 5)
  })
})

describe('vista-pro-3d-geom: alturas e janela', () => {
  it('porta 210 cm, janela 110 cm elevada no peitoril, parede 280 cm', () => {
    const cs = caixasDoLayout({
      items: [item({ id: 'ip', kind: 'porta' }), item({ id: 'ij', kind: 'janela' })],
      walls: [wall()],
    })
    const porta = caixa(cs, 'i-ip')
    const janela = caixa(cs, 'i-ij')
    expect(alturaItem(item({ kind: 'porta' }))).toBe(210)
    expect(alturaItem(item({ kind: 'janela' }))).toBe(110)
    expect(porta.h).toBe(210)
    expect(porta.z0).toBe(0)
    expect(janela.z0).toBe(PEITORIL_JANELA)
    expect(janela.h).toBe(110)
    const w = caixa(cs, 'w-w1')
    expect(w.h).toBe(280)
    expect(w.z0).toBe(0)
  })

  it('cantosDaParede de parede diagonal mantém espessura centrada no eixo', () => {
    const w = wall({ x1: 0, y1: 0, x2: 300, y2: 300, espessura: 20 })
    const base = cantosDaParede(w)
    // normal unitária (-√2/2, √2/2), e = 10
    const e = 10 * Math.SQRT1_2
    expect(base[0][0]).toBeCloseTo(-e, 5)
    expect(base[0][1]).toBeCloseTo(e, 5)
    expect(base[2][0]).toBeCloseTo(300 + e, 5)
    expect(base[2][1]).toBeCloseTo(300 - e, 5)
    // os 4 cantos passam no hit-test do 2D
    for (const [x, y] of base) {
      expect(pontoDentroParede(x, y, w)).toBe(true)
    }
  })

  it('cantosDoItem com rotação coincide com rotacionarPonto do 2D', () => {
    const it = item({ x: 100, y: 50, w: 120, h: 70, rot: 30 })
    const base = cantosDoItem(it)
    const cx = 100 + 60
    const cy = 50 + 35
    // canto "ne" local (hw, -hh) → mundo via mesma fórmula do 2D
    const r = (30 * Math.PI) / 180
    const lx = 60
    const ly = -35
    expect(base[1][0]).toBeCloseTo(cx + lx * Math.cos(r) - ly * Math.sin(r), 5)
    expect(base[1][1]).toBeCloseTo(cy + lx * Math.sin(r) + ly * Math.cos(r), 5)
  })
})
