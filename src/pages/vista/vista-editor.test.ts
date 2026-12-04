import { describe, it, expect } from 'vitest'
import {
  clampPct,
  moverItem,
  redimensionarItem,
  rotacaoPorPonteiro,
  pontoNoLasso,
  aplicarSnap,
  deltaRotacao,
  trazerParaFrente,
  enviarParaTras,
  redimensionarPorCanto,
  clonarItens,
  pontoNoItem,
  pontoNoItemRotacionado,
  modoPorAlca,
  posicaoAlcaGirar,
  posicaoCantoGirado,
} from './vista-editor-geom'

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

describe('pontoNoLasso (seleção por região)', () => {
  it('item dentro do retângulo desenhado é selecionado', () => {
    expect(pontoNoLasso({ x: 30, y: 40 }, { x1: 20, y1: 30, x2: 60, y2: 60 })).toBe(true)
  })
  it('item fora (e lasso invertido — arrasto para cima) não é', () => {
    expect(pontoNoLasso({ x: 70, y: 70 }, { x1: 60, y1: 60, x2: 20, y2: 20 })).toBe(false)
  })
})

describe('aplicarSnap', () => {
  it('aproxima para o múltiplo do passo da grade', () => {
    expect(aplicarSnap(23, 47, 5)).toEqual({ x: 25, y: 45 })
  })
  it('passo 0 desativa', () => {
    expect(aplicarSnap(23.7, 47.3, 0)).toEqual({ x: 23.7, y: 47.3 })
  })
})

describe('deltaRotacao', () => {
  it('acumula delta contínuo (não salta no wrap 359→0)', () => {
    expect(deltaRotacao(350, 10)).toBe(20)
    expect(deltaRotacao(10, 350)).toBe(-20)
  })
})

describe('ordem z', () => {
  it('trazerParaFrente move os escolhidos para o topo', () => {
    expect(trazerParaFrente(['b'], ['a', 'b', 'c', 'd'])).toEqual(['a', 'c', 'd', 'b'])
  })
  it('enviarParaTras move os escolhidos para o fundo', () => {
    expect(enviarParaTras(['c', 'd'], ['a', 'b', 'c', 'd'])).toEqual(['c', 'd', 'a', 'b'])
  })
})

describe('redimensionarPorCanto (canto oposto fixo)', () => {
  const base = { x: 50, y: 50, largura: 10, altura: 10, rotacao: 0, forma: 'retangulo' as const }

  it('canto SE: canto NW fica fixo', () => {
    const r = redimensionarPorCanto(base, 'se', 60, 65, false)
    expect(r).not.toBeNull()
    expect(r!.largura).toBeCloseTo(20)
    expect(r!.altura).toBeCloseTo(30)
    expect(r!.x).toBeCloseTo(55) // centro desloca metade do crescimento
    expect(r!.y).toBeCloseTo(60)
  })

  it('canto NW: canto SE fica fixo', () => {
    const r = redimensionarPorCanto(base, 'nw', 30, 30, false)
    expect(r).not.toBeNull()
    expect(r!.largura).toBeCloseTo(40)
    expect(r!.x).toBeCloseTo(30)
  })

  it('Shift mantém a proporção', () => {
    const r = redimensionarPorCanto({ ...base, largura: 20, altura: 10 }, 'se', 70, 70, true)
    expect(r).not.toBeNull()
    expect(r!.largura / r!.altura).toBeCloseTo(2)
  })
})

describe('clonarItens', () => {
  it('copia com novo id e deslocamento leve', () => {
    const clones = clonarItens([{ id: 'a', x: 40, y: 40, tipo_item: 'mesa' }], () => 'novo', 3)
    expect(clones[0].id).toBe('novo')
    expect(clones[0].x).toBeCloseTo(43)
    expect(clones[0].y).toBeCloseTo(43)
  })
})

describe('pontoNoItem', () => {
  it('centro do item conta como dentro', () => {
    expect(pontoNoItem({ x: 50, y: 50, largura: 10, altura: 10 }, 50, 50)).toBe(true)
  })
  it('ponto distante não está dentro', () => {
    expect(pontoNoItem({ x: 50, y: 50, largura: 10, altura: 10 }, 90, 90)).toBe(false)
  })
})

describe('pontoNoItemRotacionado (hit-test da SELEÇÃO — o bug original)', () => {
  const cadeira = {
    x: 50,
    y: 50,
    largura: 10,
    altura: 8,
    rotacao: 0,
    forma: 'retangulo' as const,
  }

  it('clique no centro da cadeira (sem rotação) acerta', () => {
    expect(pontoNoItemRotacionado(cadeira, 50, 50)).toBe(true)
  })
  it('clique em ponto qualquer da cadeira acerta', () => {
    expect(pontoNoItemRotacionado(cadeira, 53, 52)).toBe(true)
  })
  it('clique fora da cadeira não acerta', () => {
    expect(pontoNoItemRotacionado(cadeira, 70, 70)).toBe(false)
  })
  it('item pequeno continua clicável (tolerância de borda)', () => {
    const gotinha = { ...cadeira, largura: 1, altura: 1, x: 20, y: 20 }
    expect(pontoNoItemRotacionado(gotinha, 22.5, 20)).toBe(true)
  })
  it('cadeira girada 90°: o ponto acima do centro continua dentro', () => {
    const girada = { ...cadeira, rotacao: 90, largura: 20, altura: 6 }
    expect(pontoNoItemRotacionado(girada, 50, 40)).toBe(true)
    expect(pontoNoItemRotacionado(girada, 70, 50)).toBe(false)
  })
})

describe('modoPorAlca (alças de girar e de canto)', () => {
  const item = { x: 50, y: 50, largura: 10, altura: 10, rotacao: 0 }
  const tol = { x: 1, y: 1 }

  it('ponto na alça de girar (topo) → modo girar', () => {
    const g = posicaoAlcaGirar(item)
    expect(modoPorAlca(item, g.x, g.y, tol)?.mode).toBe('girar')
  })
  it('ponto no canto SE → redimensionar com canto se', () => {
    const c = posicaoCantoGirado(item, 'se')
    const r = modoPorAlca(item, c.x, c.y, tol)
    expect(r?.mode).toBe('redimensionar')
    expect(r?.canto).toBe('se')
  })
  it('ponto no centro não é alça nenhuma', () => {
    expect(modoPorAlca(item, 50, 50, tol)).toBeNull()
  })
  it('alça girada junto com o item (90°): hit em coords da foto', () => {
    const girado = { ...item, rotacao: 90 }
    const c = posicaoCantoGirado(girado, 'se')
    const r = modoPorAlca(girado, c.x, c.y, tol)
    expect(r?.mode).toBe('redimensionar')
    expect(r?.canto).toBe('se')
  })
})
