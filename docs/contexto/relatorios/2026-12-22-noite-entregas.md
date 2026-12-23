# Entregas da noite de 22/12/2026 (depois da auditoria geral)

**Pedido da Jessica:** "Faça tudo que der para fazer hoje, vou dormir, adiante o máximo possível. Não me pergunte nada."

**Situação:** tudo está no `main` do GitHub, testado. A publicação fica para a Jessica aprovar (passo abaixo). Não houve
gravação no banco de produção nesta noite (só leituras).

## Próximo passo: publicar

Peça ao Claude: **"faça o deploy do main do CRM Comercial"** e aprove. Ele roda `backend/scripts/deploy-vps.sh` com
o último commit (backup do banco antes, sem mudança de schema). Depois do deploy, conferir:

1. Login no CRM e abrir Clientes, uma ficha (aba Linha do tempo), Leads, Propostas, WhatsApp, Portal Técnico.
2. Link público de uma proposta (`/p/...`), de um upgrade (`/u/...`), do acompanhamento do cliente e a TV (`/t/código`).
3. Mandar uma mensagem de teste para o WhatsApp da empresa e ver se chega no CRM (webhook).
4. No servidor: `node scripts/sincronizar-etapa-funil.cjs` (prévia, 75 leads) e depois `--gravar`.
5. Seguir o cartão #95 do Satelis Central.

## O que foi feito (commits no `main`)

| Cartão | O quê | Commit |
| --- | --- | --- |
| #93, #94 | Segurança da API e permissões (detalhes só no Satelis Central). Teste `rotas-publicas.test.ts` (5) | `f9e5bff3` |
| #145, #146, #147 | Ficha 360: resumo no topo, aba Linha do tempo (`GET /clientes/:id/linha-do-tempo`), erros da ficha visíveis. Teste (5) | `748bcc8d` |
| #110 | Revisão do Rafael tenta 2 vezes e diz "incompleta" quando a IA falha | `4da1293b` |
| #107 | Retomada respeita "vendi a loja" (encerra), "viajando" (21 dias) e "eu te chamo" (45 dias). Teste (5) | `d1452a2f` |
| #120 | Etapa do funil acompanha a etapa comercial (middleware) + script de acerto dos antigos. Teste (2) | `3c1a7b23` |
| #136 | Comentários de ticket gravados no servidor (antes só no navegador) | `cfcf55fe` |
| #99 | Aviso diário de IA sem crédito/chave recusada. Teste (2) | `ad7a1270` |
| #99 | Gemini sem crédito espera 12 h (antes 1 h; 85 tentativas inúteis em dezembro) | `013cceed` |
| #95 | Avisos não mandam WhatsApp para telefone de mentira | `c4a2b7cb` |

Testes rodados: os novos (24) e os dos agentes (`sdr*`, `caroline*`, 104 no total) passam. Checagem de tipos sem erro
novo no backend nos arquivos mexidos (só os erros antigos conhecidos) e frontend sem nenhum erro.

## Cartões fechados sem mudança (já existiam)

- **#111** motivo do descarte do Rafael volta para o agente: `gerarResposta` já lista as versões descartadas com o motivo.
- **#135** card de implantação em grupos: já tem menu em 4 blocos (Visão geral, Execução, Cliente, Registros) e o
  próximo passo à direita. A auditoria tinha olhado só a lista de abas.

## Achados da noite

- **NPS (#128):** não há disparo automático; as 231 respostas vieram de um link enviado em campanha. Ligar o envio
  automático para os 519 clientes depende de decisão dela (regras de proteção do WhatsApp).
- **Sofia e Vitória (#115):** em dezembro não registraram falha; o grosso das falhas é do Rafael com Gemini sem crédito
  (85) e OpenRouter no limite (81). Resolvido em parte com a pausa de 12 h e o aviso de crédito.

## Como foi trabalhado

Numa cópia separada do repositório (`C:\Users\prosy\crm-wt-noite`, ramo `noite-22-12`), porque a pasta principal tem
arquivos abertos de outra sessão (inclusive `server.ts` e `sdr.ts`). Cada entrega foi enviada direto ao `main`. A outra
sessão vai precisar trazer esses commits antes de commitar (`git pull --rebase`).
