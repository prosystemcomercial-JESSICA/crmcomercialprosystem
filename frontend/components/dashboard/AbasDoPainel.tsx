'use client';

// Barra de abas no topo das telas que pertencem a um painel do menu (Comercial, Clientes/CS,
// Diretoria, Leads). Cada aba é a tela que já existia, com o endereço de sempre. Só aparece
// quando a pessoa tem 2 ou mais abas liberadas naquele painel. Regras em lib/menu-paineis.ts.

import Link from 'next/link';
import { abasVisiveis, painelDaRota, type UsuarioMenu } from '@/lib/menu-paineis';

export default function AbasDoPainel({ pathname, user }: { pathname: string | null; user: UsuarioMenu }) {
  const achado = painelDaRota(pathname);
  if (!achado) return null;
  const abas = abasVisiveis(achado.painel, user);
  if (abas.length < 2 || !abas.some(a => a.href === achado.href)) return null;
  return (
    <nav aria-label={achado.painel.label} className="ios-abas flex items-end gap-1 overflow-x-auto"
      style={{ borderBottom: '2px solid var(--t-card-border)', marginBottom: 12 }}>
      <span aria-hidden="true" className="whitespace-nowrap"
        style={{ padding: '9px 10px 9px 4px', fontSize: 11, fontWeight: 800, letterSpacing: '0.04em', textTransform: 'uppercase', color: 'var(--t-text-muted)' }}>
        {achado.painel.label}
      </span>
      {abas.map(aba => {
        const atual = aba.href === achado.href;
        const estilo: React.CSSProperties = {
          padding: '9px 14px', fontSize: 12, fontWeight: 700, textDecoration: 'none',
          color: atual ? 'var(--t-primary-dark)' : 'var(--t-text-muted)',
          borderBottom: atual ? '2px solid var(--t-primary-dark)' : '2px solid transparent',
          marginBottom: -2,
        };
        return aba.novaAba
          ? <a key={aba.href} href={aba.href} target="_blank" rel="noopener" className="whitespace-nowrap" style={estilo} title="Abre em outra aba do navegador">{aba.label} ↗</a>
          : <Link key={aba.href} href={aba.href} className={`whitespace-nowrap ${atual ? 'ativa' : ''}`} style={estilo} aria-current={atual ? 'page' : undefined}>{aba.label}</Link>;
      })}
    </nav>
  );
}
