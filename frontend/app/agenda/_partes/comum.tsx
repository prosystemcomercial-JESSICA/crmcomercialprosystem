'use client';

// Tipos, constantes, estilos e pequenos componentes da Agenda, usados pela página e pelas partes em _partes/.

import { useState } from 'react';
import { Video, X, Phone, Mail, MessageCircle, MapPin, FileText, CalendarDays, Copy } from 'lucide-react';

// ─── Types ───────────────────────────────────────────────

export interface Atividade {
  id: string;
  lead_id?: string | null;
  lead?: { id: string; nome: string; empresa?: string; email?: string; telefone?: string; temperatura?: string; valor_estimado?: number | null } | null;
  vinculo_tipo?: string;
  vinculo_nome?: string;
  link_externo?: string;
  tipo: string;
  titulo: string;
  descricao?: string;
  resumo_reuniao?: string;
  status: string;
  resultado?: string;
  percepcao_observ?: string;
  percepcao_nota?: number;
  percepcao_tags?: string[];
  motivo_cancelamento?: string;
  nova_data_remarcada?: string;
  google_meet_link?: string;
  duracao_minutos?: number;
  responsavel_id?: string;
  created_by?: string;
  data_prevista?: string;
  data_realizada?: string;
  transcricao?: string;
  transcricao_origem?: 'AUTOMATICA' | 'MANUAL';
  convidados_ids?: string[];
  created_at: string;
}

// ─── Constants ────────────────────────────────────────────

export const TIPO_CONFIG: Record<string, { label: string; icon: any; color: string; bg: string }> = {
  REUNIAO:   { label: 'Reunião',    icon: Video,          color: 'var(--t-link)',        bg: 'rgba(75,142,200,0.08)' },
  LIGACAO:   { label: 'Ligação',    icon: Phone,          color: '#0891b2',                 bg: 'rgba(8,145,178,0.08)' },
  EMAIL:     { label: 'E-mail',     icon: Mail,           color: '#7c3aed',                 bg: 'rgba(124,58,237,0.08)' },
  WHATSAPP:  { label: 'WhatsApp',   icon: MessageCircle,  color: '#16a34a',                 bg: 'rgba(22,163,74,0.08)' },
  VISITA:    { label: 'Visita',     icon: MapPin,         color: '#ea580c',                 bg: 'rgba(234,88,12,0.08)' },
  TAREFA:    { label: 'Tarefa',     icon: FileText,       color: '#ca8a04',                 bg: 'rgba(202,138,4,0.08)' },
  OUTRO:     { label: 'Outro',      icon: CalendarDays,   color: 'var(--t-text-muted)',     bg: 'rgba(100,116,139,0.08)' }
};

export const TEMPERATURA_OPCOES: { value: string; label: string; color: string; bg: string }[] = [
  { value: 'FRIO',         label: 'Frio',         color: '#2563eb', bg: 'rgba(37,99,235,0.10)' },
  { value: 'MORNO',        label: 'Morno',        color: '#d97706', bg: 'rgba(217,119,6,0.10)' },
  { value: 'QUENTE',       label: 'Quente',       color: '#ef4444', bg: 'rgba(239,68,68,0.10)' },
  { value: 'MUITO_QUENTE', label: 'Muito Quente', color: '#dc2626', bg: 'rgba(220,38,38,0.10)' },
];

export const STATUS_CONFIG: Record<string, { label: string; color: string; bg: string; border: string }> = {
  PENDENTE:               { label: 'Agendada',               color: '#ca8a04', bg: 'rgba(202,138,4,0.08)',   border: 'rgba(202,138,4,0.25)' },
  CONFIRMADA:             { label: 'Confirmada',             color: 'var(--t-link)', bg: 'rgba(75,142,200,0.08)', border: 'var(--t-card-border)' },
  REALIZADA:              { label: 'Realizada',              color: '#16a34a', bg: 'rgba(22,163,74,0.08)',   border: 'rgba(22,163,74,0.25)' },
  CANCELADA:              { label: 'Cancelada',              color: '#dc2626', bg: 'rgba(220,38,38,0.08)',   border: 'rgba(220,38,38,0.25)' },
  REMARCADA:              { label: 'Reagendada',             color: '#7c3aed', bg: 'rgba(124,58,237,0.08)',  border: 'rgba(124,58,237,0.25)' },
  CLIENTE_NAO_COMPARECEU: { label: 'Não compareceu',         color: '#9a3412', bg: 'rgba(154,52,18,0.08)',   border: 'rgba(154,52,18,0.25)' },
  AGUARDANDO_RETORNO:     { label: 'Aguardando retorno',     color: '#0f766e', bg: 'rgba(15,118,110,0.08)',  border: 'rgba(15,118,110,0.25)' }
};

