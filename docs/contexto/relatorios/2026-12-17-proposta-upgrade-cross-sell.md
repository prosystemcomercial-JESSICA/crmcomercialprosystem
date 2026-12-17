# Proposta de upgrade padronizada em Cross-sell › Vendas

## Pedido
Depois da proposta avulsa da FPB Araguaína II (relatório `2026-12-17-proposta-upgrade-fpb-araguaina-ii.md`), a Jessica pediu: "padronizar isso, com uma proposta bem elaborada, mostrando os benefícios de mudar de plano de Pro para Plus, mais controle, mais previsibilidade, gráficos visuais, painéis de Dashboard [...] com o nosso design system, para que a produção seja dentro do CRM, com um link e a prévia da proposta para enviar para o cliente". Ela também disse: "Cobramos o valor da mão de obra que pode ser parcelado e o acréscimo na mensalidade", "Pode ser lá em Cross sell e up sell, lá nas vendas", e mandou benefícios ("Leitor biométrico (chega de senhas perdidas) melhora a auditoria e segurança financeira") e 5 links de vídeo do canal da Prosystem.

## Feito
- Regras puras em `backend/src/lib/proposta-upgrade.ts`:
  - link assinado (id da venda + HMAC com `JWT_SECRET`, sem coluna nova);
  - benefícios "Hoje → Com o plano novo" por degrau, só da tabela oficial mais os que a Jessica passou;
  - comparativo;
  - vídeos;
  - mão de obra com entrada e parcelas;
  - dados públicos da página.
- Rotas em `backend/src/routes/vendas-adicionais.ts`:
  - `GET /vendas-adicionais/:id/proposta-upgrade`, com login, devolve o link e a mensagem de WhatsApp;
  - `GET /proposta-upgrade/:token`, público.
- Página do cliente: `frontend/app/u/[...token]/route.ts` + `frontend/lib/proposta-upgrade-html.ts`, no design system da proposta comercial (`app/p`).
- Botão **🔗 Proposta** nas vendas de Upgrade (`frontend/app/indicacoes/page.tsx`), que abre `frontend/components/crosssell/PropostaUpgradeModal.tsx` (prévia, copiar mensagem, copiar link, abrir).
- Documentos de produto, manual e novidades: seção "Proposta de upgrade de plano" de 17/12/2026.

## Verificado
- `vitest tests/proposta-upgrade.test.ts`: 8/8.
- `tsc` do backend: sem erro nos arquivos novos. Os 3 erros que aparecem em `vendas-adicionais.ts` já existiam (linhas que esta tarefa não mexeu).
- `tsc` do frontend: sem erro nos arquivos novos.
- Prévia gerada localmente com os dados da FPB Araguaína II (mão de obra de exemplo, R$ 500 em 2x) e print em 1280 px e 400 px. No celular, a seta girada virava uma faixa; corrigido (não refeito o print depois da correção).
- nginx de produção: `/u/` vai para o frontend, e o frontend chama a API por `/api`.
- Deploy: ver ESTADO.md (entrada de 17/12/2026).

## Decisões e porquês
- **Página nova (`/u`), e não a de Propostas Comerciais (`/p`):** a `/p` é slides de venda nova (implantação, escolha de plano). O upgrade precisa de "de → para", de problemas resolvidos e de mão de obra.
- **Token HMAC em vez de coluna `public_token`:** evita mudança de banco no deploy. A contrapartida é que o link não pode ser revogado sozinho; cancelar a venda mostra "proposta cancelada".
- **Benefícios sem fonte oficial** entraram como Plus, porque a Jessica os mandou e o comparativo da proposta comercial já os tratava como Plus: leitor biométrico, perda de vendas e uso contínuo. Uso contínuo aparece só na linha Farma.
- **Painel do Dashboard marcado como ilustração:** nenhum número da loja é inventado.
- **Sem botão de aceite na página:** o aceite é pelo WhatsApp da vendedora, e a confirmação segue o fluxo atual da venda.

## Pendente
- Jessica: conferir a primeira proposta real e mandar mais benefícios (ela disse que vai passando).
- Jessica: confirmar se "Clientes de uso contínuo" é mesmo exclusivo do Plus.
- Para a venda da FPB Araguaína II virar proposta: registrar a venda Upgrade de plano (Pro → Plus, + R$ 80, valor da mão de obra e parcelas, que ela ainda não informou).
- Ideias, sem pedido: aviso quando o cliente abrir o link; aceite com nome e CPF na página; termo aditivo do upgrade.

## Próxima sessão
- Benefício novo: acrescentar em `DE_PLUS_COMUM`, `DE_PLUS_FARMA` ou `DE_PLUS_LOJA`, e em `comparativo()` de `backend/src/lib/proposta-upgrade.ts`.
- Vídeo novo: acrescentar em `VIDEOS`.
- Depois: teste, `graphify update .`, deploy com `backend/scripts/deploy-vps.sh <commit>`.
