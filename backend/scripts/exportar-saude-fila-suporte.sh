#!/bin/bash
# Exporta a saúde da fila (portfolio_health_snapshots) do sistema de suporte (crm.prosystemnet.com), SOMENTE LEITURA:
# sessão MySQL READ ONLY, só SELECT dos últimos 60 dias e dos nomes dos grupos. Nada é alterado lá (regra da Jessica).
# Uso: bash exportar-saude-fila-suporte.sh [pasta]   (padrão /root/copia-crm-suporte) → saude-fila.json
set -e
OUT="${1:-/root/copia-crm-suporte}"
mkdir -p "$OUT"
eval "$(grep -E '^DB_(HOST|PORT|USER|PASS|NAME)=' /var/www/crm-prosystem/backend/.env | sed -E "s/^([A-Z_]+)=(.*)$/SUP_\1='\2'/")"
export MYSQL_PWD="$SUP_DB_PASS"
mysql -u"$SUP_DB_USER" -h"$SUP_DB_HOST" -P"$SUP_DB_PORT" "$SUP_DB_NAME" --default-character-set=utf8mb4 \
  --init-command="SET SESSION TRANSACTION READ ONLY" -N --raw -e "
  SELECT JSON_ARRAYAGG(JSON_OBJECT('ref_date',s.ref_date,'grupo_id',s.group_id,'grupo_nome',g.name,'score',s.score,
    'cobertura',s.coverage,'provisorio',s.provisional,'processado_em',s.processed_at,'dados',CAST(s.data AS JSON)))
  FROM portfolio_health_snapshots s LEFT JOIN technician_groups g ON g.id = s.group_id
  WHERE s.ref_date >= CURDATE() - INTERVAL 60 DAY" > "$OUT/saude-fila.json"
python3 -c "import json;d=json.load(open('$OUT/saude-fila.json')) or [];print(f'saúde da fila: {len(d)} fotos')"
