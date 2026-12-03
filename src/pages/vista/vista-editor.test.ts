import { describe, it, expect } from 'vitest'
import { clampPct, moverItem, redimensionarItem, rotacaoPorPonteiro } from './vista-editor-geom'

describe('clampPct', () => {
  it('mantém valores dentro do intervalo', () => {
    expect(clampPct(-5)).toBe(0)
    expect(clampPct(150)).toBe(100)
    expect(clampPct(42)).toBe(42)
  })
})

describe('moverItem (drag em pixels → percentual)', () => {
  const base = { x: 50, y: 50, largura: 10, altura: 8, rotacao: 0, forma: 'retangulo' as const }

  it('move proporcionalmente ao tamanho da foto', () => {
    // foto 1000×500: 50px = 5% de x, 25px = 5% de y
    const r = moverItem(base, 50, 25, 1000, 500)
    expect(r.x).toBeCloseTo(55)
    expect(r.y).toBeCloseTo(55)
  })

  it('não deixa o item sair da foto', () => {
    const r = moverItem({ ...base, x: 97, y: 3 }, 9999, -9999, 1000, 500)
    expect(r.x).toBeLessThanOrEqual(100)
    expect(r.y).toBeGreaterThanOrEqual(0)
  })

  it('considera a rotação no clamp', () => {
    const girado = { ...base, x: 99, y: 50, rotacao: 45, largura: 20, altura: 20 }
    const r = moverItem(girado, 100, 0, 1000, 1000)
    // meia diagonal de 20×20 a 45° ≈ 14.14 — o centro não chega à borda
    expect(r.x).toBeLessThan(99)
  })
})

describe('redimensionarItem (handle do canto)', () => {
  const base = { x: 30, y: 30, largura: 10, altura: 10, rotacao: 0, forma: 'retangulo' as const }

  it('cresce até o ponteiro', () => {
    const r = redimensionarItem(base, 50, 46)
    expect(r.largura).toBeCloseTo(20)
    expect(r.altura).toBeCloseTo(16)
  })

  it('respeita o tamanho mínimo', () => {
    const r = redimensionarItem(base, 10, 10) // ponteiro atrás do canto fixo
    expect(r.largura).toBeGreaterThanOrEqual(2)
    expect(r.altura).toBeGreaterThanOrEqual(2)
  })
})

describe('rotacaoPorPonteiro', () => {
  const base = { x: 50, y: 50, largura: 10, altura: 10, rotacao: 0, forma: 'retangulo' as const }

  it('ponteiro acima do centro = 0°', () => {
    expect(rotacaoPorPonteiro(base, 500, 100, 1000, 1000)).toBe(0)
  })

  it('ponteiro à direita do centro = 90°', () => {
    expect(rotacaoPorPonteiro(base, 900, 500, 1000, 1000)).toBe(90)
  })

  it('ponteiro abaixo do centro = 180°', () => {
    expect(rotacaoPorPonteiro(base, 500, 900, 1000, 1000)).toBe(180)
  })
})
