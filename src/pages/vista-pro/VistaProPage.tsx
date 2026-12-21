// Página do Aurea Vista Pro: lista de plantas + editor, com gate da feature.
// Sem a feature aurea_vista_pro (ou sem empresa escolhida, no caso do Master),
// a rota fica bloqueada com mensagem clara.
//
// A rota /vista-pro vive DENTRO do Layout (sidebar/cabeçalho do sistema
// presentes, como nas outras telas) — portanto esta página NÃO cria shell
// próprio (sem min-h-dvh de tela cheia, sem header concorrente): a área
// útil é a <main> do Layout. "Voltar" usa navigate(-1) (histórico real) —
// navigate('/') caía na tela de Login, que devolve à última rota salva
// (= a própria /vista-pro): a seta parecia não fazer nada.
import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { SidebarTrigger } from '@/components/ui/sidebar'
import { Loader2, Map as MapIcon, Plus, Pencil, Copy, Trash2, ArrowLeft } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { useToast } from '@/hooks/use-toast'
import { useAppStore } from '@/store/AppContext'
import { vistaProService, type VistaProPlanta } from './vista-pro-service'
import { useVistaProAccess } from './use-vista-pro-access'
import { VistaProEditorPage } from './VistaProEditor'

type Modo = { tela: 'lista' } | { tela: 'editor'; planta: VistaProPlanta }

