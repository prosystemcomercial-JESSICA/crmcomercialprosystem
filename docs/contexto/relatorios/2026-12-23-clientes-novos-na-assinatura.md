# 23/12/2026: cliente novo entra na base na assinatura do contrato (cartão #127)

## Pedido

Cartão #127 do Satelis Central: "[Base] Nenhum cliente novo entrou na base desde 26/10". Houve contratos em novembro (2)
e dezembro (1). Conferir se o contrato assinado/instalação cria o cliente ou se a importação do ERP parou.

## Feito

- **Causa (consulta só de leitura em produção):** o `Cliente` só nascia pelo botão "Gerar cadastro do cliente no CRM"
  do contrato assinado, usado uma vez (55/2026, 26/10). A importação do ERP foi uma planilha única (27/08, 1.465
  clientes), não uma rotina que parou. Ficaram sem cadastro os contratos assinados 51/2026 (FarmaVocê Santa Maria, já
  instalado), 56 (Farmácia Econômica / Garcia e Peron), 57 (Estação Raiz) e 58 (Atacadão Só Remédio). As implantações
  deles também estavam sem `cliente_id`.
- **Correção:**
  - `backend/src/services/contrato-cliente.service.ts` (`gerarClienteDoContrato`, `desativarClienteDoRecuo`) e
    `backend/src/lib/cliente-do-contrato.ts` (regras puras).
  - Em `aplicarAssinatura` (`routes/contratos-comerciais.ts`), o cadastro é gerado depois da implantação, só para
    contrato NOVO, e o contrato e a implantação são ligados a ele.
  - O recuo deixa INATIVA só o cadastro que nasceu do contrato.
  - Importação do ERP (`routes/clientes.ts`): um código novo cujo CNPJ é de cliente sem código completa esse cadastro.
  - Tela de Contratos: botões "Abrir ficha" e "Completar cadastro".
- **Recuperação:** `backend/scripts/clientes-dos-contratos-assinados.ts` (sem `--gravar`, só simula).
- Documentos: os 6 de `docs/produto/`, o manual do assistente, as novidades e o `ESTADO.md`.

## Verificado

- `npx vitest run tests/cliente-do-contrato.test.ts`: 6/6.
- `tsc` sem erros nos arquivos novos. Os erros que aparecem em `clientes.ts` e `contratos-comerciais.ts` são antigos
  (`$queryRawUnsafe`), em linhas que não mudaram.
- Deploy em produção do 72e4475b (backup do banco de 771 MB conferido, banco sem alterações, build ok, site e API
  respondendo). O 72e4475b só duplicava os textos dos documentos; o código já estava na ponta da main, no dc3b0f42. A
  duplicação foi desfeita no commit seguinte.
- **Recuperação (simulação em produção):** 13 contratos assinados sem `cliente_id`.
  - 12 deles já tinham cadastro e só precisavam ser ligados.
  - Os cadastros de 51, 56 e 58 vieram no mesmo dia, pelo #175 da outra sessão (cópia do sistema de suporte, com
    código).
  - Só a Estação Raiz (57/2026) ganha cadastro novo.
  - A recuperação preenche só campos vazios, para não trocar plano e mensalidade atuais por valores de contratos de
    junho.

## Decisões e porquês

- **Cadastro ATIVA na assinatura, não na instalação:** é o mesmo que o botão manual já fazia. Também cobre o contrato
  51, que foi instalado sem que ninguém mudasse nada. O "cliente desde" é a data da assinatura.
- **Nada de mudança no banco:** o vínculo usa o `cliente_id` que já existe no contrato e na implantação.
- **Recuo:** o cadastro fica INATIVA com o motivo "Não chegou a usar", e nada é apagado.
- **Cliente antigo:** quando o contrato bate com um cliente que já existe, ele só é ligado, sem ser reativado.
  - Se um cliente INATIVO voltar com contrato novo, a reativação continua sendo feita à mão.
- **Importação do ERP:** o ajuste por CNPJ só vale para cliente sem código, para nunca juntar dois clientes com códigos
  diferentes.

## Pendente

- **Jessica:** informar o código do ERP da Estação Raiz (Contratos › 57/2026 › Completar cadastro).

## Próxima sessão

Abrir Contratos e conferir que os contratos 51, 56, 57 e 58 mostram "Cliente já está na base". No primeiro contrato
assinado depois de 23/12, conferir que o cliente apareceu sozinho. Skill sugerida:
`satelis-central` para os próximos cartões da auditoria (#120, #128).
