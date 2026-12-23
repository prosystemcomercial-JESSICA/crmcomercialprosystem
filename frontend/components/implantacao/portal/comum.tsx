'use client';

// Base do Portal de implantação: formatos, estilos e selos usados por todas as partes do portal.


// Portal de implantação e serviços: quadro (colunas do Trello), ficha da demanda, avisos, painel e configurações.

export const erroDe = (e: any) => e?.response?.data?.message || 'Não foi possível agora. Tente de novo.';
// Resultado do aviso de nova demanda no WhatsApp do técnico (ENVIADO não precisa de mensagem).
export const AVISO_WPP: Record<string, string> = {
  SEM_TELEFONE: 'Demanda designada, mas o WhatsApp não foi enviado: o cadastro do técnico está sem telefone. Coloque o celular dele em Usuários e designe de novo.',
  DESLIGADO: 'Demanda designada. O técnico desligou o WhatsApp nas preferências do portal: ele vê só no portal.',
  FALHOU: 'Demanda designada, mas o WhatsApp não saiu (confira se o WhatsApp da empresa está conectado). O técnico vê no portal.',
};
export const avisarCronometro = () => window.dispatchEvent(new Event('cronometro:mudou'));
export const fmtData = (s?: string | null) => (s ? new Date(s).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' }) : '—');
export const fmtDataHora = (s?: string | null) => (s ? new Date(s).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '—');
export const paraInputData = (s?: string | null) => (s ? new Date(new Date(s).getTime() - 3 * 3600000).toISOString().slice(0, 10) : '');
export const btn = (cor: string, cheio = true): React.CSSProperties => ({
  display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 13, fontWeight: 600, borderRadius: 8, padding: '8px 14px', minHeight: 38, cursor: 'pointer',
  border: cheio ? 'none' : `1px solid ${cor}55`, background: cheio ? cor : 'transparent', color: cheio ? '#fff' : cor,
});
export const cartao: React.CSSProperties = { background: 'var(--t-card-bg)', border: '1px solid var(--t-card-border)', borderRadius: 10 };
export const rotulo: React.CSSProperties = { fontSize: 11, fontWeight: 700, color: 'var(--t-text-muted)', textTransform: 'uppercase', letterSpacing: 0.4 };

const COR_SLA: Record<string, { cor: string; txt: string }> = {
  NO_PRAZO: { cor: '#16a34a', txt: 'No prazo' }, EM_RISCO: { cor: '#d97706', txt: 'Prazo em risco' }, ESTOURADO: { cor: '#dc2626', txt: 'Prazo estourado' },
  CUMPRIDO: { cor: '#0891b2', txt: 'Cumprido' }, CUMPRIDO_ATRASO: { cor: '#7c3aed', txt: 'Cumprido com atraso' },
  AGUARDANDO_INICIO: { cor: '#64748b', txt: 'Prazo não começou' },
};

// Selo nunca passa da largura de quem o contém (12/11/2026): quebra linha em vez de esticar o card.
const seloPrazo: React.CSSProperties = { fontSize: 11, fontWeight: 600, padding: '2px 6px', borderRadius: 4, display: 'inline-block', maxWidth: '100%', minWidth: 0, lineHeight: 1.35, whiteSpace: 'normal', overflowWrap: 'anywhere', boxSizing: 'border-box' };

export function SlaBadge({ sla, etapa }: { sla: any; etapa?: string }) {
  if (!sla) return <span style={{ fontSize: 11, color: 'var(--t-text-muted)' }}>Sem prazo</span>;
  const c = COR_SLA[sla.situacao] || COR_SLA.NO_PRAZO;
  if (sla.situacao === 'AGUARDANDO_INICIO') return (
    <span title="O cliente ainda não entregou os pré-requisitos (aba Tarefas do cliente). O prazo começa na entrega."
      style={{ ...seloPrazo, color: c.cor, background: `${c.cor}14` }}>
      🔒 {c.txt}: aguardando cliente
    </span>
  );
  return (
    <span title={`Prazo da ${etapa || 'demanda'}: ${fmtData(sla.prazo)} · ${sla.pct}% do tempo usado`}
      style={{ ...seloPrazo, color: c.cor, background: `${c.cor}0f` }}>
      {c.txt} · {fmtData(sla.prazo)}
    </span>
  );
}

export function Barra({ pct, cor = '#286397' }: { pct: number; cor?: string }) {
  return (
    <div style={{ height: 8, background: 'color-mix(in srgb, var(--t-card-border) 70%, transparent)', borderRadius: 99, overflow: 'hidden' }} aria-label={`${pct}%`}>
      <div style={{ width: `${Math.min(100, Math.max(0, pct))}%`, height: '100%', background: cor, borderRadius: 99, transition: 'width .3s' }} />
    </div>
  );
}

export function Etq({ cor, children }: { cor: string; children: React.ReactNode }) {
  const dica = (Array.isArray(children) ? children : [children]).filter(x => typeof x === 'string' || typeof x === 'number').join('');
  return <span title={dica || undefined} style={{ minWidth: 0, boxSizing: 'border-box',  fontSize: 10, fontWeight: 600, color: cor, background: `${cor}0d`, padding: '1px 6px', borderRadius: 4, whiteSpace: 'nowrap', maxWidth: '100%', overflow: 'hidden', textOverflow: 'ellipsis' }}>{children}</span>;
}

// Segmento do cliente em destaque no cabeçalho da ficha (cor pelo perfil, texto do cadastro).
export const SEGMENTO_CAB: Record<string, { nome: string; cor: string; emoji: string }> = {
  FARMACIA: { nome: 'Farmácia', cor: '#059669', emoji: '💊' },
  PADARIA: { nome: 'Padaria', cor: '#d97706', emoji: '🥖' },
  VAREJO: { nome: 'Varejo', cor: '#7c3aed', emoji: '🛒' },
};

export function EtqSegmento({ info, segmentoCadastro, perfil }: { info?: { segmento: string | null; origem: string | null; cadastro: string | null } | null; segmentoCadastro?: string | null; perfil?: string }) {
  const s = SEGMENTO_CAB[perfil || ''];
  if (!s) return null;
  // Segmento vale da proposta até o fim (29/10/2026): proposta → lead → cadastro do cliente.
  const texto = (info ? info.segmento : segmentoCadastro)?.trim();
  const origem = info?.origem === 'PROPOSTA' ? 'da proposta' : info?.origem === 'LEAD' ? 'do lead' : 'do cadastro do cliente';
  const diverge = info?.cadastro && texto && info.origem !== 'CADASTRO' && info.cadastro !== texto ? ` (o cadastro do cliente diz ${info.cadastro})` : '';
  return (
    <span title={!texto ? 'Segmento não informado na proposta nem no cadastro do cliente: vale Farmácia (padrão).' : `Segmento ${origem}: ${texto}${diverge}`}
      style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 12, fontWeight: 700, color: s.cor, background: `${s.cor}14`, border: `1px solid ${s.cor}55`, padding: '2px 10px', borderRadius: 999, whiteSpace: 'nowrap', letterSpacing: '.01em' }}>
      <span aria-hidden>{s.emoji}</span>{!texto ? `${s.nome} (padrão)` : texto}
    </span>
  );
}

