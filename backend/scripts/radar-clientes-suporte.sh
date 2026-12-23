#!/bin/bash
# Radar diário de clientes (pedido da Jessica, 23/12/2026): uma vez por dia, lê os clientes e contatos do sistema de
# suporte (crm.prosystemnet.com) SÓ LENDO e atualiza o Comercial sem duplicar (mesma cópia da correção de 23/12).
# Também copia a saúde da fila de cada grupo técnico (tabela SaudeFilaSuporte, tela /saude-fila).
# Roda pelo cron do root no servidor (horário em /etc/cron.d/comercial-radar-clientes). Log: /var/log/comercial-radar-clientes.log
# Se a leitura vier estranha ou a mudança for grande demais, a trava do copiar-clientes-suporte.cjs não grava nada e
# a gestão recebe um aviso no WhatsApp/celular.
set -o pipefail
APP=/var/www/comercial-prosystem/backend
PASTA=/root/copia-crm-suporte
exec 9>/tmp/comercial-radar-clientes.lock
flock -n 9 || { echo "$(date -Is) já está rodando"; exit 0; }
cd "$APP" || exit 1
set -a; . ./.env; set +a
aviso() { npx tsx scripts/avisar-gestao.ts "$1" >/dev/null 2>&1 || echo "$(date -Is) aviso não enviado"; }

echo "=== $(date -Is) radar de clientes"
if ! bash scripts/exportar-clientes-suporte.sh "$PASTA"; then
  echo "leitura do suporte falhou: nada gravado"
  aviso "⚠️ *Radar de clientes não rodou hoje*
A leitura dos clientes no crm.prosystemnet.com falhou. Nada foi alterado no Comercial. Veja /var/log/comercial-radar-clientes.log no servidor."
  exit 1
fi
SAIDA=$(node scripts/copiar-clientes-suporte.cjs "$PASTA" --gravar 2>&1); COD=$?
echo "$SAIDA"
if [ $COD -eq 3 ]; then
  aviso "⚠️ *Radar de clientes segurou a gravação de hoje*
$(echo "$SAIDA" | grep '^TRAVA' | cut -c1-500)
Nada foi alterado. Se a mudança estiver certa, peça ao Claude para aplicar o radar à mão."
elif [ $COD -ne 0 ]; then
  aviso "⚠️ *Radar de clientes deu erro hoje*
Nada ou só parte foi gravado (cada cliente é gravado inteiro ou nada). Veja /var/log/comercial-radar-clientes.log no servidor."
fi
# Saúde da fila (foto diária de cada grupo técnico). Falha aqui não desfaz a cópia dos clientes.
if bash scripts/exportar-saude-fila-suporte.sh "$PASTA" && node scripts/copiar-saude-fila-suporte.cjs "$PASTA" --gravar; then :; else
  echo "saúde da fila não copiada hoje"
  aviso "⚠️ *Saúde da fila não foi copiada hoje*
A leitura no crm.prosystemnet.com ou a gravação falhou. Os clientes não foram afetados. Veja /var/log/comercial-radar-clientes.log no servidor."
fi
# Backups do radar: guarda 30 dias
find /root/backups -name 'copia-suporte-antes-*.json' -mtime +30 -delete 2>/dev/null
exit $COD
