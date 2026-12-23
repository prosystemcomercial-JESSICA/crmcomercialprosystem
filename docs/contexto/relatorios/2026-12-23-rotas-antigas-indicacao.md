# 23/12/2026: rotas antigas de Indicação removidas (cartão #32)

## Pedido

Cartão #32 do Satelis Central (crm-comercial), "Rotas antigas de Indicação sem guarda de gestão": `routes/comissoes.ts`
tinha `GET/POST/PATCH /indicacoes`, sem tela; o painel novo usa `/ativos/indicacoes`. "Remover ou proteger."

## Feito

- **Removidas** as três rotas de `backend/src/routes/comissoes.ts` (no lugar, um comentário apontando para `/ativos/indicacoes`).
- **Removidos** de `frontend/lib/api-client.ts` os métodos sem uso `getIndicacoes`, `createIndicacao`, `updateIndicacao`.
- `docs/api-reference.html`: a tabela "Indicações de Parceiros" (que descrevia rotas que nem existiam mais) agora lista
  `GET /api/ativos/indicacoes` e `POST /api/ativos/indicacoes/:id/premio`.
- Seção "Atualização 23/12/2026" no fim dos seis documentos de `docs/produto/`; entrada no `ESTADO.md`.

## Verificado

- Busca no frontend, backend, scripts e testes: nada chamava as três rotas nem os três métodos. A tela `/indicacoes`
  (módulo Cross-sell) usa outras rotas. O que fica: `routes/ativos.ts` linhas 564 e 569, ambas com `requireGestor`;
  a Caroline cria `Indicacao` direto pelo Prisma (`caroline.service.ts`), sem passar pela rota.
- `npx tsc --noEmit` do frontend: sem erros. Backend: só erros que já existiam antes (nenhum nas linhas mexidas).
- **No ar** pelo deploy de `e52846fd` (feito por outra sessão, já com este commit), em 23/12: banco sem alterações, build ok, PM2 online, site e API respondendo. No servidor, `routes/comissoes.ts` não tem mais as rotas `/indicacoes`. Não testei com usuário logado (sem login a API responde 401 antes de chegar na rota).

## Decisões e porquês

- **Remover em vez de proteger:** sem tela e sem chamador, proteger só manteria código morto com caminho de escrita
  paralelo ao da gestão.
- Manual de uso e novidades **não** foram mexidos: nada muda para quem usa o CRM.
- Havia outra sessão com mudanças sem commit nos mesmos arquivos (`api-client.ts` do cartão #93 e os seis docs de
  produto). O commit leva só a parte deste cartão (índice montado a partir do HEAD); as mudanças da outra sessão
  continuam no disco, sem commit.

## Pendente

- Nada deste cartão.

## Próxima sessão

- Nada a continuar. Para outras correções da auditoria de 22/12, `python central.py listar crm-comercial` (skill `satelis-central`).
