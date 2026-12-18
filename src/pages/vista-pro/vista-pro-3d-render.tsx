// Módulo de RENDER do Aurea Vista Pro: traduz material/acabamento em aparência
// SVG — iluminação por face (luz direcional simulada, Lambert), texturas
// (padrões SVG), sombras suaves no piso e exportação PNG (SVG -> canvas).
// Módulo de apoio ao VistaPro3D e ao indicador de material do 2D; as DEFINIÇÕES
// de padrão ficam aqui para 2D e 3D compartilharem os mesmos ids.
import type { ReactNode } from 'react'
import {
  aparencia,
  escurecerCor,
  type MaterialItem,
  type MaterialPiso,
} from './vista-pro-materiais'
import { projetar, profundidade as profundidadeOrbital, clampElevacao } from './vista-pro-orbita'
import type { Caixa, P3, Vidro } from './vista-pro-3d-partes'

export type P2 = [number, number]

// --- padrões de textura (defs SVG compartilhados 2D/3D) ---

/** <defs> com TODOS os padrões: materiais de item (2D+3D), piso e paredes. */
export function PadroesTextura(): ReactNode {
  return (
    <>
      {/* madeira: veios */}
      <pattern id="vp-tx-veios" width="64" height="14" patternUnits="userSpaceOnUse">
        <path
          d="M0 7 q16 -4 32 0 t32 0"
          fill="none"
          stroke="rgba(90,60,30,0.20)"
          strokeWidth="1.6"
        />
        <path
          d="M0 12 q16 -3 32 0 t32 0"
          fill="none"
          stroke="rgba(90,60,30,0.10)"
          strokeWidth="1"
        />
      </pattern>
      {/* tecido: trama de pontos */}
      <pattern id="vp-tx-fibra" width="8" height="8" patternUnits="userSpaceOnUse">
        <circle cx="2" cy="2" r="1" fill="rgba(0,0,0,0.12)" />
        <circle cx="6" cy="6" r="1" fill="rgba(0,0,0,0.12)" />
      </pattern>
      {/* vidro/brilho: linhas diagonais claras */}
      <pattern id="vp-tx-vidro" width="34" height="34" patternUnits="userSpaceOnUse">
        <line x1="0" y1="34" x2="34" y2="0" stroke="rgba(255,255,255,0.45)" strokeWidth="2.5" />
      </pattern>
      {/* alumínio: fios de escovado */}
      <pattern id="vp-tx-aluminio" width="26" height="26" patternUnits="userSpaceOnUse">
        <line x1="0" y1="26" x2="26" y2="0" stroke="rgba(255,255,255,0.30)" strokeWidth="1.4" />
        <line x1="6" y1="26" x2="26" y2="6" stroke="rgba(255,255,255,0.14)" strokeWidth="1" />
      </pattern>
      {/* parede de concreto: granulado */}
      <pattern id="vp-tx-concreto" width="46" height="46" patternUnits="userSpaceOnUse">
        <circle cx="10" cy="12" r="2.4" fill="rgba(0,0,0,0.05)" />
        <circle cx="30" cy="8" r="1.8" fill="rgba(255,255,255,0.10)" />
        <circle cx="38" cy="30" r="2.8" fill="rgba(0,0,0,0.05)" />
        <circle cx="16" cy="34" r="1.6" fill="rgba(255,255,255,0.08)" />
      </pattern>
      {/* parede tijolo pintado: fiadas de tijolo */}
      <pattern id="vp-tx-tijolo" width="64" height="30" patternUnits="userSpaceOnUse">
        <rect width="64" height="30" fill="none" />
        <line x1="0" y1="0.8" x2="64" y2="0.8" stroke="rgba(255,255,255,0.30)" strokeWidth="1.6" />
        <line
          x1="0"
          y1="15.4"
          x2="64"
          y2="15.4"
          stroke="rgba(255,255,255,0.30)"
          strokeWidth="1.6"
        />
        <line
          x1="0"
          y1="29.8"
          x2="64"
          y2="29.8"
          stroke="rgba(255,255,255,0.30)"
          strokeWidth="1.6"
        />
        <line
          x1="16"
          y1="0.8"
          x2="16"
          y2="15.4"
          stroke="rgba(255,255,255,0.30)"
          strokeWidth="1.6"
        />
        <line
          x1="48"
          y1="15.4"
          x2="48"
          y2="29.8"
          stroke="rgba(255,255,255,0.30)"
          strokeWidth="1.6"
        />
      </pattern>
      {/* piso madeira: tábuas */}
      <pattern id="vp-piso-madeira" width="120" height="18" patternUnits="userSpaceOnUse">
        <line x1="0" y1="0.7" x2="120" y2="0.7" stroke="rgba(101,67,33,0.25)" strokeWidth="1.4" />
        <path
          d="M0 9 q30 -2.5 60 0 t60 0"
          fill="none"
          stroke="rgba(101,67,33,0.12)"
          strokeWidth="1"
        />
        <line x1="38" y1="0.7" x2="38" y2="18" stroke="rgba(101,67,33,0.18)" strokeWidth="1.2" />
        <line x1="92" y1="0.7" x2="92" y2="18" stroke="rgba(101,67,33,0.18)" strokeWidth="1.2" />
      </pattern>
      {/* piso porcelanato: junta de peças */}
      <pattern id="vp-piso-porcelanato" width="60" height="60" patternUnits="userSpaceOnUse">
        <rect width="60" height="60" fill="none" />
        <line x1="0" y1="0.8" x2="60" y2="0.8" stroke="rgba(0,0,0,0.10)" strokeWidth="1.6" />
        <line x1="0.8" y1="0" x2="0.8" y2="60" stroke="rgba(0,0,0,0.10)" strokeWidth="1.6" />
      </pattern>
      {/* piso carpete: pelagem */}
      <pattern id="vp-piso-carpete" width="12" height="12" patternUnits="userSpaceOnUse">
        <circle cx="3" cy="3" r="1.2" fill="rgba(0,0,0,0.10)" />
        <circle cx="9" cy="9" r="1.2" fill="rgba(0,0,0,0.10)" />
        <circle cx="9" cy="3" r="0.8" fill="rgba(255,255,255,0.12)" />
      </pattern>
      {/* piso concreto: manchas */}
      <pattern id="vp-piso-concreto" width="70" height="70" patternUnits="userSpaceOnUse">
        <circle cx="18" cy="22" r="4" fill="rgba(0,0,0,0.05)" />
        <circle cx="52" cy="14" r="3" fill="rgba(255,255,255,0.10)" />
        <circle cx="44" cy="52" r="5" fill="rgba(0,0,0,0.05)" />
        <circle cx="10" cy="58" r="2.6" fill="rgba(255,255,255,0.08)" />
      </pattern>
      {/* fundo degradê do modo renderizar */}
      <linearGradient id="vp-ceu" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="#c7d9f5" />
        <stop offset="55%" stopColor="#e8eef8" />
        <stop offset="100%" stopColor="#f8fafc" />
      </linearGradient>
      {/* desfoque das sombras */}
      <filter id="vp-blur" x="-60%" y="-60%" width="220%" height="220%">
        <feGaussianBlur stdDeviation="7" />
      </filter>
    </>
  )
}