export const DURACAO_OPCOES = [
  { value: 15,  label: '15 min' },
  { value: 30,  label: '30 min' },
  { value: 45,  label: '45 min' },
  { value: 60,  label: '1 hora' },
  { value: 90,  label: '1h 30min' },
  { value: 120, label: '2 horas' },
  { value: 180, label: '3 horas' },
];

// ─── WhatsApp Templates ───────────────────────────────────

export function buildWhatsApp(template: number, atividade: Partial<Atividade> & { nome?: string; data_prevista?: string; duracao_minutos?: number; google_meet_link?: string }) {
  const nome = atividade.lead?.nome || atividade.nome || '[NOME]';
  const data = atividade.data_prevista ? new Date(atividade.data_prevista).toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: 'long' }) : '[DATA]';
  const hora = atividade.data_prevista ? new Date(atividade.data_prevista).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) : '[HORA]';
  const dur = atividade.duracao_minutos ? DURACAO_OPCOES.find(d => d.value === atividade.duracao_minutos)?.label || `${atividade.duracao_minutos} min` : '';
  const meet = atividade.google_meet_link || '';

  if (template === 1) {
    return `Olá ${nome}! 👋\n\nConfirmamos sua reunião com a equipe ProSystem:\n📅 ${data}\n🕐 ${hora}${dur ? `\n⏱ Duração: ${dur}` : ''}${meet ? `\n💻 Link: ${meet}` : ''}\n\nQualquer dúvida, estamos à disposição!\nEquipe ProSystem™`;
  }
  if (template === 2) {
    return `Olá ${nome}! ⏰\n\n*Lembrete:* Amanhã você tem reunião com a ProSystem!\n📅 ${data}\n🕐 ${hora}${meet ? `\n🔗 ${meet}` : ''}\n\nConfirme sua presença respondendo essa mensagem. 😊\nEquipe ProSystem™`;
  }
  return `Olá ${nome}! 😊\n\nObrigado por participar da nossa reunião hoje!\n\n${atividade.resumo_reuniao ? `📋 *Resumo:*\n${atividade.resumo_reuniao}\n\n` : ''}Em caso de dúvidas, estamos à disposição.\n\nEquipe ProSystem™`;
}

// ─── Sub-components ───────────────────────────────────────

export function Badge({ status }: { status: string }) {
  const cfg = STATUS_CONFIG[status] || STATUS_CONFIG.PENDENTE;
  return (
    <span style={{
      display: 'inline-flex', alignItems: 'center', gap: 4,
      padding: '2px 8px', borderRadius: 20, fontSize: 11, fontWeight: 600,
      color: cfg.color, background: cfg.bg, border: `1px solid ${cfg.border}`
    }}>
      {cfg.label}
    </span>
  );
}

export function TipoBadge({ tipo }: { tipo: string }) {
  const cfg = TIPO_CONFIG[tipo] || TIPO_CONFIG.OUTRO;
  const Icon = cfg.icon;
  return (
    <span style={{
      display: 'inline-flex', alignItems: 'center', gap: 4,
      padding: '2px 8px', borderRadius: 20, fontSize: 11, fontWeight: 600,
      color: cfg.color, background: cfg.bg
    }}>
      <Icon size={11} />
      {cfg.label}
    </span>
  );
}

export function formatDate(d?: string) {
  if (!d) return '—';
  return new Date(d).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' });
}

export function formatDateTime(d?: string) {
  if (!d) return '—';
  return new Date(d).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

export function formatTime(d?: string) {
  if (!d) return '';
  return new Date(d).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
}

export const VINCULO_ICON: Record<string, string> = {
  LEAD: '', PARCEIRO: '', INTERNO: '', MARKETING: '', EXTERNO: '', NENHUM: '—',
};

// Rótulo de "com quem" é o compromisso: lead vinculado OU nome do vínculo (parceiro/interno/etc).
export function vinculoLabel(a: { lead?: { nome?: string } | null; vinculo_tipo?: string; vinculo_nome?: string }): string {
  if (a.lead?.nome) return a.lead.nome;
  if (a.vinculo_nome) return `${VINCULO_ICON[a.vinculo_tipo || ''] || ''} ${a.vinculo_nome}`.trim();
  if (a.vinculo_tipo && a.vinculo_tipo !== 'LEAD' && a.vinculo_tipo !== 'NENHUM') return a.vinculo_tipo;
  return '—';
}

export function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  const copy = () => {
    navigator.clipboard.writeText(text).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    });
  };
  return (
    <button onClick={copy} title="Copiar mensagem"
      style={{
        display: 'inline-flex', alignItems: 'center', gap: 5,
        padding: '5px 10px', borderRadius: 6, fontSize: 11, fontWeight: 600,
        border: '1px solid #C3DCFC', background: copied ? '#dcfce7' : '#fff',
        color: copied ? '#16a34a' : '#4B8EC8', cursor: 'pointer'
      }}>
      <Copy size={11} /> {copied ? 'Copiado!' : 'Copiar'}
    </button>
  );
}

