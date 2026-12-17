// Catálogo de itens do Aurea Vista Pro: um ícone/forma SVG simples por item,
// desenhado em código (sem assets externos). Renderizado dentro do item no
// canvas e na paleta. Cada forma desenha num viewBox próprio (0 0 w h) e é
// escalada pelo container.
import type { ReactNode } from 'react'

type ShapeProps = { className?: string; width?: number; height?: number }

const S = ({ children, className, width, height }: { children: ReactNode } & ShapeProps) => (
  <svg
    viewBox="0 0 100 100"
    className={className}
    width={width}
    height={height}
    aria-hidden="true"
    focusable="false"
  >
    {children}
  </svg>
)

const stroke = { fill: 'none', stroke: 'currentColor', strokeWidth: 6 } as const

/** Mesa: retângulo com contorno reforçado. */
function Mesa({ className }: ShapeProps) {
  return (
    <S className={className}>
      <rect x="6" y="20" width="88" height="60" rx="6" {...stroke} />
      <line x1="6" y1="50" x2="94" y2="50" stroke="currentColor" strokeWidth="2" opacity="0.4" />
    </S>
  )
}

/** Cadeira: assento + encosto, vista de cima. */
function Cadeira({ className }: ShapeProps) {
  return (
    <S className={className}>
      <rect x="20" y="35" width="60" height="55" rx="8" {...stroke} />
      <path d="M28 35 v-18 h44 v18" {...stroke} strokeLinejoin="round" />
    </S>
  )
}

/** Estação de trabalho: mesa com duas cadeiras opostas. */
function Estacao({ className }: ShapeProps) {
  return (
    <S className={className}>
      <rect x="6" y="30" width="88" height="40" rx="4" {...stroke} />
      <rect x="22" y="6" width="56" height="18" rx="5" {...stroke} />
      <rect x="22" y="76" width="56" height="18" rx="5" {...stroke} />
      <line x1="14" y1="50" x2="86" y2="50" stroke="currentColor" strokeWidth="2" opacity="0.4" />
    </S>
  )
}

/** Mesa de reunião: oval alongada com cadeiras nas laterais. */
function MesaReuniao({ className }: ShapeProps) {
  return (
    <S className={className}>
      <rect x="12" y="30" width="76" height="40" rx="20" {...stroke} />
      <rect x="8" y="6" width="18" height="14" rx="4" {...stroke} strokeWidth={4} />
      <rect x="41" y="6" width="18" height="14" rx="4" {...stroke} strokeWidth={4} />
      <rect x="74" y="6" width="18" height="14" rx="4" {...stroke} strokeWidth={4} />
      <rect x="8" y="80" width="18" height="14" rx="4" {...stroke} strokeWidth={4} />
      <rect x="41" y="80" width="18" height="14" rx="4" {...stroke} strokeWidth={4} />
      <rect x="74" y="80" width="18" height="14" rx="4" {...stroke} strokeWidth={4} />
    </S>
  )
}

function CadeiraReuniao({ className }: ShapeProps) {
  return <Cadeira className={className} />
}

/** Vaso sanitário: vista de cima (bacia + caixa). */
function Vaso({ className }: ShapeProps) {
  return (
    <S className={className}>
      <rect x="30" y="8" width="40" height="20" rx="3" {...stroke} />
      <ellipse cx="50" cy="58" rx="26" ry="32" {...stroke} />
      <ellipse
        cx="50"
        cy="58"
        rx="14"
        ry="20"
        stroke="currentColor"
        strokeWidth="2"
        fill="none"
        opacity="0.4"
      />
    </S>
  )
}

/** Pia: retângulo com cuba circular. */
function Pia({ className }: ShapeProps) {
  return (
    <S className={className}>
      <rect x="8" y="20" width="84" height="60" rx="6" {...stroke} />
      <circle cx="50" cy="50" r="18" {...stroke} strokeWidth={4} />
      <circle cx="50" cy="50" r="3" fill="currentColor" />
    </S>
  )
}