export default function VistaProPage() {
  const navigate = useNavigate()
  const { toast } = useToast()
  const { clients, profile } = useAppStore()
  const { loading, isMaster, clientId, allowed } = useVistaProAccess()
  const [modo, setModo] = useState<Modo>({ tela: 'lista' })
  const [plantas, setPlantas] = useState<VistaProPlanta[]>([])
  const [carregando, setCarregando] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const [dialogoNova, setDialogoNova] = useState(false)
  const [nomeNova, setNomeNova] = useState('')
  const [excluindo, setExcluindo] = useState<VistaProPlanta | null>(null)

  const podeEditar = isMaster || profile?.role === 'Administrador'

  async function carregar() {
    if (!clientId) return
    setCarregando(true)
    setErro(null)
    try {
      setPlantas(await vistaProService.listar(clientId))
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Erro ao carregar plantas.')
    } finally {
      setCarregando(false)
    }
  }

  useEffect(() => {
    if (modo.tela === 'lista' && allowed && clientId) carregar()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [modo.tela, allowed, clientId])

  const nomeCliente = useMemo(
    () => clients?.find((c: { id: string }) => c.id === clientId)?.name ?? null,
    [clients, clientId],
  )

  async function criarPlanta() {
    if (!clientId) return
    const nome = nomeNova.trim()
    if (!nome) return
    try {
      const planta = await vistaProService.criar(clientId, nome)
      setDialogoNova(false)
      setNomeNova('')
      setModo({ tela: 'editor', planta })
    } catch (e) {
      toast({
        title: 'Erro',
        description: e instanceof Error ? e.message : 'Não foi possível criar a planta.',
        variant: 'destructive',
      })
    }
  }

  async function duplicar(planta: VistaProPlanta) {
    if (!clientId) return
    try {
      const nova = await vistaProService.duplicar(planta, `${planta.nome} (cópia)`)
      setPlantas((ps) => [...ps, nova])
    } catch (e) {
      toast({
        title: 'Erro',
        description: e instanceof Error ? e.message : 'Não foi possível duplicar.',
        variant: 'destructive',
      })
    }
  }

  async function excluir() {
    if (!excluindo || !clientId) return
    try {
      await vistaProService.excluir(excluindo.id, clientId)
      setPlantas((ps) => ps.filter((p) => p.id !== excluindo.id))
      setExcluindo(null)
    } catch (e) {
      toast({
        title: 'Erro',
        description: e instanceof Error ? e.message : 'Não foi possível excluir.',
        variant: 'destructive',
      })
    }
  }

  if (loading) {
    return (
      <div className="flex min-h-dvh items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-brand-vividBlue" />
      </div>
    )
  }

  if (!allowed) {
    return (
      <div className="flex min-h-dvh items-center justify-center p-6">
        <div className="max-w-md text-center">
          <MapIcon className="mx-auto mb-4 h-12 w-12 text-muted-foreground" />
          <h1 className="mb-2 text-xl font-semibold">Aurea Vista Pro</h1>
          <p className="text-muted-foreground">
            {isMaster
              ? 'Escolha uma empresa no seletor do topo para abrir o editor.'
              : 'A feature Aurea Vista Pro não está contratada para a sua empresa. Fale com o administrador do sistema.'}
          </p>
          <Button variant="outline" className="mt-4" onClick={() => navigate(-1)}>
            <ArrowLeft className="mr-2 h-4 w-4" /> Voltar
          </Button>
        </div>
      </div>
    )
  }

  if (modo.tela === 'editor') {
    return (
      <VistaProEditorPage
        planta={modo.planta}
        clientId={clientId!}
        podeEditar={podeEditar}
        onVoltar={() => setModo({ tela: 'lista' })}
      />
    )
  }

  return (
    <div className="min-h-dvh bg-slate-50">
      <header className="border-b bg-white">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-6 py-4">
          <div className="flex min-w-0 items-center gap-3">
            <SidebarTrigger className="text-muted-foreground hover:text-foreground hover:bg-muted" />
            <Button variant="ghost" size="icon" aria-label="Voltar" onClick={() => navigate(-1)}>
              <ArrowLeft className="h-4 w-4" />
            </Button>
            <div>
              <h1 className="text-lg font-semibold">Aurea Vista Pro</h1>
              <p className="text-sm text-muted-foreground">
                {nomeCliente ? `Plantas de ${nomeCliente}` : 'Plantas'}
              </p>
            </div>
          </div>
          {podeEditar && (
            <Button onClick={() => setDialogoNova(true)}>
              <Plus className="mr-2 h-4 w-4" /> Nova planta
            </Button>
          )}
        </div>
      </header>
      <main className="mx-auto max-w-5xl px-6 py-6">
        {carregando ? (
          <div className="flex items-center justify-center py-16">
            <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
          </div>
        ) : erro ? (
          <p className="text-center text-sm text-destructive">{erro}</p>
        ) : plantas.length === 0 ? (
          <p className="py-16 text-center text-sm text-muted-foreground">
            Nenhuma planta ainda. Crie a primeira com “Nova planta”.
          </p>
        ) : (
          <ul className="grid gap-3 sm:grid-cols-2">
            {plantas.map((p) => (
              <li
                key={p.id}
                className="flex items-center justify-between rounded-lg border bg-white px-4 py-3"
              >
                <button
                  className="flex min-w-0 flex-1 items-center gap-3 text-left"
                  onClick={() => setModo({ tela: 'editor', planta: p })}
                >
                  <MapIcon className="h-5 w-5 shrink-0 text-muted-foreground" />
                  <span className="truncate">
                    <span className="block font-medium">{p.nome}</span>
                    <span className="block text-xs text-muted-foreground">
                      Atualizada em {new Date(p.updated_at).toLocaleString('pt-BR')}
                    </span>
                  </span>
                </button>
                {podeEditar && (
                  <div className="flex shrink-0 items-center gap-1">
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={`Abrir ${p.nome}`}
                      onClick={() => setModo({ tela: 'editor', planta: p })}
                    >
                      <Pencil className="h-4 w-4" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={`Duplicar ${p.nome}`}
                      onClick={() => duplicar(p)}
                    >
                      <Copy className="h-4 w-4" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={`Excluir ${p.nome}`}
                      onClick={() => setExcluindo(p)}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </main>

      <Dialog open={dialogoNova} onOpenChange={setDialogoNova}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Nova planta</DialogTitle>
          </DialogHeader>
          <div className="space-y-2">
            <label htmlFor="nome-planta" className="text-sm font-medium">
              Nome da planta
            </label>
            <Input
              id="nome-planta"
              value={nomeNova}
              onChange={(e) => setNomeNova(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && criarPlanta()}
              placeholder="Ex.: Sede — 2º andar"
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDialogoNova(false)}>
              Cancelar
            </Button>
            <Button onClick={criarPlanta} disabled={!nomeNova.trim()}>
              Criar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!excluindo} onOpenChange={(o) => !o && setExcluindo(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir planta</AlertDialogTitle>
            <AlertDialogDescription>
              Excluir “{excluindo?.nome}”? A planta e o histórico visual salvos nela desaparecem
              para sempre.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={excluir}>Excluir</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
