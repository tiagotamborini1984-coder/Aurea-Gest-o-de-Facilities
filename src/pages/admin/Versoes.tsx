import { useCallback, useEffect, useState } from 'react'
import { Loader2, Package, Plus, Pencil, Layers } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Checkbox } from '@/components/ui/checkbox'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Badge } from '@/components/ui/badge'
import { useToast } from '@/hooks/use-toast'
import { featuresVersionsService } from '@/services/features-versions'
import type { SystemFeature, VersionWithFeatures } from '@/services/features-versions'

// Tela exclusiva do papel Master (rota /admin/versoes, gate por papel igual a
// /admin/clientes). Aba "Versões": criar/editar versões e marcar as features
// do catálogo em cada uma. Aba "Features": catálogo LEITURA-ONLY — features
// nascem quando implementadas em código, não por esta tela.
export default function Versoes() {
  const [loading, setLoading] = useState(true)
  const [features, setFeatures] = useState<SystemFeature[]>([])
  const [versions, setVersions] = useState<VersionWithFeatures[]>([])
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editing, setEditing] = useState<VersionWithFeatures | null>(null)
  const [saving, setSaving] = useState(false)
  const [form, setForm] = useState({
    name: '',
    description: '',
    is_active: true,
    feature_ids: [] as string[],
  })
  const { toast } = useToast()

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const [f, v, vf] = await Promise.all([
        featuresVersionsService.listFeatures(),
        featuresVersionsService.listVersions(),
        featuresVersionsService.listVersionFeatures(),
      ])
      setFeatures(f)
      setVersions(
        v.map((ver) => ({
          ...ver,
          feature_ids: vf.filter((rel) => rel.version_id === ver.id).map((rel) => rel.feature_id),
        })),
      )
    } catch (e: any) {
      toast({
        title: 'Erro ao carregar',
        description: e.message,
        variant: 'destructive',
      })
    } finally {
      setLoading(false)
    }
  }, [toast])

  // Efeito de carga único na montagem (sem resets de filtro — lição v0.0.1835)
  useEffect(() => {
    load()
  }, [load])

  const openForm = (version?: VersionWithFeatures) => {
    setEditing(version || null)
    setForm(
      version
        ? {
            name: version.name,
            description: version.description || '',
            is_active: version.is_active,
            feature_ids: version.feature_ids,
          }
        : { name: '', description: '', is_active: true, feature_ids: [] },
    )
    setDialogOpen(true)
  }

  const save = async () => {
    if (!form.name.trim()) {
      toast({ title: 'Informe o nome da versão', variant: 'destructive' })
      return
    }
    setSaving(true)
    try {
      if (editing) {
        await featuresVersionsService.updateVersion(editing.id, {
          name: form.name.trim(),
          description: form.description.trim() || null,
          is_active: form.is_active,
        })
        await featuresVersionsService.setVersionFeatures(editing.id, form.feature_ids)
        toast({ title: 'Versão atualizada' })
      } else {
        const created = await featuresVersionsService.createVersion({
          name: form.name.trim(),
          description: form.description.trim() || null,
          is_active: form.is_active,
        })
        if (form.feature_ids.length > 0) {
          await featuresVersionsService.setVersionFeatures(created.id, form.feature_ids)
        }
        toast({ title: 'Versão criada' })
      }
      setDialogOpen(false)
      await load()
    } catch (e: any) {
      toast({ title: 'Erro ao salvar', description: e.message, variant: 'destructive' })
    } finally {
      setSaving(false)
    }
  }

  const toggleFeature = (featureId: string, checked: boolean) => {
    setForm((prev) => ({
      ...prev,
      feature_ids: checked
        ? [...prev.feature_ids, featureId]
        : prev.feature_ids.filter((id) => id !== featureId),
    }))
  }

  return (
    <div className="p-6 space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-2xl font-bold text-gray-800">Versões e Features</h1>
          <p className="text-sm text-slate-500">
            Tudo que já existe no sistema é base comum, presente em todas as versões. As versões
            definem quais melhorias futuras (features) cada cliente contratou.
          </p>
        </div>
        <Button onClick={() => openForm()}>
          <Plus className="w-4 h-4 mr-2" /> Nova Versão
        </Button>
      </div>

      <Tabs defaultValue="versoes">
        <TabsList>
          <TabsTrigger value="versoes" className="flex items-center gap-2">
            <Layers className="w-4 h-4" /> Versões
          </TabsTrigger>
          <TabsTrigger value="features" className="flex items-center gap-2">
            <Package className="w-4 h-4" /> Features (catálogo)
          </TabsTrigger>
        </TabsList>

        <TabsContent value="versoes" className="space-y-4">
          {loading ? (
            <div className="flex justify-center p-8">
              <Loader2 className="h-8 w-8 animate-spin text-blue-600" />
            </div>
          ) : versions.length === 0 ? (
            <div className="bg-white rounded-lg border shadow-sm p-8 text-center text-slate-500">
              Nenhuma versão criada ainda. Clique em “Nova Versão” para criar a primeira (ex.:
              Essencial).
            </div>
          ) : (
            <div className="bg-white rounded-lg border shadow-sm">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Nome</TableHead>
                    <TableHead>Descrição</TableHead>
                    <TableHead>Features vinculadas</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="w-20"></TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {versions.map((v) => {
                    const linked = v.feature_ids
                      .map((id) => features.find((f) => f.id === id))
                      .filter(Boolean) as SystemFeature[]
                    return (
                      <TableRow key={v.id}>
                        <TableCell className="font-medium">{v.name}</TableCell>
                        <TableCell className="text-slate-600 max-w-[320px] truncate">
                          {v.description || '—'}
                        </TableCell>
                        <TableCell>
                          {linked.length === 0 ? (
                            <span className="text-xs text-slate-400">Só base comum</span>
                          ) : (
                            <div className="flex flex-wrap gap-1">
                              {linked.map((f) => (
                                <Badge key={f.id} variant="secondary" className="text-xs">
                                  {f.name}
                                </Badge>
                              ))}
                            </div>
                          )}
                        </TableCell>
                        <TableCell>
                          <span
                            className={`px-2 py-1 rounded-full text-xs font-medium ${
                              v.is_active
                                ? 'bg-green-100 text-green-800'
                                : 'bg-slate-100 text-slate-600'
                            }`}
                          >
                            {v.is_active ? 'Ativa' : 'Inativa'}
                          </span>
                        </TableCell>
                        <TableCell>
                          <Button variant="ghost" size="icon" onClick={() => openForm(v)}>
                            <Pencil className="w-4 h-4 text-blue-600" />
                            <span className="sr-only">Editar versão {v.name}</span>
                          </Button>
                        </TableCell>
                      </TableRow>
                    )
                  })}
                </TableBody>
              </Table>
            </div>
          )}
        </TabsContent>

        <TabsContent value="features" className="space-y-4">
          {loading ? (
            <div className="flex justify-center p-8">
              <Loader2 className="h-8 w-8 animate-spin text-blue-600" />
            </div>
          ) : features.length === 0 ? (
            <div className="bg-white rounded-lg border shadow-sm p-8 text-center text-slate-500">
              Nenhuma feature registrada ainda — as features aparecem aqui quando implementadas.
            </div>
          ) : (
            <div className="bg-white rounded-lg border shadow-sm">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Chave</TableHead>
                    <TableHead>Nome</TableHead>
                    <TableHead>Descrição</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {features.map((f) => (
                    <TableRow key={f.id}>
                      <TableCell className="font-mono text-xs">{f.feature_key}</TableCell>
                      <TableCell className="font-medium">{f.name}</TableCell>
                      <TableCell className="text-slate-600">{f.description || '—'}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </TabsContent>
      </Tabs>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>{editing ? 'Editar' : 'Nova'} Versão</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-2">
              <Label htmlFor="versao-nome">Nome</Label>
              <Input
                id="versao-nome"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="Ex.: Essencial"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="versao-descricao">Descrição</Label>
              <Textarea
                id="versao-descricao"
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                rows={2}
              />
            </div>
            <div className="flex items-center justify-between rounded-lg border p-3">
              <div>
                <Label htmlFor="versao-ativa" className="font-medium">
                  Versão ativa
                </Label>
                <p className="text-xs text-slate-500">
                  Só versões ativas aparecem no cadastro de clientes.
                </p>
              </div>
              <Switch
                id="versao-ativa"
                checked={form.is_active}
                onCheckedChange={(checked) => setForm({ ...form, is_active: checked })}
              />
            </div>
            <div className="space-y-2 rounded-lg border p-3">
              <Label className="font-medium">Features incluídas nesta versão</Label>
              {features.length === 0 ? (
                <p className="text-sm text-slate-500">
                  Nenhuma feature registrada ainda — as features aparecem aqui quando implementadas.
                </p>
              ) : (
                <div className="space-y-2">
                  {features.map((f) => (
                    <div key={f.id} className="flex items-center space-x-2">
                      <Checkbox
                        id={`feature-${f.id}`}
                        checked={form.feature_ids.includes(f.id)}
                        onCheckedChange={(c) => toggleFeature(f.id, c === true)}
                      />
                      <label htmlFor={`feature-${f.id}`} className="text-sm cursor-pointer">
                        {f.name}
                      </label>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDialogOpen(false)}>
              Cancelar
            </Button>
            <Button onClick={save} disabled={saving}>
              {saving ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : null}
              Salvar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
