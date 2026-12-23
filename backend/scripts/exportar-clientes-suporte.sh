#!/bin/bash
# Exporta empresas e contatos do sistema de suporte (crm.prosystemnet.com) para JSON, SOMENTE LEITURA.
# Regra da Jessica (23/12/2026): o crm.prosystemnet.com é proibido de mexer em qualquer sentido. Este script só lê:
# sessão MySQL em modo READ ONLY, só SELECT, e grava os arquivos numa pasta do Comercial. Nada é alterado lá.
# Rodar no servidor: bash exportar-clientes-suporte.sh [pasta]   (padrão /root/copia-crm-suporte)
# Depois: node scripts/copiar-clientes-suporte.cjs [pasta]        (prévia) e com --gravar.
set -e
OUT="${1:-/root/copia-crm-suporte}"
mkdir -p "$OUT"
ENV_SUP=/var/www/crm-prosystem/backend/.env
eval "$(grep -E '^DB_(HOST|PORT|USER|PASS|NAME)=' "$ENV_SUP" | sed -E "s/^([A-Z_]+)=(.*)$/SUP_\1='\2'/")"
export MYSQL_PWD="$SUP_DB_PASS"
q() { mysql -u"$SUP_DB_USER" -h"$SUP_DB_HOST" -P"$SUP_DB_PORT" "$SUP_DB_NAME" --default-character-set=utf8mb4 \
  --init-command="SET SESSION TRANSACTION READ ONLY" -N --raw -e "$1"; }
q "SELECT JSON_ARRAYAGG(JSON_OBJECT('id',id,'razao',corporate_name,'fantasia',trade_name,'cnpj',cnpj,
  'codigo',support_code,'mensalidade',monthly_fee,'ie',state_registration,'segmento',segment,'rede',network,'rede_tipo',network_type,
  'dono',owner_name,'dono_tel',owner_phone,'supervisor',store_supervisor_name,'supervisor_tel',store_supervisor_phone,
  'plano',contracted_plan,'status',contract_status,'ativo',is_active,'implantacao',implantation_date,'tel',phone,'email',email,
  'end',address,'num',address_number,'compl',address_complement,'bairro',neighborhood,'cidade',city,'uf',state,'cep',zip_code,
  'filiais',branch_count,'maquinas',machine_count,'obs',observations,'boleto_tel',boleto_whatsapp_phone,'atualizado',updated_at))
  FROM companies WHERE deleted_at IS NULL" > "$OUT/empresas.json"
q "SELECT JSON_ARRAYAGG(JSON_OBJECT('id',id,'empresa',company_id,'nome',name,'tel',phone,'tel_n',phone_normalized,'wa',whatsapp,
  'wa_n',whatsapp_normalized,'email',email,'cargo',job_title,'papel',role,'principal',is_primary,'obs',observations,'ativo',is_active,
  'remoto',can_remote_access,'fiscal',can_fiscal_changes,'financeiro',can_financial_requests,'pagos',can_paid_services))
  FROM contacts WHERE deleted_at IS NULL" > "$OUT/contatos.json"
python3 -c "import json,sys;e=json.load(open('$OUT/empresas.json'));c=json.load(open('$OUT/contatos.json'));print(f'empresas: {len(e)}, contatos: {len(c)}')"
