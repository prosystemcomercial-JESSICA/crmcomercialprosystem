// Backup pela tela (03/12/2026): lista os backups do servidor e a situação da última execução.
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import fs from 'fs';
import os from 'os';
import path from 'path';

const raiz = fs.mkdtempSync(path.join(os.tmpdir(), 'backup-tela-'));
const destino = path.join(raiz, 'backups');
const status = path.join(raiz, 'status');

let lib: typeof import('@/lib/backup');

function criarBackup(carimbo: string, opcoes: { ok: boolean; restauracao?: string; tabelas?: Record<string, number> }) {
  const pasta = path.join(destino, carimbo);
  fs.mkdirSync(pasta, { recursive: true });
  fs.writeFileSync(path.join(pasta, 'banco-completo.sql.gz'), Buffer.alloc(2 * 1048576));
  fs.writeFileSync(path.join(pasta, '_resumo.json'), JSON.stringify({ data: '2026-12-03T06:01:51.939Z', carimbo, tabelas: opcoes.tabelas ?? { Lead: 10, WhatsappMensagem: 5 } }));
  if (opcoes.ok) fs.writeFileSync(path.join(pasta, '_ok'), '');
  if (opcoes.restauracao) fs.writeFileSync(path.join(pasta, '_restauracao.txt'), opcoes.restauracao);
}

beforeAll(async () => {
  process.env.BACKUP_DESTINO = destino;
  process.env.BACKUP_STATUS_DIR = status;
  process.env.BACKUP_COMANDO = path.join(raiz, 'nao-existe.sh');
  fs.mkdirSync(status, { recursive: true });
  criarBackup('2026-12-02T17-00-02', { ok: true });
  criarBackup('2026-12-03T06-00-01', { ok: true, restauracao: 'Tabelas restauradas: 2\nOK: o backup restaura e as contagens batem\n' });
  criarBackup('2026-12-03T17-00-01', { ok: false, restauracao: 'FALHA: contagens diferentes\n' });
  fs.mkdirSync(path.join(destino, 'lixo'));
  fs.writeFileSync(path.join(status, 'servidor.json'), JSON.stringify({
    em: '2026-12-03T06:03:58Z', ok: true, erros: [], disco_pct: 65, nuvem: { configurada: false }, ultimo_ok_em: '2026-12-03T06:03:58Z',
  }));
  lib = await import('@/lib/backup');
});

afterAll(() => fs.rmSync(raiz, { recursive: true, force: true }));

describe('situacaoBackups', () => {
  it('lista os backups do servidor do mais novo para o mais antigo, com tabelas, linhas, tamanho e restauração', () => {
    const s = lib.situacaoBackups();
    expect(s.backups.map(b => b.carimbo)).toEqual(['2026-12-03T17-00-01', '2026-12-03T06-00-01', '2026-12-02T17-00-02']);
    const [falho, bom, semTeste] = s.backups;
    expect(bom).toMatchObject({ ok: true, tabelas: 2, linhas: 15, tamanho_mb: 2, restauracao: 'ok' });
    expect(falho).toMatchObject({ ok: false, restauracao: 'falhou' });
    expect(semTeste.restauracao).toBeNull();
  });

  it('traz a situação da última execução (MEGA desligado aparece)', () => {
    const s = lib.situacaoBackups();
    expect(s.ultima_execucao).toMatchObject({ ok: true, nuvem_configurada: false, disco_pct: 65, erros: [] });
    expect(s.em_andamento).toBe(false);
  });
});

describe('dispararBackupServidor', () => {
  it('não inicia quando o script do servidor não existe', () => {
    const r = lib.dispararBackupServidor();
    expect(r.iniciado).toBe(false);
    expect(r.motivo).toMatch(/não está instalado/);
  });
});
