# 23/12/2026: NPS automático de volta (cartão #128 do Satelis Central)

## Pedido
Cartão #128: "NPS parado desde 09/10: retomar a pesquisa automática". Gatilhos pedidos: 30 dias após a virada, a cada
6 meses e após atendimento técnico. Nota baixa abre caso de risco, nota alta pede indicação.

## O que os dados de produção mostraram (só leitura)
- `PesquisaSatisfacao`: 231 respostas de 17/06 a 09/10, cerca de 50 por mês, a maioria **sem** ligação com a ficha do
  cliente. Era o link `/pesquisa` que o suporte mandava à mão depois de cada atendimento. Parou quando o atendimento foi
  para o CRM de atendimento (em 21/10 a Jessica tirou NPS e Pesquisas do menu daqui).
- Os gatilhos automáticos daqui quase não disparavam: 3 viradas registradas no portal (a última em 25/09), 7 boas-vindas
  da Helena (2 notas, ambas "Ótima") e 3 pesquisas do fim da implantação, 2 delas "sem destino" (demanda sem WhatsApp).
- `CsatSurvey`: nunca usada. Base: 519 clientes ativos, 517 com e-mail (484 endereços diferentes).

## Decisões da Jessica (23/12/2026)
1. A pesquisa **depois do atendimento técnico fica no CRM de atendimento**. A ligação entre os dois sistemas segue no
   cartão #36 (não foi criado cartão novo).
2. A pesquisa **semestral vai por e-mail**, para não arriscar o número de WhatsApp (API não oficial, sem números no
   rodízio, cartão #102).

## O que foi feito (commit `eb2c1a5e`)
- `backend/src/lib/nps-automatico.ts` (puro, 12 testes): convite assinado, quem recebe a semestral, a de 30 dias depois
  da virada, regra da nota alta, e-mail.
- `backend/src/services/nps-automatico.service.ts`: rodada no agendador (dias úteis, das 9h às 18h, até 4 por rodada e 20
  por dia). Primeiro as viradas de 30 a 60 dias fora dos botões do WhatsApp, depois a base para a semestral (um envio por
  e-mail, pula caso de churn aberto e quem saiu).
- Pesquisa do fim da implantação: link com convite e **e-mail quando não há WhatsApp**.
- Botões Ruim/Regular da pesquisa de 30 dias pelo WhatsApp **abrem caso no Churn** (um caso aberto por cliente).
- Tela `/pesquisa`: com convite, a empresa vem preenchida e a resposta cai na ficha certa. Nota alta (score 80+ e nota
  geral 4 ou 5) mostra a **indicação premiada**, que vai para a fila da Caroline. `?sair=1` faz o descadastro.
- Rotas públicas novas em `/publico/pesquisa/` (convite, sair, indicar), protegidas pelo convite.
- **Sem mudança de banco**: marcas `nps.*` em `ConfiguracaoIntegracao`.
- Script: `backend/scripts/nps-automatico.ts` (simulação, `--ligar`, `--desligar`, `--por-dia=N`).
- Documentos: os 6 de `docs/produto/`, o manual, as novidades, `pesquisa-satisfacao-e-nps.md` (seção 9) e `ESTADO.md`.

## Conferência
- Testes: `nps-automatico` 12/12 e `rotas-publicas` 5/5.
- Tipos: frontend sem erros; backend só com os 78 erros antigos, nenhum nos arquivos mexidos.
- Deploy e simulação em produção: ver a seção abaixo.

## Produção
- Primeira tentativa de deploy (`eb2c1a5e`) interrompida sem mexer em nada: o script chegou com quebras de linha do Windows e, depois, vazio. Corrigido tirando as quebras de linha do Windows antes de enviar e copiando em dois passos (primeiro o script, depois o deploy).
- Outra sessão enviou o `2bd5c17b` (cartão #32, rotas antigas de indicações) por cima; a Jessica autorizou publicar os dois juntos. Deploy com backup (771 MB conferido), backend e frontend no ar.
- Conferido em produção: convite inválido 404 (rota pública, sem pedir login), convite válido 200 com a empresa, página `/pesquisa` 200.
- Simulação: **448** clientes receberiam a semestral; nenhuma virada na janela de 30 a 60 dias.
- **Ligado com início em 15/01/2027** (pedido da Jessica), 20 por dia útil: cerca de 23 dias úteis para a primeira volta. A data de início está no commit `4cbcc963`, que foi para produção no deploy do `dca9b233` feito por outra sessão (a Jessica tinha autorizado publicar junto). Ligado às 23/12 com `--ligar --a-partir=2027-01-15 --por-dia=20`: 444 clientes na fila. Prova: a rodada de verdade de 23/12 devolveu 0 envios e nenhuma marca `nps.envio`/`nps.virada`.
- O script de deploy no servidor foi sobrescrito por outra sessão com quebras de linha do Windows (o deploy do `dc3b0f42` falhou por isso). Recoloquei a versão certa; depois ele voltou com um BOM no início, que gera um aviso na linha 1 mas não impede o deploy.

## Pendências
- Pesquisa depois do atendimento técnico: no CRM de atendimento; a ligação entre os sistemas segue no cartão #36.
- Em 15/01/2027: conferir os primeiros envios (log `[NPS]` do `comercial-backend`) e as primeiras respostas com convite.
