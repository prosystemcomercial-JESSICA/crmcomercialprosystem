# 03/12/2026: conversa com os agentes vira bate-papo, sem IA

## Pedido
A Jessica mandou o print da conversa com a Mila: deu parabéns pelo modo "Dar instrução" e a Mila respondeu "Anotado! 📌 Vou seguir sempre: ..." (o elogio virou regra). Pedido: "quero conversar com eles de forma natural, tem que ser um bate-bola". Em seguida: "não quero que essa conversa dependa de IA". Escolheu a opção "sem IA, com plano B" (IA só para pergunta livre não reconhecida).

## Feito
- Commit `45711271`:
  - `backend/src/lib/assistente/bate-papo-agente.ts` (novo, puro): reconhece o tipo de mensagem por palavras (elogio, agradecimento, saudação, dia, despedida, regra) e devolve respostas variadas com os dados reais do agente; concordância de gênero (`AGENTES_MASCULINOS`).
  - `backend/src/services/agentes-conversa.service.ts` › `falarComAgente()`: usa o bate-papo local primeiro; no modo "Dar instrução", elogio/agradecimento/saudação/despedida não viram regra; regra recebe confirmação nas palavras do agente; IA só para `DESCONHECIDO`, com queda para `respostaSemEntender()`.
  - `frontend/components/escritorio/ChatAgente.tsx`: "❓ Perguntar" virou "💬 Conversar".
  - Documentação: os 6 de `docs/produto/`, manual (5.11) e novidades.
- O commit foi montado com índice temporário: os docs tinham mudanças de outra sessão (Heitor/Joana) ainda sem commit, que **não** foram levadas.

## Verificado
- `backend/tests/bate-papo-agente.test.ts`: 4/4 (inclui a frase exata da Mila).
- `tsc` do backend e do frontend: nenhum erro nos arquivos mudados.
- Respostas simuladas para o caso da Mila conferidas (ex.: "Nossa, fiquei toda feliz agora! 😍 E a cliente ainda querendo subir de plano, que demais! Me conta depois como foi a apresentação?").
- Deploy `45711271` no ar: backup conferido (519M), banco sem alterações, build ok, backend e frontend online.
- Não verificado: conversa real na tela de produção depois do deploy.

## Decisões e porquês
- Sem IA por pedido dela: resposta na hora, sem custo e sem cair quando a IA está fora. Limite aceito: frases que o reconhecedor não entende vão para a IA (se houver chave) ou recebem "o que sei responder".
- No modo "Conversar", uma frase com cara de regra **não** é gravada sozinha; o agente sugere mandar pelo "Dar instrução" (evita regras lixo).
- No modo "Dar instrução", o que não é claramente conversa continua sendo gravado como regra (ela escolheu o modo de propósito).

## Pendente
- **Jessica:** remover a instrução de parabéns da Mila (id `cmx7wapmo00a6hax2xroxobnv`, gravada 03/12 18:35 UTC) no botão "remover" da conversa. A desativação direta no banco foi bloqueada pela trava de segurança e ficou para ela.
- Se faltar algum assunto no bate-papo, acrescentar palavras e respostas em `bate-papo-agente.ts`.

## Próxima sessão
Se ela reclamar de alguma resposta, peça o print, rode `classificar("<frase>")` no teste e ajuste as listas de palavras em `bate-papo-agente.ts`. Skills: `graphify`, `tdd`.