/** Id do padrão de PISO por material (fundo da cena 3D). */
export function padraoPiso(material: MaterialPiso): string {
  switch (material) {
    case 'madeira':
      return 'url(#vp-piso-madeira)'
    case 'porcelanato_claro':
    case 'porcelanato_escuro':
      return 'url(#vp-piso-porcelanato)'
    case 'carpete':
      return 'url(#vp-piso-carpete)'
    case 'concreto':
      return 'url(#vp-piso-concreto)'
  }
}

/** Id do padrão de textura de uma caixa (item ou parede) — undefined = lisa. */
function padraoDaCaixa(c: Caixa): string | undefined {
  if (c.tipo === 'parede') {
    if (c.materialParede === 'tijolo_pintado') return 'url(#vp-tx-tijolo)'
    if (c.materialParede === 'concreto') return 'url(#vp-tx-concreto)'
    return undefined
  }
  const mat = c.material ?? 'laca'
  if (mat === 'madeira') return 'url(#vp-tx-veios)'
  if (mat === 'tecido') return 'url(#vp-tx-fibra)'
  if (mat === 'aluminio') return 'url(#vp-tx-aluminio)'
  return undefined
}

// --- iluminação ---

// Direção DA luz no plano (x, y): noroeste, de cima. Sombras caem a sudeste.
const LUZ_XY: [number, number] = (() => {
  const v: [number, number] = [-0.45, -0.65]
  const m = Math.hypot(v[0], v[1])
  return [v[0] / m, v[1] / m]
})()

