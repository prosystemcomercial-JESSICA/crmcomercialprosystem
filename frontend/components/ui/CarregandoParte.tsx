'use client';

// Aviso mostrado enquanto uma parte da tela carregada sob demanda (next/dynamic) chega ao navegador.
// Telas grandes foram divididas para o celular baixar só o que vai usar (cartão #155 do Satelis Central, 23/12/2026).
// - `sobreposto`: para janelas e gavetas (cobre a tela, como a janela que vai abrir);
// - padrão: um "Carregando…" discreto no lugar da aba ou do painel.

import { Loader2 } from 'lucide-react';

export function CarregandoParte({ sobreposto = false }: { sobreposto?: boolean }) {
  if (sobreposto) {
    return (
      <div style={{ position: 'fixed', inset: 0, zIndex: 65, background: 'rgba(0,0,0,.35)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <div style={{ background: 'var(--t-card-bg)', color: 'var(--t-text)', borderRadius: 10, padding: '12px 18px', display: 'flex', gap: 8, alignItems: 'center', fontSize: 13 }}>
          <Loader2 size={16} className="animate-spin" /> Abrindo…
        </div>
      </div>
    );
  }
  return (
    <div style={{ padding: 24, color: 'var(--t-text-muted)', display: 'flex', gap: 8, alignItems: 'center', fontSize: 13 }}>
      <Loader2 size={16} className="animate-spin" /> Carregando…
    </div>
  );
}

export const carregandoSobreposto = () => <CarregandoParte sobreposto />;
export const carregandoNoLugar = () => <CarregandoParte />;
