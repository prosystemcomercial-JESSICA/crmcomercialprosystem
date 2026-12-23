# Publicação das entregas da noite de 22/12 (cartão #162), 23/12/2026

**Pedido:** cartão #162 do Satelis Central: publicar o `main` com as entregas da noite de 22/12, seguir o roteiro de
conferência de `2026-12-22-noite-entregas.md` e rodar `scripts/sincronizar-etapa-funil.cjs --gravar`.

## O que aconteceu

- **Deploy:** já tinha sido feito por outra sessão às 12:50 (horário de Brasília) de 23/12, junto com a atualização do
  Next.js: commit `e14b64f8`, que contém todos os commits da noite (`f9e5bff3` a `6c494e56`). O log é
  `/root/deploy-e14b64f8.log`, e há backup do banco antes (`pre-deploy-20261223-154642.sql.gz`), sem mudança de schema.
  Esta sessão não publicou de novo, só conferiu.
- **Acerto do funil (#120):** o `--gravar` também já tinha sido rodado por outra sessão às 13:41 de 23/12, com 74 leads
  acertados (40 foram para Qualificação, 18 para Proposta, 9 para Perdido e o resto para outras etapas). O backup
  está em `/root/backups/etapa-funil-antes-2026-12-23T16-41-30-249Z.json`. A prévia rodada depois dá 0 mudanças em 3.519
  leads, ou seja, está acertado. Não foi rodado de novo.

## Conferência feita nesta sessão (produção, só leitura)

| Item | Resultado |
| --- | --- |
| `/api/health` | 200, `versao: e14b64f8` |
| Dados internos sem login (`/api/clientes`, `/leads`, `/propostas`, `/usuarios`) | 401 |
| Link real de proposta (`/p/<token>`, página e API) | 200 |
| Link real de acompanhamento do cliente (página e API) | 200 |
| Rotas públicas com token inválido (proposta, upgrade, acompanhamento, TV, CSAT) | 404 (passam pela trava, como devem) |
| `/conhecer`, `/pesquisa`, `/escritorio`, `/api/licenca`, `/api/push/chave` | 200 |
| Webhook do WhatsApp depois do deploy | 24 mensagens recebidas com 200 |
| Login real depois do deploy | 200 |
| Erros 5xx no CRM Comercial depois do deploy | nenhum no log do nginx |

**Achado de passagem, fora deste CRM:** no mesmo servidor, o `crm.prosystemnet.com` (outro sistema, porta 3001)
recusa com 429 cerca de 30 mil chamadas por hora de `/api/client/support-status`, vindas dos computadores dos clientes.
Isso já acontecia antes do deploy e não tem relação com o CRM Comercial. Eles só dividem o mesmo `access.log`.

## Pendente

- **#95:** desativar a conta de teste pela tela de Usuários (é a Jessica quem faz, pelo login dela).
- Os cartões das entregas (#93, #94, #99, #107, #110, #120, #136, #145 a #147) estão em "fazendo", abertos por outras
  sessões que estavam trabalhando ao mesmo tempo. Esta sessão fechou só o #162.
