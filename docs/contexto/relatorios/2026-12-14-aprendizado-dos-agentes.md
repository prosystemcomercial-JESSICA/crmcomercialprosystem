# Os agentes estão aprendendo? Relatório dos treinamentos do Rafael (14/12/2026)

Pedido da Jessica: relatório completo dos treinamentos dados pelo Rafael, se os agentes aprendem e evoluem, se repetem
o erro depois de corrigidos, quanto evoluímos, quais agentes são mais e menos usados, e como deixá-los mais autônomos
sem perder contexto nem repetir erro.

Dados de produção lidos em 14/12/2026 às 08h14 (só leitura, nada foi alterado). Período: 30/09 a 14/12/2026.
Script: `backend/scripts/medir-aprendizado-agentes.cjs`. Contexto fixo: `docs/contexto/agentes-escritorio.md`.

## Resposta curta

- **O Rafael trabalhou muito:** 83 treinamentos, 107 revisões diárias, 214 lições para o time e 695 correções em 317 conversas.
- **Os agentes não estão aprendendo.** A nota que o Rafael dá antes de cada treino caiu em vez de subir. Os mesmos
  erros aparecem em quase todo treino, inclusive no último.
- **O motivo principal não é o agente ser "teimoso".** Boa parte dos erros que o Rafael cobra é decidida pelo
  código, não pela IA: botões nas retomadas, cadência de mensagens, o que conta como robô de loja. A IA recebe a regra
  "não faça", mas quem faz é o motor. Além disso, a memória das correções vence em 7 dias.
- **Uso:** Caroline, Julio, Rafael e Luiz Felipe concentram mais de 98% do uso de IA. Olívia, Sofia, Mila, Joana,
  Vitória, Gustavo e Renata quase não trabalham.

## 1. Os treinamentos do Rafael

| Agente | Treinos | Primeiro | Último | Nota out | Nota nov | Nota dez |
| --- | ---: | --- | --- | ---: | ---: | ---: |
| Caroline (campanhas) | 28 | 01/10 | 14/12 | 3,9 | 3,6 | **2,8** |
| Julio (base antiga) | 29 | 01/10 | 14/12 | 3,5 | 2,9 | **2,5** |
| Luiz Felipe (propostas) | 26 | 30/09 | 10/12 | 3,1 | 3,4 | **3,0** |

Nota de 0 a 10, dada pelo Rafael lendo até 12 conversas reais dos últimos 14 dias antes de cada treino.
Nenhum agente passou de 6 em nenhum treino. A melhor nota foi 6 (Caroline, 07/10).

Cada treino gera um relatório com o que está bom, os problemas com exemplo real, uma mensagem melhor, de 6 a 12
regras e um diálogo de treino. As regras entram na hora (o Rafael aprova sozinho) e substituem as do treino anterior.
Todos estão no Escritório virtual › Treinamentos.

### Resumo do último treino de cada um

- **Caroline (14/12, nota 3):** cordial, mas insiste depois de mensagens sem resposta, não cumpre o horário
  combinado e manda material antes de haver interesse. Exemplos: insistiu com a Imua depois de a cliente dizer que
  ela mesma chamaria; mandou material promocional para quem disse que vendeu a padaria; tratou cliente atual como lead.
- **Julio (14/12, nota 2):** "o padrão geral é insistente". Manda mensagem nova sem resposta humana, trata mensagem
  automática da loja como resposta, põe botões e links sem a pessoa pedir.
- **Luiz Felipe (10/12, nota 3):** mensagens e botões repetidos sem resposta, não respeitou a viagem do cliente,
  ofereceu produto para uma cliente em implantação e não deu retorno depois que ela mandou os arquivos.

## 2. Depois de corrigidos, eles repetem o erro? Sim.

Contei em quantos treinos cada tipo de problema apareceu (agrupado por palavras-chave):

| Erro | Caroline (28) | Julio (29) | Luiz Felipe (26) | Ainda no último treino? |
| --- | ---: | ---: | ---: | --- |
| Repete mensagem, pergunta ou abertura | 17 | 23 | **25** | Sim, nos três |
| Manda mensagens em sequência sem esperar resposta | **22** | 23 | 17 | Sim |
| Responde a robô / mensagem automática da loja | 14 | **27** | 4 | Sim (Julio) |
| Botões fora de hora | 8 | 21 | 21 | Sim, nos três |
| Ignora o contexto ou o histórico | 13 | 19 | 18 | Sim |
| Deixa sem próximo passo | 16 | 18 | 20 | Sim |
| Não cumpre horário ou prazo combinado | 13 | 20 | 10 | Sim (Caroline e Julio) |
| Insiste depois de recusa ou viagem | 10 | 11 | 16 | Sim |

