# Escritório virtual: como os agentes aprendem (contexto fixo)

Leia este arquivo antes de qualquer tarefa de **aprimorar agentes, treinos do Rafael, correções, autonomia ou "por que
o agente repete o erro"**. Ele evita reler o código inteiro. Criado em 14/12/2026 a pedido da Jessica ("não dá para
ficar toda hora lendo o contexto"). Atualize a seção "Números" e "Achados" sempre que medir de novo.

Skill que usa este arquivo: `.claude/skills/aprimorar-agentes/SKILL.md`.

## Quem é quem (20 agentes em `backend/src/lib/assistente/escritorio.ts`)

| Grupo | Agentes | Usam IA de verdade? |
| --- | --- | --- |
| Conversam com clientes no WhatsApp (SDRs) | **Caroline** (campanhas), **Julio** (base antiga), **Luiz Felipe** (propostas) | Sim, quase todo o gasto de IA |
| Supervisão | **Rafael** (treina, revisa, aprova mensagens, autoriza campanha), Gustavo e Renata (gerentes que "cobram quem erra"), Vitória (CEO) | Rafael sim; os outros quase nada |
| Apoio | Laya (classifica conversas e trava mensagens ruins), Clarice (tira-dúvidas/transcrição), Bia (triagem), Lurdinha (agenda), Helena (pós-venda), Zequinha (campanhas), Marta (gestão), Heitor (prospecção Maps), Mila (CS base), Otávio (implantação) | Pouco |
| Pesquisa e conteúdo | Sofia (setor), Olívia (concorrentes), Joana (informativo) | Raramente |

## O circuito de aprendizado (onde cada coisa fica)

1. **Treinamento** (`treinarAgente`, `backend/src/services/especialista.service.ts`): o Rafael lê até 12 conversas dos
   últimos 14 dias do agente, dá uma **nota de 0 a 10** (`nota_antes`), lista problemas e escreve 6 a 12 regras.
   Grava em `EspecialistaDoc` (tipo `TREINAMENTO`, regras e nota em `fontes`), aprova sozinho e **substitui** a
   instrução anterior que começa com `TREINAMENTO DO RAFAEL` em `AgenteInstrucao` (só a última vale).
2. **Revisão diária** (`revisarConversas`): conversas em que um agente falou nas últimas 24 h. Gera `EspecialistaDoc`
   origem `revisao`, e em `ensinarERetomar`:
   - cada alerta vira `AgenteNota` "Correção na conversa de X" (`de: rafael`, `ref: conversaId`);
   - até 4 lições por dia vão para o mural da equipe (`AgenteNota` para `equipe`, "Lição da revisão").
3. **Aprovação de mensagens** (`backend/src/services/rafael-aprovador.service.ts`): o que fica pendente (primeiro
   contato, retomada ou segurado pela Laya) o Rafael aprova, edita ou descarta em até 2 min (`SdrMensagem`, `decidido_por = 'rafael'`).
   A Laya (`backend/src/lib/laya-guardia.ts`) segura textos com defeito objetivo (repetição, texto cortado, link quebrado).
4. **O que o agente lê na hora de escrever** (`instrucoesPara`, `backend/src/services/agentes-conversa.service.ts`):
   - instruções ativas do agente e da equipe (as 40 mais antigas; hoje há no máximo 7 por agente, então o limite não atrapalha);
   - o **mural** (`muralPara`, `equipe.service.ts`): **só as 10 notas mais recentes dos últimos 7 dias**;
   - as notas sobre aquele cliente (`contextoDaEquipe`, as 6 últimas com o mesmo `ref`).

**Consequência:** lições e correções **vencem em 7 dias** e disputam 10 vagas com todo o resto do mural. A única
memória que dura é a regra do último treino (6 a 12 frases).

## O que é decisão do código, e não da IA (não adianta "treinar")

- **Botões nas retomadas:** colocados pelo motor quando o lead nunca respondeu (`backend/src/services/caroline.service.ts`, `chamariz`, perto da linha 1327).
- **Quando retomar e quantas vezes:** cadência fixa (retomadas, `fila-retomadas`, apresentação com link `apresentacao_retomada`).
- **O que é robô de loja:** `ehRespostaAutomatica` / `soRoboDaLoja` em `backend/src/lib/assistente/sdr.ts` (lista de padrões).
- **Mensagens em sequência:** quem dispara é a rodada do motor; a IA só escreve o texto.

