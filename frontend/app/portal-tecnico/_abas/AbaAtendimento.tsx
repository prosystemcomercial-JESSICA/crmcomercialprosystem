'use client';

// Aba "Templates de Atendimento" do Portal Técnico.
// Separada da página do Portal Técnico em 23/12/2026 (cartão #155): só é baixada quando a aba é aberta.

import { useState } from 'react';
import {
  Wrench, Rocket, Headphones, CalendarCheck, Clock,
  CheckCircle, X, Loader2, FileText, Briefcase, Coins, BookOpen,
  Copy, Check, AlertTriangle, User, MessageSquare, Send, ChevronDown,
  BarChart2, Timer, ShieldAlert, PhoneCall, Mail, Zap,
  LayoutGrid, RefreshCw, Printer, Building2, ArrowRight, Plus,
  Star, Database, BookMarked, ThumbsUp, ThumbsDown, Edit3, Trash2, FolderOpen, Eye, Globe,
} from 'lucide-react';
import { CATS_ATEND, SEV_COLOR, TEMPLATES, VARIAVEIS } from './comum';

export default function AbaAtendimento() {
  const [catFilter, setCatFilter] = useState('all');
  const [canalAtivo, setCanalAtivo] = useState<Record<string, 'whatsapp' | 'email' | 'telefone'>>({});
  const [copiadoId, setCopiadoId] = useState<string | null>(null);

  const canalDo = (t: typeof TEMPLATES[0]) => canalAtivo[t.id] || (Object.keys(t.canais)[0] as any);

  const copiar = (id: string, texto: string) => {
    navigator.clipboard.writeText(texto);
    setCopiadoId(id);
    setTimeout(() => setCopiadoId(null), 2000);
  };

  const templatesFiltrados = catFilter === 'all'
    ? TEMPLATES
    : TEMPLATES.filter(t => t.cat === catFilter);

  return (
    <div>
      {/* Variáveis */}
      <div className="ps-card rounded-xl p-4 mb-5" style={{ border: '1px solid var(--t-card-border)' }}>
        <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--t-text-muted)', marginBottom: 8 }}>VARIÁVEIS DISPONÍVEIS</div>
        <div className="flex flex-wrap gap-2">
          {VARIAVEIS.map(v => (
            <button key={v} onClick={() => copiar(v, v)}
              style={{ fontSize: 11, fontWeight: 600, padding: '3px 8px', borderRadius: 6, cursor: 'pointer',
                border: '1px solid var(--t-card-border)', background: 'var(--t-content-bg)', color: 'var(--t-link)' }}>
              {v}
            </button>
          ))}
        </div>
      </div>

      {/* Filtros categoria */}
      <div className="flex gap-2 flex-wrap mb-5">
        {CATS_ATEND.map(c => (
          <button key={c.id} onClick={() => setCatFilter(c.id)}
            style={{ padding: '5px 12px', borderRadius: 6, fontSize: 12, fontWeight: 600, cursor: 'pointer',
              border: catFilter === c.id ? 'none' : '1px solid var(--t-card-border)',
              background: catFilter === c.id ? c.cor : 'var(--t-card-bg)',
              color: catFilter === c.id ? '#fff' : 'var(--t-text-muted)' }}>
            {c.label}
          </button>
        ))}
      </div>

      {/* Lista de templates */}
      <div className="space-y-4">
        {templatesFiltrados.map(t => {
          const canal = canalDo(t);
          const canaisDisponiveis = Object.keys(t.canais) as ('whatsapp' | 'email' | 'telefone')[];
          const sev = SEV_COLOR[t.severity] || SEV_COLOR.baixa;
          const copiado = copiadoId === `${t.id}-${canal}`;
          return (
            <div key={t.id} className="ps-card rounded-xl overflow-hidden" style={{ border: '1px solid var(--t-card-border)' }}>
              <div style={{ padding: '12px 16px', borderBottom: '1px solid var(--t-card-border)', display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 }}>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div className="flex items-center gap-2 flex-wrap mb-1">
                    <span style={{ fontSize: 10, fontWeight: 700, padding: '2px 6px', borderRadius: 4, background: sev.bg, color: sev.cor }}>{t.severity.toUpperCase()}</span>
                    <span style={{ fontSize: 10, color: 'var(--t-text-muted)' }}>{t.catLabel}</span>
                    <span style={{ fontSize: 10, color: 'var(--t-text-muted)' }}>{t.id}</span>
                  </div>
                  <div style={{ fontWeight: 700, color: 'var(--t-text-primary)', fontSize: 14 }}>{t.titulo}</div>
                  <div style={{ fontSize: 12, color: 'var(--t-text-muted)', marginTop: 2 }}>{t.cenario}</div>
                </div>
                <div className="flex gap-1 flex-shrink-0">
                  {canaisDisponiveis.map(c => (
                    <button key={c} onClick={() => setCanalAtivo(p => ({ ...p, [t.id]: c }))}
                      style={{ fontSize: 10, fontWeight: 600, padding: '3px 8px', borderRadius: 6, cursor: 'pointer',
                        border: canal === c ? 'none' : '1px solid var(--t-card-border)',
                        background: canal === c ? '#286397' : 'var(--t-card-bg)',
                        color: canal === c ? '#fff' : 'var(--t-text-muted)' }}>
                      {c === 'whatsapp' ? 'WhatsApp' : c === 'email' ? 'E-mail' : 'Telefone'}
                    </button>
                  ))}
                </div>
              </div>
              <div style={{ padding: '12px 16px' }}>
                <pre style={{ fontSize: 12.5, lineHeight: 1.7, color: 'var(--t-text-primary)', whiteSpace: 'pre-wrap', wordBreak: 'break-word', margin: 0, fontFamily: 'inherit' }}>
                  {(t.canais as any)[canal]}
                </pre>
                <div className="flex justify-end mt-3">
                  <button onClick={() => copiar(`${t.id}-${canal}`, (t.canais as any)[canal])}
                    style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, fontWeight: 700, padding: '6px 14px', borderRadius: 6, cursor: 'pointer',
                      border: 'none', background: copiado ? '#dcfce7' : '#286397', color: copiado ? '#15803d' : '#fff' }}>
                    {copiado ? <><Check size={13} />Copiado!</> : <><Copy size={13} />Copiar</>}
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