Outros sinais de repetição:

- **40 conversas foram corrigidas mais de uma vez** pelo mesmo erro, no mesmo cliente (28 da Caroline, 12 do Julio).
  Uma conversa da Caroline recebeu 8 correções.
- **Aprovador:** quando uma mensagem da Caroline vai para o Rafael aprovar, ele descarta de 92% a 100% delas (semanas
  de novembro e dezembro). De 16 a 18/11, uma única conversa teve **218 descartes seguidos**: a Caroline reescrevia
  a mesma coisa, a Laya travava por repetição e o Rafael descartava. Isso foi travado em 23/11, mas a taxa de descarte
  continua acima de 90%.
- **O motivo do descarte não fica gravado.** O agente reescreve sem saber por que a versão anterior foi recusada.

## 3. Por que não aprendem (causas no sistema)

1. **O treino corrige o lugar errado.** Botões nas retomadas, número e horário das retomadas, envio da apresentação
   com link e a decisão de "o que é robô de loja" são regras do código (`caroline.service.ts` e `sdr.ts`). O Rafael
   escreve "não mande botões sem a pessoa pedir", mas o motor põe os botões sozinho. O agente nunca vai "aprender" isso.
   Pior: o Rafael e o código discordam, e ninguém decidiu quem tem razão.
2. **A memória vence em 7 dias.** Correções e lições vão para um mural que o agente lê com **só as 10 notas mais
   recentes dos últimos 7 dias**. São 214 lições e centenas de correções disputando 10 vagas. O que dura é só a regra
   do último treino (até 12 frases), que é reescrita a cada treino e pode perder o que valia antes.
3. **A regra é texto num prompt enorme.** A Caroline gastou 201 milhões de tokens em 30 dias. Com tanto texto (conversa,
   ficha, instruções, mural, material), uma regra a mais pesa pouco.
4. **A medição se contradiz.** Em dezembro a revisão diária diz "0 conversas mal conduzidas" em quase todos os dias,
   enquanto o treino do mesmo período dá nota 2 a 3. A revisão transforma falha da IA em "nenhum problema" (o Rafael
   teve 235 falhas de IA em 30 dias). Ou seja, a queda das correções em dezembro **não prova melhora**.
5. **Treino sem conversa suficiente.** O Luiz Felipe mandou de 0 a 5 mensagens por semana desde novembro e mesmo assim
   foi treinado 9 vezes no período. Treino com pouca conversa repete os mesmos casos e gera a mesma nota.

## 4. Quanto evoluímos até aqui

O que de fato melhorou foi o **sistema**, não o comportamento medido dos agentes:

- O laço de reescrita infinita foi travado (23/11), o aprovador saiu da Jessica para o Rafael (12/11), a Laya trava
  repetição e texto cortado, a retomada não sai se o agente já escreveu nas últimas 20 h sem resposta.
- O volume de correções por mensagem enviada da Caroline caiu de cerca de 40 por 100 mensagens (novembro) para cerca
  de 22 (fim de novembro). Em dezembro caiu para 2, mas aí a revisão parou de achar problemas (item 3.4), então esse
  número não é confiável.
- A nota do treino, que é a medida mais completa, **piorou** para Caroline e Julio e ficou parada para o Luiz Felipe.

## 5. Quais agentes são mais usados e quais estão desperdiçados

Uso de IA nos últimos 30 dias e mensagens de WhatsApp enviadas:

