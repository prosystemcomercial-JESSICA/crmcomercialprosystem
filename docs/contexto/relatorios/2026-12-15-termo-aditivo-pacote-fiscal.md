# 15/12/2026: Termo aditivo do Pacote de Arquivos Fiscais gerado na confirmação

## Pedido
A Jessica apontou o termo aditivo de arquivos fiscais que a Prosystem preenche à mão (`Desktop\Negociações\PAC ARQUIVOS FISCAIS\10. 52- DROGARIA LUCIFARMA LTDA`) e pediu: "quando eu vender esse serviço e confirmar com nome completo e CPF de quem autorizou, esse documento vá para parte do contrato, já preenchido".

## Feito
- PDF do termo: `backend/src/lib/termo-aditivo-fiscal-pdf.ts` (mesmo visual e CONTRATADA do contrato; texto do modelo, com erros de digitação corrigidos e o 6.6 renumerado para 6.5).
- Serviço: `backend/src/services/termo-aditivo-fiscal.service.ts` guarda o PDF em `ClienteDocumento` (tipo CONTRATO), uma vez por venda (marca `[venda:<id>]` na descrição).
- Rota: `PATCH /vendas-adicionais/:id` exige nome completo + CPF válido ao confirmar venda FISCAL e devolve `termo_fiscal`; nova `POST /vendas-adicionais/:id/termo-fiscal` (vendas já confirmadas, ex.: pelo módulo Ativos).
- Telas: janela de confirmação do Pacote Fiscal e botão "📄 Termo aditivo" em `frontend/app/indicacoes/page.tsx`; bloco "Contratos e documentos" na ficha do cliente (`frontend/components/clientes/DocumentosCliente.tsx`, usado em `frontend/app/clientes/[id]/page.tsx`). Antes não havia tela que mostrasse os documentos guardados do cliente.
- Documentos: 6 de `docs/produto/`, manual e novidades (seção "15/12/2026").
- Sem mudança de banco.

## Verificado
- `backend/tests/termo-aditivo-fiscal.test.ts`: 5/5; com `crosssell-dashboard`: 14/14.
- `tsc` do backend: nenhum erro novo (os 3 de `vendas-adicionais.ts` são de linhas antigas); `tsc` do frontend: sem erro nos arquivos mexidos.
- PDF de exemplo com os dados da Lucifarma: 3 páginas, texto igual ao original, assinaturas na 3ª página.
- Não verificado: a tela no navegador e uma confirmação real em produção (ver ESTADO.md para o deploy).

## Decisões e porquês
- "Nº 10/2025" do modelo é a numeração sequencial do próprio termo no ano (pasta 1 = 01/2025, 9 = 9/2025) e a data é a do termo. O sistema numera pelos termos já guardados no ano. Em 2026 começa no 12/2026 (a Jessica informou que 01 a 11 foram feitos à mão; `PRIMEIRO_NUMERO_DO_ANO`). Conferido em produção: nenhum termo gerado ainda, então o próximo é o 12.
- Dia do pagamento = dia de vencimento do cliente; sem ele, dia 05, como no modelo.
- Nome e CPF ficam nos campos `autorizador_*` que já existiam (Serviço Prosystem), para não mudar o banco.
- Se o PDF falhar, a venda continua confirmada e o aviso diz o motivo; o botão gera depois.

## Publicação e achado de segurança
- `043773cc` no ar: CI verde, backup de 554M conferido, banco sem alterações, site 200, rota nova respondendo.
- Achado antigo: o hook de login em `backend/src/server.ts` é opcional e muitas rotas não exigem usuário. `GET /api/clientes` devolveu clientes reais sem login. Os documentos do cliente também abriam sem login. Segundo commit desta tarefa: `cliente-documentos.ts` (hook `preHandler`) e `POST /vendas-adicionais/:id/termo-fiscal` passam a exigir login. O restante não foi mexido: precisa de uma tarefa própria, com a lista das rotas que devem continuar públicas.

## Pendente
- Jessica: autorizar a tarefa de exigir login em todas as rotas (urgente: a base de clientes está aberta).
- Jessica: conferir o primeiro termo real gerado.

## Próxima sessão
Se a Jessica informar a numeração, ajustar `proximoNumeroTermo` (ou criar um ponto de partida). Arquivos: os listados acima. Skill: `relatorio-final`.

## Continuação 16/12/2026: primeiro termo real (Drogaria Moreno)
- Pedido: "gere esse agora para o cliente poder assinar urgente" (card do Kanban de serviços, fase Aceito).
- Feito: termo 12/2026 gerado no servidor com `gerarTermoFiscalDaVenda` (script temporário, apagado depois), guardado na ficha do cliente; cópia na pasta Downloads da Jessica. Conferido: 3 páginas, dados certos (CPF do autorizador: <REMOVIDO>).
- Lacuna: o Kanban de serviços pede nome + CPF no Aceito, mas não gera o termo. Falta também registrar o termo assinado. Ambos dependem do sim da Jessica (proposta enviada).

## Continuação 16/12/2026: termos aditivos no módulo Contratos
- Pedido: "Tem que ficar lá no módulo de contrato, mas contar como cross sell e upsell, não como um novo contrato" (e onde marcar que foi assinado).
- Feito: tela `frontend/app/contratos/aditivos/page.tsx` + botão em `frontend/app/contratos/page.tsx`; `listarTermosFiscais` e `guardarTermoAssinado` no serviço; rotas `GET /vendas-adicionais/termos-fiscais` e `POST /vendas-adicionais/:id/termo-fiscal/assinado`; Kanban (`KanbanServicos.tsx`) gera o termo no Aceito e tem botão no card.
- Decisão: não criar `ContratoComercial` (usado em metas, MRR, comissão de setup, TV, CEO, previsão). A Troca de CNPJ faz isso e por isso entra nessas contas; o termo não. "Assinado" = existe a cópia `Termo_Assinado_Fiscal_*` com `[assinado:id]` (sem coluna nova).
- Verificado: testes 7/7; tsc sem erro novo (back e front). Não verificado: a tela no navegador.
