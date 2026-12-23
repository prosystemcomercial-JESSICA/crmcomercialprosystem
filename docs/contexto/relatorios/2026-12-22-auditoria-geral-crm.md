# Auditoria geral do CRM e plano para 2027 (22/12/2026)

**Pedido da Jessica:** analisar o CRM inteiro (módulos, fluxos, agentes, aparência, gráficos, portal de implantação,
ficha do cliente, perfis admin/CEO/técnico), pesquisar fora o que mais implementar e criar um cartão no Satelis
Central para cada item.

**O que foi feito:** só leitura. Nenhum código, banco ou configuração mudou. Foram lançados **66 cartões (#93 a #158)**
no Satelis Central, projeto `crm-comercial`, com origem "auditoria geral do CRM 22/12/2026". Cada cartão traz o
problema, o número real de produção e o arquivo/linha.

## Como foi feito

- Fotografia de produção (scripts `.cjs` só de leitura, apagados depois): contagem e último registro de todas as 113
  tabelas, funil, fila dos agentes, números de WhatsApp, propostas, contratos, implantações, NPS, PM2 e log de erro.
- Teste de segurança da API (só leitura, sem gravar nada).
- Leitura do código: ficha do cliente, portal de implantação, portal técnico, menu, gráficos e segurança.
- Base dos agentes: `agentes-escritorio.md` e o relatório de 14/12 (as 8 recomendações ainda não foram feitas).
- Pesquisa externa: CRMs brasileiros (RD Station, Ploomes, PipeRun, Agendor), portais de implantação (Rocketlane,
  GuideCX), plataformas de CS (Gainsight, ChurnZero, Vitally), agentes de IA de vendas no WhatsApp, política da Meta
  para IA (vigente desde 15/01/2026), riscos da API não oficial, painéis de vendas (Salesforce, HubSpot), CRMs abertos
  (Twenty, Atomic CRM), LGPD (Resolução CD/ANPD 15/2024) e skills.sh.

## Achados que pedem ação já

1. **#93, #94, #95 (urgente): achado de segurança grave.** Os detalhes ficam **só nos cartões do Satelis Central** até
   a correção, porque este repositório é público. Depois de corrigir, avaliar com advogado/DPO se é preciso comunicar
   à ANPD (Resolução CD/ANPD 15/2024).
2. **#102:** nenhum número de WhatsApp no rodízio da prospecção (3 e 4 desconectados desde outubro; o 2 conectado mas
   com rodízio desligado).
3. **#99:** Gemini sem crédito e OpenRouter recusando todo dia; o Número 3 pausou por falta de crédito da OpenAI.
4. **#127:** nenhum cliente novo criado na base desde 26/10, apesar de contratos em novembro e dezembro.
5. **#120:** dois campos de etapa no lead; o antigo (`etapa_funil`) deixa 3.463 de 3.519 leads em "Prospecção".

## Números de produção (22/12/2026)

| Item | Valor |
| --- | --- |
| Leads por mês | out 725, nov 258, dez 53 |
| Leads em "Novo lead" nunca trabalhados | 2.532 |
| Contratos (ContratoComercial) | jul 9, ago 1, set 4, out 3, nov 2, dez 1 |
| Fila da Caroline | 659 aguardando, 173 na fila, 38 com erro de envio |
| Atividades registradas | nenhuma desde 10/11 |
| NPS | 231 respostas até 09/10, média 4,7/5, nada depois |
| Clientes ativos sem grupo técnico | 359 de 519 |
| Contatos de clientes cadastrados | 7 |
| Implantações | 11 aguardando instalação, 14 instaladas |
| Tabelas nunca usadas | Ticket, CSAT, Base de Conhecimento, Agenda do técnico, Ocorrências, Anexos, Inventário, Assistida, Pós-venda, Cronômetro, Indicação, Templates, Metas por vendedor, Health score |
| Backup | ok (restauração de 22/12 conferida), mas 770 MB para 43 mil linhas e MEGA desligado |
| Menu | 47 itens, cerca de 10 painéis sobrepostos |

## Cartões por tema

- **Segurança e técnico:** #93, #94, #95, #96, #97, #98, #99, #100, #101, #155
- **WhatsApp e comunicação com clientes:** #102, #103, #104, #105, #106
- **Agentes de IA:** #107 a #119 (inclui as 8 recomendações de 14/12, a fila da Caroline, o Luiz Felipe nas propostas
  expiradas e a qualificação gravada em campos)
- **Funil, leads e propostas:** #120 a #127
- **CS, churn e indicação:** #128 a #134
- **Portal de implantação:** #135 a #144
- **Ficha do cliente:** #145 a #150
- **Painéis, gráficos e experiência:** #151 a #156
- **Plano 2027:** #157, #158

Cartões que já existiam e continuam valendo (não duplicados): #25 a #36 e #77.

## Ordem sugerida para janeiro

1. **Semana 1 (antes de tudo):** #93, #94 e #95 (segurança), #96, #102, #99, #127.
2. **Semana 2:** #120, #121, #117, #107, #110 (dados limpos e agentes sem erro mecânico).
3. **Semanas 3 e 4:** #157 (metas 2027), #152 e #151 (painel da diretoria e menu enxuto), #145/#146 (ficha 360),
   #135/#136/#137 (portal de implantação mais simples) e #128/#133 (NPS e indicação voltando a rodar).
4. **Fevereiro em diante:** #138 (portal do cliente), #103 (API oficial do WhatsApp), #130 (inadimplência), #119/#122
   (qualificação e pontuação), restante.

## Decisões que dependem da Jessica

- Botões nas retomadas (#108); o que fica e o que sai do portal técnico (#137); quais números de WhatsApp ficam (#102);
  metas de 2027 (#157); migrar ou não o número principal para a API oficial (#103); consulta ao advogado sobre a ANPD
  (#93).

## Fontes da pesquisa

- https://www.b2bstack.com.br/compare/ploomes-vs-rd-station-crm · https://www.b2bstack.com.br/compare/piperun-crm-vs-ploomes
- https://rocketlane.com/blogs/customer-onboarding-portal · https://www.g2.com/discussions/rocketlane-vs-guidecx-for-client-portal-features-and-adoption-in-customer-onboarding
- https://pipeline.zoominfo.com/sales/gainsight-vs-churnzero · https://www.vitally.io/post/best-churn-management-software
- https://respond.io/blog/whatsapp-chatbot-policy-2026 · https://techcrunch.com/2025/10/18/whatssapp-changes-its-terms-to-bar-general-purpose-chatbots-from-its-platform/
- https://clint.digital/blog/riscos-whatsapp-nao-oficial-2026 · https://www.socialhub.pro/blog/baileys-wwebjs-venom-bibliotecas-whatsapp-nao-oficial-risco/
- https://www.wati.io/products/astra/blog/ai-sales-agents/ · https://respond.io/blog/best-ai-sales-agents
- https://www.salesforce.com/sales/analytics/sales-dashboard-examples/ · https://blog.hubspot.com/sales/sales-dashboard
- https://marmelab.com/blog/2026/01/09/open-source-crm-benchmark-2026
- https://www.gov.br/anpd/pt-br/assuntos/incidente-de-seguranca
- https://hackceleration.com/pt/labs/melhor/software-para-farmacias
- https://www.skills.sh/louisblythe/sales-skills/customer-onboarding
