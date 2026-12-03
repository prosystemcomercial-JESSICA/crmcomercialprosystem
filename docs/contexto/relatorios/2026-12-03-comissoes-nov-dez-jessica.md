# 03/12/2026 · Comissões da Jessica de novembro e dezembro (R$ 910,00, pagas)

## Pedido
A Jessica pediu "preciso enviar meu relatório de comissão", de novembro e dezembro. Depois mandou a planilha dela (12 itens, R$ 910,00) e pediu "FAÇA ESSE RELATÓRIO PARA MIM", "coloque como pago hoje 03/12" e "coloque tudo como pago". Também perguntou qual é a previsão para o próximo mês.

## Feito
- Relatório publicado em https://claude.ai/artifact/PEent7H2bwzfRNaD8Nv1wN, no mesmo modelo do de 03/11, com o selo "PAGO em 03/12/2026". O link é privado até ela compartilhar.
- Mudanças em produção estão detalhadas no `docs/contexto/ESTADO.md` (entrada de 03/12/2026):
  - 5 comissões existentes passaram para PAGA, 3 delas com o valor ajustado para o da planilha;
  - 11 comissões `MANUAL` foram criadas já pagas;
  - o centro de custos recebeu 16 lançamentos, competência 12/2026.
- O backup está em `/root/backups/comissoes-baixa-2026-12-03-113104.sql`. O SQL aplicado ficou na VPS, em `/root/baixa-comissoes-2026-12-03.sql`.

## Verificado
- Depois do COMMIT, as comissões pagas com `mes_pagamento` 2026-12 somam 16 registros e R$ 910,00. Os lançamentos de competência 12/2026 somam os mesmos 16 registros e R$ 910,00.
- Não foi verificado nas telas de Comissões e Centro de Custos do CRM.

## Decisões e porquês
- Os valores da planilha da Jessica prevalecem sobre os do CRM: Campo Grande ficou em R$ 70,00 e Sara Lauriano em R$ 290,00. Usamos 20% no total, separados em 15% de venda e 5% de supervisão, como no relatório de 03/11.
- A Norte Sul 2176 e a Vila Rubim 1174 já tinham sido pagas em 03/11. A Jessica foi avisada antes e mandou pagar tudo. Por isso foram criadas comissões novas, e as pagas em 03/11 não foram alteradas.
- As indicações Imendes foram criadas como `MANUAL`. A comissão de instalação da Goianésia 1, que estava PENDENTE, não foi alterada.

## Pendente
- **Jessica:** confirmar se a Norte Sul 2176 e a Vila Rubim 1174 são serviços novos ou repetição. Se forem repetição, foram R$ 160,00 pagos em dobro.
- **Jessica:** decidir o que fazer com cerca de 70 comissões antigas, de 02 a 08/2026. Elas aparecem como APROVADA/A_RECEBER, mas a venda adicional já está "LANCADO"; provavelmente foram pagas sem baixa. Enquanto estiverem em aberto, distorcem a previsão.
- **Técnico (vem de 03/11):** a `sincronizarLancamentosDeComissao` não está gerando os lançamentos.

## Próxima sessão
Para o próximo relatório, ler as comissões em aberto do usuário `d99bc07f-…` e cruzar com a planilha dela. Em seguida, fazer o backup, marcar como PAGA, criar as que faltam e lançar no centro de custos com `origem_id`, usando o mesmo SQL de `/root/baixa-comissoes-2026-12-03.sql` como modelo. Skills: `relatorio-final`.
