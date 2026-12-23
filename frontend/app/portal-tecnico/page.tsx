'use client';

import { useEffect, useState, useCallback } from 'react';
import { useAuth } from '@/lib/auth-context';
import { apiClient } from '@/lib/api-client';
import { CronometroBarra, PainelMeuDia } from '@/components/implantacao/Cronometro';
import { PainelInicio } from '@/components/implantacao/Inicio';
import { SinoAvisos, PainelAvisos } from '@/components/implantacao/portal/avisos';
import { BuscaGlobal } from '@/components/implantacao/portal/busca';
import { useSearchParams, useRouter } from 'next/navigation';
import dynamic from 'next/dynamic';
import { carregandoNoLugar } from '@/components/ui/CarregandoParte';
import Image from 'next/image';
import SidebarMenu from '@/components/dashboard/SidebarMenu';
import { Menu as IconeMenu, Moon, Sun, LogOut } from 'lucide-react';
import { useTheme } from '@/lib/theme-context';
import { Headphones, CalendarCheck, X, Loader2, MessageSquare, BarChart2, Timer, Zap, LayoutGrid, Star, BookMarked, Edit3 } from 'lucide-react';
import type { Ticket } from './_abas/comum';

// ─── abas carregadas sob demanda ──────────────────────────────────────────────
// Cada aba só é baixada quando aberta (23/12/2026, cartão #155): no celular o portal abre bem mais leve.
// Ficam carregados de início só o Início (aba padrão), o topo (busca, cronômetro, sino) e o menu.
const QuadroDemandas = dynamic(() => import('@/components/implantacao/portal/quadro').then((m) => m.QuadroDemandas), { ssr: false, loading: carregandoNoLugar });
const PainelAgendaTecnico = dynamic(() => import('@/components/implantacao/Agenda').then((m) => m.PainelAgendaTecnico), { ssr: false, loading: carregandoNoLugar });
const PainelGestaoImplantacao = dynamic(() => import('@/components/implantacao/portal/gestao').then((m) => m.PainelGestaoImplantacao), { ssr: false, loading: carregandoNoLugar });
const ConfigPortalImplantacao = dynamic(() => import('@/components/implantacao/portal/config').then((m) => m.ConfigPortalImplantacao), { ssr: false, loading: carregandoNoLugar });
const AbaSuporte = dynamic(() => import('./_abas/AbaSuporte'), { ssr: false, loading: carregandoNoLugar });
const AbaAtendimento = dynamic(() => import('./_abas/AbaAtendimento'), { ssr: false, loading: carregandoNoLugar });
const AbaKb = dynamic(() => import('./_abas/AbaKb'), { ssr: false, loading: carregandoNoLugar });
const AbaCsat = dynamic(() => import('./_abas/AbaCsat'), { ssr: false, loading: carregandoNoLugar });
const AbaDemandas = dynamic(() => import('./_abas/AbaDemandas'), { ssr: false, loading: carregandoNoLugar });
const AbaImplantacoes = dynamic(() => import('./_abas/AbaImplantacoes'), { ssr: false, loading: carregandoNoLugar });

// ─── página principal ─────────────────────────────────────────────────────────

type Tab = 'agenda' | 'inicio' | 'quadro' | 'servicos' | 'avisos' | 'painel' | 'config' | 'meudia' | 'implantacoes' | 'onboarding' | 'atendimento' | 'suporte' | 'demandas' | 'kb' | 'csat';

