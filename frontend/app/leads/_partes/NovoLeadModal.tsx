'use client';

// Janela "Novo lead" da tela de Leads.
// Separada em 23/12/2026 (cartão #155): só é baixada quando alguém clica em novo lead.

import React, { useRef, useState } from 'react';
import { apiClient } from '@/lib/api-client';
import { X, Loader2 } from 'lucide-react';
import { Lead, TEMP_CONFIG, ORIGENS_MANUAL, SEGMENTOS, ESTADOS_BR, Inp, Sel, Txt } from './comum';

export interface NovoLeadModalProps {
  setSelectedLead: React.Dispatch<React.SetStateAction<Lead | null>>;
  showNewLead: boolean;
  setShowNewLead: React.Dispatch<React.SetStateAction<boolean>>;
  newLeadForm: any;
  setNewLeadForm: React.Dispatch<React.SetStateAction<any>>;
  newLeadSection: number;
  setNewLeadSection: React.Dispatch<React.SetStateAction<number>>;
  newLeadError: string | null;
  setNewLeadError: React.Dispatch<React.SetStateAction<string | null>>;
  setPopupPadaria: React.Dispatch<React.SetStateAction<{ leadId: string; nome: string } | null>>;
  loadData: () => Promise<void>;
}

export default function NovoLeadModal(p: NovoLeadModalProps) {
  const { setSelectedLead, showNewLead, setShowNewLead, newLeadForm, setNewLeadForm, newLeadSection, setNewLeadSection, newLeadError, setNewLeadError, setPopupPadaria, loadData } = p;
  const [savingNewLead, setSavingNewLead] = useState(false);
  // Trava síncrona (não depende de re-render, ao contrário de savingNewLead):
  // cliques muito rápidos no botão "Criar Lead" podem disparar antes do React
  // re-renderizar o disabled do botão. Um useRef muda no mesmo tick do clique.
  const criandoLeadRef = useRef(false);
  const createNewLead = async () => {
    if (criandoLeadRef.current) return;
    criandoLeadRef.current = true;
    setSavingNewLead(true);
    setNewLeadError(null);
    try {
      const payload: any = { ...newLeadForm };
      if (!payload.nome) payload.nome = payload.razao_social || payload.responsavel_nome || payload.empresa || 'Lead';

      // Campos NUMÉRICOS: converter de string p/ número; vazios são removidos
      // (senão o backend recusa "5000" como string → "Dados inválidos").
      const numericos = ['qtd_lojas', 'qtd_caixas', 'valor_estimado', 'valor_setup', 'valor_conversao', 'mensalidade_estimada', 'entrada', 'parcelamento', 'probabilidade'];
      for (const k of numericos) {
        const v = payload[k];
        if (v === '' || v === null || v === undefined) { delete payload[k]; continue; }
        const n = Number(String(v).replace(',', '.'));
        if (Number.isNaN(n)) delete payload[k]; else payload[k] = n;
      }
      // Strings vazias em campos opcionais → remover (evita validação .email()/.datetime()).
      for (const k of Object.keys(payload)) {
        if (payload[k] === '' && !['nome', 'origem'].includes(k)) delete payload[k];
      }
      if (!payload.responsavel_email) delete payload.responsavel_email;
      if (!payload.email) delete payload.email;
      // origem é obrigatória no back (default MANUAL) — string vazia vira MANUAL.
      if (!payload.origem) payload.origem = 'MANUAL';
      // Lead novo entra sempre na 1ª etapa do funil, garantindo card visível.
      if (!payload.etapa_comercial) payload.etapa_comercial = 'NOVO_LEAD';

      let res = await apiClient.createLead(payload);
      // Aviso de possível duplicata (telefone/e-mail já cadastrados em outro
      // lead) — não bloqueia como o CNPJ, o vendedor confirma se quer mesmo
      // criar (ex.: contato legítimo diferente na mesma empresa).
      if (res?.data?.status === 'aviso_duplicata') {
        const confirmou = confirm(`${res.data.message}\n\nDeseja criar este lead mesmo assim?`);
        if (!confirmou) { criandoLeadRef.current = false; setSavingNewLead(false); return; }
        res = await apiClient.createLead(payload, true);
      }
      const novo = res?.data?.data;
      await loadData();
      setShowNewLead(false);
      setNewLeadForm({ temperatura: 'FRIO', origem: '', modulos_inclusos: [], servicos_adicionais: [] });
      setNewLeadSection(0);
      // Abre o lead recém-criado (feedback claro de que entrou no funil).
      if (novo?.id) setSelectedLead(novo);
      // Lead de Padaria: oferece incluir na sequência de e-mail marketing.
      if (novo?.id && payload.segmento === 'Padaria') {
        setPopupPadaria({ leadId: novo.id, nome: novo.razao_social || novo.nome });
      }
    } catch (e: any) {
      // NÃO engole o erro: mostra o motivo para o usuário e mantém o form aberto.
      const msg = e?.response?.data?.message
        || e?.response?.data?.errors?.[0]?.message
        || 'Não foi possível salvar o lead. Verifique os campos e tente novamente.';
      setNewLeadError(msg);
      console.error('createLead falhou:', e?.response?.data || e);
    } finally {
      criandoLeadRef.current = false;
      setSavingNewLead(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center" style={{ background: 'rgba(13,34,56,.6)' }}>
      <div className="ps-card rounded-2xl shadow-2xl flex flex-col" style={{ width: 620, maxHeight: '88vh' }}>
        <div className="flex items-center justify-between px-6 py-4" style={{ borderBottom: '1px solid var(--t-card-border)' }}>
          <h2 className="text-sm font-extrabold" style={{ color: 'var(--t-text-primary)' }}>Novo Lead</h2>
          <button onClick={() => { setShowNewLead(false); setNewLeadError(null); }}><X size={16} style={{ color: 'var(--t-text-secondary)' }} /></button>
        </div>
        {newLeadError && (
          <div role="alert" className="mx-6 mt-3 rounded-lg px-3 py-2 text-xs font-medium flex-shrink-0" style={{ background: 'var(--t-danger-bg, #FEF2F2)', color: 'var(--t-danger, #B91C1C)', border: '1px solid var(--t-danger, #B91C1C)' }}>
            {newLeadError}
          </div>
        )}
        <div className="flex gap-0 px-6 flex-shrink-0" style={{ borderBottom: '1px solid var(--t-card-border)' }}>
          {['Empresa','Responsável','Comercial'].map((s, i) => (
            <button key={s} onClick={() => setNewLeadSection(i)}
              className="px-4 py-2.5 text-xs font-semibold border-b-2 transition-colors"
              style={{ borderColor: newLeadSection === i ? '#4B8EC8' : 'transparent', color: newLeadSection === i ? '#4B8EC8' : '#7AAACB' }}>
              {s}
            </button>
          ))}
        </div>
        <div className="flex-1 overflow-y-auto p-6">
          {newLeadSection === 0 && (
            <div className="grid grid-cols-2 gap-3">
              <div className="col-span-2"><Inp label="Razão Social *" required value={newLeadForm.razao_social} onChange={(e: any) => setNewLeadForm((p: any) => ({ ...p, razao_social: e.target.value, nome: e.target.value }))} /></div>
              <Inp label="Nome Fantasia" value={newLeadForm.nome_fantasia} onChange={(e: any) => setNewLeadForm((p: any) => ({ ...p, nome_fantasia: e.target.value }))} />
              <Inp label="CNPJ" value={newLeadForm.cnpj} onChange={(e: any) => setNewLeadForm((p: any) => ({ ...p, cnpj: e.target.value }))} />
              <Sel label="Segmento" value={newLeadForm.segmento} onChange={(e: any) => setNewLeadForm((p: any) => ({ ...p, segmento: e.target.value }))} options={SEGMENTOS} />
              <Sel label="Estado" value={newLeadForm.estado} onChange={(e: any) => setNewLeadForm((p: any) => ({ ...p, estado: e.target.value }))} options={ESTADOS_BR} />
              <Inp label="Cidade" value={newLeadForm.cidade} onChange={(e: any) => setNewLeadForm((p: any) => ({ ...p, cidade: e.target.value }))} />
              <Inp label="Sistema atual" value={newLeadForm.sistema_atual} onChange={(e: any) => setNewLeadForm((p: any) => ({ ...p, sistema_atual: e.target.value }))} />
              <Inp label="Qtd. Caixas/Terminais" type="number" value={newLeadForm.qtd_caixas} onChange={(e: any) => setNewLeadForm((p: any) => ({ ...p, qtd_caixas: e.target.value }))} />
              <Inp label="Qtd. Lojas" type="number" value={newLeadForm.qtd_lojas} onChange={(e: any) => setNewLeadForm((p: any) => ({ ...p, qtd_lojas: e.target.value }))} />
            </div>
          )}
          {newLeadSection === 1 && (
            <div className="grid grid-cols-2 gap-3">
              <div className="col-span-2"><Inp label="Nome do responsável" value={newLeadForm.responsavel_nome} onChange={(e: any) => setNewLeadForm((p: any) => ({ ...p, responsavel_nome: e.target.value }))} /></div>
              <Inp label="Cargo/Função" value={newLeadForm.responsavel_cargo} onChange={(e: any) => setNewLeadForm((p: any) => ({ ...p, responsavel_cargo: e.target.value }))} />
              <Inp label="Melhor horário" value={newLeadForm.responsavel_horario} onChange={(e: any) => setNewLeadForm((p: any) => ({ ...p, responsavel_horario: e.target.value }))} />
              <Inp label="Telefone/WhatsApp" value={newLeadForm.responsavel_telefone} onChange={(e: any) => setNewLeadForm((p: any) => ({ ...p, responsavel_telefone: e.target.value }))} />
              <Inp label="E-mail" type="email" value={newLeadForm.responsavel_email} onChange={(e: any) => setNewLeadForm((p: any) => ({ ...p, responsavel_email: e.target.value }))} />
            </div>
          )}
          {newLeadSection === 2 && (
            <div className="grid grid-cols-2 gap-3">
              <Sel label="Origem *" required value={newLeadForm.origem} onChange={(e: any) => setNewLeadForm((p: any) => ({ ...p, origem: e.target.value }))} options={ORIGENS_MANUAL} />
              <Sel label="Temperatura" value={newLeadForm.temperatura} onChange={(e: any) => setNewLeadForm((p: any) => ({ ...p, temperatura: e.target.value }))}
                options={Object.entries(TEMP_CONFIG).map(([v, c]) => ({ value: v, label: c.label }))} />
              <Inp label="Vendedor responsável" value={newLeadForm.vendedor_nome} onChange={(e: any) => setNewLeadForm((p: any) => ({ ...p, vendedor_nome: e.target.value }))} />
              <Inp label="Valor estimado (R$)" type="number" value={newLeadForm.valor_estimado} onChange={(e: any) => setNewLeadForm((p: any) => ({ ...p, valor_estimado: e.target.value }))} />
              <div className="col-span-2"><Txt label="Observações" value={newLeadForm.observacoes} onChange={(e: any) => setNewLeadForm((p: any) => ({ ...p, observacoes: e.target.value }))} rows={3} /></div>
            </div>
          )}
        </div>
        <div className="flex items-center justify-between px-6 py-4" style={{ borderTop: '1px solid var(--t-card-border)' }}>
          <div className="flex gap-1">{[0,1,2].map(i => <div key={i} className="w-2 h-2 rounded-full" style={{ background: newLeadSection === i ? '#4B8EC8' : '#D8E8F5' }} />)}</div>
          <div className="flex gap-2">
            {newLeadSection > 0 && <button onClick={() => setNewLeadSection(p => p-1)} className="px-4 py-2 rounded-xl text-xs font-semibold" style={{ border: '1px solid var(--t-card-border)', color: 'var(--t-link)' }}>Anterior</button>}
            {newLeadSection < 2
              ? <button onClick={() => setNewLeadSection(p => p+1)} className="px-4 py-2 rounded-xl text-xs font-semibold text-white" style={{ background: '#4B8EC8' }}>Próximo</button>
              : <button onClick={createNewLead} disabled={savingNewLead || !newLeadForm.razao_social || !newLeadForm.origem}
                  className="flex items-center gap-2 px-5 py-2 rounded-xl text-xs font-semibold text-white disabled:opacity-50"
                  style={{ background: '#16a34a' }}>
                  {savingNewLead ? <Loader2 size={12} className="animate-spin" /> : null} Criar Lead
                </button>}
          </div>
        </div>
      </div>
    </div>
  );
}
