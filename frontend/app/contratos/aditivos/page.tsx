'use client';

// Termos aditivos do Pacote de Arquivos Fiscais, dentro do módulo Contratos.
// NÃO são contratos novos: a venda conta só como cross-sell (Vendas adicionais). Aqui a equipe
// baixa o termo para o cliente assinar e guarda a cópia assinada que ele devolve.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/lib/auth-context';
import DashboardLayout from '@/components/dashboard/DashboardLayout';
import { apiClient } from '@/lib/api-client';
import { showToast } from '@/components/ui/Toast';
import { abrirDocumentoCliente } from '@/components/clientes/DocumentosCliente';

interface Termo {
  venda_id: string; cliente_id: string; cliente: string; numero: string;
  documento_id: string; nome: string; gerado_em: string;
  valor_mensal: number | null; vendedor_nome: string | null; autorizador_nome: string | null;
  etapa: string | null; status: string | null;
  assinado: { documento_id: string; nome: string; em: string; por: string | null } | null;
}

const brl = (n: number | null) => (n == null ? '—' : n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }));
const data = (s?: string) => (s ? new Date(s).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' }) : '—');

export default function TermosAditivosPage() {
  const { isAuthenticated, loading } = useAuth();
  const router = useRouter();
  const [termos, setTermos] = useState<Termo[] | null>(null);
  const [filtro, setFiltro] = useState<'' | 'aguardando' | 'assinados'>('');
  const [enviando, setEnviando] = useState<string | null>(null);
  const arquivoRef = useRef<HTMLInputElement>(null);
  const alvo = useRef<Termo | null>(null);

  const carregar = useCallback(async () => {
    try {
      const r = await apiClient.client.get('/vendas-adicionais/termos-fiscais');
      setTermos(r.data?.data || []);
    } catch { setTermos([]); }
  }, []);
  useEffect(() => { if (isAuthenticated) carregar(); }, [isAuthenticated, carregar]);

  const lista = useMemo(() => (termos || []).filter(t =>
    filtro === 'aguardando' ? !t.assinado : filtro === 'assinados' ? !!t.assinado : true), [termos, filtro]);
  const aguardando = (termos || []).filter(t => !t.assinado).length;

  const escolherArquivo = (t: Termo) => { alvo.current = t; arquivoRef.current?.click(); };

  const enviarAssinado = async (f: File | undefined) => {
    const t = alvo.current;
    if (!f || !t) return;
    if (f.size > 8 * 1024 * 1024) { showToast.error('Arquivo grande demais', 'O limite é 8 MB.'); return; }
    setEnviando(t.venda_id);
    try {
      const base64 = await new Promise<string>((ok, erro) => {
        const leitor = new FileReader();
        leitor.onload = () => ok(String(leitor.result));
        leitor.onerror = erro;
        leitor.readAsDataURL(f);
      });
      await apiClient.client.post(`/vendas-adicionais/${t.venda_id}/termo-fiscal/assinado`, { mime_type: f.type, conteudo_base64: base64 });
      showToast.success(`Termo ${t.numero} assinado`, 'A cópia assinada ficou guardada na ficha do cliente.');
      await carregar();
    } catch (e: any) {
      showToast.error('Não deu certo', e?.response?.data?.message || 'Tente de novo.');
    } finally {
      setEnviando(null);
      if (arquivoRef.current) arquivoRef.current.value = '';
    }
  };

  if (loading || !isAuthenticated) return null;

  const filtroBtn = (k: typeof filtro, rot: string) => (
    <button key={k} onClick={() => setFiltro(k)} aria-pressed={filtro === k}
      className="h-8 px-3 text-xs font-semibold rounded-lg"
      style={{ border: '1px solid var(--t-card-border)', background: filtro === k ? 'var(--t-link)' : 'var(--t-card-bg)', color: filtro === k ? '#fff' : 'var(--t-text-secondary)' }}>
      {rot}
    </button>
  );

  return (
    <DashboardLayout>
      <div className="ios-tela w-full px-4 sm:px-6 py-4 space-y-4" style={{ background: 'var(--t-content-bg)', minHeight: 'calc(100vh - 56px)' }}>
        <input ref={arquivoRef} type="file" accept="application/pdf,image/jpeg,image/png,image/webp" hidden
          onChange={e => enviarAssinado(e.target.files?.[0])} />

        <div className="flex items-center justify-between flex-wrap gap-3">
          <div>
            <button onClick={() => router.push('/contratos')} className="text-xs font-semibold mb-1" style={{ color: 'var(--t-link)' }}>← Contratos Comerciais</button>
            <h1 className="ios-large-title text-xl font-bold tracking-tight" style={{ color: 'var(--t-text-primary)' }}>Termos aditivos</h1>
            <p className="text-xs mt-0.5" style={{ color: 'var(--t-text-muted)' }}>
              Pacote de Arquivos Fiscais · contam como cross-sell, não como contrato novo · {aguardando} aguardando assinatura
            </p>
          </div>
          <div className="flex gap-2">
            {filtroBtn('', 'Todos')}
            {filtroBtn('aguardando', 'Aguardando assinatura')}
            {filtroBtn('assinados', 'Assinados')}
          </div>
        </div>

        <div className="ps-card rounded-xl overflow-x-auto">
          {termos === null ? (
            <p className="p-4 text-sm" style={{ color: 'var(--t-text-muted)' }}>Carregando…</p>
          ) : lista.length === 0 ? (
            <p className="p-4 text-sm" style={{ color: 'var(--t-text-muted)' }}>
              Nenhum termo aqui. O termo sai sozinho quando a venda do Pacote Fiscal é aceita (quadro de Serviços) ou confirmada (Indicações) com o nome e o CPF de quem autorizou.
            </p>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-[11px] uppercase tracking-wider" style={{ color: 'var(--t-text-muted)' }}>
                  <th className="px-4 py-2">Nº</th><th className="px-4 py-2">Cliente</th><th className="px-4 py-2">Valor</th>
                  <th className="px-4 py-2">Autorizado por</th><th className="px-4 py-2">Vendedor</th><th className="px-4 py-2">Gerado em</th>
                  <th className="px-4 py-2">Assinatura</th><th className="px-4 py-2"></th>
                </tr>
              </thead>
              <tbody>
                {lista.map(t => (
                  <tr key={t.documento_id} style={{ borderTop: '1px solid var(--t-card-border)', color: 'var(--t-text-primary)' }}>
                    <td className="px-4 py-3 font-semibold whitespace-nowrap">{t.numero}</td>
                    <td className="px-4 py-3">
                      <button onClick={() => router.push(`/clientes/${t.cliente_id}`)} className="text-left hover:underline">{t.cliente || '—'}</button>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">{t.valor_mensal ? `${brl(t.valor_mensal)}/mês` : '—'}</td>
                    <td className="px-4 py-3">{t.autorizador_nome || '—'}</td>
                    <td className="px-4 py-3">{t.vendedor_nome || '—'}</td>
                    <td className="px-4 py-3 whitespace-nowrap">{data(t.gerado_em)}</td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      {t.assinado
                        ? <span className="text-xs font-semibold px-2 py-1 rounded-full" style={{ background: '#16a34a1a', color: '#16a34a' }}>✓ Assinado em {data(t.assinado.em)}</span>
                        : <span className="text-xs font-semibold px-2 py-1 rounded-full" style={{ background: '#d977061a', color: '#b45309' }}>Aguardando assinatura</span>}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex gap-2 justify-end flex-wrap">
                        <button onClick={() => abrirDocumentoCliente(t.cliente_id, t.documento_id, t.nome).catch(() => showToast.error('Não deu certo', 'Tente de novo.'))}
                          className="h-7 px-2.5 text-xs font-semibold rounded-lg whitespace-nowrap"
                          style={{ border: '1px solid var(--t-card-border)', background: 'var(--t-card-bg)', color: 'var(--t-text-secondary)' }}>⬇ Termo</button>
                        {t.assinado && (
                          <button onClick={() => abrirDocumentoCliente(t.cliente_id, t.assinado!.documento_id, t.assinado!.nome).catch(() => showToast.error('Não deu certo', 'Tente de novo.'))}
                            className="h-7 px-2.5 text-xs font-semibold rounded-lg whitespace-nowrap"
                            style={{ border: '1px solid #16a34a', background: 'var(--t-card-bg)', color: '#16a34a' }}>⬇ Assinado</button>
                        )}
                        <button onClick={() => escolherArquivo(t)} disabled={enviando === t.venda_id}
                          className="h-7 px-2.5 text-xs font-semibold rounded-lg text-white whitespace-nowrap"
                          style={{ background: t.assinado ? '#64748b' : '#16a34a', opacity: enviando === t.venda_id ? 0.6 : 1 }}>
                          {enviando === t.venda_id ? 'Enviando…' : t.assinado ? 'Trocar assinado' : '✍ Enviar assinado'}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </DashboardLayout>
  );
}
