'use client';

// Card do lead no funil (kanban) da tela de Leads.

import React from 'react';
import { Phone, Clock, Trash2 } from 'lucide-react';
import { TEMP_CONFIG, ehOrigemPaga } from './comum';
import type { Lead } from './comum';

// ── Kanban Card ───────────────────────────────────────────────────────────────

function iniciaisDono(nome?: string): string {
  if (!nome) return '?';
  const p = nome.trim().split(/\s+/);
  return ((p[0]?.[0] || '') + (p[1]?.[0] || '')).toUpperCase() || '?';
}

// "há X dias" a partir da última interação — só exibido quando não há
// próxima ação agendada (senão o card mostraria dois textos concorrentes).
function diasDesde(dataIso: string): string {
  const dias = Math.floor((Date.now() - new Date(dataIso).getTime()) / 86_400_000);
  if (dias <= 0) return 'Interação hoje';
  if (dias === 1) return 'Última interação: ontem';
  return `Última interação: há ${dias}d`;
}

export function LeadCard({ lead, onClick, onDragStart, onExcluir, podeExcluir }: {
  lead: Lead; onClick: () => void; onDragStart: (e: React.DragEvent) => void;
  onExcluir: () => void; podeExcluir: boolean;
}) {
  const temp = TEMP_CONFIG[lead.temperatura as keyof typeof TEMP_CONFIG] || TEMP_CONFIG.FRIO;
  const empresa = lead.razao_social || lead.nome_fantasia || lead.nome;
  const tel     = lead.responsavel_telefone;
  const tags    = lead.etiquetas_lead || [];
  const donoNome = lead.vendedor_nome || lead.responsavel_nome || '';
  const origemPaga = ehOrigemPaga(lead.origem);
  const atrasado = !!(lead.proximo_contato && new Date(lead.proximo_contato) <= new Date());
  // Etiqueta SDR já é redundante com a origem/etapa do funil — extraída à parte
  // pra não competir por cor no corpo do card; vira só texto junto do dono.
  const etiquetaSdr = tags.find(t => t.etiqueta.nome.startsWith('SDR:'));
  const outrasTags = tags.filter(t => t !== etiquetaSdr);

  const wppLink = tel
    ? `/whatsapp?numero=${tel.replace(/\D/g, '')}&nome=${encodeURIComponent(lead.razao_social || lead.nome || '')}${lead.id ? `&lead=${lead.id}` : ''}`
    : null;

  // UMA cor de destaque por card, nunca mais de uma: prioridade paga (verde)
  // vence atraso (vermelho), que vence o estado neutro. Cor volta a significar
  // "preste atenção aqui", não decoração por SDR/temperatura/completude.
  const destaqueCor = origemPaga ? '#16a34a' : atrasado ? '#dc2626' : null;

  return (
    <div
      onClick={onClick}
      draggable
      onDragStart={onDragStart}
      className="group relative rounded-xl cursor-grab active:cursor-grabbing transition-shadow duration-150 hover:shadow-md overflow-hidden"
      style={{
        background: 'var(--t-card-bg)',
        border: destaqueCor ? `1px solid color-mix(in srgb, ${destaqueCor} 40%, var(--t-card-border))` : '1px solid var(--t-card-border)',
        boxShadow: destaqueCor ? `0 0 0 1px color-mix(in srgb, ${destaqueCor} 18%, transparent)` : undefined,
      }}
    >
      <div className="p-2.5">
        {/* Nome da empresa */}
        <p className="text-[12px] font-semibold leading-snug" style={{ color: 'var(--t-text-primary)' }}>{empresa}</p>

        {/* Sinal de prioridade — único destaque de cor do card */}
        {origemPaga && (
          <p className="flex items-center gap-1 text-[10px] font-semibold mt-1" style={{ color: '#16a34a' }}>
            <span className="w-1.5 h-1.5 rounded-full flex-shrink-0" style={{ background: '#16a34a' }} />
            {lead.origem} · prioridade
          </p>
        )}
        {!origemPaga && atrasado && (
          <p className="flex items-center gap-1 text-[10px] font-semibold mt-1" style={{ color: '#dc2626' }}>
            <Clock size={9} /> Retorno atrasado
          </p>
        )}

        {/* Dono + SDR de origem (texto neutro, sem cor competindo) */}
        <div className="flex items-center gap-1.5 mt-2">
          <span className="inline-flex items-center justify-center rounded-full flex-shrink-0 text-[8px] font-bold" style={{ background: 'var(--t-content-bg)', color: 'var(--t-text-secondary)', width: 17, height: 17 }}>
            {iniciaisDono(donoNome)}
          </span>
          <span className="text-[10px] truncate" style={{ color: 'var(--t-text-secondary)' }}>
            {donoNome || 'Sem responsável'}
            {etiquetaSdr && <span style={{ color: 'var(--t-text-muted)' }}> · {etiquetaSdr.etiqueta.nome}</span>}
          </span>
        </div>

        {/* Detalhes — texto neutro, sem badges coloridos */}
        <div className="flex items-center gap-2 flex-wrap mt-1.5">
          <span className="flex items-center gap-1 text-[9px]" style={{ color: 'var(--t-text-muted)' }}>
            <temp.icon size={9} style={{ color: temp.color, opacity: 0.7 }} />
            {lead.segmento || temp.label}
          </span>
          {tel && (
            <span className="flex items-center gap-0.5 text-[9px]" style={{ color: 'var(--t-text-muted)' }}>
              <Phone size={8} />{tel}
            </span>
          )}
        </div>
        {typeof lead.completude_pct === 'number' && lead.completude_pct < 80 && (
          <p className="text-[9px] mt-1" style={{ color: 'var(--t-text-muted)' }} title="Completude do cadastro">
            Cadastro {lead.completude_pct}% completo
          </p>
        )}

        {/* Valor estimado + próxima ação/última interação — mesma linguagem
            visual neutra do resto do card, sem badge colorido novo. */}
        {(lead.valor_estimado || lead.proximo_contato || lead.ultima_obs_at) && (
          <div className="flex items-center gap-2 flex-wrap mt-1.5 pt-1.5" style={{ borderTop: '1px solid var(--t-card-border)' }}>
            {!!lead.valor_estimado && (
              <span className="text-[9px] font-semibold" style={{ color: 'var(--t-text-secondary)' }} title="Valor estimado da oportunidade">
                {lead.valor_estimado.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 })}
              </span>
            )}
            {lead.proximo_contato && !atrasado && (
              <span className="text-[9px]" style={{ color: 'var(--t-text-muted)' }} title="Próxima ação agendada">
                Próx.: {new Date(lead.proximo_contato).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })}
              </span>
            )}
            {!lead.proximo_contato && lead.ultima_obs_at && (
              <span className="text-[9px]" style={{ color: 'var(--t-text-muted)' }} title="Última interação registrada">
                {diasDesde(lead.ultima_obs_at)}
              </span>
            )}
          </div>
        )}
        {!lead.proximo_contato && (
          <p className="text-[9px] mt-1" style={{ color: 'var(--t-text-muted)' }} title="Defina a próxima ação para este lead">
            Sem próxima ação definida
          </p>
        )}

        {/* Tags (exceto SDR, já mostrada junto ao dono) */}
        {outrasTags.length > 0 && (
          <div className="flex flex-wrap gap-1 mt-2">
            {outrasTags.slice(0, 2).map(t => (
              <span key={t.etiqueta.id} className="text-[8px] font-semibold px-1.5 py-px rounded-full"
                style={{ background: `${t.etiqueta.cor}18`, color: t.etiqueta.cor, border: `1px solid ${t.etiqueta.cor}30` }}>
                {t.etiqueta.nome}
              </span>
            ))}
            {outrasTags.length > 2 && (
              <span className="text-[8px] font-semibold px-1.5 py-px rounded-full" style={{ background: 'var(--t-primary-light)', color: 'var(--t-link)' }}>
                +{outrasTags.length - 2}
              </span>
            )}
          </div>
        )}
      </div>

      {/* Footer */}
      <div className="flex items-center justify-between px-3 py-2" style={{ borderTop: '1px solid var(--t-card-border)' }}>
        <div className="flex items-center gap-2">
          {(lead._count?.observacoes_lead || 0) > 0 && (
            <span className="text-[9px] font-medium" style={{ color: 'var(--t-text-muted)' }}>
              {lead._count?.observacoes_lead} obs.
            </span>
          )}
        </div>
        <div className="flex items-center gap-1.5">
          {podeExcluir && (
            <button
              onClick={e => { e.stopPropagation(); onExcluir(); }}
              onDragStart={e => e.preventDefault()}
              title="Excluir lead"
              className="flex items-center justify-center rounded-full flex-shrink-0 opacity-0 group-hover:opacity-100 transition-opacity hover:bg-red-50"
              style={{ width: 20, height: 20 }}
            >
              <Trash2 size={11} style={{ color: '#dc2626' }} />
            </button>
          )}
          {wppLink && (
            <a
              href={wppLink}
              target="_blank"
              rel="noopener noreferrer"
              onClick={e => e.stopPropagation()}
              onDragStart={e => e.preventDefault()}
              title={`WhatsApp: ${tel}`}
              className="flex items-center justify-center rounded-full flex-shrink-0"
              style={{ width: 20, height: 20, background: '#25D366' }}
            >
              <svg width="10" height="10" viewBox="0 0 24 24" fill="white">
                <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347z"/>
                <path d="M12 0C5.373 0 0 5.373 0 12c0 2.127.559 4.122 1.532 5.847L.057 23.617a.75.75 0 0 0 .921.921l5.696-1.489A11.945 11.945 0 0 0 12 24c6.627 0 12-5.373 12-12S18.627 0 12 0zm0 22c-1.893 0-3.667-.523-5.181-1.432l-.371-.218-3.383.885.898-3.285-.237-.385A9.958 9.958 0 0 1 2 12C2 6.477 6.477 2 12 2s10 4.477 10 10-4.477 10-10 10z"/>
              </svg>
            </a>
          )}
        </div>
      </div>
    </div>
  );
}
