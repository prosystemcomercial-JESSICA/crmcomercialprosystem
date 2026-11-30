# 30/11/2026 · Motivo de saída em lista fechada e oferta de upgrade corrigida

## Pedido
A Jessica colou as cinco pendências do relatório de 23/11 (`2026-11-23-manual-cs-mila.md`) e respondeu: "faça o que faz sentido".

## Feito
- **Leitura em produção antes de mexer:**
  - a oferta de 11/11 foi aprovada por ela em 23/11 e os 30 e-mails saíram;
  - a de 25/11 (regra nova) tinha lojas do mesmo dono com CNPJs diferentes (4 Michelli, 2 Guida Praia, Santo Antônio F02 depois da F01) e recursos inventados;
  - a primeira Agenda do CS rodou às 8h06;
  - o estudo da Mila falhou por crédito da OpenAI esgotado.
- **Motivo de saída em lista fechada:**
  - colunas novas e opcionais em `Cliente`;
  - `backend/src/lib/motivos-saida.ts`;
  - rota `desativar`/`reativar` em `backend/src/routes/clientes.ts`;
  - tela em `frontend/app/clientes/[id]/page.tsx` e `frontend/lib/api-client.ts`;
  - Relatório de Retenção e Mila (`retratoDaBase`, agenda) usando a categoria.
- **Upgrade:** `marcasDoNome`, `recursosDoPlus` e tempo de casa real (`backend/src/lib/assistente/mila-upgrade.ts`, `backend/src/services/mila-upgrade.service.ts`).
- **Manual da Mila v2:** `docs/comercial/playbook-mila-cs.md`, seções 12 e 13.
- **Em produção (script, já apagado):** 42 documentos passaram para `ARQUIVADO`: 41 de CS da Mila (POP, PROCESSO, DICA e EXEMPLO de 30/09 a 23/11, consolidados no manual) e a oferta de 25/11 (`cmwwdomzv01fnoiy2r340zai7`). Para desfazer, volte o `status` para `APROVADO` (ou `PROPOSTO`, no caso da oferta) com `origem = 'mila'` e `decidido_em` nulo. A lista de ids foi guardada fora do git, na pasta temporária da sessão. Os documentos arquivados são os de `origem 'mila'`, tipo POP/PROCESSO/DICA/EXEMPLO e `created_at` até 23/11.
- **Detalhe técnico completo:** os seis documentos de `docs/produto/`, seção "Atualização 30/11/2026".
- **Commit e deploy:** ver o `ESTADO.md` e o `git log`.

## Verificado
- Testes `motivos-saida` (4), `mila-upgrade` (9), `mila-agenda` (5) e `relatorio-retencao` (33): todos passaram.
- Bateria inteira: 940 passaram e 5 falharam. São as mesmas falhas antigas, por falta de `DATABASE_URL` neste computador.
- Checagem de tipos: backend sem erro novo (os 3 erros de `clientes.ts` em `$queryRawUnsafe` já existiam); frontend sem erro em `clientes/[id]` e `api-client`.
- **Banco:** a primeira rodada do deploy fez backup (511M, conferido) e parou mostrando só o `ALTER TABLE Cliente ADD COLUMN` das 4 colunas. O comando foi aplicado à mão e a diferença que restou é a antiga `DROP TABLE UsuarioPerfil`, ignorada pelo script.
- **Deploy `ba168d9f`:** novo backup de 511M, "banco sem alterações", build ok, pm2 reiniciado, backend respondendo 401. O 502 apareceu só durante o reinício.
- **Nova oferta de upgrade (30/11, gerada em produção, esperando aprovação):** 30 farmácias; uma loja Michelli (Walker...), uma Guida Praia; Santo Antônio F02 fora. O e-mail cita só Dashboard, fluxo de caixa e atenção farmacêutica e diz "13 anos de parceria" (o menor tempo de casa é 160 meses). Ponto para a Jessica olhar: o texto diz que a atenção farmacêutica "ajuda a organizar prescrições", e o material só diz "características do cliente".
- **Não verificado:** uma desativação feita pela tela nova (nenhuma ainda).

## Decisões e porquês
- **Categorias iguais às de `categoriaSaida`.** O Relatório de Retenção e a Mila passam a falar a mesma língua, e os registros antigos continuam valendo, classificados pelo texto, sem reescrever dados.
- **Colunas opcionais e API compatível.** A tela exige a categoria; a API aceita a chamada antiga.
- **Agrupar lojas pelo nome é conservador.** Duas lojas sem relação mas com a mesma palavra rara no nome podem ficar uma de fora nesta rodada. Preferi isso a mandar o mesmo e-mail para quatro lojas do mesmo dono.
- **Arquivar, não apagar.** Os documentos repetidos atrapalhavam o contexto dos agentes; o manual é a fonte.
- **Fora do alcance do código:** dado de uso do ERP (o CRM não recebe) e dono humano das notas ruins.

## Pendente
- Jessica e equipe do ERP: o ERP consegue mandar, por CNPJ, o último acesso ou as últimas vendas?
- Jessica: quem da equipe responde as notas ruins e cuida da Agenda do CS (até lá, vai para a gestora).
- Jessica: crédito da OpenAI. O estudo da Mila de 30/11 falhou por isso, e outros agentes podem estar caindo para a reserva.
- Equipe: revisar as 31 contas marcadas em atenção e desmarcar as resolvidas.

## Próxima sessão
Conferir a nova oferta de upgrade quando a Mila montar (pelo painel, tema "upgrade", ou na quarta seguinte à trava de 13 dias): uma loja por dono, só recursos oficiais. Na primeira desativação feita pela tela nova, conferir se `motivo_categoria` foi gravado. Skills: `graphify`, `relatorio-final`.
