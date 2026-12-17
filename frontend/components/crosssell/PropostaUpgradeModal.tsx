'use client';

// Proposta de upgrade de plano (17/12/2026): prévia da página que o cliente recebe, com o link e a mensagem
// pronta para o WhatsApp. Abre pela venda UPGRADE em Cross-sell › Vendas.
import { useEffect, useState } from 'react';
import { apiClient } from '@/lib/api-client';
import { showToast } from '@/components/ui/Toast';

interface Props { vendaId: string; titulo: string; onClose: () => void }

export default function PropostaUpgradeModal({ vendaId, titulo, onClose }: Props) {
  const [dados, setDados] = useState<{ url: string; caminho: string; mensagem: string } | null>(null);
  const [erro, setErro] = useState('');

  useEffect(() => {
    apiClient.client.get(`/vendas-adicionais/${vendaId}/proposta-upgrade`)
      .then(r => setDados(r.data?.data || null))
      .catch((e: any) => setErro(e?.response?.data?.message || 'Não foi possível gerar a proposta.'));
  }, [vendaId]);

  useEffect(() => {
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [onClose]);

  const copiar = async (texto: string, ok: string) => {
    try { await navigator.clipboard.writeText(texto); showToast.success(ok); }
    catch { showToast.error('Não deu para copiar. Selecione o texto e copie.'); }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-3" onClick={onClose}>
      <div className="ps-card w-full max-w-6xl h-[92vh] rounded-2xl shadow-2xl flex flex-col overflow-hidden" onClick={e => e.stopPropagation()}>
        <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3 border-b border-gray-200">
          <div className="min-w-0">
            <p className="text-xs font-semibold uppercase tracking-wide text-blue-600">Proposta de upgrade</p>
            <h2 className="text-lg font-bold truncate">{titulo}</h2>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {dados && (
              <>
                <button onClick={() => copiar(dados.mensagem, 'Mensagem com o link copiada.')}
                  className="text-sm font-semibold text-white bg-green-600 hover:bg-green-700 rounded-lg px-3 py-2">
                  Copiar mensagem p/ WhatsApp
                </button>
                <button onClick={() => copiar(dados.url, 'Link copiado.')}
                  className="text-sm font-semibold text-blue-700 border border-blue-200 hover:bg-blue-50 rounded-lg px-3 py-2">
                  Copiar link
                </button>
                <a href={dados.caminho} target="_blank" rel="noopener noreferrer"
                  className="text-sm font-semibold border border-gray-200 hover:bg-gray-50 rounded-lg px-3 py-2">
                  Abrir em nova aba
                </a>
              </>
            )}
            <button onClick={onClose} aria-label="Fechar" className="text-2xl leading-none px-2 text-gray-500 hover:text-gray-800">×</button>
          </div>
        </div>
        {dados && <p className="px-5 py-2 text-xs text-gray-500 border-b border-gray-100 break-all">Link do cliente: {dados.url}</p>}
        <div className="flex-1 bg-gray-100">
          {erro ? <p className="p-10 text-center text-red-600">{erro}</p>
            : !dados ? <p className="p-10 text-center text-gray-500">Gerando a proposta…</p>
            : <iframe title="Prévia da proposta de upgrade" src={`${dados.caminho}?previa=1`} className="w-full h-full border-0 bg-white" />}
        </div>
      </div>
    </div>
  );
}
