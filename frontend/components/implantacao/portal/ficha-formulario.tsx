'use client';

// Formulário com salvamento automático usado na ficha de coleta e no primeiro contato.

import { useCallback, useEffect, useRef, useState } from 'react';
import { Loader2, CheckCircle } from 'lucide-react';
import { erroDe, btn } from './comum';

// ─── Salvamento automático com reforço no botão ─────────────────────────────
// Sim/Não, opções e números salvam na hora (agendar); texto salva ao sair do campo (marcar + sair),
// para não gravar palavra pela metade. Fechar a ficha com algo pendente também salva.
export function useAutoSalvar(salvarFn: () => Promise<void>) {
  const fn = useRef(salvarFn);
  fn.current = salvarFn;
  const pend = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [estado, setEstado] = useState<'ok' | 'pendente' | 'salvando' | 'erro'>('ok');
  const [hora, setHora] = useState<string | null>(null);
  const [erro, setErro] = useState('');
  const salvarJa = useCallback(async () => {
    if (timer.current) clearTimeout(timer.current);
    pend.current = false;
    setEstado('salvando');
    try {
      await fn.current();
      setEstado(pend.current ? 'pendente' : 'ok');
      setHora(new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' }));
    } catch (e) { pend.current = true; setEstado('erro'); setErro(erroDe(e)); }
  }, []);
  const agendar = useCallback((ms = 500) => {
    pend.current = true; setEstado('pendente');
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(salvarJa, ms);
  }, [salvarJa]);
  const marcar = useCallback(() => { pend.current = true; setEstado('pendente'); }, []);
  const sair = useCallback(() => { if (pend.current) salvarJa(); }, [salvarJa]);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); if (pend.current) fn.current().catch(() => {}); }, []);
  const texto = estado === 'salvando' ? 'Salvando…' : estado === 'pendente' ? 'Alteração ainda não salva' : estado === 'erro' ? `Não salvou: ${erro} Clique em Salvar.` : hora ? `Salvo automaticamente às ${hora}` : 'Cada resposta é salva sozinha';
  return { estado, texto, salvarJa, agendar, marcar, sair };
}

/** Rodapé fixo dos formulários: situação do salvamento + botão de reforço. */
export function RodapeSalvar({ auto, rotulo, children }: { auto: ReturnType<typeof useAutoSalvar>; rotulo: string; children?: React.ReactNode }) {
  return (
    <div className="pf-rodape">
      {children}
      <span className="pf-salvo" data-estado={auto.estado} aria-live="polite">{auto.texto}</span>
      <span style={{ flex: 1 }} />
      <button disabled={auto.estado === 'salvando'} onClick={auto.salvarJa} style={{ ...btn('#286397'), minHeight: 42, padding: '0 20px', fontSize: 14 }}>
        {auto.estado === 'salvando' ? <Loader2 size={14} className="animate-spin" /> : <CheckCircle size={14} />} {rotulo}
      </button>
    </div>
  );
}

/** Um campo da ficha de coleta: Sim/Não e opções curtas em botões, número com − e +, texto, texto longo ou lista. */
export function CampoColeta({ c, id, valor, mudar, sair }: { c: any; id: string; valor: any; mudar: (v: string, imediato: boolean) => void; sair: () => void }) {
  const v = valor == null ? '' : String(valor);
  if (c.tipo === 'opcoes' && c.opcoes.length <= 3 && c.opcoes.every((o: string) => o.length <= 12)) {
    return (
      <div className="pf-seg" role="group" aria-label={c.label}>
        {c.opcoes.map((o: string, k: number) => (
          <button key={o} id={k === 0 ? id : undefined} type="button" data-v={o} aria-pressed={v === o} onClick={() => mudar(v === o ? '' : o, true)}>{o}</button>
        ))}
      </div>
    );
  }
  if (c.tipo === 'opcoes') return <select id={id} value={v} onChange={e => mudar(e.target.value, true)} className="ps-input w-full"><option value="">Escolha…</option>{c.opcoes.map((o: string) => <option key={o}>{o}</option>)}</select>;
  if (c.tipo === 'numero') {
    const n = Number(v) || 0;
    return (
      <div className="pf-num-campo">
        <button type="button" aria-label={`Diminuir ${c.label}`} onClick={() => mudar(n > 1 ? String(n - 1) : '', true)}>−</button>
        <input id={id} inputMode="numeric" value={v} onChange={e => mudar(e.target.value.replace(/\D/g, ''), false)} onBlur={sair} className="ps-input" placeholder="0" />
        <button type="button" aria-label={`Aumentar ${c.label}`} onClick={() => mudar(String(n + 1), true)}>+</button>
      </div>
    );
  }
  if (c.tipo === 'longo') return <textarea id={id} rows={3} value={v} onChange={e => mudar(e.target.value, false)} onBlur={sair} className="ps-input w-full" />;
  return <input id={id} value={v} onChange={e => mudar(e.target.value, false)} onBlur={sair} className="ps-input w-full" />;
}
