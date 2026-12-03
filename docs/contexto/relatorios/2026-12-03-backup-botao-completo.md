# 03/12/2026: backup da tela salvava sem as mensagens do WhatsApp

## Pedido
A Jessica: "Backup DO PROSYSTEM ESTA COM PROBLEMA".

## Feito
- **Diagnóstico (produção, só leitura):**
  - O backup automático do servidor (3h e 14h) está saudável: o último antes da correção foi o de 03/12 às 3h, com 113 tabelas, restauração testada e contagens batendo.
  - A cópia no computador está em dia até 02/12 às 14h. A de 03/12 roda na tarefa das 17h.
  - O problema era o botão **Configurações › Backup › "Fazer backup agora"**. Ele usava o export antigo (`backend/src/lib/backup.ts`, `SELECT *` por tabela), que quebra na `WhatsappMensagem` ("Failed to convert rust String into napi string"). É o mesmo defeito corrigido no backup automático em 23/11, mas ficou no botão.
  - O clique da Jessica de 03/12 às 12h32 gerou `backend/backups-local/backups/2026-12-03T15-32-56` com 112 de 113 tabelas, sem as mensagens. A tela só mostrava "1 erro(s)".
- **Correção (commit `04a4df1c`):**
  - O botão agora dispara o backup completo do servidor (`/usr/local/bin/backup-comercial.sh`) em segundo plano e responde 202.
  - Ele usa a mesma trava `flock` do cron, então o botão e o horário automático nunca rodam juntos.
  - A tela lista os 10 últimos backups reais de `/var/backups-comercial` e mostra avisos de: falha, backup bom com mais de 13 h, MEGA desligado e disco acima de 85%.
  - Arquivos: `backend/src/lib/backup.ts`, `backend/src/routes/backups.ts`, `backend/tests/backup.test.ts`, `frontend/app/configuracoes/page.tsx` e `frontend/lib/api-client.ts` (só os trechos de backup), além dos 6 documentos de `docs/produto/`, do manual e da página de novidades.
- Guia `docs/contexto/backup.md` e `ESTADO.md` atualizados.

## Verificado
- Testes: `tests/backup.test.ts` passou nos 3 casos. O `tsc` do backend e do frontend não acusou erros nos arquivos mexidos.
- Deploy `04a4df1c`:
  - backup do deploy de 517 MB, conferido;
  - banco sem alterações;
  - build ok;
  - backend e frontend online.
  - Apareceu um 502 passageiro logo após o reinício, e em seguida "frontend ok".
- Teste em produção pelo mesmo código do botão:
  - a situação listou 10 backups e o MEGA como não configurado;
  - o disparo retornou `iniciado: true`;
  - um segundo disparo foi recusado ("já existe um backup em andamento");
  - o backup `2026-12-03T15-52-28` terminou OK: dump de 516 MB, 113 tabelas, 40.121 linhas, `_ok` presente, 0 erros.
- **Não verificado:** o clique na tela com o navegador (a API foi testada pelo código, não pela interface).

## Decisões e porquês
- O botão passou a reaproveitar o script do servidor em vez de ganhar um export próprio por lotes. Assim existe um único backup, já conferido, restaurado todo dia e ligado ao MEGA.
- A execução roda em segundo plano porque leva de 1,5 a 4 minutos. Antes a requisição ficava 56 s presa.
- A pasta antiga `backend/backups-local` (cerca de 1,1 GB, com backups incompletos de 05/10 a 03/12) **não foi apagada**. Ela deixou de aparecer na tela, e apagar depende da Jessica.

## Pendente
- **Jessica:** preencher `C:\Users\prosy\mega-backup.env` com o e-mail e a senha do MEGA. Hoje o arquivo continua vazio, e por isso a cópia na nuvem continua desligada (aviso amarelo na tela).
- **Jessica:** autorizar ou não a remoção de `backend/backups-local` no servidor e decidir a limpeza de `/root/backups-deploy`.
- Fora deste CRM: o `/root/scripts/backup_crm_db.sh` (outro sistema no mesmo servidor, `crm-backend`) registra todo dia "Access denied; you need the PROCESS privilege" no mysqldump. Não foi mexido, porque é de outro projeto.

## Próxima sessão
Se a Jessica preencher o MEGA, siga `docs/contexto/backup.md`: copie o arquivo para `/root/segredos/mega.env` e rode `backup-configurar-mega.sh`. Skill sugerida: nenhuma específica.
