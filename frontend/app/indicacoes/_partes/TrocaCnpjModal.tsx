'use client';

// Janela "Troca de CNPJ" de Indicações (busca o cliente, dados do novo CNPJ na Receita e registra a troca).
// Separada da página em 23/12/2026 (cartão #155): só é baixada quando a janela abre.

import React, { useCallback, useState } from 'react';
import { apiClient } from '@/lib/api-client';

export interface TrocaCnpjModalProps {
  usuarios: { id: string; nome: string }[];
  showTroca: boolean;
  setShowTroca: React.Dispatch<React.SetStateAction<boolean>>;
  setTrocaResumo: React.Dispatch<React.SetStateAction<{ texto: string; numero?: string; textoTecnico?: string; tecnico?: string | null } | null>>;
  setAbaResumoTroca: React.Dispatch<React.SetStateAction<'financeiro' | 'tecnico'>>;
  loadVendas: () => Promise<void>;
}

export default function TrocaCnpjModal(p: TrocaCnpjModalProps) {
  const { usuarios, showTroca, setShowTroca, setTrocaResumo, setAbaResumoTroca, loadVendas } = p;
  const [trocaBusca, setTrocaBusca] = useState('');
  const [trocaResultados, setTrocaResultados] = useState<any[]>([]);
  const [trocaCli, setTrocaCli] = useState<any>(null);
  const [trocaSalvando, setTrocaSalvando] = useState(false);
  const [buscandoCnpj, setBuscandoCnpj] = useState(false);
  const [cnpjMsg, setCnpjMsg] = useState('');
  // Busca os dados do novo CNPJ na Receita e preenche o formulário (o que vier vazio da Receita fica como está).
  const buscarCnpjTroca = async (cnpj: string) => {
    if (cnpj.replace(/\D/g, '').length !== 14) { setCnpjMsg('Digite os 14 números do CNPJ.'); return; }
    setBuscandoCnpj(true); setCnpjMsg('Buscando na Receita...');
    try {
      const d = (await apiClient.consultarCnpj(cnpj)).data.data;
      setTrocaForm((f: any) => ({
        ...f,
        razao_social_nova: d.razao_social || f.razao_social_nova,
        nome_fantasia_nova: d.nome_fantasia || d.razao_social || f.nome_fantasia_nova,
        cep: d.cep || f.cep,
        endereco: [d.logradouro, d.complemento].filter(Boolean).join(', ') || f.endereco,
        numero_end: d.numero || f.numero_end,
        bairro: d.bairro || f.bairro,
        cidade: d.municipio || f.cidade,
        estado: d.uf || f.estado,
        telefone: d.telefones?.[0] || f.telefone,
        email: d.email || f.email,
      }));
      setCnpjMsg(`Dados preenchidos pela Receita${d.situacao ? ` · situação: ${d.situacao}` : ''}. Confira a inscrição estadual (a Receita não informa).`);
    } catch (e: any) {
      setCnpjMsg(e?.response?.data?.message || 'Não consegui buscar este CNPJ.');
    } finally { setBuscandoCnpj(false); }
  };
  const [trocaForm, setTrocaForm] = useState<any>({ taxa: '', vendedor_id: '', cnpj_novo: '', razao_social_nova: '', nome_fantasia_nova: '', inscricao_nova: '', cep: '', endereco: '', numero_end: '', bairro: '', cidade: '', estado: '', telefone: '', email: '', motivo: '', taxa_entrada: '', taxa_parcelas: '', taxa_primeiro_venc: '' });
  const buscarTroca = useCallback(async (termo: string) => {
    if (!termo || termo.length < 2) { setTrocaResultados([]); return; }
    try { const r = await apiClient.getClientes(0, 8, termo); setTrocaResultados(r.data?.data?.clientes || []); } catch { setTrocaResultados([]); }
  }, []);
  const salvarTroca = async () => {
    if (!trocaCli) return console.warn('Selecione o cliente.');
    if (!trocaForm.cnpj_novo.trim()) return console.warn('Informe o novo CNPJ.');
    setTrocaSalvando(true);
    try {
      const resp = await apiClient.trocaCnpj({
        cliente_id: trocaCli.id,
        taxa: Number(trocaForm.taxa) || 0,
        vendedor_id: trocaForm.vendedor_id || undefined,
        taxa_entrada: trocaForm.taxa_entrada ? Number(trocaForm.taxa_entrada) : undefined,
        taxa_parcelas: trocaForm.taxa_parcelas ? Number(trocaForm.taxa_parcelas) : undefined,
        taxa_primeiro_venc: trocaForm.taxa_primeiro_venc || undefined,
        cnpj_novo: trocaForm.cnpj_novo.trim(),
        razao_social_nova: trocaForm.razao_social_nova || undefined, nome_fantasia_nova: trocaForm.nome_fantasia_nova || undefined,
        inscricao_nova: trocaForm.inscricao_nova || undefined,
        cep: trocaForm.cep || undefined, endereco: trocaForm.endereco || undefined, numero_end: trocaForm.numero_end || undefined,
        bairro: trocaForm.bairro || undefined, cidade: trocaForm.cidade || undefined, estado: trocaForm.estado || undefined,
        telefone: trocaForm.telefone || undefined, email: trocaForm.email || undefined, motivo: trocaForm.motivo || undefined,
      });
      const numero = resp.data?.data?.contrato?.numero_contrato;
      const resumo = resp.data?.data?.resumo || '';
      const textoTecnico = resp.data?.data?.resumo_tecnico || '';
      const tecnico = resp.data?.data?.tecnico_responsavel || null;
      setShowTroca(false); setTrocaCli(null); setTrocaBusca(''); setTrocaResultados([]);
      setTrocaForm({ taxa: '', vendedor_id: '', cnpj_novo: '', razao_social_nova: '', nome_fantasia_nova: '', inscricao_nova: '', cep: '', endereco: '', numero_end: '', bairro: '', cidade: '', estado: '', telefone: '', email: '', motivo: '', taxa_entrada: '', taxa_parcelas: '', taxa_primeiro_venc: '' });
      loadVendas();
      setAbaResumoTroca('financeiro');
      setTrocaResumo({ texto: resumo, numero, textoTecnico, tecnico });
    } catch (e: any) { console.error('Erro ao processar a troca.', e); }
    finally { setTrocaSalvando(false); }
  };

  return (
    <>
      {showTroca && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="ps-card rounded-2xl w-full max-w-2xl p-6 space-y-3 max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold text-sm font-semibold">🔄 Troca de CNPJ</h2>
              <button onClick={() => setShowTroca(false)} className="text-gray-400 text-xl">×</button>
            </div>
            <p className="text-xs ">Mesmo cadastro, mesmo plano e mesma mensalidade. Cobra a taxa do serviço, gera venda + comissão (15%/5%) e um contrato novo com os dados novos. Os dados antigos ficam guardados na ficha.</p>

            {/* Buscar cliente */}
            {!trocaCli ? (
              <div>
                <label className="text-xs font-medium ">Cliente (buscar por nome/razão/código/CNPJ)</label>
                <input value={trocaBusca} onChange={e => { setTrocaBusca(e.target.value); buscarTroca(e.target.value); }} className="w-full mt-1 px-3 py-2 border border-gray-200 rounded-lg text-sm" placeholder="Digite para buscar…" />
                {trocaResultados.length > 0 && (
                  <div className="mt-1 border border-gray-200 rounded-lg divide-y max-h-44 overflow-auto">
                    {trocaResultados.map((c: any) => (
                      <button key={c.id} type="button" onClick={() => { setTrocaCli(c); setTrocaForm((f: any) => ({ ...f, razao_social_nova: '', cnpj_novo: '' })); setTrocaResultados([]); }} className="block w-full text-left px-3 py-2 text-sm hover:bg-violet-50">
                        <b>{c.razao_social || c.nome_fantasia || c.nome}</b>{c.codigo ? ` · ${c.codigo}` : ''}{c.cnpj ? ` · ${c.cnpj}` : ''}{c.plano ? ` · ${c.plano}` : ''}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <div className="bg-slate-50 rounded-lg p-3 text-sm">
                <div className="flex items-center justify-between">
                  <span><b>{trocaCli.razao_social || trocaCli.nome_fantasia || trocaCli.nome}</b>{trocaCli.codigo ? ` · ${trocaCli.codigo}` : ''}</span>
                  <button className="text-violet-700 text-xs underline" onClick={() => setTrocaCli(null)}>trocar</button>
                </div>
                <p className="text-xs  mt-1">Atual: CNPJ {trocaCli.cnpj || '—'} · Plano {trocaCli.plano || '—'} · Mensalidade R$ {Number(trocaCli.mensalidade_base || 0).toLocaleString('pt-BR')} (mantidos)</p>
              </div>
            )}

            {trocaCli && (
              <>
                <p className="text-xs font-bold  uppercase mt-1">Novos dados</p>
                <div className="grid grid-cols-2 gap-2">
                  <div><label className="text-xs ">Novo CNPJ * <span className="text-gray-400">(preenche o resto sozinho)</span></label>
                    <div className="flex gap-1 mt-1">
                      <input value={trocaForm.cnpj_novo} onChange={e => { const v = e.target.value; setTrocaForm({ ...trocaForm, cnpj_novo: v }); if (v.replace(/\D/g, '').length === 14) buscarCnpjTroca(v); }} className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm" />
                      <button type="button" onClick={() => buscarCnpjTroca(trocaForm.cnpj_novo)} disabled={buscandoCnpj} className="px-2 rounded-lg border border-violet-200 text-violet-700 text-xs font-semibold whitespace-nowrap">{buscandoCnpj ? '...' : 'Buscar'}</button>
                    </div>
                    {cnpjMsg && <p className="text-[11px] mt-1 text-gray-500">{cnpjMsg}</p>}
                  </div>
                  <div><label className="text-xs ">Inscrição estadual</label><input value={trocaForm.inscricao_nova} onChange={e => setTrocaForm({ ...trocaForm, inscricao_nova: e.target.value })} className="w-full mt-1 px-3 py-2 border border-gray-200 rounded-lg text-sm" /></div>
                  <div className="col-span-2"><label className="text-xs ">Razão social</label><input value={trocaForm.razao_social_nova} onChange={e => setTrocaForm({ ...trocaForm, razao_social_nova: e.target.value })} className="w-full mt-1 px-3 py-2 border border-gray-200 rounded-lg text-sm" /></div>
                  <div className="col-span-2"><label className="text-xs ">Nome fantasia</label><input value={trocaForm.nome_fantasia_nova} onChange={e => setTrocaForm({ ...trocaForm, nome_fantasia_nova: e.target.value })} className="w-full mt-1 px-3 py-2 border border-gray-200 rounded-lg text-sm" /></div>
                  <div><label className="text-xs ">CEP</label><input value={trocaForm.cep} onChange={e => setTrocaForm({ ...trocaForm, cep: e.target.value })} className="w-full mt-1 px-3 py-2 border border-gray-200 rounded-lg text-sm" /></div>
                  <div><label className="text-xs ">Endereço</label><input value={trocaForm.endereco} onChange={e => setTrocaForm({ ...trocaForm, endereco: e.target.value })} className="w-full mt-1 px-3 py-2 border border-gray-200 rounded-lg text-sm" /></div>
                  <div><label className="text-xs ">Número</label><input value={trocaForm.numero_end} onChange={e => setTrocaForm({ ...trocaForm, numero_end: e.target.value })} className="w-full mt-1 px-3 py-2 border border-gray-200 rounded-lg text-sm" /></div>
                  <div><label className="text-xs ">Bairro</label><input value={trocaForm.bairro} onChange={e => setTrocaForm({ ...trocaForm, bairro: e.target.value })} className="w-full mt-1 px-3 py-2 border border-gray-200 rounded-lg text-sm" /></div>
                  <div><label className="text-xs ">Cidade</label><input value={trocaForm.cidade} onChange={e => setTrocaForm({ ...trocaForm, cidade: e.target.value })} className="w-full mt-1 px-3 py-2 border border-gray-200 rounded-lg text-sm" /></div>
                  <div><label className="text-xs ">Estado (UF)</label><input value={trocaForm.estado} onChange={e => setTrocaForm({ ...trocaForm, estado: e.target.value })} className="w-full mt-1 px-3 py-2 border border-gray-200 rounded-lg text-sm" /></div>
                  <div><label className="text-xs ">Telefone</label><input value={trocaForm.telefone} onChange={e => setTrocaForm({ ...trocaForm, telefone: e.target.value })} className="w-full mt-1 px-3 py-2 border border-gray-200 rounded-lg text-sm" /></div>
                  <div><label className="text-xs ">E-mail</label><input value={trocaForm.email} onChange={e => setTrocaForm({ ...trocaForm, email: e.target.value })} className="w-full mt-1 px-3 py-2 border border-gray-200 rounded-lg text-sm" /></div>
                </div>

                <p className="text-xs font-bold  uppercase mt-2">Taxa do serviço + comissão</p>
                <div className="grid grid-cols-2 gap-2">
                  <div><label className="text-xs ">Taxa (R$) *</label><input type="number" value={trocaForm.taxa} onChange={e => setTrocaForm({ ...trocaForm, taxa: e.target.value })} className="w-full mt-1 px-3 py-2 border border-gray-200 rounded-lg text-sm" placeholder="0" /></div>
                  <div><label className="text-xs ">Vendedor</label>
                    <select value={trocaForm.vendedor_id} onChange={e => setTrocaForm({ ...trocaForm, vendedor_id: e.target.value })} className="w-full mt-1 px-3 py-2 border border-gray-200 rounded-lg text-sm">
                      <option value="">— selecione —</option>
                      {usuarios.map(u => <option key={u.id} value={u.id}>{u.nome}</option>)}
                    </select>
                  </div>
                  <div><label className="text-xs ">Entrada (R$)</label><input type="number" value={trocaForm.taxa_entrada} onChange={e => setTrocaForm({ ...trocaForm, taxa_entrada: e.target.value })} className="w-full mt-1 px-3 py-2 border border-gray-200 rounded-lg text-sm" /></div>
                  <div><label className="text-xs ">Parcelas</label><input type="number" value={trocaForm.taxa_parcelas} onChange={e => setTrocaForm({ ...trocaForm, taxa_parcelas: e.target.value })} className="w-full mt-1 px-3 py-2 border border-gray-200 rounded-lg text-sm" /></div>
                  <div><label className="text-xs ">1º vencimento</label><input type="date" value={trocaForm.taxa_primeiro_venc} onChange={e => setTrocaForm({ ...trocaForm, taxa_primeiro_venc: e.target.value })} className="w-full mt-1 px-3 py-2 border border-gray-200 rounded-lg text-sm" /></div>
                </div>
                {Number(trocaForm.taxa) > 0 && (
                  <p className="text-[11px] text-green-700">Comissão: Vendedor 15% = R$ {(Number(trocaForm.taxa) * 0.15).toLocaleString('pt-BR', { minimumFractionDigits: 2 })} · Supervisão 5% = R$ {(Number(trocaForm.taxa) * 0.05).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}</p>
                )}
                <div><label className="text-xs ">Motivo / observação</label><input value={trocaForm.motivo} onChange={e => setTrocaForm({ ...trocaForm, motivo: e.target.value })} className="w-full mt-1 px-3 py-2 border border-gray-200 rounded-lg text-sm" /></div>
              </>
            )}

            <div className="flex justify-end gap-2 pt-1">
              <button onClick={() => setShowTroca(false)} className="px-4 py-2 text-sm ">Cancelar</button>
              <button onClick={salvarTroca} disabled={trocaSalvando || !trocaCli} className="px-4 py-2 text-sm font-semibold bg-violet-600 text-white rounded-lg disabled:opacity-50">{trocaSalvando ? 'Processando…' : 'Confirmar troca de CNPJ'}</button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
