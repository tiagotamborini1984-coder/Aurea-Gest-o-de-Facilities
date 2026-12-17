// Toolbar do editor do Vista Pro: voltar, salvar/descartar, upload de fundo,
// modo desenhar paredes, espessura, snap, zoom/pan.
import { useRef } from 'react'
import {
  ArrowLeft,
  Save,
  Undo2,
  ImagePlus,
  Trash,
  PencilRuler,
  Magnet,
  ZoomIn,
  ZoomOut,
  Maximize,
  Loader2,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'

interface Props {
  nome: string
  podeEditar: boolean
  sujo: boolean
  salvando: boolean
  enviandoFundo: boolean
  temFundo: boolean
  snap: boolean
  espessura: number
  desenhando: boolean
  zoom: number
  onSnap: (v: boolean) => void
  onEspessura: (v: number) => void
  onDesenharParede: () => void
  onZoom: (z: number) => void
  onPanReset: () => void
  onSalvar: () => void
  onDescartar: () => void
  onVoltar: () => void
  onEnviarFundo: (f: File) => void
  onRemoverFundo: () => void
}

const ZOOM_MIN = 0.2
const ZOOM_MAX = 4

export function VistaProToolbar(p: Props) {
  const fileRef = useRef<HTMLInputElement>(null)

  return (
    <div className="flex flex-wrap items-center gap-1.5 border-b bg-white px-3 py-2">
      <Button
        variant="ghost"
        size="icon"
        aria-label="Voltar para a lista de plantas"
        onClick={p.onVoltar}
      >
        <ArrowLeft className="h-4 w-4" />
      </Button>
      <span className="mr-2 max-w-[180px] truncate text-sm font-medium">{p.nome}</span>

      {p.podeEditar && (
        <>
          <Button size="sm" onClick={p.onSalvar} disabled={!p.sujo || p.salvando}>
            {p.salvando ? (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            ) : (
              <Save className="mr-2 h-4 w-4" />
            )}
            Salvar
          </Button>
          <Button variant="outline" size="sm" onClick={p.onDescartar} disabled={!p.sujo}>
            <Undo2 className="mr-2 h-4 w-4" /> Descartar
          </Button>

          <span className="mx-1 h-5 w-px bg-border" aria-hidden="true" />

          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            className="sr-only"
            id="vista-pro-fundo-input"
            aria-label="Enviar imagem de fundo da planta"
            onChange={(e) => {
              const f = e.target.files?.[0]
              if (f) p.onEnviarFundo(f)
              e.target.value = ''
            }}
          />
          <Button
            variant="outline"
            size="sm"
            onClick={() => fileRef.current?.click()}
            disabled={p.enviandoFundo}
          >
            {p.enviandoFundo ? (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            ) : (
              <ImagePlus className="mr-2 h-4 w-4" />
            )}
            {p.temFundo ? 'Trocar fundo' : 'Fundo (imagem)'}
          </Button>
          {p.temFundo && (
            <Button
              variant="ghost"
              size="icon"
              aria-label="Remover imagem de fundo"
              onClick={p.onRemoverFundo}
            >
              <Trash className="h-4 w-4" />
            </Button>
          )}

          <span className="mx-1 h-5 w-px bg-border" aria-hidden="true" />

          <Button
            variant={p.desenhando ? 'default' : 'outline'}
            size="sm"
            onClick={p.onDesenharParede}
            aria-pressed={p.desenhando}
          >
            <PencilRuler className="mr-2 h-4 w-4" />
            {p.desenhando ? 'Paredes: ON' : 'Desenhar paredes'}
          </Button>
          <label className="flex items-center gap-1.5 text-xs text-muted-foreground">
            Espessura
            <Input
              type="number"
              min={5}
              max={60}
              value={p.espessura}
              onChange={(e) => p.onEspessura(Number(e.target.value) || 15)}
              className="h-8 w-16"
              aria-label="Espessura da parede (cm)"
            />
          </label>

          <span className="mx-1 h-5 w-px bg-border" aria-hidden="true" />

          <Button
            variant={p.snap ? 'secondary' : 'ghost'}
            size="sm"
            onClick={() => p.onSnap(!p.snap)}
            aria-pressed={p.snap}
            aria-label="Snap na grade"
          >
            <Magnet className="mr-2 h-4 w-4" /> Snap
          </Button>
        </>
      )}

      <span className="mx-1 h-5 w-px bg-border" aria-hidden="true" />
      <Button
        variant="ghost"
        size="icon"
        aria-label="Reduzir zoom"
        onClick={() => p.onZoom(Math.max(ZOOM_MIN, p.zoom / 1.2))}
      >
        <ZoomOut className="h-4 w-4" />
      </Button>
      <span className="w-12 text-center text-xs tabular-nums">{Math.round(p.zoom * 100)}%</span>
      <Button
        variant="ghost"
        size="icon"
        aria-label="Ampliar zoom"
        onClick={() => p.onZoom(Math.min(ZOOM_MAX, p.zoom * 1.2))}
      >
        <ZoomIn className="h-4 w-4" />
      </Button>
      <Button variant="ghost" size="icon" aria-label="Recentralizar vista" onClick={p.onPanReset}>
        <Maximize className="h-4 w-4" />
      </Button>
      {p.sujo && <span className="ml-2 text-xs font-medium text-amber-600">• não salvo</span>}
    </div>
  )
}
