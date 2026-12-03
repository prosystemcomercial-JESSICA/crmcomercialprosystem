# 03/12/2026: lead da prospecção que era técnico da Prosystem

## Pedido
A Jessica mandou o print de uma conversa da prospecção. O contato recebeu áudios da Caroline e uma retomada às 14h01 e respondeu que é funcionário da Prosystem, não dono de loja. Ela pediu:
1. uma resposta engraçada ("aqui não tem esquema"), com desculpas e o aviso de que ele sai da lista de leads; escolheu a versão mais longa e mandou enviar;
2. que ele saísse da lista de prospecção, porque é mesmo técnico da Prosystem.

## O que foi feito (produção)
- **Mensagem:** conversa conferida pelo número que a Jessica informou. A mensagem saiu pelo WhatsApp da empresa com o `enviarTexto` do CRM, ficou gravada como saída na conversa e o robô foi desligado nela.
- **Saída da prospecção:** foi usada a mesma rotina do botão Desqualificar (`desqualificarLead` em `whatsapp-vinculo.service.ts`).
  - Lead (origem WhatsApp): `PERDIDO` em status, etapa do funil, etapa comercial e atendimento.
  - Motivo: `FORA_DO_PERFIL: Funcionário da Prosystem (técnico ...), não é dono de loja. Não prospectar.`
  - A rotina também grava o registro em `LeadPerda` e uma observação no lead.
- **Ficha da Caroline (`SdrLead`):** saiu de `HUMANO` e foi para `SEM_INTERESSE`, com `funcionario_prosystem: true`. Em `HUMANO`, a exceção das retomadas ainda permitiria uma segunda mensagem.
- **Conversa:** saiu do funil (`fora_do_funil_em`), sem cadência e com o robô desligado. O lead continua vinculado, para manter o histórico.
- Nada foi apagado e nenhuma atividade foi criada. O número não estava na prospecção do Heitor (`ProspeccaoLocal`).

## Sugestão em aberto
O CRM não confere os números da prospecção contra os telefones da equipe. Uma lista de "não prospectar: equipe Prosystem" evitaria casos como este.

Dados pessoais e ids ficam só em `C:\Users\prosy\CONTEXTO-CRM-COMERCIAL-LOCAL.md`.