// ─── Ficha da demanda ────────────────────────────────────────────────────────

export type Aba = 'agenda' | 'onboarding' | 'fichacliente' | 'tarefascliente' | 'testes' | 'anexos' | 'inventario' | 'observacoes' | 'assistida' | 'resumo' | 'ficha' | 'checklist' | 'virada' | 'treinamento' | 'correcoes' | 'tempos' | 'cliente' | 'historico' | 'prints';

export function Mini({ l, v, s, cor }: { l: string; v: string; s?: string; cor?: string }) {
  return (
    <div style={{ ...cartao, padding: 12 }}>
      <div style={{ fontSize: 11, color: 'var(--t-text-muted)', fontWeight: 600 }}>{l}</div>
      <div style={{ fontSize: 18, fontWeight: 700, color: cor || 'var(--t-text-primary)', fontVariantNumeric: 'tabular-nums' }}>{v}</div>
      {s && <div style={{ fontSize: 11, color: 'var(--t-text-muted)' }}>{s}</div>}
    </div>
  );
}

export const NOME_MARCO = (m: string) => m === 'CONTRATO' ? 'Próximos passos (contrato)' : m === 'VIRADA' ? 'Loja virada + boas-vindas' : m === 'AGENDA_VIRADA' ? 'Data da virada' : m === 'LEMBRETE_VIRADA' ? 'Lembrete da virada'
  : m.startsWith('AGENDA_TREINO_') ? `Data da fase ${m.slice(14)} do treinamento` : m.startsWith('LEMBRETE_TREINO_') ? `Lembrete da fase ${m.slice(16)} do treinamento`
  : m.startsWith('TREINO_') ? `Fase ${m.slice(7)} do treinamento` : `${m.slice(1)}% concluído`;

// ─── Ficha do cliente (para o técnico: tudo do cadastro, sem dados financeiros) ───