| Agente | Chamadas de IA | Tokens | Custo OpenAI | Mensagens WhatsApp (semana de 07/12) | Situação |
| --- | ---: | ---: | ---: | ---: | --- |
| Caroline | 12.868 | 201 mi | US$ 24,0 | 114 | Mais usada. 661 leads aguardando e 173 na fila |
| Rafael | 4.566 | 29 mi | US$ 3,1 | — | Muito usado, 235 falhas de IA |
| Julio | 2.702 | 38 mi | US$ 4,2 | 50 | Envio caiu de 121 (out) para 15–50 por semana |
| Luiz Felipe | 408 | 6,6 mi | US$ 0,8 | 5 | Quase parado; treinado mais do que conversa |
| Laya | 399 | 0,5 mi | grátis (Groq) | — | Trabalha bem; 694 dúvidas mandadas ao Rafael |
| Clarice | 269 | 0,5 mi | grátis | — | Uso pequeno e constante |
| Sofia | 45 | 0,2 mi | — | — | **41 falhas em 45 chamadas** |
| Vitória (CEO) | 37 | 0,06 mi | — | — | **27 falhas em 37** |
| Joana | 12 | — | — | — | Só 4 dias de uso |
| Mila | 4 | — | — | — | Quase parada |
| Olívia | 1 | — | — | — | **Desperdiçada:** 1 uso em 30 dias |
| Heitor | 2 | — | — | — | Prospecção roda sem IA; uso de IA quase nulo |
| Gustavo, Renata | sem IA registrada | | | | Só "cobram" via Vitória (10 notas cada) |
| Bia, Lurdinha, Helena, Zequinha, Marta, Otávio | regras, sem IA | | | | Automações; Otávio mandou 21 mensagens no período |

A Jessica conversou com os agentes pelo Escritório cerca de 20 vezes no total. Quase todo o ensino é do Rafael para os
agentes, sem a gestora no meio.

**Mal aproveitados:** Olívia (concorrência pesquisada 1 vez, mas 22 treinos reclamam de objeção mal tratada), Sofia e
Vitória (falham quase sempre, ninguém percebe), Luiz Felipe (21 propostas expiradas, R$ 7.930/mês, esperando
reativação, segundo a reunião de 08/12, e ele mandou 5 mensagens na semana), Julio (108 leads aguardando).

## 6. Como deixá-los mais autônomos sem erro grosseiro

Em ordem de impacto. Nada disso foi feito ainda: depende da sua escolha.

1. **Transformar os erros mecânicos em trava no código, não em regra de prompt.**
   - "Uma mensagem por vez": nenhum agente manda nova mensagem se a última fala é nossa e não houve resposta humana
     depois, a não ser a retomada agendada.
   - Decidir sobre os botões: ou saem das retomadas, ou ficam só na primeira, e o Rafael para de cobrar isso.
   - Robô de loja: quando o Rafael apontar "respondeu a robô", o texto daquela mensagem entra na lista de robôs.
     Aprendizado que fica para sempre.
   - Cliente que disse "viajando", "vendi a loja", "eu chamo quando puder" ou "sou cliente/estou em implantação": trava
     de envio comercial até a data ou até a pessoa voltar a falar.
2. **Caderno de erros permanente por agente (memória que não vence).** Correção que se repete 3 vezes vira regra fixa
   do agente, com contador ("você já errou isto 25 vezes"). Correção de uma conversa fica valendo enquanto a conversa
   estiver ativa, não 7 dias. O mural fica só para recados.
3. **Medir de verdade, toda semana, no Escritório:** nota do treino com critérios fixos (mesma régua sempre), "erros
   repetidos" por agente, taxa de descarte do aprovador e correções por 100 mensagens. A revisão diária passa a dizer
   "revisão falhou" em vez de "0 problemas" quando a IA não responder.
4. **Motivo do descarte vai para o agente.** Hoje ele reescreve às cegas.
5. **Autonomia por mérito:** o agente que passar 2 semanas com descarte abaixo de 20% e sem erro repetido manda sem
   passar pelo Rafael. Quem voltar a errar volta para a aprovação.
6. **Treinar só quando houver conversa nova suficiente** (por exemplo, 8 ou mais) e usar a Olívia de verdade: os
   argumentos dela contra concorrentes entram no treino de objeções.
7. **Reduzir o prompt da Caroline** (201 mi tokens/mês): menos histórico repetido e menos material, para cada regra pesar mais.
8. **Consertar ou desligar** Sofia e Vitória (quase só falhas) e decidir o papel do Luiz Felipe nas 21 propostas expiradas.

## O que foi feito nesta tarefa

- Script de medição só de leitura: `backend/scripts/medir-aprendizado-agentes.cjs`.
- Contexto fixo para as próximas sessões: `docs/contexto/agentes-escritorio.md`, com link no `LEIA-PRIMEIRO.md`.
- Skill `aprimorar-agentes` (`.claude/skills/aprimorar-agentes/SKILL.md`), que manda ler o contexto fixo e medir de novo.
- Nada mudou no código dos agentes nem no banco.
