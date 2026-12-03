// backend/src/lib/backup.ts
//
// Backup pela tela (Configurações › Backup). Desde 03/12/2026 o botão NÃO exporta mais o banco por conta própria:
// ele dispara o mesmo backup completo do servidor que roda às 3h e às 14h (backend/scripts/backup-servidor.sh, via
// /usr/local/bin/backup-comercial.sh): dump inteiro conferido (+ sha256), JSON em lotes, arquivos dos clientes,
// marca _ok, MEGA. O export antigo (SELECT * de cada tabela) quebrava na WhatsappMensagem ("Failed to convert rust
// String into napi string") e salvava backups sem as mensagens do WhatsApp.
//
// A lista mostra as pastas de /var/backups-comercial e a situação gravada em /var/backups-comercial-status/servidor.json.

import fs from 'fs';
import path from 'path';
import { spawn, execFileSync } from 'child_process';

const DESTINO = process.env.BACKUP_DESTINO || '/var/backups-comercial';
const STATUS_DIR = process.env.BACKUP_STATUS_DIR || '/var/backups-comercial-status';
const COMANDO = process.env.BACKUP_COMANDO || '/usr/local/bin/backup-comercial.sh';
const TRAVA = '/var/lock/backup-comercial.lock';
const LISTAR = 10;

export interface BackupServidor {
  carimbo: string;
  data: string | null;
  ok: boolean;                 // existe o arquivo _ok (dump conferido + JSON + arquivos)
  tamanho_mb: number | null;   // banco-completo.sql.gz
  tabelas: number | null;
  linhas: number | null;
  restauracao: 'ok' | 'falhou' | null; // teste de restauração (1 vez por dia)
}

export interface SituacaoBackup {
  em_andamento: boolean;
  ultima_execucao: {
    em: string | null;
    ok: boolean;
    erros: string[];
    nuvem_configurada: boolean;
    disco_pct: number | null;
    ultimo_ok_em: string | null;
  } | null;
  backups: BackupServidor[];
}

let execucaoPelaTela: { inicio: number } | null = null;

function lerJson(arquivo: string): any | null {
  try { return JSON.parse(fs.readFileSync(arquivo, 'utf8')); } catch { return null; }
}

/** A trava (flock) é a mesma do script: vale para o botão e para o cron. */
function travaOcupada(): boolean {
  if (!fs.existsSync(TRAVA)) return false;
  try {
    execFileSync('flock', ['-n', TRAVA, 'true'], { stdio: 'ignore', timeout: 5000 });
    return false;
  } catch (err: any) {
    return err?.status === 1;
  }
}

export function backupEmAndamento(): boolean {
  if (execucaoPelaTela) return true;
  return travaOcupada();
}

/** Dispara o backup completo do servidor em segundo plano (leva ~4 min). */
export function dispararBackupServidor(): { iniciado: boolean; motivo?: string } {
  if (!fs.existsSync(COMANDO)) return { iniciado: false, motivo: 'O backup do servidor não está instalado nesta máquina.' };
  if (backupEmAndamento()) return { iniciado: false, motivo: 'Já existe um backup em andamento. Aguarde terminar (cerca de 4 minutos).' };

  const filho = spawn('/bin/bash', [COMANDO], { detached: true, stdio: 'ignore' });
  execucaoPelaTela = { inicio: Date.now() };
  const liberar = () => { execucaoPelaTela = null; };
  filho.on('exit', liberar);
  filho.on('error', liberar);
  // Segurança: se o evento de saída se perder, não deixa a tela presa em "em andamento".
  setTimeout(liberar, 30 * 60 * 1000).unref();
  filho.unref();
  return { iniciado: true };
}

function lerBackup(carimbo: string): BackupServidor {
  const pasta = path.join(DESTINO, carimbo);
  const resumo = lerJson(path.join(pasta, '_resumo.json'));
  let tamanho_mb: number | null = null;
  try { tamanho_mb = Math.round(fs.statSync(path.join(pasta, 'banco-completo.sql.gz')).size / 1048576); } catch { /* sem dump */ }
  let restauracao: BackupServidor['restauracao'] = null;
  try {
    const txt = fs.readFileSync(path.join(pasta, '_restauracao.txt'), 'utf8');
    restauracao = /^OK:/m.test(txt) ? 'ok' : 'falhou';
  } catch { /* teste não rodou neste backup */ }
  const mapa: Record<string, number> | null = resumo?.tabelas && typeof resumo.tabelas === 'object' ? resumo.tabelas : null;
  return {
    carimbo,
    data: resumo?.data ?? null,
    ok: fs.existsSync(path.join(pasta, '_ok')),
    tamanho_mb,
    tabelas: mapa ? Object.keys(mapa).length : null,
    linhas: mapa ? Object.values(mapa).reduce((a, n) => a + (Number(n) || 0), 0) : null,
    restauracao,
  };
}

export function situacaoBackups(): SituacaoBackup {
  const st = lerJson(path.join(STATUS_DIR, 'servidor.json'));
  let pastas: string[] = [];
  try {
    pastas = fs.readdirSync(DESTINO, { withFileTypes: true })
      .filter(d => d.isDirectory() && /^\d{4}-\d{2}-\d{2}T/.test(d.name))
      .map(d => d.name)
      .sort()
      .reverse()
      .slice(0, LISTAR);
  } catch { /* pasta ainda não existe */ }

  return {
    em_andamento: backupEmAndamento(),
    ultima_execucao: st ? {
      em: st.em ?? null,
      ok: !!st.ok,
      erros: Array.isArray(st.erros) ? st.erros.map(String) : [],
      nuvem_configurada: !!st.nuvem?.configurada,
      disco_pct: typeof st.disco_pct === 'number' ? st.disco_pct : null,
      ultimo_ok_em: st.ultimo_ok_em ?? null,
    } : null,
    backups: pastas.map(lerBackup),
  };
}