export default function PortalTecnicoPage() {
  const { isAuthenticated, loading, user, logout } = useAuth();
  const { mode, toggleMode } = useTheme();
  // Sem sessão (navegador sem login ou sessão vencida): vai para o login, como as outras telas. Antes o portal
  // mostrava o menu e ficava em "Carregando…" para sempre (15/10/2026).
  const roteador = useRouter();
  // Menu lateral no celular (o mesmo do CRM, que no celular abre por cima da tela).
  const [menuAberto, setMenuAberto] = useState(false);
  useEffect(() => { if (!loading && !isAuthenticated) roteador.replace('/'); }, [loading, isAuthenticated, roteador]);
  const gestaoTecnica = ['CEO', 'DIRETOR', 'ADMIN', 'SUPERVISAO_COMERCIAL', 'SUPERVISAO', 'SUPERVISAO_TECNICA'].includes(String((user as any)?.role || '').toUpperCase());
  const searchParams = useSearchParams();
  const tabParam = searchParams.get('tab') as Tab | null;
  // ?demanda=<id> abre o card direto no Quadro (link do aviso de nova demanda no WhatsApp, 12/11/2026).
  const demandaParam = searchParams.get('demanda');
  const [tab, setTab] = useState<Tab>(demandaParam || tabParam === 'onboarding' ? 'quadro' : (tabParam || 'inicio'));
  const [abrirDemanda, setAbrirDemanda] = useState<string | null>(demandaParam);

  // Bootstrap auth from URL token (when opened as external window)
  useEffect(() => {
    const token = searchParams.get('token');
    if (token && typeof window !== 'undefined') {
      localStorage.setItem('accessToken', token);
      apiClient.setTokens(token, '');
      // Remove token from URL then reload so auth-context picks it up from localStorage
      const url = new URL(window.location.href);
      url.searchParams.delete('token');
      window.history.replaceState({}, '', url.toString());
      window.location.reload();
    }
  }, []);


  // ── Suporte state ──
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [ticketStats, setTicketStats] = useState<any[]>([]);
  const [ticketStatusFilter, setTicketStatusFilter] = useState('');
  const [ticketPrioFilter, setTicketPrioFilter] = useState('');
  const [ticketLoading, setTicketLoading] = useState(true);

  // ── loaders ───────────────────────────────────────────────────────────────

  const loadTickets = useCallback(() => {
    setTicketLoading(true);
    const params: any = {};
    if (ticketStatusFilter) params.status = ticketStatusFilter;
    if (ticketPrioFilter)   params.prioridade = ticketPrioFilter;
    apiClient.getTickets(params)
      .then(res => {
        setTickets(res.data.data.tickets);
        setTicketStats(res.data.data.stats || []);
      })
      .catch(console.error)
      .finally(() => setTicketLoading(false));
  }, [ticketStatusFilter, ticketPrioFilter]);

  useEffect(() => { if (isAuthenticated) loadTickets(); }, [isAuthenticated, loadTickets]);

  if (loading) {
    return (
      <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--t-content-bg)' }}>
        <Loader2 size={32} className="animate-spin" style={{ color: 'var(--t-link)' }} />
      </div>
    );
  }

  // Tela sóbria (16/10/2026): o mesmo menu, a mesma barra do topo e as mesmas cores do CRM, como a tela do WhatsApp.
  const SIDEBAR_GROUPS = [
    {
      group: 'Implantação',
      color: '#286397',
      items: [
        // 'Demandas (SLA)' escondida: lia SolicitacaoServico, que nunca existiu em produção (substituída por Quadro/Serviços).
        { key: 'inicio'      as Tab, label: 'Início',       icon: Star,         badge: null },
        { key: 'quadro'      as Tab, label: 'Quadro',       icon: LayoutGrid,   badge: null },
        { key: 'agenda'      as Tab, label: 'Agenda',       icon: CalendarCheck, badge: null },
        { key: 'meudia'      as Tab, label: 'Meu dia',      icon: Timer,        badge: null },
        { key: 'avisos'      as Tab, label: 'Avisos',       icon: Zap,          badge: null },
        // 'Implantações' (lista antiga com Datas/Executar) saiu do menu: tudo isso está no card do Quadro.
        // 'Onboarding técnico' saiu do menu (13/11/2026): etapa, barra e prazo ficam no próprio card do Quadro.
      ],
    },
    {
      group: 'Suporte',
      color: '#7c3aed',
      items: [
        { key: 'suporte'    as Tab, label: 'Tickets & SLA', icon: Headphones,    badge: tickets.filter(t => t.status === 'ABERTO').length || null },
        { key: 'atendimento'as Tab, label: 'Templates',     icon: MessageSquare, badge: null },
        // Satisfação (CSAT) é só da supervisão, não do técnico.
        ...(gestaoTecnica ? [{ key: 'csat' as Tab, label: 'Satisfação', icon: Star, badge: null }] : []),
      ],
    },
    ...(gestaoTecnica ? [{
      group: 'Gestão',
      color: '#7c3aed',
      items: [
        { key: 'painel' as Tab, label: 'Painel da implantação', icon: BarChart2, badge: null },
        { key: 'config' as Tab, label: 'Configurações', icon: Edit3, badge: null },
      ],
    }] : []),
    {
      group: 'Conhecimento',
      color: '#0891b2',
      items: [
        { key: 'kb' as Tab, label: 'Base de Conhecimento', icon: BookMarked, badge: null },
      ],
    },
  ];

  const TAB_TITLE: Record<Tab, string> = {
    demandas:     'Demandas Técnicas',
    inicio:       'Início',
    agenda:       'Agenda com os clientes',
    quadro:      'Quadro · implantações e serviços',
    servicos:     'Serviços técnicos',
    avisos:       'Avisos',
    painel:       'Painel da implantação',
    config:       'Configurações do portal',
    meudia:       'Meu dia · cronômetro',
    implantacoes: 'Implantações',
    onboarding:   'Onboarding técnico · primeiro contato',
    suporte:      'Suporte — Tickets & SLA',
    atendimento:  'Templates de Atendimento',
    kb:           'Base de Conhecimento',
    csat:         'Satisfação (CSAT)',
  };


  return (
    <div style={{ minHeight: '100vh', background: 'var(--t-content-bg)', display: 'flex', flexDirection: 'column' }}>

      {/* ── Barra do topo: a mesma do CRM (logo Prosystem) com as ferramentas do portal ── */}
      <header className="ps-topbar pt-cab flex-shrink-0 flex items-center gap-3 px-4 h-14" style={{ position: 'sticky', top: 0, zIndex: 50 }}>
        <button onClick={() => setMenuAberto(true)} className="md:hidden flex-shrink-0 p-1.5 rounded-lg" style={{ color: 'var(--t-text-muted)' }} aria-label="Abrir menu">
          <IconeMenu size={20} />
        </button>
        <a href="/dashboard" className="flex items-center select-none flex-shrink-0" aria-label="Prosystem">
          <Image src={mode === 'escuro' ? '/logo-prosystem-escuro.png' : '/logo-prosystem-cropped.png'} alt="Prosystem" width={1712} height={267} className="object-contain" style={{ width: 'auto', height: 22 }} priority />
        </a>
        <span className="pt-topo-extra" style={{ fontSize: 12, fontWeight: 600, color: 'var(--t-text-muted)', paddingLeft: 10, borderLeft: '1px solid var(--t-card-border)' }}>Portal Técnico</span>
        <div style={{ flex: 1 }} />
        <BuscaGlobal onAbrir={(id: string) => { setAbrirDemanda(id); setTab('quadro'); }} />
        <CronometroBarra />
        <SinoAvisos onAbrir={() => setTab('avisos')} onAbrirDemanda={(id: string) => { setAbrirDemanda(id); setTab('quadro'); }} />
        {/* Modo escuro: o mesmo do CRM (mesma preferência salva no navegador). */}
        <button className="pt-sem-celular" onClick={toggleMode} title={mode === 'claro' ? 'Modo escuro' : 'Modo claro'} aria-label={mode === 'claro' ? 'Ativar modo escuro' : 'Ativar modo claro'}
          style={{ width: 30, height: 30, borderRadius: 6, border: '1px solid var(--t-card-border)', background: 'transparent', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--t-text-muted)' }}>
          {mode === 'claro' ? <Moon size={14} /> : <Sun size={14} />}
        </button>
        {/* Sair: sem ele, quem entrava com usuário Técnico ficava preso no portal, porque a tela de login manda
            esse perfil direto para cá (30/11/2026). Aparece também no celular. */}
        <button onClick={async () => { try { await logout(); } finally { window.location.href = '/'; } }} title="Sair (trocar de usuário)" aria-label="Sair"
          style={{ height: 30, padding: '0 10px', borderRadius: 6, border: '1px solid var(--t-card-border)', background: 'transparent', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, color: 'var(--t-text-muted)' }}>
          <LogOut size={14} /><span className="pt-topo-extra">Sair</span>
        </button>
        <button className="pt-sem-celular" onClick={() => window.close()} title="Fechar portal" aria-label="Fechar portal"
          style={{ width: 30, height: 30, borderRadius: 6, border: '1px solid var(--t-card-border)', background: 'transparent', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--t-text-muted)' }}>
          <X size={14} />
        </button>
      </header>

      {/* ── Corpo: menu do CRM + conteúdo ── */}
      <div style={{ flex: 1, display: 'flex', overflow: 'hidden', position: 'relative' }}>
        <style>{`
          @media (max-width: 900px) {
            .pt-topo-extra { display: none !important; }
            .pt-conteudo { padding: 10px !important; }
          }
          .pt-so-celular { display: none; }
          @media (max-width: 640px) { .pt-sem-celular { display: none !important; } .pt-so-celular { display: inline-block; } }
        `}</style>
        {menuAberto && <div onClick={() => setMenuAberto(false)} className="md:hidden fixed inset-0 bg-black/50" style={{ zIndex: 60 }} />}
        <SidebarMenu
          groups={SIDEBAR_GROUPS.map(g => ({ label: g.group, items: g.items.map(i => ({ href: i.key, icon: i.icon, label: i.label, badge: i.badge })) }))}
          pathname={tab} open={menuAberto} onClose={() => setMenuAberto(false)}
          onSelect={item => setTab(item.href as Tab)} rodape="Portal Técnico · Prosystem" iniciarAberto />

        {/* ── CONTENT ── */}
        <div className="pt-conteudo ps-content" style={{ flex: 1, minWidth: 0, overflowY: 'auto', padding: 12 }}>
        {/* Cabeçalho da página, como no WhatsApp: título à esquerda, sem cartão em volta. */}
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 10, margin: '2px 2px 10px' }}>
          <h1 style={{ fontSize: 18, fontWeight: 700, color: 'var(--t-text-primary)', margin: 0 }}>{TAB_TITLE[tab]}</h1>
        </div>

        {tab === 'demandas' && <AbaDemandas />}

        {/* ── TAB: IMPLANTAÇÕES ── */}
        {tab === 'meudia' && <PainelMeuDia gestao={gestaoTecnica} />}
        {tab === 'agenda' && <PainelAgendaTecnico gestao={gestaoTecnica} onAbrirDemanda={(id: string) => { setAbrirDemanda(id); setTab('quadro'); }} />}
        {tab === 'inicio' && <PainelInicio gestao={gestaoTecnica} irPara={(t: string, id?: string) => { setAbrirDemanda(id || null); setTab(t as Tab); }} />}
        {(tab === 'quadro' || tab === 'servicos') && <QuadroDemandas gestao={gestaoTecnica} abrirId={abrirDemanda} onAberto={() => setAbrirDemanda(null)} />}
        {tab === 'avisos' && <PainelAvisos gestao={gestaoTecnica} />}
        {tab === 'painel' && gestaoTecnica && <PainelGestaoImplantacao />}
        {tab === 'config' && gestaoTecnica && <ConfigPortalImplantacao />}

        {tab === 'implantacoes' && <AbaImplantacoes />}

        {tab === 'atendimento' && <AbaAtendimento />}

        {tab === 'suporte' && (
          <AbaSuporte tickets={tickets} ticketStats={ticketStats} ticketStatusFilter={ticketStatusFilter} setTicketStatusFilter={setTicketStatusFilter}
            ticketPrioFilter={ticketPrioFilter} setTicketPrioFilter={setTicketPrioFilter} ticketLoading={ticketLoading} loadTickets={loadTickets} />
        )}

        {tab === 'kb' && <AbaKb />}

        {tab === 'csat' && gestaoTecnica && <AbaCsat />}

      </div>{/* fim: div content */}
      </div>{/* fim: div body (sidebar + content) */}
    </div>
  );
}
