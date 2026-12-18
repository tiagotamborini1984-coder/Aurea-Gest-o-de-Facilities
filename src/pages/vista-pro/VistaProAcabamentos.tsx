// Controles do painel de acabamentos (piso + paredes) do Aurea Vista Pro.
// Grava no layout os campos aditivos `piso` e `paredes`; o 3D lê via
// vista-pro-materiais. Popover com amostras de material para o piso,
// cor + textura para as paredes.
import { useState } from 'react'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Separator } from '@/components/ui/separator'
import { Palette, PaintBucket, Check } from 'lucide-react'
import {
  MATERIAIS_PISO,
  MATERIAIS_PAREDE,
  type MaterialPiso,
  type MaterialParede,
} from './vista-pro-materiais'

export function VistaProAcabamentos({
  piso,
  parede,
  corParede,
  onChange,
  disabled,
}: {
  piso: MaterialPiso
  parede: MaterialParede
  corParede?: string
  onChange: (p: { piso: MaterialPiso; paredes: { material: MaterialParede; cor?: string } }) => void
  disabled?: boolean
}) {
  const [aberto, setAberto] = useState(false)

  return (
    <Popover open={aberto} onOpenChange={setAberto}>
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          size="sm"
          disabled={disabled}
          title="Acabamentos (piso e paredes)"
        >
          <PaintBucket className="mr-1 h-4 w-4" aria-hidden />
          Acabamentos
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-80">
        <p className="mb-2 text-sm font-semibold">Acabamentos</p>

        <p className="mb-1.5 text-xs font-medium text-muted-foreground">Piso</p>
        <div className="grid grid-cols-5 gap-1.5" role="radiogroup" aria-label="Material do piso">
          {MATERIAIS_PISO.map((m) => (
            <button
              key={m.id}
              type="button"
              role="radio"
              aria-checked={piso === m.id}
              title={m.nome}
              onClick={() =>
                onChange({ piso: m.id, paredes: { material: parede, cor: corParede } })
              }
              className={cn(
                'flex h-10 w-10 items-center justify-center rounded-md border-2 transition-colors',
                'focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand-vividBlue',
                piso === m.id
                  ? 'border-brand-vividBlue'
                  : 'border-transparent hover:border-slate-300',
              )}
            >
              <span
                className="flex h-8 w-8 items-center justify-center rounded"
                style={{
                  background: m.preenchimento,
                  boxShadow: 'inset 0 0 0 1px rgba(0,0,0,0.15)',
                }}
              >
                {piso === m.id && <Check className="h-4 w-4 drop-shadow" />}
              </span>
            </button>
          ))}
        </div>

        <Separator className="my-3" />

        <p className="mb-1.5 text-xs font-medium text-muted-foreground">Paredes — textura</p>
        <div
          className="grid grid-cols-3 gap-1.5"
          role="radiogroup"
          aria-label="Textura das paredes"
        >
          {MATERIAIS_PAREDE.map((m) => (
            <button
              key={m.id}
              type="button"
              role="radio"
              aria-checked={parede === m.id}
              title={m.nome}
              onClick={() => onChange({ piso, paredes: { material: m.id, cor: corParede } })}
              className={cn(
                'flex h-12 items-center justify-center rounded-md border-2 text-[10px] font-medium',
                'focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand-vividBlue',
                parede === m.id
                  ? 'border-brand-vividBlue text-foreground'
                  : 'border-transparent text-muted-foreground hover:border-slate-300',
              )}
              style={{ background: m.preenchimento }}
            >
              {m.nome}
            </button>
          ))}
        </div>

        <p className="mb-1.5 mt-3 text-xs font-medium text-muted-foreground">Paredes — cor</p>
        <div className="flex items-center gap-1.5">
          <Palette className="h-4 w-4 text-muted-foreground" aria-hidden />
          <input
            type="color"
            aria-label="Cor das paredes"
            value={corParede ?? '#eceff1'}
            onChange={(e) => onChange({ piso, paredes: { material: parede, cor: e.target.value } })}
            className="h-8 w-12 cursor-pointer rounded border"
          />
          <span className="text-xs text-muted-foreground">{corParede ?? 'padrão'}</span>
        </div>
      </PopoverContent>
    </Popover>
  )
}
