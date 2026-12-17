// Projeção 3D do Vista Pro — câmera orbital com AZIMUTE (rotação horizontal,
// acumulada até ±540°, SEM normalização mod 360) + ELEVAÇÃO (inclinação
// vertical da câmera, clampada 10°..85° — nunca atravessa o chão nem fica
// exatamente rasante).
//
// Matemática da órbita (aditiva, olhar fixo no CENTRO da planta):
//   - eixo HORIZONTAL da tela: perpendicular à direção da câmera no chão —
//     (cos θ, -sin θ), igual ao rx da projeção original (a fase do azimute
//     não mudou em relação ao v0.0.1943);
//   - eixo VERTICAL da tela recebe duas parcelas: o chão ao longo da direção
//     da câmera (sin θ, cos θ) pesado por sin(elevação) — elevação baixa =
//     chão comprimido (rasante); elevação alta = chão em planta — e a ALTURA
//     do mundo (z) pesada por cos(elevação) — elevação alta = alturas somem.
//     Fator de escala H_FATOR=0.85 preserva o aspecto das alturas parecido com
//     o 0.6 antigo no ponto médio do arco (em 32°: 0.85·cos 32° ≈ 0.72; o antigo
//     0.6 fixo ficava entre isso e o topo 0.85).
//   - PROFUNDIDADE (painter's algorithm): direção da câmera pesada por
//     cos(elevação) MAIS a altura z pesada por sin(elevação) — com pitch, um
//     objeto alto à frente tem que cobrir o que está atrás dele.
// Rotação NUNCA normaliza mod 360 (cruzar 360° não pode dar salto visual); a
// elevação é CLAMPADA pela própria projeção.

export const ELEV_MIN = 10
export const ELEV_MAX = 85
export const ELEV_PADRAO = 32

/** peso do chão na tela: ~0 => rasante, ~1 => vista de topo */
export function fatorChao(elev: number): number {
  return Math.sin((elev * Math.PI) / 180)
}

/** peso da altura (z) na tela: ~1 => rasante, ~0 => vista de topo */
export function fatorAltura(elev: number): number {
  return Math.cos((elev * Math.PI) / 180)
}

export function clampElevacao(elev: number): number {
  return Math.min(ELEV_MAX, Math.max(ELEV_MIN, elev))
}

const H_FATOR = 0.85 // aspecto vertical das alturas

export interface Orbita {
  sin: number // sin do azimute
  cos: number // cos do azimute
  elev: number // elevação já clampada (graus)
}

export function orbita(rot: number, elev: number): Orbita {
  const rad = (rot * Math.PI) / 180
  return {
    sin: Math.sin(rad),
    cos: Math.cos(rad),
    elev: clampElevacao(elev),
  }
}

/** mundo (x, y, z) em cm -> tela (px), relativo ao centro da órbita.
 * offX/offY = posição do centro da cena na tela; escala = cm -> px. */
export function projetar(
  p: [number, number, number],
  centro: { x: number; y: number },
  escala: number,
  rot: number,
  elev: number,
  offX: number,
  offY: number,
): [number, number] {
  const o = orbita(rot, elev)
  const fc = fatorChao(o.elev)
  const fa = fatorAltura(o.elev)
  const dx = p[0] - centro.x
  const dy = p[1] - centro.y
  const telaX = dx * o.cos - dy * o.sin
  const telaY = (dx * o.sin + dy * o.cos) * fc - p[2] * fa * H_FATOR
  return [offX + telaX * escala, offY + telaY * escala]
}

/** profundidade média para o painter's algorithm — MENOR = mais longe, desenha
 * primeiro. Inclui z·sin(elev): com pitch, altura participa da ordem. */
export function profundidade(
  pontos: [number, number][],
  zMedio: number,
  centro: { x: number; y: number },
  rot: number,
  elev: number,
): number {
  const o = orbita(rot, elev)
  const fc = fatorChao(o.elev)
  const fa = fatorAltura(o.elev)
  let soma = 0
  for (const [x, y] of pontos) {
    const dx = x - centro.x
    const dy = y - centro.y
    soma += (dx * o.sin + dy * o.cos) * fa + zMedio * fc
  }
  return soma / pontos.length
}

/** Conveniência: projetar os 8 cantos de uma caixa (base + topo) e devolver as
 * 8 coordenadas de tela (para bounding/comparação em testes). */
export function cantosProjetados(
  base: [number, number][],
  z0: number,
  h: number,
  centro: { x: number; y: number },
  escala: number,
  rot: number,
  elev: number,
  offX: number,
  offY: number,
): [number, number][] {
  const baixo: [number, number][] = base.map((p) =>
    projetar([p[0], p[1], z0], centro, escala, rot, elev, offX, offY),
  )
  const cima: [number, number][] = base.map((p) =>
    projetar([p[0], p[1], z0 + h], centro, escala, rot, elev, offX, offY),
  )
  return [...baixo, ...cima]
}
