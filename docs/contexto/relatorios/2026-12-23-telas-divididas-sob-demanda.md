# Telas grandes divididas e carregadas sob demanda (23/12/2026, cartão #155)

## Pedido

Cartão #155 do Satelis Central ("[Técnico] Telas enormes deixam o CRM lento e difícil de manter"), da auditoria de 22/12: "Arquivos de tela com milhares de linhas: leads/page.tsx 3.005, components/implantacao/Portal.tsx 2.955, portal-tecnico/page.tsx 2.519, agenda 2.274, propostas-comerciais 2.154, indicacoes 2.050. Dividir em componentes e carregar sob demanda; melhora velocidade, principalmente no celular."

## Feito

- As seis telas foram divididas em partes e as janelas, gavetas e abas que não aparecem de início passaram a ser baixadas só quando abertas (`next/dynamic` com `ssr: false`). O código movido é o mesmo: nenhuma regra, texto ou chamada mudou de lugar na lógica. Lista completa do que ficou em cada arquivo: `docs/produto/02-TRD.md`, seção "Telas grandes divididas em partes carregadas sob demanda".
- Arquivos novos: `components/ui/CarregandoParte.tsx` (aviso "Abrindo…"/"Carregando…"); `components/implantacao/portal/*` (11 arquivos; `Portal.tsx` só reexporta); `app/portal-tecnico/_abas/*` (6 abas, `comum.tsx`, `useTecnicos.ts`); `app/leads/_partes/*`, `app/agenda/_partes/*`, `app/propostas-comerciais/_partes/*`, `app/indicacoes/_partes/*`.
- `app/escritorio/page.tsx` passou a importar as configurações do portal sob demanda (ganhou −31% junto).
- Portal Técnico: ao abrir, não chama mais `getImplantacoes`, `getOnboardings`, `getSolicitacoes` e `getTecnicosImplantacao`; só a aba que usa.
- Teste de tela novo: `frontend/e2e/telas-divididas.spec.ts` + `frontend/playwright.telas.config.ts` (API simulada, nomes fictícios; sobe `next start` na porta 3102, ou usa `TELAS_BASE_URL`).
- Documentos: os seis de `docs/produto/`, `docs/comercial/manual-de-uso-assistente.md`, `docs/comercial/novidades-crm.html` e `docs/contexto/ESTADO.md`.

| Tela | JS ao abrir (gzip) antes | depois |
| --- | --- | --- |
| Indicações | 232 KB | 96 KB (−59%) |
| Portal Técnico | 162 KB | 86 KB (−47%) |
| Escritório | 204 KB | 141 KB (−31%) |
| Leads | 116 KB | 104 KB (−10%) |
| Agenda | 101 KB | 93 KB (−8%) |
| Propostas Comerciais | 105 KB | 100 KB (−6%) |

Medido nas compilações de produção do commit publicado `e9a5a162` (cópia temporária em `C:\Users\prosy\crm-base-155`, apagada no fim) e da versão nova, somando os arquivos de entrada de cada página (`page_client-reference-manifest.js`).

## Verificado

- `npx tsc --noEmit -p .` no frontend: 0 erros antes e 0 depois.
- `npx next build`: ok (a primeira tentativa falhou porque o Turbopack exige as opções do `next/dynamic` escritas na própria chamada; corrigido).
- Teste de tela `telas-divididas.spec.ts`, rodado nas duas versões (publicada na porta 3103, nova na 3102):
  - Partes abertas com sucesso na versão nova: Portal Técnico (Quadro, ficha do card, Suporte, Templates, Base de Conhecimento, CSAT, Painel, Configurações, Agenda, Avisos, Demandas, Implantações, Abrir ticket), Leads (funil, painel do lead, novo lead), Agenda (calendário, lista, relatório, nova atividade), Propostas (tela, formulário), Indicações (tela, Vendas, Registrar Venda, Resultado Anual, Dashboard).
  - Erros de JavaScript: só 4, na ficha do card, no Painel, nas Configurações e no Resultado Anual, todos por causa dos dados simulados incompletos, e **os mesmos 4 aparecem na versão publicada**. Nenhum erro novo, nenhum "Carregando…" preso.
  - Não abertos pelo teste: Janelas do funil do gestor (Leads), Concluir atividade (Agenda), Prévia de proposta, Troca de CNPJ (Indicações). Estão cobertos só pela checagem de tipos e pela compilação.
- graphify: `graphify affected "Portal.tsx"` mostrou só `escritorio/page.tsx` e `portal-tecnico/page.tsx` como dependentes; os dois foram ajustados.
- **Não verificado:** o uso real em produção com dados de verdade e no celular de um técnico (o teste usa dados simulados). Deploy: ver o fim desta seção.
- **Deploy na VPS: não feito.** O commit `ebd5f471` está no `main` do GitHub, mas o comando de deploy (`deploy-vps.sh ebd5f471`) foi bloqueado pela proteção da sessão e espera a autorização da Jessica. Até lá, a produção continua com as telas antigas.

## Decisões e porquês

- **Ferramentas pelo compilador, não à mão:** os blocos foram movidos por scripts que usam o compilador do TypeScript para saber o que cada trecho usa (o que vai junto e o que vira propriedade). Mover 15 mil linhas à mão daria espaço para erro de digitação; assim o texto do código é o mesmo e a checagem de tipos confere as ligações.
- **O estado que só a parte usa foi junto; o resto virou propriedade tipada.** Não juntei estado em contexto nem reescrevi lógica, para não mudar comportamento. Efeito colateral aceito: ao sair e voltar de algumas abas (busca da Base de Conhecimento, vista do CSAT, filtros do Relatório da Agenda), o que estava digitado recomeça do zero.
- **O que aparece de início continua carregando de início** (funil de Leads, calendário da Agenda, aba Serviços de Indicações, Início do Portal Técnico), para não trocar a primeira tela por um "Carregando…".
- **Bloco antigo do onboarding** (já desligado na página, condição impossível) foi preservado desligado em `AbaImplantacoes.tsx`, em vez de apagado.
- **Commit montado só com o que é desta tarefa:** a pasta tinha mudanças pendentes de outra sessão no backend, no `PainelHeitor.tsx`, no `api-client.ts` e nos mesmos documentos (inclusive trechos que apagam seções já publicadas). Os documentos do commit são a versão publicada + o texto desta tarefa (índice temporário do git); as mudanças da outra sessão ficaram como estavam na pasta.

## Pendente

- Jessica: autorizar o deploy de `ebd5f471` (ou rodar `bash /root/deploy-vps.sh ebd5f471` no servidor, como no arquivo local de acessos). Depois, conferir as telas no ar.
- Jessica: abrir as telas no celular e dizer se sentiu diferença; avisar se alguma janela ficar presa em "Abrindo…".
- Ideias (não feitas, sem cartão ainda): dividir por aba o painel do lead (`_partes/PainelLead.tsx`, ~1.000 linhas) e o formulário de proposta (`_partes/FormularioProposta.tsx`, ~820); o Escritório ainda baixa 141 KB ao abrir.

## Próxima sessão

- Para mexer numa dessas telas, comece pelo arquivo da parte (`_partes/` ou `_abas/`), não pela página. Parte nova que só aparece depois de um clique: `dynamic(() => import(...), { ssr: false, loading: carregandoSobreposto })`, com as opções escritas na chamada.
- Para conferir: `cd frontend && npx next build && npx playwright test -c playwright.telas.config.ts`.
- Skills: `graphify`, `satelis-central`.
