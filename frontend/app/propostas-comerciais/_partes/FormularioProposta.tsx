'use client';

// Janela do formulário de proposta comercial (nova ou editar): seções, valores, multi-loja e comunicação.
// Separada da página em 23/12/2026 (cartão #155 do Satelis Central): só é baixada quando a janela abre.

import React, { useState } from 'react';
import { apiClient } from '@/lib/api-client';
import { showToast } from '@/components/ui/Toast';
import { Plus, Save, X } from 'lucide-react';
import { PropostaComercial, TELEFONE_FIXO_VENDEDOR, OBSERVACOES_COBRANCA, BLANK_FORM, LojaProjeto, LOJA_BLANK, ComunicacaoProjeto, STATUS_CONFIG, MOTIVOS_RECUSA, SERVICOS, SEGMENTOS, PLANOS_FARMA, planosPorSegmento, tplDoSegmento, variacaoDoSegmento, sortearIndice, TIPOS_LOJA, ORIGENS, ESTADOS_BR, fmtBRL, FormField } from './comum';

export interface FormularioPropostaProps {
  isGestor: boolean;
  propostas: PropostaComercial[];
  showForm: boolean;
  setShowForm: React.Dispatch<React.SetStateAction<boolean>>;
  editingId: string | null;
  form: typeof BLANK_FORM;
  setForm: React.Dispatch<React.SetStateAction<typeof BLANK_FORM>>;
  versaoConteudo: number;
  setVersaoConteudo: React.Dispatch<React.SetStateAction<number>>;
  activeSection: number;
  setActiveSection: React.Dispatch<React.SetStateAction<number>>;
  vendedores: { id: string; nome: string }[];
  modoMultiLoja: boolean;
  setModoMultiLoja: React.Dispatch<React.SetStateAction<boolean>>;
  lojasProjeto: LojaProjeto[];
  setLojasProjeto: React.Dispatch<React.SetStateAction<LojaProjeto[]>>;
  comunicacao: ComunicacaoProjeto;
  setComunicacao: React.Dispatch<React.SetStateAction<ComunicacaoProjeto>>;
  load: () => Promise<void>;
}

