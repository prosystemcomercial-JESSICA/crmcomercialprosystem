# 23/12/2026: cartão #93, trava de login conferida e PDFs com login

## Pedido
Cartão #93 do Satelis Central ("[Segurança] API entrega a base de clientes, comissões e implantações sem login"). Pede um hook global que exija login em tudo, com lista branca só das rotas públicas. Depois, perguntar ao advogado/DPO sobre a comunicação à ANPD.

## Feito
- A trava geral já estava no ar desde a noite de 22/12: commit `f9e5bff3` (`backend/src/lib/rotas-publicas.ts` e bloco `5b2` do `server.ts`). Esta sessão começou sem perceber isso, porque a pasta local estava 15 commits atrás do GitHub. Refez a trava com a mesma lista e descartou a cópia antes do push: nada dela foi publicado.
- Faltava uma parte da trava: dois botões abriam o PDF pelo endereço direto, sem o token, e davam 401. Corrigido no front:
  - `apiClient.baixarArquivoLogado`, `abrirTermoRenegociacaoPdf` e `baixarContratoPdf` em `frontend/lib/api-client.ts`;
  - as telas `frontend/app/casos/page.tsx` e `frontend/app/contratos/page.tsx`;
  - o comentário da rota em `backend/src/routes/casos-churn.ts`.
- Teste novo: `backend/tests/rotas-publicas-reais.test.ts`, com o ajudante `tests/helpers/rotas-do-crm.ts`.
- Documentos atualizados: os 6 de `docs/produto/`, o manual, as novidades e o ESTADO.md.

## Verificado
- Produção, sem login, em 23/12: `/api/clientes`, `/api/comissoes/relatorio`, `/api/kb/artigos` e `/api/painel-tv/dados` (sem chave) dão 401, `/api/health` dá 200 e `/api/contratos-comerciais/x/pdf` dá 401. Esse último confirma o problema do botão.
- `npx vitest run tests/rotas-publicas-reais.test.ts tests/rotas-publicas.test.ts`: 7 de 7 testes passaram sobre a versão publicada. A lista pública bate com as 649 rotas reais: toda regra abre ao menos uma rota, e nenhuma rota de dados internos está aberta.
- `tsc` do frontend nos três arquivos mudados: nenhum erro. Foi rodado sobre a versão local, com o mesmo trecho.
- O deploy e o clique no botão em produção ficam registrados no ESTADO.md, se feitos depois deste commit.

## Decisões e porquês
- A cópia da trava feita nesta sessão (`2a1c7ae4`, só local) foi descartada, para não duplicar `lib/rotas-publicas.ts`. A versão no ar já cobre a lista do cartão.
- Os PDFs passaram a ser baixados com o token, em vez de entrar na lista pública: o PDF tem dados do cliente e era aberto só pelo id.
- Os detalhes da exposição ficam fora do git, como no commit `f9e5bff3`: estão no Satelis Central.
- O commit foi montado numa pasta separada, sobre `origin/main`. A pasta principal tem trabalho de outra sessão sem commit, que não foi tocado.

## Pendente
- **#169 (Jessica com o advogado/DPO, urgente, prazo 28/12):** decidir se a exposição precisa ser comunicada à ANPD.
- **#170, #171 e #172:** correções de segurança e um erro antigo achados no caminho (detalhes no Satelis Central).

## Próxima sessão
- Antes de começar, rode `git fetch` e compare com `origin/main`: a pasta principal pode estar atrás.
- Se uma tela pública parar de abrir, acrescente a rota em `ROTAS_PUBLICAS` e rode `tests/rotas-publicas-reais.test.ts`.
