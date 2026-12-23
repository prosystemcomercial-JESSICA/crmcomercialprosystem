# Menu enxuto: 3 painéis com abas e Leads num item só (23/12/2026)

Cartão #151 do Satelis Central: "[Painéis] 47 itens no menu e 10 painéis que se repetem: consolidar por perfil".

## Pedido

O menu (`frontend/components/dashboard/DashboardLayout.tsx`) tinha 47 itens: Painel do CEO, Radar Comercial, Painel da
IA, Desempenho, Indicadores do CEO, Relatório Comercial, Análise Comercial, Previsão, Ciclo de Vendas, Analista e LTV.
Cross-sell aparecia 2 vezes e Leads ocupava 3 telas. Proposta do cartão: "3 painéis (Comercial, Clientes/CS,
Diretoria) com filtros, e o menu mostra só o que cada perfil usa".

## Feito

- **`frontend/lib/menu-paineis.ts` (novo):** as regras do menu num lugar só, sem React.
  - Contém os cargos, o `CEO_VISIVEL` e a função `itemLiberado`.
  - Define os 4 painéis (`PAINEL_COMERCIAL`, `PAINEL_CLIENTES`, `PAINEL_DIRETORIA`, `PAINEL_LEADS`).
  - `itemDoPainel` diz como cada painel aparece no menu para a pessoa logada; `painelDaRota` diz a que painel pertence
    a tela aberta.
- **`frontend/components/dashboard/AbasDoPainel.tsx` (novo):** a barra de abas no topo das telas de cada painel, feita
  de links para as telas que já existiam.
- **`DashboardLayout.tsx`:**
  - o grupo Painéis tem só 3 entradas, e Leads virou uma entrada só;
  - "Cross-sell & Up-sell" e "Relatório Comercial" saíram do menu;
  - os grupos "Análises & TV" e "Metas & Financeiro" acabaram, e o que sobrou ficou em "Metas & Comissões";
  - Alertas foi para Atendimento & IA;
  - a barra de abas entra antes do conteúdo de cada página.
- **`SidebarMenu.tsx`, `mobile/AppIOS.tsx` e `lib/use-menu-groups.ts`:** o item do painel fica marcado como atual em
  qualquer uma das suas abas (`rotas`).
- **Documentação:** os seis documentos de `docs/produto/`, `docs/comercial/manual-de-uso-assistente.md`,
  `docs/comercial/novidades-crm.html` e `docs/contexto/ESTADO.md`. Todos ganharam a seção de 23/12/2026, cartão #151.
- O commit está no ramo `menu-151`, levado para o `main` (o hash aparece no `git log`).

## Verificado

- `npx tsc --noEmit -p .` no frontend: **0 erros** no projeto inteiro.
- `next build` do frontend: **ok** (código 0, todas as rotas geradas).
- Roteiro com `assert`, rodado com `npx tsx` (fora do repositório), cobrindo cada cargo: ADMIN, SUPERVISAO_COMERCIAL,
  CEO, VENDEDOR, SDR, SUPERVISAO_TECNICA e TECNICO_SUPORTE, além da liberação manual de módulo. Todos passaram.
  - Cada cargo vê as mesmas telas de antes.
  - A conta do CEO não ganhou nenhuma tela de edição.
  - Quem tinha "Relatórios Comerciais" liberado continua chegando ao Painel do CEO.
- No ESLint, a única novidade eram dois avisos meus (um ícone sem uso e um `any`), já corrigidos. Os demais avisos
  desses arquivos são antigos.
- **Não verificado:**
  - a tela aberta no navegador (o CRM local precisa do backend e do banco);
  - produção, porque **não houve deploy**.

## Decisões e porquês

- **Abas por link, em vez de juntar as telas num componente só.** Cada tela tem a sua carga de dados, os seus filtros
  e a sua checagem de login. Juntá-las seria reescrever cerca de 10 telas, e o CLAUDE.md pede para "agregar, não
  bagunçar". Assim nenhum endereço muda, e os links do WhatsApp de sexta (`/analista`), os favoritos e as TVs
  continuam funcionando.
- **Painel com uma aba só aparece como item simples, com o nome da própria tela.** Uma barra de uma aba só não ajuda.
  Por isso o SDR vê "Funil do SDR" e "Meu desempenho".
- **As TVs abrem em outra aba do navegador** e nunca são a aba de entrada do painel, porque ocupam a tela inteira e
  não têm o menu.
- **As telas de trabalho continuam no menu.** Cross-sell (`/indicacoes`), Ativos, Churn e Comissões não são painéis de
  leitura.
- **O conteúdo do Painel da Diretoria não mudou.** Ele é do cartão #152.

## Pendente

- **Deploy (Jessica aprova):** a produção está em `e14b64f8` (entregas de 22/12, cartão #162). O próximo deploy leva
  este commit e os outros de 23/12 (#32 rotas de Indicação, #128 NPS por e-mail, CI). Use
  `backend/scripts/deploy-vps.sh <commit>`. Este cartão não muda o banco; confira os outros antes.
- **Depois do deploy:** entrar com cada perfil (Admin, Vendedor, SDR e CEO) e conferir o menu e a barra de abas.
- **Cartão #152:** números novos do Painel da Diretoria. **Cartão #153:** padronizar os gráficos.

## Próxima sessão

Com a aprovação da Jessica, publique o `main` com `deploy-vps.sh`, seguindo o arquivo local de acessos. Depois
confira o menu em produção com cada perfil. Skills
sugeridas: `satelis-central` (marcar os cartões) e `relatorio-final`.
