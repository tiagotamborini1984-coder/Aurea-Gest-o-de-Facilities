// TEMPORÁRIA — operação pontual: dispara wa-token-exchange do lado servidor (POST)
// e devolve o relatório JSON sem expor nenhum token/segredo. SERÁ REMOVIDA após a execução.
import { corsHeaders } from '../_shared/cors.ts'

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: corsHeaders })
  if (req.method !== 'GET') {
    return new Response(JSON.stringify({ error: 'method_not_allowed' }), {
      status: 405,
      headers: corsHeaders,
    })
  }

  // app_id/app_secret chegam via headers one-shot (nunca via query string, nunca logados)
  const appId = req.headers.get('x-wa-app-id') ?? ''
  const appSecret = req.headers.get('x-wa-app-secret') ?? ''
  if (!appId || !appSecret) {
    return new Response(JSON.stringify({ error: 'credenciais ausentes nos headers' }), {
      status: 400,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  }

  const res = await fetch(
    'https://wmohkugddlxspjckbgae.supabase.co/functions/v1/wa-token-exchange',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        agent_code: 'fs-fuelling-sustainability',
        app_id: appId,
        app_secret: appSecret,
      }),
    },
  )

  const report = await res.json().catch(() => ({ error: 'resposta ilegível do wa-token-exchange' }))
  return new Response(JSON.stringify(report), {
    status: res.status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  })
})
