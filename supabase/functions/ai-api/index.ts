// Edge function de LEITURA para IA externa — cliente FS.
// Reusa o mecanismo de chaves do módulo "Chaves API" (horas_extras_api_keys).
// Somente GET; qualquer outro método retorna 405. Toda leitura é filtrada pelo
// client_id da chave (service role apenas para ignorar RLS de usuário logado;
// o isolamento por empresa é feito explicitamente aqui, linha por linha).

import { corsHeaders } from '../_shared/cors.ts'
import { getSupabaseClient } from '../_shared/supabase.ts'

const CORS = { ...corsHeaders, 'Content-Type': 'application/json' }

const TABLES = [
  'employees',
  'companies',
  'contracted_headcount',
  'functions',
  'equipment',
  'daily_logs',
  'cleaning_gardening_areas',
  'cleaning_gardening_goals',
  'cleaning_gardening_schedules',
  'plants',
  'locations',
] as const

const MAX_LIMIT = 500
const DEFAULT_LIMIT = 100
const RATE_LIMIT = 300 // requisições por janela
const RATE_WINDOW_MS = 60_000 // 1 minuto

// --- rate limit simples em memória (por execução; é a barreira básica, não um WAF) ---
const rateMap = new Map<string, { count: number; resetAt: number }>()

function checkRateLimit(keyId: string): { ok: boolean; retryAfter: number } {
  const now = Date.now()
  const entry = rateMap.get(keyId)
  if (!entry || entry.resetAt < now) {
    rateMap.set(keyId, { count: 1, resetAt: now + RATE_WINDOW_MS })
    return { ok: true, retryAfter: 0 }
  }
  entry.count++
  if (entry.count > RATE_LIMIT) {
    return { ok: false, retryAfter: Math.ceil((entry.resetAt - now) / 1000) }
  }
  return { ok: true, retryAfter: 0 }
}

async function hashApiKey(key: string): Promise<string> {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(key))
  return Array.from(new Uint8Array(buf))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
}

function extractApiKey(req: Request): string | null {
  const xApiKey = req.headers.get('x-api-key')
  if (xApiKey && xApiKey.trim()) return xApiKey.trim()
  const auth = req.headers.get('authorization')
  if (auth) {
    const m = auth.match(/^Bearer\s+(.+)$/i)
    if (m && m[1].trim()) return m[1].trim()
  }
  return null
}

function parsePagination(url: URL): { limit: number; offset: number } {
  const l = parseInt(url.searchParams.get('limit') || String(DEFAULT_LIMIT), 10)
  const o = parseInt(url.searchParams.get('offset') || '0', 10)
  const limit = Number.isFinite(l) ? Math.min(Math.max(l, 1), MAX_LIMIT) : DEFAULT_LIMIT
  const offset = Number.isFinite(o) ? Math.max(o, 0) : 0
  return { limit, offset }
}