Se o Rafael aponta um desses erros, a correção é **no código** (regra ou trava), nunca mais uma regra no prompt.

## Como medir (sem gravar nada)

```bash
# do computador, na pasta do projeto (comandos de acesso em C:\Users\prosy\CONTEXTO-CRM-COMERCIAL-LOCAL.md)
scp -i ~/.ssh/crm_comercial_vps backend/scripts/medir-aprendizado-agentes.cjs root@comercial.prosystemnet.com:/var/www/comercial-prosystem/backend/x-tmp.cjs
ssh -i ~/.ssh/crm_comercial_vps root@comercial.prosystemnet.com 'cd /var/www/comercial-prosystem/backend && set -a && . ./.env && set +a && node x-tmp.cjs; rm -f x-tmp.cjs' > <scratchpad>/aprendizado.json
```

O JSON traz: `treinamentos` (nota, problemas, regras), `revisoes`, `correcoesPorSemana`, `conversasCorrigidasVariasVezes`,
`decisoesPorAgenteSemana`, `instrucoesAtivas`, `enviosPorSemana`, `sdrLeads`, `usoIa` (chaves `ia.agentes.<dia>`),
`jessicaComAgentes`. Indicadores que importam:

| Indicador | Como ler | Meta |
| --- | --- | --- |
| Nota média do treino por mês (`nota_antes`) | Sobe = aprende | ≥ 6 |
| Mesmo tema de problema em treinos seguidos | Repete = regra no prompt não funcionou | cair para 0 em 2 treinos |
| Descartes do Rafael ÷ mensagens revisadas | Alto = agente escreve mal ou trava errada | < 20% |
| Correções por 100 mensagens enviadas | Cai = melhora | < 5 |
| Conversa corrigida mais de 1 vez | Erro repetido no mesmo cliente | 0 |

Para agrupar problemas em temas, use palavras-chave (repet, seguid/sequência, contexto/histórico, automátic/robô,
insist/recus, nome/gênero, horário/prazo, genéric, suporte, botõ, próximo passo/abandono, campanha/preço).

## Números (medição de 14/12/2026)

- 83 treinos desde 30/09 (Caroline 28, Julio 29, Luiz Felipe 26), 107 revisões, 214 lições, 695 correções em 317 conversas.
- Nota média do treino: Caroline 3,9 (out), 3,6 (nov), 2,8 (dez); Julio 3,5, 2,9, 2,5; Luiz Felipe 3,1, 3,4, 3,0. **Não subiu.**
- Temas que voltam em quase todo treino: Julio "responde a robô de loja" 27 de 29; Luiz Felipe "repete" 25 de 26;
  Caroline "mensagens em sequência sem esperar" 22 de 28. Todos ainda aparecem no último treino.
- Aprovador: das mensagens que vão ao Rafael, ele descarta 92% a 100% (Caroline). De 16 a 18/11 houve laço de 218
  descartes numa só conversa (trava criada em 23/11 em `laya-guardia.ts`).
- Revisão diária de dezembro: quase sempre "0 mal conduzidas", enquanto o treino do mesmo período dá nota 2 a 3.
  A revisão transforma falha da IA em "nenhum problema" (`.catch(() => '{}')`). Rafael teve 235 falhas de IA em 30 dias.
- Uso de IA (30 dias): Caroline 201 mi tokens (US$ 24), Julio 38 mi, Rafael 29 mi, Luiz Felipe 6,6 mi; os outros
  juntos menos de 2 mi. A Jessica conversou com os agentes pelo Escritório só cerca de 20 vezes no total.
- Fila: Caroline com 661 leads AGUARDANDO e 173 na FILA.

Relatório completo: `docs/contexto/relatorios/2026-12-14-aprendizado-dos-agentes.md`.

## Armadilhas

- `registrarAcaoAgente` fica **em memória** (some ao reiniciar). Não serve para medir uso; use `ia.agentes.<dia>`,
  `WhatsappMensagem.enviada_por` e `AgenteNota`.
- `nota_antes` é uma avaliação de IA e varia com a amostra de conversas. Olhe a tendência de vários treinos, não um só.
- Treinos com o mesmo título no mesmo dia arquivam o anterior (por isso há `ARQUIVADO`). Conte todos para medir.
- Correção caindo pode ser revisão falhando, não agente melhorando. Confira `revisoes[].mal` junto com o uso de IA do Rafael.
