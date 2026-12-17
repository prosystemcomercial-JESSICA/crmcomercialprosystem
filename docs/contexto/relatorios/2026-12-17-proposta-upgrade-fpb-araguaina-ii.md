# Proposta de upgrade: FPB Araguaína II (código 1571)

## Pedido
A Jessica mandou o print da tela Suporte da FPB ARAGUAINA II LTDA - EPP (código 1571, Farma Pro, mensalidade R$ 300) e pediu: "Monte a proposta de Upgrade para esse cliente, inclua 80,00 na mensalidade".

## Feito
- Página da proposta publicada (privada até a Jessica compartilhar): https://claude.ai/artifact/U7hzLGhgckQYjJgdak7b7N
  - Farma Pro R$ 300,00 → Farma Plus R$ 380,00 (+ R$ 80,00/mês), vencimento dia 05 mantido, válida até 31/12/2026.
  - Recursos citados só os oficiais do Plus (`docs/comercial/base-conhecimento-comercial.md`, mesma lista de `recursosDoPlus` em `backend/src/lib/assistente/mila-upgrade.ts`): fluxo de caixa, banco e boleto, DRE, Dashboard, metas de funcionário, atenção farmacêutica, manipulação.
  - Contato: Jessica Cardoso, telefone comercial fixo das propostas.
- Nada mudou no código nem no banco. A proposta **não** foi lançada em Propostas Comerciais do CRM.

## Verificado
- Leitura em produção (só SELECT): o cliente existe em `Cliente` (código 1571, plano Farma Pro, `mensalidade_base` 300, situação ATIVA, entrada 02/03/2018, `apresentou_plus` 0). Não havia proposta de upgrade anterior em `PropostaComercial`.
- Página publicada com sucesso. Não verificada a aparência no celular.

## Decisões e porquês
- Proposta como página (artifact) e não em Propostas Comerciais: o modelo público de proposta do CRM é de venda nova (implantação, parcelas), e não mostra o "de/para" de um upgrade.
- Sem taxa de implantação na página: a Jessica não informou valor; não foi inventado.

## Pendente
- Jessica: compartilhar o link com a cliente (botão Share da página) ou pedir PDF/WhatsApp.
- Jessica: dizer se há taxa de ativação do Plus; se houver, incluir na página.
- Quando a cliente aceitar: mudar plano e mensalidade no cadastro e lançar a venda adicional/comissão (15% venda, como nos upgrades Prime e Campo Grande).

## Próxima sessão
Se a cliente aceitar, abrir a ficha do cliente 1571 no CRM e registrar o upgrade; para mudar a página, publicar de novo o mesmo artifact (URL acima).