// ─── Modal wrapper ────────────────────────────────────────

export function Modal({ title, onClose, children, wide }: { title: string; onClose: () => void; children: React.ReactNode; wide?: boolean }) {
  return (
    <div style={{
      position: 'fixed', inset: 0, zIndex: 1000,
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      background: 'rgba(13,34,56,0.45)', backdropFilter: 'blur(4px)', padding: 16
    }}>
      <div style={{
        background: '#fff', borderRadius: 16, width: '100%', maxWidth: wide ? 720 : 540,
        boxShadow: '0 20px 60px rgba(13,34,56,0.2)',
        maxHeight: '92vh', display: 'flex', flexDirection: 'column'
      }}>
        <div style={{
          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          padding: '16px 20px', borderBottom: '1px solid var(--t-card-border)'
        }}>
          <h3 style={{ fontSize: 16, fontWeight: 700, color: 'var(--t-text-primary)' }}>{title}</h3>
          <button onClick={onClose}
            style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--t-text-secondary)', borderRadius: 6, padding: 4 }}>
            <X size={18} />
          </button>
        </div>
        <div style={{ padding: '20px', overflowY: 'auto', flex: 1 }}>{children}</div>
      </div>
    </div>
  );
}

// ─── WhatsApp Panel ───────────────────────────────────────

export function WhatsAppPanel({ atividade }: { atividade: Partial<Atividade> }) {
  const [activeTab, setActiveTab] = useState(1);
  const rawTel = atividade.lead?.telefone?.replace(/\D/g, '') || '';
  const telefone = rawTel.startsWith('55') ? rawTel : rawTel ? `55${rawTel}` : '';
  const msg = buildWhatsApp(activeTab, atividade);
  const waUrl = `https://wa.me/${telefone}?text=${encodeURIComponent(msg)}`;

  const TABS = [
    { id: 1, label: '✅ Confirmação' },
    { id: 2, label: '⏰ Lembrete D-1' },
    { id: 3, label: '📋 Pós-reunião' }
  ];

  return (
    <div style={{ background: '#F0FDF4', border: '1px solid #86EFAC', borderRadius: 10, padding: 14 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10 }}>
        <MessageCircle size={14} color="#16a34a" />
        <span style={{ fontSize: 12, fontWeight: 700, color: '#16a34a' }}>Mensagens WhatsApp</span>
        {atividade.google_meet_link && (
          <span style={{ fontSize: 10, background: '#dcfce7', color: '#16a34a', padding: '2px 7px', borderRadius: 20, fontWeight: 600 }}>
            Link Meet incluído ✓
          </span>
        )}
      </div>
      <div style={{ display: 'flex', gap: 4, marginBottom: 10, flexWrap: 'wrap' }}>
        {TABS.map(t => (
          <button key={t.id} onClick={() => setActiveTab(t.id)}
            style={{
              padding: '5px 12px', borderRadius: 6, fontSize: 11, fontWeight: 600,
              border: 'none', cursor: 'pointer',
              background: activeTab === t.id ? '#16a34a' : '#dcfce7',
              color: activeTab === t.id ? '#fff' : '#16a34a'
            }}>
            {t.label}
          </button>
        ))}
      </div>
      <pre style={{
        fontSize: 12, lineHeight: 1.8, color: 'var(--t-text-primary)',
        background: '#fff', borderRadius: 8, padding: '12px 14px',
        border: '1px solid #86efac', whiteSpace: 'pre-wrap', margin: 0, fontFamily: 'inherit'
      }}>
        {msg}
      </pre>
      <div style={{ display: 'flex', gap: 8, marginTop: 10, flexWrap: 'wrap' }}>
        <CopyButton text={msg} />
        <a href={waUrl} target="_blank" rel="noreferrer"
          style={{
            display: 'inline-flex', alignItems: 'center', gap: 6,
            padding: '6px 14px', borderRadius: 8, fontSize: 12, fontWeight: 700,
            border: 'none', background: '#25D366', color: '#fff',
            textDecoration: 'none', cursor: 'pointer',
            boxShadow: '0 2px 8px rgba(37,211,102,0.3)'
          }}>
          <MessageCircle size={13} />
          {telefone ? `Enviar para ${atividade.lead?.nome?.split(' ')[0] || 'cliente'}` : 'Abrir WhatsApp'}
        </a>
      </div>
      {!telefone && (
        <p style={{ fontSize: 10, color: 'var(--t-text-secondary)', marginTop: 6 }}>
          Sem telefone cadastrado — mensagem abrirá sem número pré-preenchido.
        </p>
      )}
    </div>
  );
}