/** Clareia uma cor css (hex ou rgb()) misturando com branco. */
function clarear(cor: string, f: number): string {
  const m = cor.match(/^rgba?\((\d+),(\d+),(\d+)/)
  let r: number, g: number, b: number
  if (m) {
    ;[r, g, b] = [+m[1], +m[2], +m[3]]
  } else {
    const h = cor.match(/^#([0-9a-f]{6})$/i)
    if (!h) return cor
    const n = parseInt(h[1], 16)
    r = (n >> 16) & 255
    g = (n >> 8) & 255
    b = n & 255
  }
  return `rgb(${Math.round(r + (255 - r) * f)},${Math.round(g + (255 - g) * f)},${Math.round(
    b + (255 - b) * f,
  )})`
}

// --- faces ---

/** Uma face projetada, pronta para desenhar (com textura opcional). */
export interface Face {
  pontos: string
  cor: string
  /** url(#id) de textura por cima da cor (opcional). */
  padrao?: string
  chave: string
  profundidade: number
  opacidade: number
}

function poligono(
  pts: P3[],
  centro: { x: number; y: number },
  escala: number,
  rot: number,
  elev: number,
  offX: number,
  offY: number,
): string {
  return pts.map((p) => projetar(p, centro, escala, rot, elev, offX, offY).join(',')).join(' ')
}

/**
 * Constrói as faces ordenadas (painter's algorithm) de todas as caixas/vidros.
 * No modo RENDERIZAR a luz direcional fica mais rica (contraste por face +
 * brilho especular em metal/laca) e o vidro fica mais presente.
 */
export function construirFaces(
  caixas: Caixa[],
  vidros: Vidro[],
  centro: { x: number; y: number },
  escala: number,
  rot: number,
  elevRaw: number,
  offX: number,
  offY: number,
  render: boolean,
): Face[] {
  const elev = clampElevacao(elevRaw)
  const faces: Face[] = []
  const face = (
    chave: string,
    base: P2[],
    z0: number,
    h: number,
    cor: string,
    opacidade: number,
    padrao?: string,
    brilho = false,
  ) => {
    const A = [base[0][0], base[0][1], z0] as P3
    const B = [base[1][0], base[1][1], z0] as P3
    const C = [base[2][0], base[2][1], z0] as P3
    const D = [base[3][0], base[3][1], z0] as P3
    const zT = z0 + h
    const A2 = [A[0], A[1], zT] as P3
    const B2 = [B[0], B[1], zT] as P3
    const C2 = [C[0], C[1], zT] as P3
    const D2 = [D[0], D[1], zT] as P3
    const profMed = profundidadeOrbital(base, zT - h / 2, centro, rot, elev)
    const proj = (pts: P3[]) => poligono(pts, centro, escala, rot, elev, offX, offY)

    // topo: leve destaque (mais no modo renderizar)
    const fTopo = render ? 1.12 : 1
    const corTopo =
      brilho && render ? clarear(escurecerCor(cor, fTopo), 0.12) : escurecerCor(cor, fTopo)
    faces.push({
      pontos: proj([A2, B2, C2, D2]),
      cor: corTopo,
      chave: `${chave}-topo`,
      profundidade: profMed,
      opacidade,
      padrao,
    })

    // laterais: Lambert com a luz 2D — a normal da aresta (y-down, CW) é (dy,-dx)
    const lados: [P3[], P3[]][] = [
      [
        [A, B],
        [B2, A2],
      ],
      [
        [B, C],
        [C2, B2],
      ],
      [
        [C, D],
        [D2, C2],
      ],
      [
        [D, A],
        [A2, D2],
      ],
    ]
    lados.forEach(([ar, topo], i) => {
      const dx = ar[1][0] - ar[0][0]
      const dy = ar[1][1] - ar[0][1]
      const m = Math.hypot(dx, dy) || 1
      const dot = (dx / m) * LUZ_XY[0] + (dy / m) * LUZ_XY[1]
      const lamb = render ? 0.5 + 0.5 * Math.max(0, dot) : 0.7 + 0.3 * Math.max(0, dot)
      const fator = i === 0 ? lamb * 0.94 : lamb // face norte um pouco mais clara
      faces.push({
        pontos: proj([...ar, ...topo]),
        cor: escurecerCor(cor, fator),
        chave: `${chave}-lado${i}`,
        profundidade: profMed + i * 0.01,
        opacidade,
        padrao,
      })
    })
  }

  for (const c of caixas) {
    if (c.tipo === 'parede') {
      // parede: cor direta + textura do acabamento (sem material de item)
      face(c.chave, c.base, c.z0, c.h, c.cor, 1, padraoDaCaixa(c))
    } else {
      const ap = aparencia(c.cor, c.material ?? 'laca')
      face(c.chave, c.base, c.z0, c.h, ap.base, ap.opacidade, padraoDaCaixa(c), ap.brilho)
    }
  }
  for (const v of vidros) {
    face(
      v.chave,
      v.base,
      v.z0,
      v.h,
      render ? '#cdeafc' : '#bae6fd',
      render ? 0.45 : 0.35,
      render ? 'url(#vp-tx-vidro)' : undefined,
    )
  }
  return faces.sort((a, b) => a.profundidade - b.profundidade)
}

/** Polígono projetado de um retângulo do chão (mundo, z=0). */
export function poligonoPiso(
  minX: number,
  minY: number,
  maxX: number,
  maxY: number,
  centro: { x: number; y: number },
  escala: number,
  rot: number,
  elev: number,
  offX: number,
  offY: number,
): string {
  return poligono(
    [
      [minX, minY, 0],
      [maxX, minY, 0],
      [maxX, maxY, 0],
      [minX, maxY, 0],
    ],
    centro,
    escala,
    rot,
    clampElevacao(elev),
    offX,
    offY,
  )
}

/** Sombra suave de uma caixa no piso (só modo renderizar): base deslocada a sudeste. */
export function poligonoSombra(
  c: Caixa,
  centro: { x: number; y: number },
  escala: number,
  rot: number,
  elev: number,
  offX: number,
  offY: number,
): string {
  const k = Math.min(c.h, 220) * 0.3
  const ox = -LUZ_XY[0] * k
  const oy = -LUZ_XY[1] * k
  return poligono(
    c.base.map(([x, y]) => [x + ox, y + oy, 0] as P3),
    centro,
    escala,
    rot,
    clampElevacao(elev),
    offX,
    offY,
  )
}

// --- exportação PNG ---

/** Serializa o SVG da cena -> canvas 1600x1120 -> download de PNG. */
export async function exportarPng(
  svg: SVGSVGElement,
  nome = 'aurea-vista-pro-3d.png',
): Promise<void> {
  const clone = svg.cloneNode(true) as SVGSVGElement
  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg')
  clone.setAttribute('width', '1600')
  clone.setAttribute('height', '1120')
  const dados = new XMLSerializer().serializeToString(clone)
  const urlSvg = URL.createObjectURL(new Blob([dados], { type: 'image/svg+xml;charset=utf-8' }))
  try {
    const img = new Image()
    await new Promise<void>((res, rej) => {
      img.onload = () => res()
      img.onerror = () => rej(new Error('Falha ao rasterizar a cena.'))
      img.src = urlSvg
    })
    const canvas = document.createElement('canvas')
    canvas.width = 1600
    canvas.height = 1120
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('Canvas indisponível.')
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
    const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, 'image/png'))
    if (!blob) throw new Error('Falha ao gerar o PNG.')
    const urlPng = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = urlPng
    a.download = nome
    a.click()
    setTimeout(() => URL.revokeObjectURL(urlPng), 5000)
  } finally {
    URL.revokeObjectURL(urlSvg)
  }
}