/** Mictório: trapézio com bacia. */
function Mictorio({ className }: ShapeProps) {
  return (
    <S className={className}>
      <path d="M20 12 h60 l-10 55 h-40 z" {...stroke} strokeLinejoin="round" />
      <ellipse cx="50" cy="74" rx="16" ry="10" {...stroke} strokeWidth={4} />
      <line x1="30" y1="80" x2="70" y2="80" stroke="currentColor" strokeWidth="4" />
    </S>
  )
}

/** Box de chuveiro: quadrado com dreno diagonal. */
function Box({ className }: ShapeProps) {
  return (
    <S className={className}>
      <rect x="10" y="10" width="80" height="80" rx="4" {...stroke} />
      <line x1="10" y1="10" x2="45" y2="45" stroke="currentColor" strokeWidth="2" opacity="0.5" />
      <circle cx="55" cy="55" r="5" stroke="currentColor" strokeWidth="3" fill="none" />
    </S>
  )
}

/** Balcão de recepção: L fechado. */
function Balcao({ className }: ShapeProps) {
  return (
    <S className={className}>
      <path d="M12 12 h76 v34 h-42 v42 h-34 z" {...stroke} strokeLinejoin="round" />
      <line x1="12" y1="46" x2="46" y2="46" stroke="currentColor" strokeWidth="2" opacity="0.4" />
    </S>
  )
}

/** Armário: retângulo com portas. */
function Armario({ className }: ShapeProps) {
  return (
    <S className={className}>
      <rect x="8" y="20" width="84" height="60" rx="4" {...stroke} />
      <line x1="50" y1="20" x2="50" y2="80" stroke="currentColor" strokeWidth="3" />
      <line x1="34" y1="46" x2="42" y2="46" stroke="currentColor" strokeWidth="3" />
      <line x1="58" y1="46" x2="66" y2="46" stroke="currentColor" strokeWidth="3" />
    </S>
  )
}

/** Planta decorativa: círculo com folhas. */
function Planta({ className }: ShapeProps) {
  return (
    <S className={className}>
      <circle cx="50" cy="50" r="40" {...stroke} strokeWidth={4} />
      <path
        d="M50 50 C 40 30, 55 18, 62 30 C 70 40, 58 48, 50 50 M50 50 C 60 62, 50 78, 40 70 C 32 62, 42 54, 50 50"
        {...stroke}
        strokeWidth={4}
      />
    </S>
  )
}

/** Bebedouro: quadrado com jato. */
function Bebedouro({ className }: ShapeProps) {
  return (
    <S className={className}>
      <rect x="18" y="18" width="64" height="64" rx="8" {...stroke} />
      <path d="M50 32 v14 M42 46 h16 l-8 18 z" {...stroke} strokeWidth={4} strokeLinejoin="round" />
    </S>
  )
}

/** Divisória: barra fina com travessas. */
function Divisoria({ className }: ShapeProps) {
  return (
    <S className={className}>
      <rect x="8" y="40" width="84" height="20" rx="3" {...stroke} />
      <line x1="28" y1="40" x2="28" y2="60" stroke="currentColor" strokeWidth="3" />
      <line x1="50" y1="40" x2="50" y2="60" stroke="currentColor" strokeWidth="3" />
      <line x1="72" y1="40" x2="72" y2="60" stroke="currentColor" strokeWidth="3" />
    </S>
  )
}

export const VISTA_PRO_SHAPES: Record<string, (p: ShapeProps) => ReactNode> = {
  mesa: Mesa,
  cadeira: Cadeira,
  estacao: Estacao,
  mesa_reuniao: MesaReuniao,
  cadeira_reuniao: CadeiraReuniao,
  vaso: Vaso,
  pia: Pia,
  mictorio: Mictorio,
  box: Box,
  balcao: Balcao,
  armario: Armario,
  planta: Planta,
  bebedouro: Bebedouro,
  divisoria: Divisoria,
}
