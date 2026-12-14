---
name: aprimorar-agentes
description: Avalia e melhora os agentes do Escritório virtual do CRM Comercial (Caroline, Julio, Luiz Felipe, Rafael e os demais). Use quando a Jessica pedir relatório dos treinamentos do Rafael, perguntar se os agentes estão aprendendo ou repetindo erros, quais agentes são mais ou menos usados, ou como deixá-los mais autônomos.
---

# Aprimorar os agentes

1. **Não releia o código para se orientar.** Leia `docs/contexto/agentes-escritorio.md`: lá estão o circuito de
   aprendizado, onde cada dado fica, o que é decisão do código (e não da IA) e os números da última medição.
2. **Meça de novo com dados de produção (só leitura)** usando `backend/scripts/medir-aprendizado-agentes.cjs`, com os
   comandos da seção "Como medir". Salve o JSON no scratchpad, nunca no repositório (tem nomes de clientes).
3. **Compare com a medição anterior** (seção "Números" e o último relatório em `docs/contexto/relatorios/*aprendizado*`):
   nota média do treino por mês, temas repetidos, descartes do aprovador, correções por 100 mensagens, conversas
   corrigidas mais de uma vez, uso de IA por agente.
4. **Antes de propor "mais uma regra para o agente"**, confira se o erro é decisão do código (botões, cadência de
   retomada, detecção de robô de loja, mensagens em sequência). Se for, a correção é no código, com teste.
5. **Escreva o relatório** em `docs/contexto/relatorios/AAAA-MM-DD-aprendizado-dos-agentes.md`, em português simples,
   sem jargão (a Jessica não é técnica). Atualize as seções "Números" e "Achados" de `agentes-escritorio.md` e o `ESTADO.md`.
6. Mudança de código segue as regras do `CLAUDE.md`: os seis documentos de `docs/produto/`, manual, novidades, commit,
   push e deploy com backup.
