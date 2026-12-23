# Cópia dos clientes e contatos do sistema de suporte (cartão #175), 23/12/2026

**Pedido da Jessica:** copiar do crm.prosystemnet.com a lista de clientes ativos e inativos com todas as informações e
todos os contatos, sem tirar nada de lá, e completar o Comercial sem duplicar. Pode criar campos no Comercial.
**Regra nova:** o crm.prosystemnet.com (outro SaaS na mesma VPS) é proibido de mexer em qualquer sentido. Só foi lido.

**Decisões dela:** os dados do suporte são os mais corretos e substituem os do Comercial (inclusive a mensalidade); a
situação ativo/inativo segue o suporte; nada duplicado.

## Como foi feito

1. **Leitura do suporte** com `backend/scripts/exportar-clientes-suporte.sh`: sessão MySQL só leitura, só `SELECT`, sem
   os registros apagados. Resultado: 1.479 empresas e 1.371 contatos, gravados em `/root/copia-crm-suporte`, uma pasta do
   Comercial. As senhas do sistema Mega não foram copiadas.
2. **Campos novos** no Comercial: em `Cliente`, código do suporte, situação no suporte, rede, tipo de rede, máquinas,
   data de implantação, telefone do dono, supervisor da loja e telefone, WhatsApp do boleto, observações do suporte e
   data da cópia. Em `ContatoCliente`: WhatsApp, papel, observações e as 4 permissões. Antes disso foi feito o backup
   `/root/backups-deploy/pre-alter-suporte-20261223-183029.sql.gz` (771 MB, conferido). Depois, deploy do `e52846fd`.
3. **Cópia** com `backend/scripts/copiar-clientes-suporte.cjs --gravar`. O backup dos 1.463 clientes alterados está em
   `/root/backups/copia-suporte-antes-2026-12-23T18-36-43-949Z.json`.

## Resultado

| | Quantidade |
| --- | --- |
| Clientes atualizados com os dados do suporte | 1.463 |
| Clientes novos (só existiam no suporte; 8 ativos, 7 inativos) | 15 |
| Contatos novos (origem "suporte") / contatos atualizados | 1.308 / 3 |
| Códigos do ERP preenchidos (estavam vazios) | 900 |
| Situação trocada para seguir o suporte (7 desativados, 2 reativados) | 9 |
| CNPJ trocado com registro no histórico (Redeshopfarma Filial 5, Lagunafarma) | 2 |
| **Depois:** total de clientes / ativos / inativos | 1.481 / 522 / 959 |
| CNPJ repetido no Comercial depois da cópia | 0 |

- Os 522 ativos são os 519 do suporte mais 3 que só existem no Comercial (I Mendes, Avant Fiscal e Ronaira). Esses 3
  não foram mexidos.
- **Farmácia Viva Mais** tem dois cadastros no suporte com o mesmo CNPJ (2116 antigo, desligado; 2231 novo, ativo).
  Ficou um só cliente no Comercial, com os dados do ativo e os contatos dos dois.
- Os outros 63 contatos do suporte eram números repetidos na mesma loja e não foram duplicados.
- Não foram copiados: e-mails de teste (`mail-tester.com`), "filiais" (é 1 em todas as empresas, valor padrão) e
  segmento (o Comercial usa outra lista; só seria preenchido se estivesse vazio, e o suporte só tem 8).
- Nenhum contato do Comercial foi apagado e nenhuma mensagem foi enviada.
- Cada cliente alterado tem na linha do tempo o evento "Cadastro atualizado com os dados do sistema de suporte", com cada
  campo antes → depois (1.487 eventos).
- Uma nova prévia depois da gravação deu 0 mudanças. Rodar de novo não duplica nada.

## Na tela

Ficha do cliente: bloco **Dados do sistema de suporte**. Aba Contatos: selo "suporte", e-mail, permissões e observações.

## Para repetir no futuro

No servidor: `bash backend/scripts/exportar-clientes-suporte.sh`, depois `node scripts/copiar-clientes-suporte.cjs`
(prévia) e `--gravar`. O casamento pelo código do suporte evita duplicar.
