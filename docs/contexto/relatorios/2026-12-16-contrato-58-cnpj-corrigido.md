# 16/12/2026: contrato 58/2026 com o CNPJ correto (Só Remédio, Ji-Paraná/RO)

## Pedido
A Jessica: "O cliente me passou um CNPJ errado, é o Mario Jorge (...) corrija o contrato para que eu possa enviar para ele assinar, procure tudo na conversa no whatsapp, sobre os valores finais que conversamos e forma de pagamento, não inclua a comunicação no contrato de fechamento do sistema, vamos fazer outro aditivo para isso depois." Ela também perguntou se os dados batiam com o Sintegra que o cliente mandou em PDF.

## Feito
- Só dados de produção. Nenhum código mudou.
- O contrato `58/2026` (id `d99-69077482000184`, status GERADO, ainda sem envio à ZapSign) foi atualizado direto no banco por script avulso:
  - **Empresa:** saiu SR JI PARANA 2 LTDA (CNPJ 69.077.482/0001-84). Entrou **FPB JI-PARANA RO COMERCIO DE MEDICAMENTOS LTDA**, fantasia ATACADAO SO REMEDIO, CNPJ **53.120.038/0001-64**, com o endereço do Sintegra/Receita.
  - **Assinante:** o nome ficou completo, como o cliente informou no WhatsApp em 14/12. O CPF e o e-mail não mudaram.
  - **Instalação:** a entrada de R$ 350 + 4x R$ 225 virou **R$ 1.250 = entrada de R$ 350 + 5x R$ 180**. A mensalidade continua R$ 350, com vencimento no dia 20.
- O PDF foi gerado em produção com `gerarContratoPdf`. Uma cópia foi para `C:\Users\prosy\Downloads\Contrato_58_2026 FPB JI-PARANA RO COMERCIO DE MEDICAMENTOS LTDA.pdf`.
- Backup do registro de antes: `/root/backups/contrato-58-2026-antes-cnpj-2026-12-16T11-55-32-152Z.json` na VPS.

## Verificado
- **Sintegra x Receita:** o PDF do Sintegra que o cliente mandou em 11/12, às 21h09, bate com a Receita (BrasilAPI). O CNPJ está ATIVO, é matriz e tem a mesma razão social e o mesmo endereço.
- **PDF novo:** foi lido página por página. O preâmbulo, a cláusula 3.1 (R$ 350), a 3.3 (dia 20), a 3.5 (R$ 350 + 5x R$ 180) e a assinatura estão certos. Nada fala da comunicação.
- **Não verificado:** o "Baixar PDF" pela tela do CRM. Ele usa a mesma função, então deve sair igual.

## Decisões e porquês
- **Como a parcela foi dividida.** No WhatsApp (11/12), o fechamento foi instalação + mão de obra da comunicação: R$ 1.250 + R$ 650 = entrada de R$ 350 + 5x R$ 310. Tirando a comunicação, sobram 5x R$ 180 para o sistema e 5x R$ 130 para a comunicação, que somam os R$ 310 combinados. A Jessica confirmou a divisão.
- **Complemento do endereço.** O "Loja A" foi no campo do número ("299, Loja A"), porque o contrato não tem campo de complemento.
- **CNPJ.** Ficou só com dígitos, no mesmo formato do registro anterior, para não afetar buscas que comparam dígitos.
- **Proposta.** A proposta `d99-69077482000184` não foi alterada e guarda o histórico do aceite.

## Pendente
- **Jessica:** enviar o contrato para assinatura e colar o link no CRM, para ele ir a Enviado p/ assinatura.
- **Jessica:** aditivo da comunicação. Mão de obra de R$ 650 em 5x R$ 130, mais R$ 130 por mês em cada loja. O banco usado é o da loja de Urupá.
- **Jessica decide.** O assinante não aparece no quadro de sócios desse CNPJ na Receita. Ela não respondeu se ele continua assinando, e ficou mantido. O cliente avisou que esse CNPJ deve ser trocado em até 60 dias, e a cláusula 7.3 pede nova contratação quando o CNPJ muda.

## Próxima sessão
Se for montar o aditivo da comunicação, comece pela conversa do WhatsApp `cmwmg0jfl031327c40mdfcunq` e pelo modelo de termo aditivo (ver a entrada de 15/12 no ESTADO.md).
