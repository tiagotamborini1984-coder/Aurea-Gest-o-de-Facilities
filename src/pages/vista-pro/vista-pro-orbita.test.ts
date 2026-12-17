// Testes da ÓRBITA do 3D do Vista Pro (vista-pro-orbita): azimute acumulado
// (±540°, sem salto) + ELEVAÇÃO clampada (10°..85°). O teste-chave do pedido do
// Tiago: girar o azimute NÃO muda a elevação e vice-versa — os dois eixos são
// independentes; e a elevação NUNCA sai da faixa (a câmera não atravessa o
// chão nem fica exatamente rasante).
import { describe, it, expect } from 'vitest'
import {
  ELEV_MIN,
  ELEV_MAX,
  ELEV_PADRAO,
  clampElevacao,
  fatorChao,
  fatorAltura,
  projetar,
  profundidade,
} from './vista-pro-orbita'

const centro = { x: 0, y: 0 }
const escala = 1

describe('vista-pro-orbita: elevação clampada', () => {
  it('aceita a faixa 10..85 e rejeita fora dela (10/85 inclusive)', () => {
    expect(clampElevacao(10)).toBe(10)
    expect(clampElevacao(85)).toBe(85)
    expect(clampElevacao(32)).toBe(32)
  })

  it('nunca atravessa o chão nem fica exatamente rasante', () => {
    for (const e of [-30, 0, 5, 9.99, 85.01, 90, 200]) {
      const c = clampElevacao(e)
      expect(c).toBeGreaterThanOrEqual(ELEV_MIN)
      expect(c).toBeLessThanOrEqual(ELEV_MAX)
    }
    expect(clampElevacao(0)).toBe(ELEV_MIN)
    expect(clampElevacao(90)).toBe(ELEV_MAX)
  })

  it('a elevação padrão fica entre 30 e 35°', () => {
    expect(ELEV_PADRAO).toBeGreaterThanOrEqual(30)
    expect(ELEV_PADRAO).toBeLessThanOrEqual(35)
  })

  it('fatores de chão/altura cobrem 0..1 e trocam de papel nos extremos', () => {
    for (let e = ELEV_MIN; e <= ELEV_MAX; e += 5) {
      expect(fatorChao(e)).toBeGreaterThan(0)
      expect(fatorAltura(e)).toBeGreaterThan(0)
      expect(fatorChao(e)).toBeLessThanOrEqual(1)
      expect(fatorAltura(e)).toBeLessThanOrEqual(1)
      expect(fatorChao(e)).toBeCloseTo(fatorAltura(90 - e), 5)
    }
    expect(fatorAltura(ELEV_MAX)).toBeLessThan(0.1) // de topo: alturas quase somem
    expect(fatorChao(ELEV_MIN)).toBeLessThan(0.18) // quase rasante: chão comprimido
  })
})

describe('vista-pro-orbita: azimute ±540° sem salto', () => {
  const p: [number, number, number] = [100, 50, 30]

  it('a projeção é periódica em 360° (girar 360 volta ao mesmo ponto na tela)', () => {
    const a = projetar(p, centro, escala, 45, 32, 0, 0)
    const b = projetar(p, centro, escala, 45 + 360, 32, 0, 0)
    expect(b[0]).toBeCloseTo(a[0], 6)
    expect(b[1]).toBeCloseTo(a[1], 6)
    // e cruzar 540° não explode: mesmo além do clamp do azimute a conta é contínua
    const c = projetar(p, centro, escala, 540, 32, 0, 0)
    const d = projetar(p, centro, escala, 539, 32, 0, 0)
    expect(Math.hypot(c[0] - d[0], c[1] - d[1])).toBeLessThan(3)
  })

  it('girar o azimute NÃO muda a elevação (eixos independentes)', () => {
    for (const r of [0, 90, 180, 270, 45, 540, -540]) {
      const alto = projetar([0, 0, 200], centro, escala, r, 32, 0, 0)
      const baixo = projetar([0, 0, 0], centro, escala, r, 32, 0, 0)
      // a diferença vertical entre um ponto alto e o chão é a MESMA em qualquer azimute
      expect(alto[1] - baixo[1]).toBeCloseTo(-200 * Math.cos((32 * Math.PI) / 180) * 0.85, 5)
      // e o deslocamento horizontal do chão é periódico (sem salto em ±540)
      const chaoA = projetar([100, 0, 0], centro, escala, r, 32, 0, 0)
      const chaoB = projetar([100, 0, 0], centro, escala, r + 360, 32, 0, 0)
      expect(chaoB[0]).toBeCloseTo(chaoA[0], 6)
      expect(chaoB[1]).toBeCloseTo(chaoA[1], 6)
    }
  })

  it('elevar a câmera comprime o chão e mantém (quase) as alturas relativas', () => {
    const chaoFrente: [number, number, number] = [0, 100, 0]
    const baixa = projetar(chaoFrente, centro, escala, 0, 15, 0, 0)
    const alta = projetar(chaoFrente, centro, escala, 0, 80, 0, 0)
    // o MESMO ponto do chão se afasta do centro na tela conforme a câmera sobe
    expect(Math.abs(alta[1] - baixa[1])).toBeGreaterThan(20)
    // e um ponto ALTO se aproxima do centro no topo (as alturas quase somem)
    const altoBaixa = projetar([0, 0, 200], centro, escala, 0, 15, 0, 0)
    const altoAlta = projetar([0, 0, 200], centro, escala, 0, 80, 0, 0)
    expect(Math.abs(altoBaixa[1])).toBeGreaterThan(Math.abs(altoAlta[1]))
  })

  it('a profundidade do painter inclui z·sin(elev): objeto alto à frente cobre o de trás', () => {
    // dois pontos no MESMO (x,y) relativo, um no chão e um no alto
    const baixo = profundidade([[0, 0]], 0, centro, 0, 45)
    const alto = profundidade([[0, 0]], 200, centro, 0, 45)
    expect(alto).toBeGreaterThan(baixo) // mais alto = mais perto da câmera inclinada
    // e a ordem entre dois pontos do chão não muda com a elevação
    const p1 = profundidade([[0, 0]], 0, centro, 0, 60)
    const p2 = profundidade([[100, 0]], 0, centro, 0, 60)
    const p3 = profundidade([[200, 0]], 0, centro, 0, 60)
    expect(p1).toBeLessThan(p2)
    expect(p2).toBeLessThan(p3)
  })
})
