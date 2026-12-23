import { useCallback, useEffect, useState } from 'react'
import { Loader2, RefreshCw, Copy, Save, MessageSquare, RotateCcw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
import { Switch } from '@/components/ui/switch'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog'
import { AlertTriangle } from 'lucide-react'
import { useToast } from '@/hooks/use-toast'
import { useAppStore } from '@/store/AppContext'
import { useWaFeatureStatus } from './hooks/use-wa-feature-status'
import {
  whatsappConfigService,
  type WhatsappConfig,
  type AiProvider,
} from '@/services/whatsapp-config'

// Tela exclusiva do papel Master (rota /admin/agente-whatsapp), seguindo o
// precedente de /admin/versoes: gate por papel na rota + item de sidebar com
// gate por papel (fora de ALL_MODULES/ALL_MENUS, sem atribuição em /usuarios).
// FASE 1 do Agente WhatsApp: infraestrutura INERTE — nenhum envio/recebimento
// real, nenhuma feature registrada no catálogo ainda.
export default function AgenteWhatsapp() {
  const [loading, setLoading] = useState(true)
  const [configs, setConfigs] = useState<WhatsappConfig[]>([])
  const [dialogOpen, setDialogOpen] = useState(false)
  const [saving, setSaving] = useState(false)
  const [editingClientId, setEditingClientId] = useState<string | null>(null)
  const [webhookDialog, setWebhookDialog] = useState<WhatsappConfig | null>(null)
  const [form, setForm] = useState({
    wa_phone_number_id: '',
    wa_business_account_id: '',
    wa_access_token: '',
    ai_provider: 'none' as AiProvider | 'none',
    ai_api_key: '',
    ai_model: '',
  })
  const { toast } = useToast()
  const { clients, selectedMasterClient } = useAppStore()
  // Gate da feature 'agente_whatsapp_base': sem a feature na versão contratada,
  // o toggle é bloqueado com aviso (o backend também recusa a ativação).
  const { hasFeature } = useWaFeatureStatus()

  const load = useCallback(async () => {
    setLoading(true)
    try {
      setConfigs(await whatsappConfigService.listConfigs())
    } catch (e: any) {
      toast({ title: 'Erro ao carregar', description: e.message, variant: 'destructive' })
    } finally {
      setLoading(false)
    }
  }, [toast])

  useEffect(() => {
    load()
  }, [load])

  const clientsToShow =
    selectedMasterClient && selectedMasterClient !== 'all'
      ? clients.filter((c) => c.id === selectedMasterClient)
      : clients

  const getConfig = (clientId: string) => configs.find((c) => c.client_id === clientId) || null

  const statusOf = (cfg: WhatsappConfig | null) => {
    if (!cfg) return { label: 'Não configurada', cls: 'bg-slate-100 text-slate-600' }
    if (cfg.is_active) return { label: 'Ativa', cls: 'bg-green-100 text-green-800' }
    return { label: 'Inativa', cls: 'bg-amber-100 text-amber-800' }
  }

  const openForm = (clientId: string) => {
    const cfg = getConfig(clientId)
    setEditingClientId(clientId)
    setForm({
      wa_phone_number_id: cfg?.wa_phone_number_id || '',
      wa_business_account_id: cfg?.wa_business_account_id || '',
      wa_access_token: '',
      ai_provider: cfg?.ai_provider || 'none',
      ai_api_key: '',
      ai_model: cfg?.ai_model || '',
    })
    setDialogOpen(true)
  }

  const save = async () => {
    if (!editingClientId) return
    setSaving(true)
    try {
      await whatsappConfigService.saveConfig({
        client_id: editingClientId,
        wa_phone_number_id: form.wa_phone_number_id.trim() || null,
        wa_business_account_id: form.wa_business_account_id.trim() || null,
        // campo vazio = não alterar; espaços com "remover" explícito no hint
        wa_access_token: form.wa_access_token.trim() === '' ? undefined : form.wa_access_token,
        ai_provider: form.ai_provider === 'none' ? null : form.ai_provider,
        ai_api_key: form.ai_api_key.trim() === '' ? undefined : form.ai_api_key,
        ai_model: form.ai_model.trim() || null,
      })
      toast({ title: 'Configuração salva', description: 'Segredos permanecem mascarados.' })
      setDialogOpen(false)
      await load()
    } catch (e: any) {
      toast({ title: 'Erro ao salvar', description: e.message, variant: 'destructive' })
    } finally {
      setSaving(false)
    }
  }

  const toggleActive = async (cfg: WhatsappConfig, next: boolean) => {
    try {
      await whatsappConfigService.setActive(cfg.client_id, next)
      await load()
    } catch (e: any) {
      toast({ title: 'Erro ao alterar status', description: e.message, variant: 'destructive' })
    }
  }

  const regenerateCode = async (cfg: WhatsappConfig) => {
    try {
      await whatsappConfigService.regenerateAgentCode(cfg.client_id)
      toast({
        title: 'Novo código gerado',
        description: 'Atualize a URL na conta Meta do cliente.',
      })
      await load()
    } catch (e: any) {
      toast({ title: 'Erro ao regenerar código', description: e.message, variant: 'destructive' })
    }
  }

  const copyUrl = async (cfg: WhatsappConfig) => {
    const url = whatsappConfigService.webhookUrl(cfg.agent_code)
    try {
      await navigator.clipboard.writeText(url)
      toast({ title: 'URL copiada' })
    } catch {
      toast({ title: 'Não foi possível copiar', description: url, variant: 'destructive' })
    }
  }

  return (
    <div className="p-6 space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-2xl font-bold text-gray-800">Agente WhatsApp</h1>
          <p className="text-sm text-slate-500">
            Infraestrutura por empresa (fase 1). Configure as credenciais da Meta Cloud API e a
            chave de IA de cada cliente; o agente permanece inativo até você ativar explicitamente.
          </p>
        </div>
        <Button variant="outline" onClick={load}>
          <RefreshCw className="w-4 h-4 mr-2" /> Atualizar
        </Button>
      </div>

      {loading ? (
        <div className="flex justify-center p-8">
          <Loader2 className="h-8 w-8 animate-spin text-blue-600" />
        </div>
      ) : (
        <div className="bg-white rounded-lg border shadow-sm">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Empresa</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Código</TableHead>
                <TableHead>Credenciais</TableHead>
                <TableHead>IA</TableHead>
                <TableHead className="w-40"></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {clientsToShow.map((client) => {
                const cfg = getConfig(client.id)
                const status = statusOf(cfg)
                const clientHasWaFeature = hasFeature(client.id)
                return (
                  <TableRow key={client.id}>
                    <TableCell className="font-medium">{client.name}</TableCell>
                    <TableCell>
                      <span className={`px-2 py-1 rounded-full text-xs font-medium ${status.cls}`}>
                        {status.label}
                      </span>
                    </TableCell>
                    <TableCell>
                      {cfg ? (
                        <Button
                          variant="ghost"
                          size="sm"
                          className="font-mono text-xs"
                          onClick={() => setWebhookDialog(cfg)}
                        >
                          {cfg.agent_code}
                        </Button>
                      ) : (
                        <span className="text-xs text-slate-400">—</span>
                      )}
                    </TableCell>
                    <TableCell>
                      {cfg ? (
                        <div className="text-xs text-slate-600 space-y-0.5">
                          <div>
                            Token Meta:{' '}
                            {cfg.has_wa_token ? (
                              <span className="font-mono">{cfg.wa_access_token_mask}</span>
                            ) : (
                              <span className="text-slate-400">não configurado</span>
                            )}
                          </div>
                          <div>
                            Chave IA:{' '}
                            {cfg.has_ai_key ? (
                              <span className="font-mono">{cfg.ai_api_key_mask}</span>
                            ) : (
                              <span className="text-slate-400">não configurada</span>
                            )}
                          </div>
                        </div>
                      ) : (
                        <span className="text-xs text-slate-400">—</span>
                      )}
                    </TableCell>
                    <TableCell className="text-xs">
                      {cfg?.ai_provider ? (
                        <Badge variant="secondary" className="capitalize">
                          {cfg.ai_provider}
                        </Badge>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-col gap-1.5">
                        <div className="flex items-center gap-2">
                          {cfg && (
                            <Switch
                              checked={cfg.is_active}
                              disabled={!clientHasWaFeature}
                              onCheckedChange={(c) => toggleActive(cfg, c)}
                              aria-label={
                                clientHasWaFeature
                                  ? `Ativar agente de ${client.name}`
                                  : `Ativação bloqueada: cliente sem a feature Agente WhatsApp — ${client.name}`
                              }
                            />
                          )}
                          <Button variant="outline" size="sm" onClick={() => openForm(client.id)}>
                            {cfg ? 'Editar' : 'Configurar'}
                          </Button>
                        </div>
                        {!clientHasWaFeature && (
                          <p className="flex items-start gap-1 text-xs text-amber-700 max-w-64">
                            <AlertTriangle
                              className="w-3.5 h-3.5 shrink-0 mt-0.5"
                              aria-hidden="true"
                            />
                            <span>
                              Cliente não possui a feature Agente WhatsApp na versão contratada.
                              Vincule-a em Versões e Features para ativar.
                            </span>
                          </p>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
        </div>
      )}

      {/* Formulário de configuração por empresa */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Configurar Agente WhatsApp</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-2">
              <Label htmlFor="wa-phone-id">Phone Number ID (Meta)</Label>
              <Input
                id="wa-phone-id"
                value={form.wa_phone_number_id}
                onChange={(e) => setForm({ ...form, wa_phone_number_id: e.target.value })}
                placeholder="Ex.: 123456789012345"
                autoComplete="off"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="wa-ba-id">Business Account ID (Meta)</Label>
              <Input
                id="wa-ba-id"
                value={form.wa_business_account_id}
                onChange={(e) => setForm({ ...form, wa_business_account_id: e.target.value })}
                placeholder="Ex.: 987654321098765"
                autoComplete="off"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="wa-token">Access Token (Meta)</Label>
              <Input
                id="wa-token"
                type="password"
                value={form.wa_access_token}
                onChange={(e) => setForm({ ...form, wa_access_token: e.target.value })}
                placeholder={
                  getConfig(editingClientId || '')?.has_wa_token
                    ? 'Deixe vazio para manter o token atual'
                    : 'Cole o token da Meta'
                }
                autoComplete="new-password"
              />
              <p className="text-xs text-slate-500">
                {getConfig(editingClientId || '')?.has_wa_token
                  ? 'Já existe um token salvo (exibido mascarado). Digite um novo para substituir.'
                  : 'O token é criptografado antes de ser gravado e nunca é exibido novamente.'}
              </p>
            </div>
            <div className="space-y-2">
              <Label>Provedor de IA</Label>
              <Select
                value={form.ai_provider}
                onValueChange={(v) => setForm({ ...form, ai_provider: v as AiProvider | 'none' })}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">— (nenhum)</SelectItem>
                  <SelectItem value="openai">OpenAI</SelectItem>
                  <SelectItem value="gemini">Gemini</SelectItem>
                  <SelectItem value="groq">Groq</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="wa-ai-key">Chave de IA</Label>
              <Input
                id="wa-ai-key"
                type="password"
                value={form.ai_api_key}
                onChange={(e) => setForm({ ...form, ai_api_key: e.target.value })}
                placeholder={
                  getConfig(editingClientId || '')?.has_ai_key
                    ? 'Deixe vazio para manter a chave atual'
                    : 'Cole a chave da OpenAI, Gemini ou Groq'
                }
                autoComplete="new-password"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="wa-ai-model">Modelo (opcional)</Label>
              <Input
                id="wa-ai-model"
                value={form.ai_model}
                onChange={(e) => setForm({ ...form, ai_model: e.target.value })}
                placeholder="Ex.: gpt-4o-mini, gemini-2.0-flash, llama-3.3-70b-versatile"
                autoComplete="off"
              />
              {form.ai_provider === 'groq' && (
                <p className="text-xs text-slate-500">
                  Groq: API compatível com OpenAI — modelo sugerido: llama-3.3-70b-versatile
                </p>
              )}
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDialogOpen(false)}>
              Cancelar
            </Button>
            <Button onClick={save} disabled={saving}>
              {saving ? (
                <Loader2 className="w-4 h-4 mr-2 animate-spin" />
              ) : (
                <Save className="w-4 h-4 mr-2" />
              )}
              Salvar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* URL do webhook + agent_code */}
      <Dialog open={!!webhookDialog} onOpenChange={(o) => !o && setWebhookDialog(null)}>
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <MessageSquare className="w-4 h-4" /> Webhook — {webhookDialog?.agent_code}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-3 py-2">
            <p className="text-sm text-slate-600">
              Cadastre esta URL no painel da Meta Cloud API do cliente (WhatsApp → Configuration →
              Callback URL):
            </p>
            <div className="flex items-center gap-2">
              <Input
                readOnly
                value={
                  webhookDialog ? whatsappConfigService.webhookUrl(webhookDialog.agent_code) : ''
                }
                className="font-mono text-xs"
              />
              <Button
                variant="outline"
                size="icon"
                onClick={() => webhookDialog && copyUrl(webhookDialog)}
                aria-label="Copiar URL do webhook"
              >
                <Copy className="w-4 h-4" />
              </Button>
            </div>
            <div className="flex items-center gap-2 rounded-lg border p-3">
              <div className="flex-1">
                <Label className="text-sm font-medium">Código de roteamento</Label>
                <p className="text-xs text-slate-500">
                  Identifica a empresa na URL. Regenerar invalida a URL antiga cadastrada na Meta.
                </p>
              </div>
              <Button
                variant="outline"
                size="sm"
                onClick={() => webhookDialog && regenerateCode(webhookDialog)}
              >
                <RotateCcw className="w-4 h-4 mr-2" /> Regenerar
              </Button>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setWebhookDialog(null)}>
              Fechar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
