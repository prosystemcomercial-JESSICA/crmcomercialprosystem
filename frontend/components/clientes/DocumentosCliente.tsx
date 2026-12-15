'use client';

// Contratos e documentos guardados na ficha do cliente (ex.: termo aditivo do Pacote Fiscal,
// gerado sozinho quando a venda é confirmada com o nome e o CPF de quem autorizou).
import { useEffect, useState } from 'react';
import { apiClient } from '@/lib/api-client';

interface Doc {
  id: string;
  nome: string;
  tipo: string;
  mime_type: string;
  tamanho: number;
  descricao?: string | null;
  enviado_por_nome?: string | null;
  created_at: string;
}

const TIPO: Record<string, string> = { CONTRATO: '📄 Contrato', COMPROVANTE: '🧾 Comprovante', IDENTIDADE: '🪪 Identidade', NOTA_FISCAL: '🧾 Nota fiscal', OUTRO: '📎 Outro' };

export async function abrirDocumentoCliente(clienteId: string, docId: string, nome: string) {
  const res = await apiClient.client.get(`/clientes/${clienteId}/documentos/${docId}/download`, { responseType: 'blob' });
  const url = URL.createObjectURL(res.data as Blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = nome;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

export default function DocumentosCliente({ clienteId }: { clienteId: string }) {
  const [docs, setDocs] = useState<Doc[] | null>(null);
  const [erro, setErro] = useState('');

  useEffect(() => {
    apiClient.client.get(`/clientes/${clienteId}/documentos`)
      .then(r => setDocs(r.data?.data || []))
      .catch(() => { setDocs([]); setErro('Não foi possível carregar os documentos.'); });
  }, [clienteId]);

  if (docs === null) return <p className="text-xs" style={{ color: 'var(--t-text-muted)' }}>Carregando…</p>;
  if (erro) return <p className="text-xs text-red-600">{erro}</p>;
  if (!docs.length) return <p className="text-xs" style={{ color: 'var(--t-text-muted)' }}>Nenhum documento guardado ainda. O termo aditivo do Pacote Fiscal aparece aqui quando a venda é confirmada.</p>;

  return (
    <div className="space-y-2">
      {docs.map(d => (
        <div key={d.id} className="rounded-lg border px-3 py-2 text-sm flex items-center justify-between gap-3 flex-wrap" style={{ borderColor: 'var(--t-card-border)' }}>
          <div className="min-w-0">
            <div className="font-medium break-all" style={{ color: 'var(--t-text-primary)' }}>{d.nome}</div>
            <div className="text-xs" style={{ color: 'var(--t-text-muted)' }}>
              {TIPO[d.tipo] || d.tipo} · {new Date(d.created_at).toLocaleDateString('pt-BR')}{d.enviado_por_nome ? ` · ${d.enviado_por_nome}` : ''}
            </div>
            {d.descricao && <div className="text-xs mt-0.5" style={{ color: 'var(--t-text-secondary)' }}>{d.descricao.replace(/\s*\[venda:[^\]]+\]/, '')}</div>}
          </div>
          <button onClick={() => abrirDocumentoCliente(clienteId, d.id, d.nome).catch(() => setErro('Não foi possível baixar o documento.'))}
            className="text-xs border rounded-lg px-3 py-1.5 font-medium hover:opacity-80" style={{ borderColor: 'var(--t-card-border)', color: 'var(--t-text-primary)' }}>
            ⬇ Baixar
          </button>
        </div>
      ))}
    </div>
  );
}
