# Limpeza dos leads parados em "Novo lead" (23/12/2026, cartão #121)

**Pedido:** cartão #121 do Satelis Central. Separar, sem apagar nada, os leads em "Novo lead" que nunca foram
trabalhados e não devem ser chamados (sem WhatsApp, duplicados, fora do perfil, já clientes). O que sobrar entra na
fila por pontuação.

## O que foi feito

- **Regra:** `backend/src/lib/higiene-leads.ts`, com 13 testes em `tests/higiene-leads.test.ts`.
  - A ordem é: já é cliente → duplicado → sem WhatsApp → fora do perfil.
  - Duplicados são agrupados pelo celular (últimos 8 dígitos) ou pelo CNPJ. Fica o lead já trabalhado; senão, o mais
    completo e, no empate, o mais antigo.
  - Telefone fixo e número falso (99999-9999) não agrupam e contam como sem WhatsApp.
- **Aplicação:** `services/higiene-leads.service.ts` e `scripts/higienizar-leads.ts`. Sem `--gravar`, o script só
  mostra os números. Com `--gravar`, cada lead separado recebe:
  - a etiqueta "Limpeza: <motivo>";
  - uma anotação no histórico;
  - a mudança para a coluna nova "Separados na limpeza" (`SEPARADO_LIMPEZA`).
  Quem já tem a etiqueta não é mexido de novo, então quem foi arrastado de volta fica onde está.
- **Fila do Julio:** `abastecerFila` (`caroline.service.ts`) não chama os separados. Os demais leads abertos entram na
  ordem da pontuação de 0 a 100: perfil, celular, CNPJ, ES, origem e recência. A temperatura vinda de planilha
  importada não conta. Os qualificados sem vendedora continuam na frente.
- **Painéis:** os separados saem da contagem de leads ativos (`leads-resumo.ts`, `dashboard-comercial.ts`).
- **Banco:** sem mudança de estrutura. O script cria uma coluna do quadro, 4 etiquetas e as marcações.

## Simulação em produção (só leitura, 23/12/2026)

| Item | Leads |
| --- | --- |
| Em "Novo lead" (status NOVO) | 2.380 |
| Já trabalhados (agente, atividade, proposta, anotação ou SDR) | 441 |
| **Nunca trabalhados (analisados)** | **1.939** |
| Duplicados (a planilha de marketing foi importada duas vezes) | 514 |
| Sem WhatsApp (500 sem telefone; o resto fixo, inválido ou falso) | 584 |
| Fora do perfil (varejo, roupas) | 4 |
| Já clientes | 0 |
| **Ficam em "Novo lead" e entram na fila por pontuação** | **837** |

- O número 2.532 da auditoria contava todos os leads em "Novo lead".
- A pontuação dos 837 que ficam: 3 de 70 a 100, 5 de 50 a 69 e 829 de 30 a 49. Quase todos são da planilha
  importada em 2025, por isso as notas ficam parecidas. A pontuação única com a conversa (cartão #122) vai separar
  melhor.

## Situação

- Commit `b5b5ac2f` no `main` do GitHub, montado sobre o `origin/main` com índice temporário. O `main` local tinha
  commits de outra sessão ainda não enviados (#93), que não foram mexidos.
- **Falta (depende da Jessica):**
  1. Publicar na VPS: `bash /root/deploy-vps.sh b5b5ac2f`. O pedido de deploy foi bloqueado pela proteção de ações
     automáticas desta sessão.
  2. Gravar a limpeza: `cd /var/www/comercial-prosystem/backend && set -a && . ./.env && set +a && npx tsx
     scripts/higienizar-leads.ts --gravar`. Isso separa cerca de 1.100 leads, sem apagar nenhum.
- **Achado de passagem:** `ehClienteAtivo` (`caroline.service.ts`) lê `Cliente.status`, que não existe (o campo é
  `situacao`). Por isso, cliente inativo conta como ativo para os agentes. A limpeza usa `situacao`.

## Gravação (23/12/2026, autorizada pela Jessica)

- 1.102 separados: 1 já cliente, 514 duplicados, 583 sem WhatsApp e 4 fora do perfil. Cada um tem etiqueta e anotação no histórico. 1.278 ficaram em "Novo lead".
- Nenhum lead apagado. Os 160 com exclusão lógica são de antes.
- Cópia das etapas de antes: `/root/backups-deploy/leads-novo-antes-limpeza-121.json` (servidor).
- Defeito achado na conferência e corrigido: numa segunda rodada, o lead que ficou viraria duplicado do que saiu. Agora quem já foi separado fica fora da busca de duplicados. A simulação de uma nova rodada separa 0.