export const soDigitos = (t?: string | null) => (t || '').replace(/\D/g, '');
export const fmtFone = (t?: string | null) => {
  const n = soDigitos(t);
  if (n.length === 11) return `(${n.slice(0, 2)}) ${n.slice(2, 7)}-${n.slice(7)}`;
  if (n.length === 10) return `(${n.slice(0, 2)}) ${n.slice(2, 6)}-${n.slice(6)}`;
  return t || '';
};

/** Contatos do cliente, do mais confiável ao menos: ficha de coleta, cadastro, card. Sem repetir número. */
export function contatosDoCliente(d: any): { nome: string | null; fone: string }[] {
  const c = d.cliente_ficha || {}, col = d.implantacao.coleta || {};
  const lista = [
    { nome: col.contato_nome || c.contato || null, fone: col.contato_telefone },
    { nome: c.contato || null, fone: c.tel_contato },
    { nome: c.contato2 || null, fone: c.tel_contato2 },
    { nome: c.contato || c.responsavel_nome || null, fone: d.implantacao.contato_whatsapp },
    { nome: null, fone: c.telefone1 }, { nome: null, fone: c.telefone }, { nome: null, fone: c.telefone2 },
  ];
  const vistos = new Set<string>(), out: { nome: string | null; fone: string }[] = [];
  for (const x of lista) {
    const n = soDigitos(x.fone);
    if (n.length < 8 || vistos.has(n.slice(-8))) continue;
    vistos.add(n.slice(-8)); out.push({ nome: x.nome, fone: x.fone });
  }
  return out;
}

// ─── Fase 2: agenda da virada, operação assistida e modelos de checklist ───

export const quandoBR = (s?: string | null) => (s ? new Date(s).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', weekday: 'short', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }).replace(',', '') : '—');
export const paraInputDataHora = (s?: string | null) => (s ? new Date(new Date(s).getTime() - 3 * 3600000).toISOString().slice(0, 16) : '');

// ─── Fase 3: saúde do card, tarefas do cliente, vistas do quadro e resumo para o suporte ───

export const COR_SAUDE: Record<string, string> = { VERDE: '#16a34a', AMARELO: '#d97706', VERMELHO: '#dc2626' };
export function PontoSaude({ saude, tamanho = 8 }: { saude?: { nivel: string; motivos: string[] }; tamanho?: number }) {
  if (!saude) return null;
  return <span title={saude.motivos.length ? saude.motivos.join(' · ') : 'Em dia'} aria-label={`Saúde: ${saude.nivel.toLowerCase()}`}
    style={{ width: tamanho, height: tamanho, borderRadius: 99, background: COR_SAUDE[saude.nivel], display: 'inline-block', flexShrink: 0 }} />;
}

// ─── Mais completo (05/10/2026): testes de conversão, anexos, inventário técnico ───

export const lerArquivo = (f: File) => new Promise<string>((ok, falha) => { const r = new FileReader(); r.onload = () => ok(String(r.result)); r.onerror = () => falha(r.error); r.readAsDataURL(f); });

/** Iniciais do técnico no cartão do quadro (o nome completo aparece ao passar o mouse). */
export function Iniciais({ nome, apoio }: { nome?: string | null; apoio?: boolean }) {
  if (!nome) return <span title="Sem técnico" style={{ fontSize: 11, fontWeight: 600, color: '#dc2626' }}>sem técnico</span>;
  const ini = nome.split(' ').filter(Boolean).slice(0, 2).map(p => p[0]).join('').toUpperCase();
  return <span title={apoio ? `Apoio: ${nome}` : nome} style={{ width: 26, height: 26, borderRadius: 99, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontSize: 11, fontWeight: 700, color: '#286397', background: '#28639714', flexShrink: 0, ...(apoio ? { border: '1px dashed #28639780' } : {}) }}>{ini}</span>;
}

// ─── Linguagem visual do card (ordem de serviço): bordas finas, cor só para ação ───
export const os = {
  linha: 'var(--t-card-border)',
  rotulo: { fontSize: 11, fontWeight: 500, color: 'var(--t-text-muted)', letterSpacing: '.02em' } as React.CSSProperties,
  secao: { fontSize: 12, fontWeight: 600, color: 'var(--t-text-secondary)', letterSpacing: '.01em' } as React.CSSProperties,
  valor: { fontSize: 14, fontWeight: 500, color: 'var(--t-text-primary)', lineHeight: 1.5 } as React.CSSProperties,
  painel: { background: 'var(--t-card-bg)', border: '1px solid var(--t-card-border)', borderRadius: 6 } as React.CSSProperties,
};