Deno.serve(async (req) => {
  // 405 para qualquer método que não seja GET/OPTIONS — sem exceção, sem rota de escrita
  if (req.method !== 'GET' && req.method !== 'OPTIONS') {
    return new Response(
      JSON.stringify({
        error: 'Método não permitido. Esta API é somente leitura; utilize GET.',
      }),
      { status: 405, headers: CORS },
    )
  }

  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  const rawApiKey = extractApiKey(req)
  if (!rawApiKey) {
    return new Response(
      JSON.stringify({
        error:
          'Chave de API ausente. Forneça o header "X-API-Key: <chave>" ou "Authorization: Bearer <chave>".',
      }),
      { status: 401, headers: CORS },
    )
  }

  const keyHash = await hashApiKey(rawApiKey)
  const supabase = getSupabaseClient()

  // Busca a chave ativa, vinculada a uma empresa/cliente
  const { data: keyData, error: keyError } = await supabase
    .from('horas_extras_api_keys')
    .select('id, client_id, name, is_active, revoked_at')
    .eq('key_hash', keyHash)
    .single()

  if (keyError || !keyData || !keyData.is_active || keyData.revoked_at) {
    return new Response(JSON.stringify({ error: 'Chave de API inválida, inativa ou revogada.' }), {
      status: 401,
      headers: CORS,
    })
  }

  // Qualquer chave ativa do módulo Chaves API serve para leitura por IA:
  // o escopo é garantido pelo client_id da chave + allowlist de recursos/colunas abaixo.
  const { limit, offset } = parsePagination(new URL(req.url))

  const rate = checkRateLimit(keyData.id)
  if (!rate.ok) {
    return new Response(
      JSON.stringify({
        error: 'Limite de requisições excedido. Tente novamente em instantes.',
        retry_after_seconds: rate.retryAfter,
      }),
      { status: 429, headers: { ...CORS, 'Retry-After': String(rate.retryAfter) } },
    )
  }

  // Atualiza last_used_at de forma assíncrona (não bloqueia a resposta)
  supabase
    .from('horas_extras_api_keys')
    .update({ last_used_at: new Date().toISOString() })
    .eq('id', keyData.id)
    .then()

  const clientId = keyData.client_id
  const url = new URL(req.url)
  const path = url.pathname.replace(/^\/functions\/v1\//, '').replace(/^\/ai-api\/?/, '')
  const segments = path.split('/').filter(Boolean)

  // GET /ai-api -> catálogo
  if (segments.length === 0) {
    return new Response(
      JSON.stringify({
        api: 'Aurea AI Read API',
        versao: '1.0.0',
        cliente: clientId,
        escopo: [
          'Gestão de Terceiros: employees, companies, contracted_headcount, functions, equipment, daily_logs',
          'Limpeza e Jardinagem: cleaning_gardening_areas, cleaning_gardening_goals, cleaning_gardening_schedules',
          'Suporte: plants, locations',
        ],
        uso: 'GET /ai-api/{recurso}?limit=100&offset=0 (limit máximo 500)',
      }),
      { status: 200, headers: CORS },
    )
  }

  const resource = segments[0]
  const table = TABLES.find((t) => t === resource)

  if (!table) {
    return new Response(
      JSON.stringify({
        error: `Recurso desconhecido: "${resource}".`,
        recursos_disponiveis: [...TABLES],
      }),
      { status: 404, headers: CORS },
    )
  }

  // Consulta SEMPRE filtrada pelo client_id da chave (nunca por parâmetro do chamador)
  let query = supabase
    .from(table)
    .select('*')
    .eq('client_id', clientId)
    .range(offset, offset + limit - 1)

  // Filtros opcionais simples (coluna=valor, apenas em colunas seguras e existentes)
  const safeColumns: Record<string, string[]> = {
    employees: ['plant_id', 'company_id', 'status'],
    companies: ['service_type'],
    contracted_headcount: ['plant_id', 'company_id', 'type'],
    functions: ['plant_id', 'location_id'],
    equipment: ['plant_id', 'status'],
    daily_logs: ['plant_id', 'location_id', 'date', 'type', 'is_published'],
    cleaning_gardening_areas: ['plant_id', 'type'],
    cleaning_gardening_goals: ['plant_id', 'area_id'],
    cleaning_gardening_schedules: ['plant_id', 'area_id', 'status', 'activity_date', 'is_urgent'],
    plants: ['code'],
    locations: ['plant_id'],
  }

  for (const [param, value] of url.searchParams.entries()) {
    if (param === 'limit' || param === 'offset' || param === 'api_key' || param === 'key') continue
    const allowed = safeColumns[table] || []
    if (allowed.includes(param)) {
      query = query.eq(param, value)
    } else {
      return new Response(
        JSON.stringify({
          error: `Filtro "${param}" não suportado para o recurso "${table}".`,
          filtros_suportados: allowed,
        }),
        { status: 400, headers: CORS },
      )
    }
  }

  const { data, error: queryError } = await query

  if (queryError) {
    console.error('Erro na consulta:', queryError)
    return new Response(JSON.stringify({ error: 'Erro interno ao consultar o recurso.' }), {
      status: 500,
      headers: CORS,
    })
  }

  return new Response(
    JSON.stringify({
      recurso: table,
      client_id: clientId,
      limit,
      offset,
      total_retornado: Array.isArray(data) ? data.length : 0,
      dados: data,
    }),
    { status: 200, headers: CORS },
  )
})