export default function FormularioProposta(p: FormularioPropostaProps) {
  const { isGestor, propostas, showForm, setShowForm, editingId, form, setForm, versaoConteudo, setVersaoConteudo, activeSection, setActiveSection, vendedores, modoMultiLoja, setModoMultiLoja, lojasProjeto, setLojasProjeto, comunicacao, setComunicacao, load } = p;
  const [saving, setSaving] = useState(false);
  // Converte texto → número. Retorna undefined p/ vazio OU não-numérico — NUNCA
  // NaN: NaN passa pelo z.number() do backend mas o Prisma rejeita ao gravar
  // (Float não aceita NaN) → 500 "Erro ao salvar proposta". Aceita "1.234,56".
  const parseNum = (v: string): number | undefined => {
    if (v === undefined || v === null || `${v}`.trim() === '') return undefined;
    let s = `${v}`.trim().replace(/[^\d.,-]/g, '');
    if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
    const n = parseFloat(s);
    return Number.isFinite(n) ? n : undefined;
  };
  // Data → ISO segura. new Date(inválida).toISOString() lança RangeError e
  // derrubava o save inteiro com "erro" genérico. Retorna undefined se inválida.
  const toIsoSeguro = (v?: string): string | undefined => {
    if (!v) return undefined;
    const d = new Date(v);
    return isNaN(d.getTime()) ? undefined : d.toISOString();
  };
  const handleSave = async () => {
    if (form.status === 'RECUSADA' && !(form as any).motivo_recusa && propostas.find((p: any) => p.id === editingId)?.status !== 'RECUSADA') {
      showToast.error('Informe o motivo da recusa', 'Escolha o motivo na seção onde fica o status da proposta.');
      return;
    }
    if (!form.razao_social.trim()) {
      showToast.error('Razão social é obrigatória', 'Preencha a razão social do cliente antes de salvar a proposta.');
      return;
    }
    if (isGestor && !editingId && !(form.vendedor_id as string)) {
      showToast.error('Selecione o vendedor', 'Escolha o vendedor responsável pela proposta na seção "Comercial" antes de salvar.');
      return;
    }
    setSaving(true);
    try {
      const tpl = tplDoSegmento(form.segmento as string);

      // Em modo multi-loja: calcula totais consolidados de todas as lojas +
      // Comunicação entre Empresas (setup próprio + acréscimo mensal POR LOJA).
      let valorImplantacaoFinal = parseNum(form.valor_implantacao as string);
      let entradaFinal = parseNum(form.entrada as string);
      let mensalidadePlusFinal = parseNum(form.mensalidade_plus as string);
      const comAtiva = modoMultiLoja && comunicacao.ativo;

      if (modoMultiLoja && lojasProjeto.length > 0) {
        let totalImpl = lojasProjeto.reduce((s, l) => s + (parseNum(l.valor_implantacao) || 0), 0);
        let totalEntrada = lojasProjeto.reduce((s, l) => s + (parseNum(l.entrada) || 0), 0);
        let totalMrr = lojasProjeto.reduce((s, l) => s + (parseNum(l.mensalidade) || 0), 0);
        if (comAtiva) {
          totalImpl += parseNum(comunicacao.valor_implantacao) || 0;
          totalEntrada += parseNum(comunicacao.entrada) || 0;
          totalMrr += (parseNum(comunicacao.acrescimo_por_loja) || 0) * lojasProjeto.length;
        }
        if (totalImpl > 0) valorImplantacaoFinal = totalImpl;
        if (totalEntrada > 0) entradaFinal = totalEntrada;
        if (totalMrr > 0) mensalidadePlusFinal = totalMrr;
      }

      // Array a salvar: lojas + (opcional) item da Comunicação marcado.
      const arrLojasSalvar: any[] = modoMultiLoja && lojasProjeto.length > 0 ? [...lojasProjeto] : [];
      if (comAtiva && arrLojasSalvar.length > 0) {
        arrLojasSalvar.push({ _tipo: 'COMUNICACAO', ...comunicacao });
      }

      const payload: any = {
        ...form,
        titulo_proposta: (form.titulo_proposta as string)?.trim() || tpl?.titulo || '',
        frase_hero:      (form.frase_hero as string)?.trim()      || tpl?.hero  || '',
        texto_valor:     (form.texto_valor as string)?.trim()     || tpl?.valor || '',
        maquinas: parseNum(form.maquinas as string),
        mensalidade_basic: parseNum(form.mensalidade_basic as string),
        mensalidade_pro: parseNum(form.mensalidade_pro as string),
        mensalidade_plus: mensalidadePlusFinal,
        valor_implantacao: valorImplantacaoFinal,
        valor_conversao: parseNum(form.valor_conversao as string),
        desconto: parseNum(form.desconto as string),
        valor_final: modoMultiLoja && lojasProjeto.length > 0
          ? (valorImplantacaoFinal || 0) - (parseNum(form.desconto as string) || 0)
          : parseNum(form.valor_final as string),
        entrada: entradaFinal,
        parcelas: parseNum(form.parcelas as string) ? parseInt(form.parcelas as string) : undefined,
        valor_parcela: parseNum(form.valor_parcela as string),
        validade: toIsoSeguro(form.validade as string),
        lojas_projeto: arrLojasSalvar.length > 0 ? arrLojasSalvar : undefined,
      };
      Object.keys(payload).forEach(k => {
        const v = payload[k];
        if (v === '' || v === null || v === undefined || (typeof v === 'number' && Number.isNaN(v))) delete payload[k];
      });

      if (editingId) {
        await apiClient.updatePropostaComercial(editingId, payload);
      } else {
        await apiClient.createPropostaComercial(payload);
      }
      setShowForm(false);
      load();
    } catch (e: any) {
      console.error('Erro ao salvar proposta', e);
      const msg = e?.response?.data?.message || 'Não foi possível salvar a proposta. Tente novamente.';
      showToast.error('Erro ao salvar proposta', msg);
    } finally {
      setSaving(false);
    }
  };
  const setField = (k: string, v: any) => setForm(f => ({ ...f, [k]: v }));
  const toggleList = (k: 'modulos_inclusos' | 'servicos_adicionais', val: string) => {
    setForm(f => {
      const arr = Array.isArray(f[k]) ? (f[k] as string[]) : []; // banco podia devolver {}
      return { ...f, [k]: arr.includes(val) ? arr.filter(x => x !== val) : [...arr, val] };
    });
  };
  const arrSel = (k: 'modulos_inclusos' | 'servicos_adicionais', val: string) =>
    (Array.isArray(form[k]) ? (form[k] as string[]) : []).includes(val);
  // Escolher segmento → preenche automaticamente título, frase hero e texto de valor
  // (toda a proposta passa a ser direcionada ao segmento). Limpa plano se trocou de família.
  const aplicarSegmento = (seg: string) => {
    const tpl = tplDoSegmento(seg);
    setForm(f => {
      const mudouFamilia = planosPorSegmento(seg) !== planosPorSegmento(f.segmento as string);
      return {
        ...f,
        segmento: seg,
        titulo_proposta: tpl ? tpl.titulo : f.titulo_proposta,
        ...(() => { const v = variacaoDoSegmento(seg, sortearIndice(), (f.nome_fantasia as string) || (f.razao_social as string)); return v ? { frase_hero: v.hero, texto_valor: v.valor } : { frase_hero: tpl ? tpl.hero : f.frase_hero, texto_valor: tpl ? tpl.valor : f.texto_valor }; })(),
        // se trocou Farma↔Loja, zera os planos pra não ficar plano inválido
        plano_selecionado:  mudouFamilia ? '' : f.plano_selecionado,
        plano_recomendado:  mudouFamilia ? '' : f.plano_recomendado,
      };
    });
  };
  // Auto-calc valor_final
  const implantacao = parseNum(form.valor_implantacao as string) || 0;
  const conversao = parseNum(form.valor_conversao as string) || 0;
  const desconto = parseNum(form.desconto as string) || 0;
  const valorFinalCalc = implantacao + conversao - desconto;
  const entrada = parseNum(form.entrada as string) || 0;
  const parcelas = parseInt(form.parcelas as string) || 0;
  const saldo = valorFinalCalc - entrada;
  const parcelaCalc = parcelas > 0 ? saldo / parcelas : 0;
  // Helpers para edição de lojas no projeto multi-loja
  const setLoja = (idx: number, field: keyof LojaProjeto, val: string) =>
    setLojasProjeto(ls => ls.map((l, i) => i === idx ? { ...l, [field]: val } : l));
  const addLoja = () => setLojasProjeto(ls => [...ls, { ...LOJA_BLANK }]);
  const removeLoja = (idx: number) => setLojasProjeto(ls => ls.filter((_, i) => i !== idx));
  // Totais calculados para o resumo do projeto multi-loja.
  // A Comunicação entre Empresas (quando ativa) soma seu setup/entrada ao total e
  // o acréscimo mensal POR LOJA ao MRR (acréscimo × nº de lojas).
  const comAtivaCalc = comunicacao.ativo && lojasProjeto.length > 0;
  const comImpl = comAtivaCalc ? (parseNum(comunicacao.valor_implantacao) || 0) : 0;
  const comEntrada = comAtivaCalc ? (parseNum(comunicacao.entrada) || 0) : 0;
  const comMrr = comAtivaCalc ? (parseNum(comunicacao.acrescimo_por_loja) || 0) * lojasProjeto.length : 0;
  const totalMrrProjeto = lojasProjeto.reduce((s, l) => s + (parseNum(l.mensalidade) || 0), 0) + comMrr;
  const totalImplProjeto = lojasProjeto.reduce((s, l) => s + (parseNum(l.valor_implantacao) || 0), 0) + comImpl;
  const totalEntradaProjeto = lojasProjeto.reduce((s, l) => s + (parseNum(l.entrada) || 0), 0) + comEntrada;
  // ── Seções do formulário
  const sections = [
    { label: 'Empresa' },
    { label: 'Responsável' },
    { label: 'Comercial' },
    { label: 'Plano & Produtos' },
    { label: 'Lojas do Projeto' },
    { label: 'Valores' },
    { label: 'Conteúdo' },
  ];

  return (
    <>
        {showForm && (
          <div className="ios-modal-fundo" style={{
            position: 'fixed', inset: 0, zIndex: 50,
            background: 'rgba(0,0,0,0.6)', display: 'flex', alignItems: 'flex-start', justifyContent: 'center',
            padding: '24px 16px', overflowY: 'auto',
          }}>
            <div className="ios-modal" style={{
              background: 'var(--t-card-bg)', borderRadius: 16, width: '100%', maxWidth: 1000,
              boxShadow: '0 24px 64px rgba(0,0,0,0.25)', overflow: 'hidden',
            }}>
              {/* Modal header */}
              <div className="ios-modal-cab" style={{
                padding: '20px 24px', background: 'var(--t-primary)',
                display: 'flex', alignItems: 'center', justifyContent: 'space-between'
              }}>
                <div>
                  <h2 style={{ fontSize: 17, fontWeight: 800, color: '#fff' }}>
                    {editingId ? 'Editar Proposta' : 'Nova Proposta Comercial'}
                  </h2>
                  <p style={{ fontSize: 12, color: 'rgba(255,255,255,0.75)', marginTop: 2 }}>
                    Preencha os dados para gerar a proposta
                  </p>
                </div>
                <button onClick={() => setShowForm(false)}
                  style={{ color: '#fff', background: 'rgba(255,255,255,0.15)', border: 'none', borderRadius: 8, padding: 8, cursor: 'pointer' }}>
                  <X size={16} />
                </button>
              </div>

              {/* Stepper */}
              <div className="ios-passos" style={{
                display: 'flex', gap: 0, borderBottom: '1px solid var(--t-card-border)',
                overflowX: 'auto', padding: '0 8px'
              }}>
                {sections.map((s, i) => (
                  <button key={s.label} onClick={() => setActiveSection(i)}
                    style={{
                      padding: '14px 18px', fontSize: 14, fontWeight: 600, border: 'none', cursor: 'pointer',
                      background: 'transparent', whiteSpace: 'nowrap',
                      borderBottom: activeSection === i ? '2px solid var(--t-primary)' : '2px solid transparent',
                      color: activeSection === i ? 'var(--t-primary)' : 'var(--t-text-muted)',
                    }}>
                    {i + 1}. {s.label}
                  </button>
                ))}
              </div>

              {/* Form body */}
              <div className="ios-modal-corpo" style={{ padding: 28, maxHeight: 'calc(100vh - 260px)', minHeight: 360, overflowY: 'auto' }}>

                {/* Seção 0 — Empresa */}
                {activeSection === 0 && (
                  <div className="grid grid-cols-2 gap-x-5 gap-y-5">
                    <FormField label="Razão Social *" col={2}>
                      <input value={form.razao_social} onChange={e => setField('razao_social', e.target.value)} className="ps-input w-full" placeholder="Razão social completa" />
                    </FormField>
                    <FormField label="Nome Fantasia">
                      <input value={form.nome_fantasia as string} onChange={e => setField('nome_fantasia', e.target.value)} className="ps-input w-full" placeholder="Nome fantasia" />
                    </FormField>
                    <FormField label="CNPJ">
                      <input value={form.cnpj as string} onChange={e => setField('cnpj', e.target.value)} className="ps-input w-full" placeholder="00.000.000/0001-00" />
                    </FormField>
                    <FormField label="Segmento">
                      <select value={form.segmento as string} onChange={e => aplicarSegmento(e.target.value)} className="ps-input w-full">
                        <option value="">Selecione...</option>
                        {SEGMENTOS.map(s => <option key={s} value={s}>{s}</option>)}
                      </select>
                      <p style={{ fontSize: 11, color: 'var(--t-text-muted)', marginTop: 4 }}>
                        Define os planos, o título, a frase e o texto da proposta — tudo direcionado ao segmento.
                      </p>
                    </FormField>
                    <FormField label="Cidade">
                      <input value={form.cidade as string} onChange={e => setField('cidade', e.target.value)} className="ps-input w-full" placeholder="Cidade" />
                    </FormField>
                    <FormField label="Estado">
                      <select value={form.estado as string} onChange={e => setField('estado', e.target.value)} className="ps-input w-full">
                        <option value="">UF</option>
                        {ESTADOS_BR.map(s => <option key={s} value={s}>{s}</option>)}
                      </select>
                    </FormField>
                    <FormField label="Qtd. Máquinas / Terminais">
                      <input type="number" value={form.maquinas as string} onChange={e => setField('maquinas', e.target.value)} className="ps-input w-full" placeholder="Ex: 3" />
                    </FormField>
                    <FormField label="Tipo de Implantação">
                      <select value={form.tipo_loja as string} onChange={e => setField('tipo_loja', e.target.value)} className="ps-input w-full">
                        <option value="">Selecione...</option>
                        {TIPOS_LOJA.map(s => <option key={s} value={s}>{s}</option>)}
                      </select>
                    </FormField>
                    {(form.tipo_loja === 'Migração' || form.tipo_loja === 'Upgrade') && (
                      <FormField label="Sistema Atual">
                        <input value={form.sistema_atual as string} onChange={e => setField('sistema_atual', e.target.value)} className="ps-input w-full" placeholder="Sistema que utiliza hoje" />
                      </FormField>
                    )}
                    <FormField label="Data Desejada para Virada">
                      <input type="date" value={form.data_virada as string} onChange={e => setField('data_virada', e.target.value)} className="ps-input w-full" />
                    </FormField>
                  </div>
                )}

                {/* Seção 1 — Responsável */}
                {activeSection === 1 && (
                  <div className="grid grid-cols-2 gap-x-5 gap-y-5">
                    <FormField label="Nome do Responsável" col={2}>
                      <input value={form.responsavel_nome as string} onChange={e => setField('responsavel_nome', e.target.value)} className="ps-input w-full" placeholder="Nome completo" />
                    </FormField>
                    <FormField label="Telefone / WhatsApp">
                      <input value={form.responsavel_telefone as string} onChange={e => setField('responsavel_telefone', e.target.value)} className="ps-input w-full" placeholder="(27) 99999-0000" />
                    </FormField>
                    <FormField label="E-mail">
                      <input type="email" value={form.responsavel_email as string} onChange={e => setField('responsavel_email', e.target.value)} className="ps-input w-full" placeholder="email@empresa.com" />
                    </FormField>
                    <FormField label="CPF">
                      <input value={form.responsavel_cpf as string} onChange={e => setField('responsavel_cpf', e.target.value)} className="ps-input w-full" placeholder="000.000.000-00" />
                    </FormField>
                    <FormField label="Cargo / Função">
                      <input value={form.responsavel_cargo as string} onChange={e => setField('responsavel_cargo', e.target.value)} className="ps-input w-full" placeholder="Sócio, Gerente..." />
                    </FormField>
                    <FormField label="Melhor Horário de Contato" col={2}>
                      <input value={form.responsavel_horario as string} onChange={e => setField('responsavel_horario', e.target.value)} className="ps-input w-full" placeholder="Ex: manhã das 9h às 12h" />
                    </FormField>
                  </div>
                )}

                {/* Seção 2 — Comercial */}
                {activeSection === 2 && (
                  <div className="grid grid-cols-2 gap-x-5 gap-y-5">
                    <FormField label="Vendedor Responsável">
                      {isGestor ? (
                        <>
                          <select
                            value={(form.vendedor_id as string) || ''}
                            onChange={e => {
                              const id = e.target.value;
                              const v = vendedores.find(x => x.id === id);
                              setField('vendedor_id', id);
                              setField('vendedor_nome', v?.nome || '');
                              if (TELEFONE_FIXO_VENDEDOR[id]) setField('vendedor_telefone', TELEFONE_FIXO_VENDEDOR[id]);
                            }}
                            className="ps-input w-full"
                          >
                            <option value="">Selecione o vendedor…</option>
                            {vendedores.map(v => <option key={v.id} value={v.id}>{v.nome}</option>)}
                          </select>
                          <p style={{ fontSize: 11, color: 'var(--t-text-muted)', marginTop: 4 }}>
                            A comissão e o cadastro do vendedor selecionado serão usados na proposta.
                          </p>
                        </>
                      ) : (
                        <>
                          <input value={form.vendedor_nome as string} disabled className="ps-input w-full" style={{ opacity: 0.7 }} />
                          <p style={{ fontSize: 11, color: 'var(--t-text-muted)', marginTop: 4 }}>Proposta gerada em seu nome.</p>
                        </>
                      )}
                    </FormField>
                    <FormField label="Telefone do Vendedor">
                      <input value={form.vendedor_telefone as string} onChange={e => setField('vendedor_telefone', e.target.value)} className="ps-input w-full" placeholder="(27) 99999-0000" />
                    </FormField>
                    <FormField label="Supervisor Responsável">
                      <input value={form.supervisor_nome as string} onChange={e => setField('supervisor_nome', e.target.value)} className="ps-input w-full" placeholder="Nome do supervisor" />
                    </FormField>
                    <FormField label="Campanha Comercial">
                      <input value={form.campanha as string} onChange={e => setField('campanha', e.target.value)} className="ps-input w-full" placeholder="Ex: Campanha Junho 2026" />
                    </FormField>
                    <FormField label="Validade da Proposta">
                      <input type="date" value={form.validade as string} onChange={e => setField('validade', e.target.value)} className="ps-input w-full" />
                    </FormField>
                    <FormField label="Origem do Lead">
                      <select value={form.origem as string} onChange={e => setField('origem', e.target.value)} className="ps-input w-full">
                        <option value="">Selecione...</option>
                        {ORIGENS.map(o => <option key={o} value={o}>{o}</option>)}
                      </select>
                    </FormField>
                    <FormField label="Status da Proposta" col={2}>
                      <select value={form.status} onChange={e => setField('status', e.target.value)} className="ps-input w-full">
                        {Object.entries(STATUS_CONFIG).map(([k, v]) => (
                          <option key={k} value={k}>{v.label}</option>
                        ))}
                      </select>
                    </FormField>
                    {form.status === 'RECUSADA' && (
                      <>
                        <FormField label="Motivo da recusa *" col={2}>
                          <select value={((form as any).motivo_recusa as string) || ''} onChange={e => setField('motivo_recusa', e.target.value)} className="ps-input w-full">
                            <option value="">Selecione o motivo...</option>
                            {MOTIVOS_RECUSA.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
                          </select>
                        </FormField>
                        <label className="col-span-2 flex items-start gap-2 text-sm" style={{ color: 'var(--t-text-secondary)' }}>
                          <input type="checkbox" className="mt-0.5" checked={(form as any).recuperar_luiz !== false} onChange={e => setField('recuperar_luiz', e.target.checked)} />
                          <span>Pedir ao <b>Luiz Felipe</b> para entender o motivo e tentar recuperar (conversa natural pelo WhatsApp, sem botões). Sem resposta em 3 dias, a proposta vira Perdida e o contato vai para o Informativo.</span>
                        </label>
                      </>
                    )}
                  </div>
                )}

                {/* Seção 3 — Plano & Produtos */}
                {activeSection === 3 && (
                  <div className="grid grid-cols-2 gap-x-5 gap-y-5">
                    {/* Apenas "Plano Recomendado": o deck sempre apresenta Pro × Plus
                        na mensalidade (preferência de venda). Mantemos plano_selecionado
                        espelhando o recomendado p/ compatibilidade (tabela/PDF/condições). */}
                    <FormField label={`Plano Recomendado${form.segmento ? ` — ${planosPorSegmento(form.segmento as string) === PLANOS_FARMA ? 'Farmácia' : 'Varejo / Padaria'}` : ''}`} col={2}>
                      <select
                        value={form.plano_recomendado as string}
                        onChange={e => { const v = e.target.value; setField('plano_recomendado', v); setField('plano_selecionado', v); }}
                        className="ps-input w-full">
                        {!form.segmento && <option value="">Selecione o segmento (aba Empresa) primeiro…</option>}
                        {form.segmento && <option value="">Selecione…</option>}
                        {planosPorSegmento(form.segmento as string).map(pl => <option key={pl} value={pl}>{pl}</option>)}
                      </select>
                    </FormField>
                    {!(form.plano_selecionado === 'MEI' || form.plano_recomendado === 'MEI') && (
                      <FormField label={`Mensalidade ${/farm/i.test(form.segmento as string) ? 'Farma' : 'Loja'} Basic (R$)`}>
                        <input type="number" value={form.mensalidade_basic as string} onChange={e => setField('mensalidade_basic', e.target.value)} className="ps-input w-full" placeholder="Ex: 230" />
                      </FormField>
                    )}
                    {!(form.plano_selecionado === 'MEI' || form.plano_recomendado === 'MEI') && (
                      <FormField label={`Mensalidade ${/farm/i.test(form.segmento as string) ? 'Farma' : 'Loja'} Pro (R$)`}>
                        <input type="number" value={form.mensalidade_pro as string} onChange={e => setField('mensalidade_pro', e.target.value)} className="ps-input w-full" placeholder="Ex: 350" />
                      </FormField>
                    )}
                    <FormField
                      label={(form.plano_selecionado === 'MEI' || form.plano_recomendado === 'MEI')
                        ? 'Mensalidade do plano MEI (R$)'
                        : `Mensalidade ${/farm/i.test(form.segmento as string) ? 'Farma' : 'Loja'} Plus (R$)`}
                      col={(form.plano_selecionado === 'MEI' || form.plano_recomendado === 'MEI') ? 2 : undefined}
                    >
                      <input type="number" value={form.mensalidade_plus as string} onChange={e => setField('mensalidade_plus', e.target.value)} className="ps-input w-full" placeholder="Ex: 520" />
                    </FormField>

                    <FormField label="Módulos do Plano" col={2}>
                      <p style={{ fontSize: 12, color: 'var(--t-text-muted)', padding: '8px 12px', borderRadius: 8, background: 'var(--t-content-bg)', border: '1px solid var(--t-card-border)' }}>
                        Os módulos seguem automaticamente o que cada plano libera (Basic / Pro / Plus). Não é preciso selecionar — a proposta mostra o comparativo oficial do plano escolhido.
                      </p>
                    </FormField>

                    <FormField label="Serviços Adicionais" col={2}>
                      <div className="flex flex-wrap gap-2 mt-1">
                        {SERVICOS.map(s => (
                          <button
                            key={s}
                            type="button"
                            onClick={() => toggleList('servicos_adicionais', s)}
                            style={{
                              padding: '4px 10px', borderRadius: 999, fontSize: 12, cursor: 'pointer',
                              border: '1.5px solid',
                              borderColor: arrSel('servicos_adicionais', s) ? '#16a34a' : 'var(--t-card-border)',
                              background: arrSel('servicos_adicionais', s) ? '#dcfce7' : 'transparent',
                              color: arrSel('servicos_adicionais', s) ? '#16a34a' : 'var(--t-text-muted)',
                              fontWeight: arrSel('servicos_adicionais', s) ? 700 : 400,
                            }}
                          >
                            {s}
                          </button>
                        ))}
                      </div>
                    </FormField>
                  </div>
                )}

                {/* Seção 4 — Lojas do Projeto (multi-loja) */}
                {activeSection === 4 && (
                  <div>
                    {/* Toggle modo multi-loja */}
                    <div style={{
                      padding: '14px 16px', borderRadius: 10, marginBottom: 16,
                      background: modoMultiLoja ? '#eff6ff' : 'var(--t-content-bg)',
                      border: `1.5px solid ${modoMultiLoja ? '#93c5fd' : 'var(--t-card-border)'}`,
                      display: 'flex', alignItems: 'center', gap: 12,
                    }}>
                      <input
                        type="checkbox"
                        id="chk-multiloja"
                        checked={modoMultiLoja}
                        onChange={e => {
                          setModoMultiLoja(e.target.checked);
                          if (e.target.checked && lojasProjeto.length === 0) {
                            setLojasProjeto([{ ...LOJA_BLANK }, { ...LOJA_BLANK }]);
                          }
                        }}
                        style={{ width: 16, height: 16, cursor: 'pointer' }}
                      />
                      <label htmlFor="chk-multiloja" style={{ cursor: 'pointer', fontSize: 13, fontWeight: 700, color: modoMultiLoja ? '#1d4ed8' : 'var(--t-text-primary)' }}>
                        Projeto Multi-loja / Multi-CNPJ
                      </label>
                      <span style={{ fontSize: 12, color: 'var(--t-text-muted)', marginLeft: 4 }}>
                        — Use quando a negociação envolve 2 ou mais CNPJs distintos
                      </span>
                    </div>

                    {!modoMultiLoja && (
                      <p style={{ fontSize: 13, color: 'var(--t-text-muted)', textAlign: 'center', padding: '32px 0' }}>
                        Ative o modo Multi-loja acima para cadastrar lojas individuais.<br />
                        Para proposta de uma única empresa, preencha os valores na aba <strong>Valores</strong>.
                      </p>
                    )}

                    {modoMultiLoja && (
                      <div>
                        {lojasProjeto.map((loja, idx) => (
                          <div key={idx} style={{
                            border: '1.5px solid var(--t-card-border)', borderRadius: 12,
                            marginBottom: 16, overflow: 'hidden',
                          }}>
                            {/* Cabeçalho da loja */}
                            <div style={{
                              padding: '10px 16px', background: 'var(--t-content-bg)',
                              borderBottom: '1px solid var(--t-card-border)',
                              display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                            }}>
                              <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--t-text-primary)' }}>
                                Loja {idx + 1}{loja.razao_social ? ` — ${loja.razao_social}` : ''}
                              </span>
                              {lojasProjeto.length > 1 && (
                                <button
                                  type="button"
                                  onClick={() => removeLoja(idx)}
                                  style={{ fontSize: 11, color: '#dc2626', background: '#fee2e2', border: 'none', borderRadius: 6, padding: '3px 10px', cursor: 'pointer', fontWeight: 600 }}
                                >
                                  Remover
                                </button>
                              )}
                            </div>

                            {/* Campos da loja */}
                            <div className="grid grid-cols-2 gap-3" style={{ padding: 16 }}>
                              <FormField label="Razão Social" col={2}>
                                <input value={loja.razao_social} onChange={e => setLoja(idx, 'razao_social', e.target.value)} className="ps-input w-full" placeholder="Razão social completa" />
                              </FormField>
                              <FormField label="CNPJ">
                                <input value={loja.cnpj} onChange={e => setLoja(idx, 'cnpj', e.target.value)} className="ps-input w-full" placeholder="00.000.000/0001-00" />
                              </FormField>
                              <FormField label="Qtd. Máquinas">
                                <input type="number" value={loja.maquinas} onChange={e => setLoja(idx, 'maquinas', e.target.value)} className="ps-input w-full" placeholder="Ex: 3" />
                              </FormField>
                              <FormField label="Tipo de Implantação">
                                <select value={loja.tipo_loja} onChange={e => setLoja(idx, 'tipo_loja', e.target.value)} className="ps-input w-full">
                                  <option value="">Selecione...</option>
                                  {TIPOS_LOJA.map(t => <option key={t} value={t}>{t}</option>)}
                                </select>
                              </FormField>
                              <FormField label="Plano">
                                <input value={loja.plano} onChange={e => setLoja(idx, 'plano', e.target.value)} className="ps-input w-full" placeholder="Ex: Farma Plus" />
                              </FormField>
                              <FormField label="Mensalidade / MRR (R$)">
                                <input type="number" value={loja.mensalidade} onChange={e => setLoja(idx, 'mensalidade', e.target.value)} className="ps-input w-full" placeholder="Ex: 380" />
                              </FormField>
                              <FormField label="Valor de Implantação (R$)">
                                <input type="number" value={loja.valor_implantacao} onChange={e => setLoja(idx, 'valor_implantacao', e.target.value)} className="ps-input w-full" placeholder="Ex: 1750" />
                              </FormField>
                              <FormField label="Entrada (R$)">
                                <input type="number" value={loja.entrada} onChange={e => setLoja(idx, 'entrada', e.target.value)} className="ps-input w-full" placeholder="Ex: 650" />
                              </FormField>
                              <FormField label="Nº Parcelas">
                                <input type="number" value={loja.parcelas} onChange={e => setLoja(idx, 'parcelas', e.target.value)} className="ps-input w-full" placeholder="Ex: 4" />
                              </FormField>
                              <FormField label="Valor da Parcela (R$)">
                                <input type="number" value={loja.valor_parcela} onChange={e => setLoja(idx, 'valor_parcela', e.target.value)} className="ps-input w-full" placeholder="Ex: 275" />
                              </FormField>
                              <FormField label="Serviços / Módulos adicionais desta loja" col={2}>
                                <input value={loja.servicos_adicionais} onChange={e => setLoja(idx, 'servicos_adicionais', e.target.value)} className="ps-input w-full" placeholder="Ex: Comunicação entre Empresas, TEF..." />
                              </FormField>
                            </div>
                          </div>
                        ))}

                        <button
                          type="button"
                          onClick={addLoja}
                          style={{
                            width: '100%', padding: '10px', borderRadius: 8,
                            border: '1.5px dashed var(--t-card-border)', background: 'transparent',
                            fontSize: 13, fontWeight: 600, color: 'var(--t-link)', cursor: 'pointer',
                            marginBottom: 16,
                          }}
                        >
                          + Adicionar mais uma loja / CNPJ
                        </button>

                        {/* Comunicação entre Empresas — serviço compartilhado do projeto */}
                        <div style={{
                          border: `1.5px solid ${comunicacao.ativo ? '#5eead4' : 'var(--t-card-border)'}`,
                          borderRadius: 12, marginBottom: 16, overflow: 'hidden',
                          background: comunicacao.ativo ? '#f0fdfa' : 'transparent',
                        }}>
                          <label style={{
                            padding: '12px 16px', display: 'flex', alignItems: 'center', gap: 10, cursor: 'pointer',
                            borderBottom: comunicacao.ativo ? '1px solid #99f6e4' : 'none',
                          }}>
                            <input
                              type="checkbox"
                              checked={comunicacao.ativo}
                              onChange={e => setComunicacao(c => ({ ...c, ativo: e.target.checked }))}
                              style={{ width: 16, height: 16, cursor: 'pointer' }}
                            />
                            <span style={{ fontSize: 13, fontWeight: 700, color: comunicacao.ativo ? '#0f766e' : 'var(--t-text-primary)' }}>
                              Incluir Comunicação entre Empresas
                            </span>
                            <span style={{ fontSize: 12, color: 'var(--t-text-muted)' }}>
                              — setup do serviço + acréscimo mensal por loja
                            </span>
                          </label>

                          {comunicacao.ativo && (
                            <div className="grid grid-cols-2 gap-3" style={{ padding: 16 }}>
                              <FormField label="Implantação da Comunicação (R$)">
                                <input type="number" value={comunicacao.valor_implantacao} onChange={e => setComunicacao(c => ({ ...c, valor_implantacao: e.target.value }))} className="ps-input w-full" placeholder="Ex: 1640" />
                              </FormField>
                              <FormField label="Acréscimo mensal POR LOJA (R$)">
                                <input type="number" value={comunicacao.acrescimo_por_loja} onChange={e => setComunicacao(c => ({ ...c, acrescimo_por_loja: e.target.value }))} className="ps-input w-full" placeholder="Ex: 130" />
                              </FormField>
                              <FormField label="Entrada (R$)">
                                <input type="number" value={comunicacao.entrada} onChange={e => setComunicacao(c => ({ ...c, entrada: e.target.value }))} className="ps-input w-full" placeholder="Ex: 450" />
                              </FormField>
                              <FormField label="Nº Parcelas">
                                <input type="number" value={comunicacao.parcelas} onChange={e => setComunicacao(c => ({ ...c, parcelas: e.target.value }))} className="ps-input w-full" placeholder="Ex: 4" />
                              </FormField>
                              <FormField label="Valor da Parcela (R$)">
                                <input type="number" value={comunicacao.valor_parcela} onChange={e => setComunicacao(c => ({ ...c, valor_parcela: e.target.value }))} className="ps-input w-full" placeholder="Ex: 297,50" />
                              </FormField>
                              <div style={{ display: 'flex', alignItems: 'flex-end' }}>
                                <div style={{ fontSize: 12, color: '#0f766e', background: '#ccfbf1', border: '1px solid #5eead4', borderRadius: 8, padding: '8px 12px', width: '100%' }}>
                                  {lojasProjeto.length} loja(s) × {fmtBRL(parseNum(comunicacao.acrescimo_por_loja) || 0)} ={' '}
                                  <strong>{fmtBRL((parseNum(comunicacao.acrescimo_por_loja) || 0) * lojasProjeto.length)}/mês</strong> no MRR
                                </div>
                              </div>
                            </div>
                          )}
                        </div>

                        {/* Resumo consolidado */}
                        {lojasProjeto.length > 0 && (
                          <div style={{
                            padding: 16, borderRadius: 10,
                            background: 'linear-gradient(135deg, #eff6ff 0%, #f0fdf4 100%)',
                            border: '1.5px solid #93c5fd',
                          }}>
                            <p style={{ fontSize: 12, fontWeight: 700, color: '#1d4ed8', marginBottom: 10 }}>
                              Resumo Consolidado do Projeto
                            </p>
                            <div className="grid grid-cols-3 gap-3">
                              <div style={{ textAlign: 'center' }}>
                                <div style={{ fontSize: 18, fontWeight: 800, color: 'var(--t-link)' }}>{fmtBRL(totalImplProjeto)}</div>
                                <div style={{ fontSize: 11, color: 'var(--t-text-muted)' }}>Total Implantação</div>
                              </div>
                              <div style={{ textAlign: 'center' }}>
                                <div style={{ fontSize: 18, fontWeight: 800, color: '#16a34a' }}>{fmtBRL(totalEntradaProjeto)}</div>
                                <div style={{ fontSize: 11, color: 'var(--t-text-muted)' }}>Total Entrada</div>
                              </div>
                              <div style={{ textAlign: 'center' }}>
                                <div style={{ fontSize: 18, fontWeight: 800, color: '#7c3aed' }}>{fmtBRL(totalMrrProjeto)}/mês</div>
                                <div style={{ fontSize: 11, color: 'var(--t-text-muted)' }}>MRR Total</div>
                              </div>
                            </div>
                            {comAtivaCalc && (
                              <div style={{
                                marginTop: 12, padding: '8px 12px', borderRadius: 8,
                                background: '#ccfbf1', border: '1px solid #5eead4',
                                fontSize: 12, color: '#0f766e',
                              }}>
                                <strong>Comunicação entre Empresas incluída:</strong> {fmtBRL(comImpl)} de implantação
                                {' '}+ {fmtBRL(parseNum(comunicacao.acrescimo_por_loja) || 0)}/loja
                                {' '}({fmtBRL(comMrr)}/mês no total).
                              </div>
                            )}
                            <p style={{ fontSize: 11, color: 'var(--t-text-muted)', marginTop: 10 }}>
                              Os totais acima serão usados automaticamente na aba Valores.
                            </p>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}

                {/* Seção 5 — Valores */}
                {activeSection === 5 && (
                  <div className="grid grid-cols-2 gap-x-5 gap-y-5">
                    {modoMultiLoja && lojasProjeto.length > 0 && (
                      <div className="col-span-2" style={{
                        padding: '10px 14px', borderRadius: 8, marginBottom: 4,
                        background: '#eff6ff', border: '1px solid #93c5fd', fontSize: 12, color: '#1d4ed8',
                      }}>
                        Modo multi-loja ativo — os campos abaixo mostram os totais consolidados (editáveis para ajuste fino). MRR total: <strong>{fmtBRL(totalMrrProjeto)}/mês</strong> · Implantação total: <strong>{fmtBRL(totalImplProjeto)}</strong>
                      </div>
                    )}
                    <FormField label="Valor de Implantação / Setup (R$)">
                      <input
                        type="number"
                        value={modoMultiLoja && lojasProjeto.length > 0 && !form.valor_implantacao ? totalImplProjeto.toString() : form.valor_implantacao as string}
                        onChange={e => setField('valor_implantacao', e.target.value)}
                        className="ps-input w-full" placeholder="0,00"
                      />
                    </FormField>
                    <FormField label="Valor de Conversão de Dados (R$)">
                      <input type="number" value={form.valor_conversao as string} onChange={e => setField('valor_conversao', e.target.value)} className="ps-input w-full" placeholder="0,00" />
                    </FormField>
                    <FormField label="Desconto (R$)">
                      <input type="number" value={form.desconto as string} onChange={e => setField('desconto', e.target.value)} className="ps-input w-full" placeholder="0,00" />
                    </FormField>
                    <FormField label="Valor Final (calculado)">
                      <div style={{
                        padding: '8px 12px', borderRadius: 8, fontSize: 15, fontWeight: 800,
                        color: 'var(--t-link)', background: 'var(--t-primary-light)',
                        border: '1.5px solid var(--t-primary-border)'
                      }}>
                        {modoMultiLoja && lojasProjeto.length > 0
                          ? fmtBRL(totalImplProjeto - (parseNum(form.desconto as string) || 0))
                          : fmtBRL(valorFinalCalc)}
                      </div>
                    </FormField>
                    <FormField label="Entrada (R$)">
                      <input
                        type="number"
                        value={modoMultiLoja && lojasProjeto.length > 0 && !form.entrada ? totalEntradaProjeto.toString() : form.entrada as string}
                        onChange={e => setField('entrada', e.target.value)}
                        className="ps-input w-full" placeholder="0,00"
                      />
                    </FormField>
                    <FormField label="Número de Parcelas">
                      <input type="number" value={form.parcelas as string} onChange={e => setField('parcelas', e.target.value)} className="ps-input w-full" placeholder="Ex: 12" />
                    </FormField>
                    <FormField label="Valor da Parcela (calculado)">
                      <div style={{
                        padding: '8px 12px', borderRadius: 8, fontSize: 13, fontWeight: 700,
                        color: '#16a34a', background: '#dcfce7',
                        border: '1.5px solid #86efac'
                      }}>
                        {parcelas > 0 ? `${parcelas}x de ${fmtBRL(parcelaCalc)}` : '—'}
                      </div>
                    </FormField>
                    <FormField label="Data de Vencimento das Parcelas">
                      <input value={form.data_vencimento as string} onChange={e => setField('data_vencimento', e.target.value)} className="ps-input w-full" placeholder="Ex: dia 10 de cada mês" />
                    </FormField>
                    <FormField label="Observação de Cobrança" col={2}>
                      <select value="" onChange={e => { if (e.target.value) setField('observacao_cobranca', e.target.value); }} className="ps-input w-full mb-1.5">
                        <option value="">Escolher uma observação pronta…</option>
                        {OBSERVACOES_COBRANCA.map(([rot, txt]) => <option key={rot} value={txt}>{rot}</option>)}
                      </select>
                      <textarea rows={2} value={form.observacao_cobranca as string} onChange={e => setField('observacao_cobranca', e.target.value)} className="ps-input w-full" placeholder="Escolha acima ou escreva a observação sobre a cobrança..." />
                    </FormField>
                    <FormField label="Condição Especial" col={2}>
                      <input value={form.condicao_especial as string} onChange={e => setField('condicao_especial', e.target.value)} className="ps-input w-full" placeholder="Ex: Desconto especial válido até..." />
                    </FormField>
                  </div>
                )}

                {/* Seção 6 — Conteúdo */}
                {activeSection === 6 && (
                  <div className="grid grid-cols-2 gap-x-5 gap-y-5">
                    <FormField label="Título da Proposta (gerado pelo segmento)" col={2}>
                      <div style={{ padding: '8px 12px', borderRadius: 8, fontSize: 13, fontWeight: 600, color: 'var(--t-text-primary)', background: 'var(--t-content-bg)', border: '1px solid var(--t-card-border)' }}>
                        {(form.titulo_proposta as string) || (tplDoSegmento(form.segmento as string)?.titulo) || 'Selecione o segmento (aba Empresa) para gerar o título'}
                      </div>
                    </FormField>
                    <div className="col-span-2 flex items-center justify-between gap-3">
                      <span className="text-xs" style={{ color: 'var(--t-text-muted)' }}>Cada proposta recebe uma versão diferente do texto. Pode editar à vontade.</span>
                      <button type="button" className="ps-btn-secondary text-xs px-3 py-1.5 rounded-lg" style={{ border: '1px solid var(--t-card-border)' }}
                        onClick={() => {
                          const prox = versaoConteudo + 1;
                          setVersaoConteudo(prox);
                          const v = variacaoDoSegmento(form.segmento as string, prox, (form.nome_fantasia as string) || (form.razao_social as string));
                          if (v) setForm(f => ({ ...f, frase_hero: v.hero, texto_valor: v.valor }));
                        }}>
                        ↻ Gerar outra versão
                      </button>
                    </div>
                    <FormField label="Frase do Hero (destaque)" col={2}>
                      <input value={form.frase_hero as string} onChange={e => setField('frase_hero', e.target.value)} className="ps-input w-full" placeholder="Ex: Seu negócio merece um sistema que cresce com ele" />
                    </FormField>
                    <FormField label="Texto de Valor para o Cliente" col={2}>
                      <textarea value={form.texto_valor as string} onChange={e => setField('texto_valor', e.target.value)} className="ps-input w-full" rows={3} placeholder="Por que a Prosystem é a melhor escolha para este cliente..." />
                    </FormField>
                    <FormField label="Observações Comerciais" col={2}>
                      <textarea value={form.observacoes as string} onChange={e => setField('observacoes', e.target.value)} className="ps-input w-full" rows={3} placeholder="Condições especiais, contexto da negociação..." />
                    </FormField>
                  </div>
                )}
              </div>

              {/* Modal footer */}
              <div style={{
                padding: '16px 24px', borderTop: '1px solid var(--t-card-border)',
                display: 'flex', alignItems: 'center', justifyContent: 'space-between'
              }}>
                <div className="flex gap-2">
                  {activeSection > 0 && (
                    <button onClick={() => setActiveSection(s => s - 1)}
                      style={{ padding: '8px 16px', borderRadius: 8, fontSize: 13, border: '1px solid var(--t-card-border)', background: 'transparent', color: 'var(--t-text-primary)', cursor: 'pointer' }}>
                      ← Anterior
                    </button>
                  )}
                  {activeSection < sections.length - 1 && (
                    <button onClick={() => setActiveSection(s => s + 1)}
                      style={{ padding: '8px 16px', borderRadius: 8, fontSize: 13, background: 'var(--t-primary)', color: '#fff', border: 'none', cursor: 'pointer', fontWeight: 600 }}>
                      Próximo →
                    </button>
                  )}
                </div>
                <div className="flex gap-2">
                  <button onClick={() => setShowForm(false)}
                    style={{ padding: '8px 16px', borderRadius: 8, fontSize: 13, border: '1px solid var(--t-card-border)', background: 'transparent', color: 'var(--t-text-muted)', cursor: 'pointer' }}>
                    Cancelar
                  </button>
                  <button onClick={handleSave} disabled={saving}
                    className="flex items-center gap-2"
                    style={{ padding: '8px 20px', borderRadius: 8, fontSize: 13, fontWeight: 700, background: 'var(--t-primary)', color: '#fff', border: 'none', cursor: saving ? 'not-allowed' : 'pointer', opacity: saving ? 0.7 : 1 }}>
                    <Save size={13} />
                    {saving ? 'Salvando...' : (editingId ? 'Salvar Alterações' : 'Salvar Proposta')}
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
    </>
  );
}
