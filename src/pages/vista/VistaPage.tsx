import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { useToast } from '@/hooks/use-toast'
import { useAppStore } from '@/store/AppContext'
import { usePlantasDoCliente } from './use-plantas-do-cliente'
import { useVistaData } from './use-vista-data'
import { VistaEditor } from './VistaEditor'
import { VistaImpressao } from './VistaImpressao'
import {
  isFotoValida,
  listarItens,
  type VistaAmbiente,
  type VistaItem,
} from '@/services/vista-ambientes'
import { VISTA_BETA_ENABLED, VISTA_BETA_ROUTE } from './vista-beta'

/**
 * Aurea Vista — BETA INTERNA (Mapeamento Visual de Ambientes).
 * Página de entrada: lista de ambientes + criação (nome, planta, foto) e
 * abertura do editor. Só é montada pela rota /beta/vista, com gate de Master.
 */

type Tela = { tipo: 'lista' } | { tipo: 'editor'; ambiente: VistaAmbiente }

export default function VistaPage() {
  const { toast } = useToast()
  const { selectedMasterClient, setSelectedMasterClient } = useAppStore()
  const {
    ambientes,
    biblioteca,
    loading,
    clientId,
    companies: clients,
    criar,
    excluir,
    refetch,
  } = useVistaData()

  const [tela, setTela] = useState<Tela>({ tipo: 'lista' })
  const [dialogoAberto, setDialogoAberto] = useState(false)
  const [nome, setNome] = useState('')
  const [plantId, setPlantId] = useState<string>('nenhuma')
  const [foto, setFoto] = useState<File | null>(null)
  const [criando, setCriando] = useState(false)

  // Impressão
  const [imprimindo, setImprimindo] = useState<{
    ambiente: VistaAmbiente
    itens: VistaItem[]
  } | null>(null)

  // Plantas do cliente selecionado (para vincular ao ambiente, opcional)
  const plantas = usePlantasDoCliente(clientId)

  const nomeEmpresa = useMemo(() => {
    if (!clientId) return null
    return clients.find((c) => c.id === clientId)?.name || null
  }, [clientId, clients])

  if (!VISTA_BETA_ENABLED) {
    return (
      <div className="p-8 text-center text-sm text-muted-foreground">
        Módulo Aurea Vista indisponível (beta interno desativado).
      </div>
    )
  }

  if (tela.tipo === 'editor') {
    return (
      <div className="container mx-auto py-6">
        <VistaEditor
          ambiente={tela.ambiente}
          biblioteca={biblioteca}
          plantaNome={
            tela.ambiente.plant_id
              ? plantas.find((p) => p.id === tela.ambiente.plant_id)?.nome || null
              : null
          }
          onVoltar={() => {
            setTela({ tipo: 'lista' })
            refetch()
          }}
        />
      </div>
    )
  }

  const validarForm = (): string | null => {
    if (!nome.trim()) return 'Informe o nome do ambiente.'
    if (!foto) return 'Selecione a foto do ambiente (JPEG ou PNG).'
    return isFotoValida(foto)
  }

  const submeter = async () => {
    const erro = validarForm()
    if (erro) {
      toast({ title: 'Dados incompletos', description: erro, variant: 'destructive' })
      return
    }
    if (!clientId) {
      toast({
        title: 'Selecione uma empresa',
        description: 'Escolha uma empresa no seletor do topo antes de criar o ambiente.',
        variant: 'destructive',
      })
      return
    }
    setCriando(true)
    try {
      const criado = await criar(nome.trim(), plantId === 'nenhuma' ? null : plantId, foto)
      toast({ title: 'Ambiente criado', description: `“${criado.nome}” está pronto para editar.` })
      setDialogoAberto(false)
      setNome('')
      setPlantId('nenhuma')
      setFoto(null)
      setTela({ tipo: 'editor', ambiente: criado })
    } catch (e) {
      console.error('[vista] erro ao criar ambiente:', e)
      toast({
        title: 'Erro ao criar ambiente',
        description: e instanceof Error ? e.message : 'Tente novamente.',
        variant: 'destructive',
      })
    } finally {
      setCriando(false)
    }
  }

  const imprimir = async (ambiente: VistaAmbiente) => {
    try {
      const itens = await listarItens(ambiente.id)
      setImprimindo({ ambiente, itens })
    } catch (e) {
      console.error('[vista] erro ao carregar itens para impressão:', e)
      toast({ title: 'Erro ao preparar impressão', variant: 'destructive' })
    }
  }

  return (
    <div className="container mx-auto space-y-4 py-6">
      <div className="flex flex-wrap items-center gap-2">
        <div>
          <h1 className="text-xl font-bold">Aurea Vista</h1>
          <p className="text-sm text-muted-foreground">
            Mapeamento visual de ambientes · beta interno
            {nomeEmpresa ? ` · ${nomeEmpresa}` : ''}
          </p>
        </div>
        <Button className="ml-auto" onClick={() => setDialogoAberto(true)} disabled={!clientId}>
          Novo ambiente
        </Button>
      </div>

      {!clientId && (
        <div className="rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-800 space-y-2 dark:border-amber-700 dark:bg-amber-950 dark:text-amber-200">
          <p>Selecione uma empresa para gerenciar os ambientes dela.</p>
          {/* A rota beta fica fora do Layout (sem seletor de empresa do topo):
              o Master escolhe a empresa aqui mesmo. */}
          <Select
            value={selectedMasterClient === 'all' ? '' : selectedMasterClient}
            onValueChange={(id) => {
              setSelectedMasterClient(id)
              setPlantId('nenhuma')
            }}
          >
            <SelectTrigger className="w-64 bg-white dark:bg-slate-900" aria-label="Empresa">
              <SelectValue placeholder="Escolher empresa…" />
            </SelectTrigger>
            <SelectContent>
              {clients.map((c) => (
                <SelectItem key={c.id} value={c.id}>
                  {c.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      )}

      {loading ? (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map((n) => (
            <Skeleton key={n} className="h-28 w-full rounded-lg" />
          ))}
        </div>
      ) : ambientes.length === 0 ? (
        <div className="rounded-lg border p-8 text-center text-sm text-muted-foreground">
          Nenhum ambiente ainda. Crie o primeiro com a foto de um ambiente real.
        </div>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {ambientes.map((a) => (
            <li key={a.id} className="rounded-lg border p-4 space-y-2">
              <div className="font-medium">{a.nome}</div>
              <div className="text-xs text-muted-foreground">
                Atualizado em {new Date(a.updated_at).toLocaleDateString('pt-BR')}
              </div>
              <div className="flex flex-wrap gap-2 pt-1">
                <Button size="sm" onClick={() => setTela({ tipo: 'editor', ambiente: a })}>
                  Editar
                </Button>
                {/* Impressão da LISTA usa o nome da planta resolvido (a tela de
                    edição recebe o nome direto do ambiente vinculado). */}
                <Button size="sm" variant="outline" onClick={() => void imprimir(a)}>
                  Imprimir
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  className="text-destructive hover:text-destructive"
                  onClick={async () => {
                    if (
                      !window.confirm(
                        `Excluir o ambiente “${a.nome}”? Os itens dele também serão apagados.`,
                      )
                    )
                      return
                    try {
                      await excluir(a.id)
                      toast({ title: 'Ambiente excluído' })
                    } catch (e) {
                      console.error('[vista] erro ao excluir:', e)
                      toast({ title: 'Erro ao excluir ambiente', variant: 'destructive' })
                    }
                  }}
                >
                  Excluir
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}

      {/* Diálogo de criação */}
      <Dialog open={dialogoAberto} onOpenChange={setDialogoAberto}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Novo ambiente</DialogTitle>
            <DialogDescription>
              A foto fica de fundo; os itens (mesa, extintor…) são posicionados por cima.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1">
              <Label htmlFor="vista-nome">Nome do ambiente</Label>
              <Input
                id="vista-nome"
                value={nome}
                onChange={(e) => setNome(e.target.value)}
                placeholder="Ex.: Depósito — Setor B"
                autoComplete="off"
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="vista-planta">Planta (opcional)</Label>
              <Select value={plantId} onValueChange={setPlantId}>
                <SelectTrigger id="vista-planta">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="nenhuma">Sem planta vinculada</SelectItem>
                  {plantas.map((p) => (
                    <SelectItem key={p.id} value={p.id}>
                      {p.nome}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label htmlFor="vista-foto">Foto do ambiente</Label>
              <Input
                id="vista-foto"
                type="file"
                accept="image/jpeg,image/png"
                onChange={(e) => setFoto(e.target.files?.[0] || null)}
              />
              <p className="text-xs text-muted-foreground">JPEG ou PNG, até 10 MB.</p>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDialogoAberto(false)}>
              Cancelar
            </Button>
            <Button onClick={() => void submeter()} disabled={criando}>
              {criando ? 'Criando…' : 'Criar e editar'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Pré-visualização de impressão */}
      {imprimindo && (
        <VistaImpressao
          fotoPath={imprimindo.ambiente.foto_path}
          nome={imprimindo.ambiente.nome}
          plantaNome={
            imprimindo.ambiente.plant_id
              ? plantas.find((p) => p.id === imprimindo.ambiente.plant_id)?.nome || null
              : null
          }
          itens={imprimindo.itens}
          onFechar={() => setImprimindo(null)}
        />
      )}

      <p className="text-xs text-muted-foreground">
        Beta interno — acesso somente por{' '}
        <Link to={VISTA_BETA_ROUTE} className="underline">
          {VISTA_BETA_ROUTE}
        </Link>
        , restrito a Master.
      </p>
    </div>
  )
}