// ─── Main Component ───────────────────────────────────────

export const ADMIN_ROLES = ['CEO', 'ADMIN', 'SUPERVISAO', 'SUPERVISAO_COMERCIAL', 'SUPERVISAO_TECNICA', 'GERENTE', 'DIRETOR'];

export const PERCEPCAO_OPCOES: Array<{ value: string; label: string; emoji: string; color: string; bg: string }> = [
  { value: 'PRODUTIVA',           label: 'Produtiva',                emoji: '🚀', color: '#16a34a', bg: '#dcfce7' },
  { value: 'CLIENTE_INTERESSADO', label: 'Cliente muito interessado',emoji: '🔥', color: '#16a34a', bg: '#dcfce7' },
  { value: 'AVANCOU_FUNIL',       label: 'Avançou no funil',         emoji: '📈', color: '#16a34a', bg: '#dcfce7' },
  { value: 'TECNICA_DEMO',        label: 'Técnica / Demo',           emoji: '🖥️', color: 'var(--t-link)', bg: '#EBF4FF' },
  { value: 'COM_OBJECOES',        label: 'Com objeções',             emoji: '⚠️', color: '#ca8a04', bg: '#fefce8' },
  { value: 'SEM_DECISAO',         label: 'Sem decisão (retorno)',    emoji: '⏳', color: '#ca8a04', bg: '#fefce8' },
  { value: 'POUCO_COMUNICATIVA',  label: 'Pouco comunicativa',       emoji: '💤', color: '#7c2d12', bg: '#fef3c7' },
  { value: 'CLIENTE_NAO_ANIMADO', label: 'Cliente não animado',      emoji: '😐', color: '#dc2626', bg: '#fee2e2' },
];

// Formulários da Agenda (tipos usados pela página e pelas janelas em _partes/).
export type FormAtividade = {
  titulo: string; tipo: string; lead_id: string; descricao: string; resumo_reuniao: string; data_prevista: string;
  responsavel_id: string; duracao_minutos: number; convidados_ids: string[]; vinculo_tipo: string; vinculo_nome: string; link_externo: string;
};
export type FormConcluir = {
  resultado: string; duracao_minutos: string;
  percepcao_tags: string[]; percepcao_nota: number; percepcao_observ: string;
  temperatura: string; valor_estimado: string;
};

// ── Styles ────────────────────────────────────────────────
export const card: React.CSSProperties = {
  background: '#fff', border: '1px solid var(--t-card-border)',
  borderRadius: 12, boxShadow: '0 1px 3px rgba(13,34,56,0.06)'
};

export const btnPrimary: React.CSSProperties = {
  display: 'inline-flex', alignItems: 'center', gap: 6,
  padding: '8px 16px', borderRadius: 8, fontSize: 13, fontWeight: 600,
  color: '#fff', cursor: 'pointer', border: 'none',
  background: 'linear-gradient(135deg, #4B8EC8 0%, #2E6EAB 100%)',
  boxShadow: '0 2px 8px rgba(75,142,200,0.25)'
};

export const btnOutline: React.CSSProperties = {
  display: 'inline-flex', alignItems: 'center', gap: 6,
  padding: '7px 14px', borderRadius: 8, fontSize: 13, fontWeight: 600,
  color: 'var(--t-link)', cursor: 'pointer', background: '#fff',
  border: '1.5px solid #C3DCFC'
};

export const inputStyle: React.CSSProperties = {
  width: '100%', padding: '8px 12px', border: '1px solid #C3DCFC',
  borderRadius: 8, fontSize: 13, color: 'var(--t-text-primary)', background: '#fff', outline: 'none'
};

export const labelStyle: React.CSSProperties = { display: 'block', fontSize: 12, fontWeight: 600, color: '#4A6E8A', marginBottom: 4 };
