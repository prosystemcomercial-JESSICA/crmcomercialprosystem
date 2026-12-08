# 08/12/2026: técnico de apoio no card da implantação (Felipe)

## Pedido
Print do card da Estação Raiz Perfumaria & Cosméticos (técnico Lucas Diniz): "Coloque também o novo técnico cadastrado como usuário Felipe". Perguntado o que fazer, a Jessica escolheu **"Felipe junto no card"** (técnico responsável + técnico de apoio).

## Feito
- Commit `283f1b3b`: colunas `Implantacao.tecnico_apoio_id`/`tecnico_apoio_nome` + índice; regra única `backend/src/lib/implantacao/apoio.ts`; acesso e avisos nas rotas do portal, cronômetro, registros, agenda, complementos e no serviço do portal; rota `POST /implantacoes/:id/apoio` (`designarApoio` em `services/implantacao-designar.service.ts`); tela: cartão "Técnico de apoio" na Visão geral (gestão), iniciais do apoio no Quadro, cabeçalho "Técnico X e Y (apoio)", coluna da lista. Detalhes nos 6 docs de `docs/produto/` (Atualização 08/12/2026), manual e novidades.
- Produção: backup `/root/backups-deploy/pre-apoio-20261208-143944.sql.gz` (522M, dump completo), `ALTER TABLE Implantacao ADD COLUMN tecnico_apoio_id VARCHAR(191) NULL, ADD COLUMN tecnico_apoio_nome VARCHAR(191) NULL, ADD INDEX Implantacao_tecnico_apoio_id_idx (tecnico_apoio_id)`, deploy `283f1b3b`.
- Felipe Nacimento (usuário cadastrado hoje, cargo TECNICO_IMPLANTACAO, ativo) posto como apoio do card da Estação Raiz via `designarApoio` (histórico do card anotado, aviso no portal criado).

## Verificado
- vitest `implantacao*` + `implantacao-apoio.test.ts`: 102/102. `tsc` sem erro nos arquivos mexidos (backend e frontend).
- Deploy: "banco sem alterações", build ok, pm2 reiniciado, frontend ok, backend 401; servidor no commit `283f1b3b`. Colunas conferidas com `SHOW COLUMNS`.
- O aviso do Felipe por **WhatsApp falhou**: número da empresa desconectado (UazAPI 503 "session is not reconnectable"), o mesmo problema da reunião de 08/12. O aviso no portal saiu.
- Não verificado: a tela no navegador com login do Felipe.

## Decisões e porquês
- Indicadores por técnico, carga do seletor e técnico padrão dos contratos novos continuam só no responsável (menos mudança; nada de dupla contagem).
- O apoio recebe os avisos automáticos do card (tarefa do cliente, treino, diagnóstico, chamado devolvido/parado, devolução pela supervisão). Lembrete de chamado em teste continua só no responsável.
- Commit montado com índice temporário: a pasta tem mudanças de outra sessão (Heitor/Joana e docs de produto) que não foram levadas.

## Pendente
- Jessica: o Felipe deve entrar sozinho como apoio nos contratos novos? O painel deve contar o apoio?
- Reconectar o WhatsApp da empresa (avisos aos técnicos não saem pelo WhatsApp enquanto isso).

## Próxima sessão
Se a Jessica quiser o apoio automático, mexer em `encaminharNovaDemandaDoContrato` (`implantacao-designar.service.ts`) chamando `designarApoio`. Skills: `graphify`, `relatorio-final`.

## Continuação: card da Sara Lauriano (mesmo dia)

- **Pedido:** "onde esta o card da comunicação SARA LAURIANO PERFUMARIA" e depois "quero que coloque para o Tecnico Felipe tambem, ele dara continuidade".
- **Causa:** o Quadro, a busca e o Onboarding mostravam só os últimos 60 dias (`DIAS_QUADRO`); o card (serviço de Comunicação, Em andamento, aberto, entrou em 08/10) saiu às 10h05 de 08/12.
- **Feito:** commit `d8c35317`, `filtroQuadro` em `lib/implantacao/portal.ts`: entra o que tem até 60 dias **ou** está aberto (sem conclusão, não cancelado, fora de Finalizado/Cancelados), sempre desde `CORTE_PORTAL`. Meu dia e a carga do seletor usam `CORTE_PORTAL`. Teste `tests/implantacao-quadro-abertos.test.ts`. Felipe Nacimento como apoio no card da Sara (`designarApoio`).
- **Verificado:** vitest `implantacao*` 103/103; tsc sem erro nos arquivos; deploy `d8c35317` ok (sem banco); em produção, o filtro novo devolve 6 cards (eram 5) e o único que voltou foi o da Sara, já com o Felipe de apoio. WhatsApp do aviso ao Felipe falhou (número da empresa desconectado); o aviso no portal saiu.
- **Decisão:** "também" foi lido como apoio (o Lucas segue responsável). **Pendente (Jessica):** se o Felipe deve assumir como responsável, trocar em Visão geral › Técnico responsável.
