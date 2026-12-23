import axios, { AxiosInstance } from 'axios';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
}

export interface User {
  id: string;
  email: string;
  nome: string;
  role: string;
  precisa_trocar_senha?: boolean;
  // Liberação manual de módulos além do que o cargo já dá por padrão (tela
  // Usuários → "Liberação de Módulos"). Vem só de /usuarios/me, não do JWT.
  modulos_permissao?: Record<string, { ver: boolean; criar: boolean; editar: boolean; excluir: boolean; exportar: boolean; administrar: boolean; alcance: string }> | null;
  // Flags da conta (backend/src/lib/permissoes-conta.ts) — vêm no JWT e em /usuarios/me.
  vende?: boolean;           // outro cargo que também vende (visão "Como vendedora")
  admin?: boolean;           // administração total (visão "Administração")
  somente_leitura?: boolean; // conta de consulta (backend recusa escrita com 403)
  // Perfil do colaborador (14/10/2026): foto em data URL e quando completou o perfil (1º acesso).
  foto?: string | null;
  telefone?: string | null;
  perfil_completo_em?: string | null;
}

export interface GanhoMes {
  mes: string;
  vendedor: number;
  supervisao: number;
  bonus_vendedor: number;
  bonus_supervisao: number;
  total: number;
  quantidade: number;
}

// Backups do servidor (Configurações › Backup). Desde 03/12/2026 o botão dispara o backup completo do servidor.
export interface BackupServidor {
  carimbo: string;
  data: string | null;
  ok: boolean;
  tamanho_mb: number | null;
  tabelas: number | null;
  linhas: number | null;
  restauracao: 'ok' | 'falhou' | null;
}

export interface SituacaoBackup {
  em_andamento: boolean;
  ultima_execucao: {
    em: string | null;
    ok: boolean;
    erros: string[];
    nuvem_configurada: boolean;
    disco_pct: number | null;
    ultimo_ok_em: string | null;
  } | null;
  backups: BackupServidor[];
}

class ApiClient {
  public client: AxiosInstance;
  private accessToken: string | null = null;
  private refreshToken: string | null = null;

  constructor() {
    this.client = axios.create({
      baseURL: API_URL,
      headers: {
        'Content-Type': 'application/json'
      }
    });

    // Load tokens from localStorage (client-side only)
    if (typeof window !== 'undefined') {
      this.accessToken = localStorage.getItem('accessToken');
      this.refreshToken = localStorage.getItem('refreshToken');
      this.setAuthHeader();
    }

    // Request interceptor
    this.client.interceptors.request.use(
      (config) => {
        if (this.accessToken) {
          config.headers.Authorization = `Bearer ${this.accessToken}`;
        }
        return config;
      },
      (error) => Promise.reject(error)
    );

    // Response interceptor for token refresh
    this.client.interceptors.response.use(
      (response) => response,
      async (error) => {
        const originalRequest = error.config;

        if (
          error.response?.status === 401 &&
          !originalRequest._retry &&
          this.refreshToken
        ) {
          originalRequest._retry = true;

          try {
            const response = await this.client.post('/auth/refresh', {
              refreshToken: this.refreshToken
            });

            const { accessToken, refreshToken } = response.data.data;
            this.setTokens(accessToken, refreshToken);
            originalRequest.headers.Authorization = `Bearer ${accessToken}`;
            return this.client(originalRequest);
          } catch (err) {
            this.clearTokens();
            if (originalRequest?.headers?.Authorization) this.avisarSessaoExpirada();
            return Promise.reject(err);
          }
        }

        // 401 sem como renovar (sem refreshToken): a sessão acabou. Avisa o app para levar ao login, em vez de a tela
        // ficar parada em "Carregando…" (Portal Técnico, 15/10/2026). Login com senha errada (/auth/) não conta.
        // Só quando a tela estava logada (o pedido levava a sessão): páginas públicas (proposta, acompanhamento, TV) não.
        if (error.response?.status === 401 && originalRequest?.headers?.Authorization && !String(originalRequest?.url || '').includes('/auth/')) {
          this.clearTokens();
          this.avisarSessaoExpirada();
        }

        return Promise.reject(error);
      }
    );
  }

  /** Sessão acabou: o AuthProvider escuta e leva para o login (uma vez por página). */
  private sessaoAvisada = false;
  avisarSessaoExpirada() {
    if (typeof window === 'undefined' || this.sessaoAvisada) return;
    this.sessaoAvisada = true;
    window.dispatchEvent(new Event('sessao:expirada'));
  }

  setTokens(accessToken: string, refreshToken: string) {
    this.sessaoAvisada = false;
    this.accessToken = accessToken;
    this.refreshToken = refreshToken;
    this.setAuthHeader();

    if (typeof window !== 'undefined') {
      localStorage.setItem('accessToken', accessToken);
      localStorage.setItem('refreshToken', refreshToken);
    }
  }

  clearTokens() {
    this.accessToken = null;
    this.refreshToken = null;

    if (typeof window !== 'undefined') {
      localStorage.removeItem('accessToken');
      localStorage.removeItem('refreshToken');
    }
  }

  private setAuthHeader() {
    if (this.accessToken) {
      this.client.defaults.headers.common.Authorization = `Bearer ${this.accessToken}`;
    }
  }

  // Auth endpoints
  async login(email: string, password: string) {
    const response = await this.client.post('/auth/login', { email, password });
    const { accessToken, refreshToken } = response.data.data;
    this.setTokens(accessToken, refreshToken);
    return response.data.data;
  }

  async logout() {
    try {
      await this.client.post('/auth/logout');
    } finally {
      this.clearTokens();
    }
  }

  async forgotPassword(email: string) {
    return this.client.post('/auth/forgot-password', { email });
  }

  async alterarSenha(senha_atual: string, nova_senha: string) {
    return this.client.post('/auth/alterar-senha', { senha_atual, nova_senha });
  }

  // Cases endpoints
  async getCasos(page = 0, limit = 20, status?: string, risco_min?: number, risco_max?: number, busca?: string, data_inicio?: string, data_fim?: string) {
    const params: any = { page, limit };
    if (status) params.status = status;
    if (risco_min !== undefined) params.risco_min = risco_min;
    if (risco_max !== undefined) params.risco_max = risco_max;
    if (busca) params.busca = busca;
    if (data_inicio) params.data_inicio = data_inicio;
    if (data_fim) params.data_fim = data_fim;
    return this.client.get('/casos-churn', { params });
  }

  async getCaso(id: string) {
    return this.client.get(`/casos-churn/${id}`);
  }
  async getAtualizacoesCaso(id: string) {
    return this.client.get(`/casos-churn/${id}/atualizacoes`);
  }
  async addAtualizacaoCaso(id: string, data: { tipo: string; texto: string; canal?: string; resultado?: string }) {
    return this.client.post(`/casos-churn/${id}/atualizacoes`, data);
  }
  // Etiqueta do caso (em observação / pediu cancelamento) e retorno marcado (26/10/2026).
  async situacaoCaso(id: string, situacao: 'OBSERVACAO' | 'CANCELAMENTO' | null) {
    return this.client.patch(`/casos-churn/${id}/situacao`, { situacao });
  }
  async marcarRetornoCaso(id: string, data: { em: string; tipo: string; obs?: string; responsavel_id?: string | null }) {
    return this.client.put(`/casos-churn/${id}/retorno`, data);
  }
  async concluirRetornoCaso(id: string, texto?: string) {
    return this.client.post(`/casos-churn/${id}/retorno/concluir`, { texto: texto || null });
  }
  async desmarcarRetornoCaso(id: string) {
    return this.client.delete(`/casos-churn/${id}/retorno`);
  }

  async createCaso(clienteId: string, motivo_principal?: string, descricao?: string, retroativo?: boolean, data_abertura_real?: string) {
    return this.client.post('/casos-churn', {
      clienteId,
      motivo_principal,
      descricao,
      retroativo,
      data_abertura_real,
    });
  }

  async getCasoById(id: string) {
    return this.client.get(`/casos-churn/${id}`);
  }

  async updateCaso(id: string, data: any) {
    return this.client.patch(`/casos-churn/${id}`, data);
  }

  // Churn → CEO: casos perdidos, envio dos selecionados e confirmações (suporte retirado / cobrança suspensa).
  async getExclusaoChurn() {
    return this.client.get('/casos-churn/exclusao');
  }

  async enviarExclusaoAoCeo(ids: string[], observacao?: string, canal: 'whatsapp' | 'pdf' = 'whatsapp') {
    return this.client.post('/casos-churn/exclusao/enviar', { ids, observacao: observacao || null, canal });
  }

  // Relatório em PDF (identidade Prosystem) para mandar no Teams; não muda nada no CRM.
  async relatorioExclusaoPdf(ids: string[], observacao?: string) {
    return this.client.post('/casos-churn/exclusao/relatorio', { ids, observacao: observacao || null }, { responseType: 'blob' });
  }

  async marcarExclusaoChurn(id: string, campo: 'suporte' | 'cobranca', feito: boolean) {
    return this.client.patch(`/casos-churn/${id}/exclusao`, { campo, feito });
  }

  async getTrilhaCancelamento(id: string) {
    return this.client.get(`/casos-churn/${id}/trilha`);
  }

  // Reabre um caso RECUPERADO (só permitido uma vez, pelo mesmo motivo original).
  async reabrirCaso(id: string, relato: string) {
    return this.client.post(`/casos-churn/${id}/reabrir`, { relato });
  }

  // Renegociação por dificuldade financeira (acordo de pagamento do caso de churn).
  async salvarRenegociacao(casoId: string, data: any) {
    return this.client.patch(`/casos-churn/${casoId}/renegociacao`, data);
  }

  // Termo de renegociação (PDF, abre em nova aba). Desde 23/12/2026 (cartão #93) nenhuma rota da API abre sem
  // login: o PDF vem pelo apiClient (com o token) e o navegador abre a cópia baixada.
  async abrirTermoRenegociacaoPdf(casoId: string) {
    return this.baixarArquivoLogado(`/casos-churn/${casoId}/renegociacao/pdf`, 'Termo_de_renegociacao.pdf', 'abrir');
  }

  /** Baixa um arquivo da API já com o login e entrega ao navegador: 'abrir' em nova aba ou 'salvar' em Downloads. */
  async baixarArquivoLogado(caminho: string, nomePadrao: string, modo: 'abrir' | 'salvar' = 'salvar') {
    const r = await this.client.get(caminho, { responseType: 'blob' });
    const cd = String(r.headers?.['content-disposition'] || '');
    const m = cd.match(/filename\*=UTF-8''([^;]+)/i) || cd.match(/filename="?([^";]+)"?/i);
    let nome = nomePadrao;
    if (m) { try { nome = decodeURIComponent(m[1]); } catch { nome = m[1]; } }
    const url = URL.createObjectURL(r.data);
    if (modo === 'abrir') {
      window.open(url, '_blank');
    } else {
      const a = document.createElement('a');
      a.href = url; a.download = nome;
      document.body.appendChild(a); a.click(); a.remove();
    }
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  }

  // Diagnosis endpoints
  async createDiagnosis(casoId: string, factors: any) {
    return this.client.post(`/casos/${casoId}/diagnostico`, factors);
  }

  async getDiagnosis(casoId: string) {
    return this.client.get(`/casos/${casoId}/diagnostico`);
  }

  // Dashboard endpoints
  async getDashboardKPIs(periodo = '30dias', status?: string) {
    const params: any = { periodo };
    if (status) params.status = status;
    return this.client.get('/dashboard/retencao', { params });
  }

  async getStatusChart(dias = 30) {
    return this.client.get('/dashboard/retencao/chart/status', { params: { dias } });
  }

  async getRiscoChart() {
    return this.client.get('/dashboard/retencao/chart/risco');
  }

  async getTopRiscoClientes(limit = 10) {
    return this.client.get('/dashboard/retencao/top-risco', { params: { limit } });
  }

  // Plans endpoints
  async createPlano(casoId: string, titulo: string, descricao?: string) {
    return this.client.post(`/casos/${casoId}/planos`, { titulo, descricao });
  }

  async getPlanosCaso(casoId: string) {
    return this.client.get(`/casos/${casoId}/planos`);
  }

  async updatePlano(planoId: string, data: any) {
    return this.client.patch(`/planos/${planoId}`, data);
  }

  // Actions endpoints
  async createAcao(casoId: string, data: any) {
    return this.client.post(`/casos/${casoId}/acoes`, data);
  }

  async getAcoes(casoId: string, status?: string) {
    const params: any = {};
    if (status) params.status = status;
    return this.client.get(`/casos/${casoId}/acoes`, { params });
  }

  async getTimeline(casoId: string) {
    return this.client.get(`/casos/${casoId}/timeline`);
  }

  async updateAcao(acaoId: string, data: any) {
    return this.client.patch(`/acoes/${acaoId}`, data);
  }

  // Clientes endpoints
  async getClientes(page = 0, limit = 20, search?: string, filtros?: { grupo_tecnico?: string; situacao?: string; segmento?: string; plano?: string; risco?: boolean }) {
    const params: any = { page, limit };
    if (search) params.search = search;
    if (filtros?.grupo_tecnico) params.grupo_tecnico = filtros.grupo_tecnico;
    if (filtros?.situacao) params.situacao = filtros.situacao;
    if (filtros?.segmento) params.segmento = filtros.segmento;
    if (filtros?.plano) params.plano = filtros.plano;
    if (filtros?.risco) params.risco = true;
    return this.client.get('/clientes', { params });
  }

  async desativarCliente(id: string, motivo: string, mrr_perdido?: number, extra?: { motivo_categoria?: string; motivo_confirmado?: boolean | null; motivo_recuperavel?: string | null; contato_futuro?: boolean | null }) {
    return this.client.post(`/clientes/${id}/desativar`, { motivo, mrr_perdido, ...(extra || {}) });
  }
  async reativarCliente(id: string) {
    return this.client.post(`/clientes/${id}/reativar`);
  }
  async trocarCnpjCliente(id: string, data: { cnpj_novo: string; razao_social_nova?: string; nome_fantasia_nova?: string; inscricao_nova?: string; motivo?: string }) {
    return this.client.post(`/clientes/${id}/trocar-cnpj`, data);
  }

  async getClienteById(id: string) {
    return this.client.get(`/clientes/${id}`);
  }

  async createCliente(data: { nome: string; email: string; telefone?: string; empresa?: string; cidade?: string; estado?: string }) {
    return this.client.post('/clientes', data);
  }

  async updateCliente(id: string, data: any) {
    return this.client.patch(`/clientes/${id}`, data);
  }

  async deleteCliente(id: string) {
    return this.client.delete(`/clientes/${id}`);
  }

  // Campanhas endpoints
  async getCampanhas(page = 0, limit = 20, status?: string) {
    const params: any = { page, limit };
    if (status) params.status = status;
    return this.client.get('/campanhas', { params });
  }

  async getCampanhaById(id: string) {
    return this.client.get(`/campanhas/${id}`);
  }

  async createCampanha(data: { nome: string; descricao?: string; data_inicio: string; data_fim: string }) {
    return this.client.post('/campanhas', data);
  }

  async updateCampanha(id: string, data: any) {
    return this.client.patch(`/campanhas/${id}`, data);
  }

  async deleteCampanha(id: string) {
    return this.client.delete(`/campanhas/${id}`);
  }

  async getCampanhasStats() {
    return this.client.get('/campanhas/stats/resumo');
  }

  // Leads endpoints
  async getLeads(params?: { page?: number; limit?: number; status?: string; etapa_funil?: string; temperatura?: string; search?: string }) {
    return this.client.get('/leads', { params });
  }

  async getLeadById(id: string) {
    return this.client.get(`/leads/${id}`);
  }

  async createLead(data: any, confirmarDuplicata?: boolean) {
    return this.client.post('/leads', data, confirmarDuplicata ? { params: { confirmar_duplicata: 'true' } } : undefined);
  }

  async fecharLead(id: string, data: {
    plano: 'BASIC' | 'MEI' | 'PRO' | 'PLUS';
    valor_instalacao: number;
    mrr: number;
    valor_entrada: number;
    forma_entrada: 'PIX' | 'BOLETO' | 'CARTAO' | 'TRANSFERENCIA';
    parcelas_instalacao?: number;
    data_1cob?: string;
    observacoes?: string;
  }) {
    return this.client.post(`/leads/${id}/fechar`, data);
  }

  async getMetricasComerciais(params?: { data_inicio?: string; data_fim?: string }) {
    return this.client.get('/leads/metricas-comerciais', { params });
  }

  async getContratoStatus(leadId: string) {
    return this.client.get(`/leads/${leadId}/contrato-status`);
  }

  async getZapSignTemplates() {
    return this.client.get('/zapsign/templates');
  }

  async updateLead(id: string, data: any) {
    return this.client.patch(`/leads/${id}`, data);
  }

  async deleteLead(id: string, motivo?: string) {
    return this.client.delete(`/leads/${id}`, { data: { motivo } });
  }

  async getLeadsFunil() {
    return this.client.get('/leads/funil');
  }

  async getLeadsStats() {
    return this.client.get('/leads/stats/resumo');
  }

  async getLeadsKanban(responsavel_id?: string) {
    return this.client.get('/leads/kanban', { params: responsavel_id ? { responsavel_id } : {} });
  }

  // ── Quadros comerciais (Pipeline + Follow-up + customizados) ──
  async getQuadros() {
    return this.client.get('/quadros');
  }
  async getQuadroKanban(quadroId: string) {
    return this.client.get(`/quadros/${quadroId}/kanban`);
  }
  async criarQuadro(data: any) {
    return this.client.post('/quadros', data);
  }
  async editarQuadro(id: string, data: any) {
    return this.client.patch(`/quadros/${id}`, data);
  }
  async excluirQuadro(id: string) {
    return this.client.delete(`/quadros/${id}`);
  }
  async moverLeadNoQuadro(quadroId: string, lead_id: string, coluna_chave: string) {
    return this.client.post(`/quadros/${quadroId}/mover`, { lead_id, coluna_chave });
  }
  async getCompartilhamentosQuadro(quadroId: string) {
    return this.client.get(`/quadros/${quadroId}/compartilhamentos`);
  }
  async compartilharQuadro(quadroId: string, usuario_id: string) {
    return this.client.post(`/quadros/${quadroId}/compartilhar`, { usuario_id });
  }
  async removerCompartilhamentoQuadro(quadroId: string, usuarioId: string) {
    return this.client.delete(`/quadros/${quadroId}/compartilhar/${usuarioId}`);
  }

  async getLeadObservacoes(id: string) {
    return this.client.get(`/leads/${id}/observacoes`);
  }

  async addLeadObservacao(id: string, data: any) {
    return this.client.post(`/leads/${id}/observacoes`, data);
  }

  async saveLeadOnboarding(id: string, data: any) {
    return this.client.put(`/leads/${id}/onboarding`, data);
  }

  async enviarParaExecucao(id: string) {
    return this.client.post(`/leads/${id}/enviar-execucao`, {});
  }

  async saveLeadExecucao(id: string, data: any) {
    return this.client.put(`/leads/${id}/execucao`, data);
  }

  async gerarPropostaDeLead(id: string) {
    return this.client.post(`/leads/${id}/gerar-proposta`, {});
  }

  // Kanban columns
  async getKanbanColunas() {
    return this.client.get('/kanban-colunas');
  }

  async createKanbanColuna(data: { nome: string; cor?: string; ordem?: number }) {
    return this.client.post('/kanban-colunas', data);
  }

  async updateKanbanColuna(id: string, data: any) {
    return this.client.patch(`/kanban-colunas/${id}`, data);
  }

  async deleteKanbanColuna(id: string) {
    return this.client.delete(`/kanban-colunas/${id}`);
  }

  // Etiquetas
  async getEtiquetas() {
    return this.client.get('/etiquetas');
  }

  async createEtiqueta(data: { nome: string; cor?: string; descricao?: string }) {
    return this.client.post('/etiquetas', data);
  }

  async addEtiquetaToLead(leadId: string, etiquetaId: string) {
    return this.client.post(`/leads/${leadId}/etiquetas/${etiquetaId}`, {});
  }

  async removeEtiquetaFromLead(leadId: string, etiquetaId: string) {
    return this.client.delete(`/leads/${leadId}/etiquetas/${etiquetaId}`);
  }

  // Atividades endpoints
  async getAtividades(params?: { status?: string; tipo?: string; lead_id?: string; responsavel_id?: string; page?: number; limit?: number }) {
    return this.client.get('/atividades', { params });
  }

  async getAtividadeById(id: string) {
    return this.client.get(`/atividades/${id}`);
  }

  async getAgenda() {
    return this.client.get('/atividades/agenda');
  }

  async createAtividade(data: any) {
    return this.client.post('/atividades', data);
  }

  async updateAtividade(id: string, data: any) {
    return this.client.patch(`/atividades/${id}`, data);
  }

  async deleteAtividade(id: string) {
    return this.client.delete(`/atividades/${id}`);
  }

  async concluirAtividade(id: string, data: {
    resultado: string;
    duracao_minutos?: number;
    data_realizada?: string;
    percepcao_tags?: string[];
    percepcao_nota?: number;
    percepcao_observ?: string;
    temperatura?: string;
    valor_estimado?: number;
  }) {
    return this.client.post(`/atividades/${id}/concluir`, data);
  }

  async getDashboardProdutividade(params?: { data_inicio?: string; data_fim?: string; responsavel_id?: string }) {
    return this.client.get('/atividades/dashboard-produtividade', { params });
  }

  async cancelarAtividade(id: string, motivo_cancelamento: string) {
    return this.client.post(`/atividades/${id}/cancelar`, { motivo_cancelamento });
  }

  async remarcarAtividade(id: string, data: { nova_data_remarcada: string; motivo?: string }) {
    return this.client.post(`/atividades/${id}/remarcar`, data);
  }

  async reagendarRapido(id: string, data_prevista: string) {
    return this.client.post(`/atividades/${id}/reagendar-rapido`, { data_prevista });
  }

  async getAtividadeMetricas(params?: { data_inicio?: string; data_fim?: string; tipo?: string }) {
    return this.client.get('/atividades/metricas', { params });
  }

  async confirmarAtividade(id: string) {
    return this.client.post(`/atividades/${id}/confirmar`);
  }

  async naoCompareceuAtividade(id: string, observacao?: string) {
    return this.client.post(`/atividades/${id}/nao-compareceu`, { observacao });
  }

  async aguardarRetornoAtividade(id: string, observacao?: string) {
    return this.client.post(`/atividades/${id}/aguardar-retorno`, { observacao });
  }

  async criarMeetLink(atividadeId: string) {
    return this.client.post(`/atividades/${atividadeId}/criar-meet`);
  }

  async criarMeetTemp(data: { titulo: string; data_prevista?: string; duracao_minutos?: number; lead_email?: string }) {
    return this.client.post('/agenda/criar-meet-temp', data);
  }

  async getRelatorioAtividades(params?: { data_inicio?: string; data_fim?: string; responsavel_id?: string; status?: string; tipo?: string; lead_id?: string }) {
    return this.client.get('/atividades/relatorio', { params });
  }

  async getGoogleAuthUrl() {
    return this.client.get('/agenda/google/auth');
  }

  async getGoogleStatus() {
    return this.client.get('/agenda/google/status');
  }

  // Propostas endpoints
  async getPropostas(params?: { status?: string; lead_id?: string; page?: number }) {
    return this.client.get('/propostas', { params });
  }

  async getPropostaById(id: string) {
    return this.client.get(`/propostas/${id}`);
  }

  async createProposta(data: any) {
    return this.client.post('/propostas', data);
  }

  async updateProposta(id: string, data: any) {
    return this.client.patch(`/propostas/${id}`, data);
  }

  async deleteProposta(id: string) {
    return this.client.delete(`/propostas/${id}`);
  }

  async converterContrato(propostaId: string, data: any) {
    return this.client.post(`/propostas/${propostaId}/converter-contrato`, data);
  }

  async getPropostasStats() {
    return this.client.get('/propostas/stats/resumo');
  }

  // Contratos endpoints
  async getContratos(params?: { status?: string; recorrencia?: string; page?: number; limit?: number }) {
    return this.client.get('/contratos', { params });
  }

  async getContratoById(id: string) {
    return this.client.get(`/contratos/${id}`);
  }

  async updateContrato(id: string, data: any) {
    return this.client.patch(`/contratos/${id}`, data);
  }

  async getContratosStats() {
    return this.client.get('/contratos/stats/resumo');
  }

  // ── Contratos Comerciais (novo módulo ZapSign)
  async getContratosComerciais(params?: { status?: string; search?: string }) {
    return this.client.get('/contratos-comerciais', { params });
  }

  async getContratoComercial(id: string) {
    return this.client.get(`/contratos-comerciais/${id}`);
  }

  async createContratoComercial(data: any) {
    return this.client.post('/contratos-comerciais', data);
  }

  async createContratoFromProposta(propostaId: string) {
    return this.client.post(`/contratos-comerciais/from-proposta/${propostaId}`);
  }

  async updateContratoComercial(id: string, data: any) {
    return this.client.patch(`/contratos-comerciais/${id}`, data);
  }
  async gerarClienteDoContrato(id: string, data: { codigo?: string; telefone?: string; telefone2?: string; email?: string; grupo_tecnico?: string; segmento?: string; observacoes?: string }) {
    return this.client.post(`/contratos-comerciais/${id}/gerar-cliente`, data);
  }

  async deleteContratoComercial(id: string) {
    return this.client.delete(`/contratos-comerciais/${id}`);
  }

  async getContratoPreview(id: string) {
    return this.client.get(`/contratos-comerciais/${id}/preview`);
  }

  // Dados para revisão: contrato com campos vazios completados pelo lead de origem.
  async getContratoDadosRevisao(id: string) {
    return this.client.get(`/contratos-comerciais/${id}/dados-revisao`);
  }

  // Resumo p/ assinatura (e-mail): texto no padrão da gestão, lead→proposta→contrato.
  async getResumoAssinatura(id: string) {
    return this.client.get(`/contratos-comerciais/${id}/resumo-assinatura`);
  }

  // Grupos técnicos já existentes na base (dropdown ao gerar cadastro).
  async getGruposTecnicos() {
    return this.client.get('/clientes/grupos-tecnicos');
  }

  // ── Módulo ATIVOS (CS comercial) ──
  async criarCampanhaAtivo(data: { grupo_tecnico: string; vendedor_id: string; meta_cobertura_pct?: number; observacoes?: string; lote?: number }) {
    return this.client.post('/ativos/campanhas', data);
  }
  async getCampanhasAtivo() {
    return this.client.get('/ativos/campanhas');
  }
  async getContatosAtivo(campanhaId: string) {
    return this.client.get(`/ativos/campanhas/${campanhaId}/contatos`);
  }
  async atualizarContatoAtivo(id: string, data: any) {
    return this.client.patch(`/ativos/contatos/${id}`, data);
  }
  async registrarTentativaAtivo(id: string, data?: { obs?: string; sem_sucesso?: boolean }) {
    return this.client.post(`/ativos/contatos/${id}/tentativa`, data || {});
  }
  async getAtivosDoCliente(clienteId: string) {
    return this.client.get(`/ativos/cliente/${clienteId}`);
  }
  async getPainelAtivos() {
    return this.client.get('/ativos/painel');
  }
  // Supervisão: ocultar/exibir e etiquetar um contato ativo.
  async supervisaoContatoAtivo(id: string, data: { oculto?: boolean; oculto_motivo?: string; etiqueta?: string | null; etiqueta_cor?: string }) {
    return this.client.patch(`/ativos/contatos/${id}/supervisao`, data);
  }
  // Mini-ficha do contato (dados do cliente + telefones + atualizações).
  async getFichaContatoAtivo(id: string) {
    return this.client.get(`/ativos/contatos/${id}/ficha`);
  }
  async getOportunidadesContato(contatoId: string) {
    return this.client.get(`/ativos/contatos/${contatoId}/oportunidades`);
  }
  async criarOportunidadeAtivo(contatoId: string, data: any) {
    return this.client.post(`/ativos/contatos/${contatoId}/oportunidades`, data);
  }
  async confirmarOportunidade(id: string) {
    return this.client.post(`/ativos/oportunidades/${id}/confirmar`, {});
  }
  async cancelarOportunidade(id: string) {
    return this.client.post(`/ativos/oportunidades/${id}/cancelar`, {});
  }
  async getOportunidadesNegociacao() {
    return this.client.get('/ativos/oportunidades');
  }
  async migrarOportunidadesAtivos() {
    return this.client.post('/ativos/migrar-oportunidades', {});
  }

  // Troca de CNPJ (venda adicional): atualiza cadastro (guarda antigo na ficha),
  // gera venda+comissão da taxa e cria contrato novo do mesmo plano.
  async consultarCnpj(cnpj: string) {
    return this.client.get(`/cnpj/${cnpj.replace(/\D/g, '')}`);
  }

  async trocaCnpj(data: any) {
    return this.client.post('/contratos-comerciais/troca-cnpj', data);
  }

  async enviarContratoZapSign(id: string) {
    return this.client.post(`/contratos-comerciais/${id}/enviar-zapsign`);
  }

  // Gera o PDF a partir do modelo padrão e envia à ZapSign para assinatura (1 clique).
  async gerarEEnviarContrato(id: string) {
    return this.client.post(`/contratos-comerciais/${id}/gerar-e-enviar`);
  }

  // Recuo / distrato do contrato (cliente assinou e desistiu) — sai da meta, estorna comissão.
  async recuarContrato(id: string, motivo?: string) {
    return this.client.post(`/contratos-comerciais/${id}/recuar`, { motivo });
  }

  // PDF do contrato (modelo padrão), salvo em Downloads. Vem com o login desde 23/12/2026 (cartão #93).
  async baixarContratoPdf(id: string) {
    return this.baixarArquivoLogado(`/contratos-comerciais/${id}/pdf`, `Contrato_${id}.pdf`, 'salvar');
  }

  async getConfiguracoesIntegracoes() {
    return this.client.get('/configuracoes/integracoes');
  }

  async saveConfiguracoesIntegracoes(data: Record<string, string>) {
    return this.client.put('/configuracoes/integracoes', data);
  }

  async executarBackup() {
    return this.client.post<{ iniciado: boolean }>('/backups');
  }

  async listarBackups() {
    return this.client.get<SituacaoBackup>('/backups');
  }

  // Metas endpoints
  async getMetas(params?: { periodo?: string; responsavel_id?: string; tipo?: string }) {
    return this.client.get('/metas', { params });
  }

  async getMetasSerieAnual(ano?: number) {
    return this.client.get('/metas/serie-anual', { params: { ano } });
  }

  async createMeta(data: any) {
    return this.client.post('/metas', data);
  }

  async updateMeta(id: string, data: any) {
    return this.client.patch(`/metas/${id}`, data);
  }

  async deleteMeta(id: string) {
    return this.client.delete(`/metas/${id}`);
  }

  // "Meu ganho no mês": comissão de venda + supervisão + bônus do usuário logado.
  async getMeuGanho(mes?: string) {
    return this.client.get<{ status: string; data: GanhoMes }>('/comissoes/meu-ganho', { params: mes ? { mes } : {} });
  }

  async getRanking(periodo?: string) {
    return this.client.get('/metas/ranking', { params: periodo ? { periodo } : {} });
  }

  // Complementos endpoints
  async getLeadHistorico(id: string) {
    return this.client.get(`/leads/${id}/historico`);
  }

  async getAlertas() {
    return this.client.get('/alertas');
  }

  async importarLeads(leads: any[]) {
    return this.client.post('/leads/importar', { leads });
  }

  async getPrevisao(dias = 30) {
    return this.client.get('/leads/previsao', { params: { dias } });
  }

  async getNutricao() {
    return this.client.get('/leads/nutricao');
  }

  async reativarLead(id: string) {
    return this.client.post(`/leads/${id}/reativar`);
  }

  // Onboarding endpoints
  async getOnboardings(params?: { status?: string }) {
    return this.client.get('/onboardings', { params });
  }

  async createOnboarding(data: any) {
    return this.client.post('/onboardings', data);
  }

  async updateOnboarding(id: string, data: any) {
    return this.client.patch(`/onboardings/${id}`, data);
  }

  // Demandas técnicas (SolicitacaoServico global)
  async getSolicitacoes(params?: { status?: string; tipo_servico?: string; prioridade?: string; responsavel?: string; page?: number; limit?: number }) {
    return this.client.get('/solicitacoes', { params });
  }

  async updateSolicitacao(clienteId: string, sid: string, data: any) {
    return this.client.patch(`/clientes/${clienteId}/solicitacoes/${sid}`, data);
  }

  async createSolicitacao(clienteId: string, data: any) {
    return this.client.post(`/clientes/${clienteId}/solicitacoes`, data);
  }

  // Tickets de suporte endpoints
  async getTickets(params?: { status?: string; prioridade?: string; cliente_id?: string; page?: number }) {
    return this.client.get('/tickets', { params });
  }

  async createTicket(data: any) {
    return this.client.post('/tickets', data);
  }

  async updateTicket(id: string, data: any) {
    return this.client.patch(`/tickets/${id}`, data);
  }

  // Comissões endpoints
  async getComissoes(params?: { responsavel_id?: string; periodo?: string; status?: string; tipo?: string }) {
    return this.client.get('/comissoes', { params });
  }

  async getComissoesPeriodos() {
    return this.client.get('/comissoes/periodos');
  }

  async getBonusTrimestral(params?: { ref?: string; vendedor_id?: string }) {
    return this.client.get('/comissoes/bonus-trimestral', { params });
  }
  async getBonusTrimestralContratos(params?: { ref?: string; vendedor_id?: string }) {
    return this.client.get('/comissoes/bonus-trimestral/contratos', { params });
  }

  async createComissao(data: any) {
    return this.client.post('/comissoes', data);
  }

  async updateComissao(id: string, data: any) {
    return this.client.patch(`/comissoes/${id}`, data);
  }

  async calcularComissoes(periodo: string) {
    return this.client.post('/comissoes/calcular-mes', { periodo });
  }

  // Comissão da Supervisão Comercial: % do faturamento do setor no período.
  async getComissaoSupervisao(periodo?: string) {
    return this.client.get('/comissoes/supervisao', { params: { periodo } });
  }

  // Relatório de comissões A PAGAR (por mês de pagamento e por vendedor) para o financeiro.
  async getRelatorioComissoesPagar(params?: { mes_pagamento?: string; estagio?: string }) {
    return this.client.get('/comissoes/relatorio', { params });
  }
  async marcarComissoesPagas(data: { ids?: string[]; mes_pagamento?: string }) {
    return this.client.post('/comissoes/marcar-pagas', data);
  }

  // Acompanhamento + execução de implantação
  async getImplantacoes(status?: string) {
    return this.client.get('/implantacoes', { params: { status } });
  }
  async getImplantacao(id: string) {
    return this.client.get(`/implantacoes/${id}`);
  }
  async atualizarImplantacao(id: string, data: any) {
    return this.client.patch(`/implantacoes/${id}`, data);
  }
  // Cronômetro do técnico e esperas da demanda
  async getCronometroAtual() { return this.client.get('/implantacoes/cronometro/atual'); }
  async playCronometro(data: { tipo: string; implantacao_id?: string | null; etapa?: string | null; descricao?: string | null; ocorrencia_id?: string | null }) { return this.client.post('/implantacoes/cronometro/play', data); }
  async pausarCronometro(motivo?: string) { return this.client.post('/implantacoes/cronometro/pausa', motivo ? { motivo } : {}); }
  async getDiaTecnico(params: { tecnico_id?: string; data?: string } = {}) { return this.client.get('/implantacoes/cronometro/dia', { params }); }
  async corrigirSessao(id: string, data: { inicio?: string; fim?: string }) { return this.client.patch(`/implantacoes/sessoes/${id}`, data); }
  async getTemposImplantacao(id: string) { return this.client.get(`/implantacoes/${id}/tempos`); }
  async abrirEspera(id: string, data: { tipo: string; motivo: string; o_que_resolver?: string; responsavel_nome?: string; responsavel_id?: string }) { return this.client.post(`/implantacoes/${id}/esperas`, data); }
  async resolverEspera(esperaId: string, resposta?: string) { return this.client.post(`/implantacoes/esperas/${esperaId}/resolver`, { resposta }); }
  async chamadoVoltou(chamadoId: string, data: { funcionou: boolean; motivo?: string; resposta?: string }) { return this.client.post(`/implantacoes/chamados/${chamadoId}/voltou`, data); }
  async getEsperasAbertas() { return this.client.get('/implantacoes/esperas/abertas'); }
  // Portal de implantação e serviços (quadro, ficha, virada, treinamento, correções, avisos, painel, config)
  async getQuadroImplantacao(modulo?: 'IMPLANTACAO' | 'SERVICO' | null) { return this.client.get('/implantacoes/quadro', { params: modulo ? { modulo } : {} }); }
  async moverColunaImplantacao(id: string, coluna: string) { return this.client.patch(`/implantacoes/${id}/coluna`, { coluna }); }
  async getPortalImplantacao(id: string) { return this.client.get(`/implantacoes/${id}/portal`); }
  async salvarDecisorImplantacao(id: string, nome: string, telefone: string) { return this.client.patch(`/implantacoes/${id}/decisor`, { nome, telefone }); }
  async getObservacoesImplantacao(id: string) { return this.client.get(`/implantacoes/${id}/observacoes`); }
  async addObservacaoImplantacao(id: string, texto: string, privada: boolean) { return this.client.post(`/implantacoes/${id}/observacoes`, { texto, privada }); }
  async delObservacaoImplantacao(obsId: string) { return this.client.delete(`/implantacoes/observacoes/${obsId}`); }
  async salvarColeta(id: string, dados: Record<string, any>) { return this.client.put(`/implantacoes/${id}/coleta`, dados); }
  async enviarTelaSuporte(id: string, nome: string, arquivo: string) { return this.client.post(`/implantacoes/${id}/tela-suporte`, { nome, arquivo }); }
  async getTelaSuporte(id: string) { return this.client.get(`/implantacoes/${id}/tela-suporte`); }
  async ajustarPrazos(id: string, data: { prazo_virada?: string | null; prazo_finalizacao?: string | null }) { return this.client.patch(`/implantacoes/${id}/prazos`, data); }
  async marcarChecklistImplantacao(itemId: string, feito: boolean) { return this.client.patch(`/implantacoes/checklist/${itemId}`, { feito }); }
  async iniciarVirada(id: string, forcar = false) { return this.client.post(`/implantacoes/${id}/virada/iniciar`, forcar ? { forcar } : {}); }
  async concluirVirada(id: string, data?: string, forcar = false) { return this.client.post(`/implantacoes/${id}/virada/concluir`, { ...(data ? { data } : {}), ...(forcar ? { forcar } : {}) }); }
  async cobrancaLancada(id: string) { return this.client.post(`/implantacoes/${id}/cobranca-lancada`, {}); }
  async getCobrancasPendentes() { return this.client.get('/implantacoes/cobrancas-pendentes'); }
  async atualizarFaseTreinamento(faseId: string, data: { nome?: string; marcada_em?: string | null; realizada_em?: string | null; observacao?: string | null }) { return this.client.patch(`/implantacoes/fases/${faseId}`, data); }
  async abrirOcorrencia(id: string, data: { titulo: string; descricao?: string; gravidade: string }) { return this.client.post(`/implantacoes/${id}/ocorrencias`, data); }
  async atualizarOcorrencia(ocId: string, data: { situacao?: string; resolucao?: string | null; gravidade?: string }) { return this.client.patch(`/implantacoes/ocorrencias/${ocId}`, data); }
  async gerarPaginaCliente(id: string) { return this.client.post(`/implantacoes/${id}/pagina-cliente`, {}); }
  async enviarAvisoTecnico(data: { para_id: string; texto: string; prioridade: string; implantacao_id?: string | null; tipo?: 'AVISO' | 'TAREFA'; prazo?: string | null }) { return this.client.post('/implantacoes/avisos', data); }
  async getAvisosTecnico(enviados = false) { return this.client.get('/implantacoes/avisos', { params: enviados ? { enviados: '1' } : {} }); }
  async marcarAvisoLido(id: string) { return this.client.post(`/implantacoes/avisos/${id}/lido`, {}); }
  async marcarAvisosLidos() { return this.client.post('/implantacoes/avisos/lidos', {}); }
  // Agenda do técnico (12/11/2026): compromissos com o cliente e alerta no WhatsApp do técnico.
  async agendaTecnicoOpcoes() { return this.client.get('/agenda-tecnico/opcoes'); }
  async agendaTecnicoListar(params: { de?: string; ate?: string; tecnico_id?: string; implantacao_id?: string } = {}) { return this.client.get('/agenda-tecnico', { params }); }
  async agendaTecnicoCriar(dados: any) { return this.client.post('/agenda-tecnico', dados); }
  async agendaTecnicoEditar(id: string, dados: any) { return this.client.put(`/agenda-tecnico/${id}`, dados); }
  async agendaTecnicoStatus(id: string, status: 'REALIZADO' | 'CANCELADO' | 'AGENDADO', resultado?: string) { return this.client.post(`/agenda-tecnico/${id}/status`, { status, resultado }); }
  async getConfigPortal() { return this.client.get('/implantacoes/portal/config'); }
  async salvarConfigPortal(data: any) { return this.client.put('/implantacoes/portal/config', data); }
  async getPainelImplantacao(params: { de?: string; ate?: string } = {}) { return this.client.get('/implantacoes/painel', { params }); }
  async atalhoTv(trocar = false) { return this.client.post('/painel-tv/atalho', { trocar }); }
  async getOnboardingTecnico() { return this.client.get('/implantacoes/onboarding'); }
  async getInicioPortal() { return this.client.get('/implantacoes/inicio'); }
  async concluirTarefa(id: string, reabrir = false) { return this.client.post(`/implantacoes/tarefas/${id}/concluir`, { reabrir }); }
  async getTecnicosImplantacao(carga = false) {
    return this.client.get('/implantacoes/tecnicos', { params: carga ? { carga: '1' } : {} });
  }
  async agendarVirada(id: string, data: { quando: string; duracao_h?: number | null; motivo?: string; motivo_texto?: string; confirmar?: boolean }) { return this.client.post(`/implantacoes/${id}/agendar-virada`, data); }
  async registrarAssistida(id: string, data: { dia: string; vendas_ok: boolean; nfce_ok: boolean; estoque_ok: boolean; observacao?: string }) { return this.client.post(`/implantacoes/${id}/assistida`, data); }
  async criarTarefaCliente(id: string, data: { padrao?: boolean; lista_usuarios?: boolean; titulo?: string; descricao?: string; prazo?: string; exige_arquivo?: boolean; bloqueia_inicio?: boolean }) { return this.client.post(`/implantacoes/${id}/tarefas-cliente`, data); }
  async acaoTarefaCliente(tid: string, acao: 'CONCLUIR' | 'DEVOLVER' | 'EXCLUIR' | 'REABRIR' | 'BLOQUEIA' | 'NAO_BLOQUEIA', motivo?: string) { return this.client.patch(`/implantacoes/tarefas-cliente/${tid}`, { acao, motivo }); }
  async baixarArquivoTarefaCliente(tid: string) { return this.client.get(`/implantacoes/tarefas-cliente/${tid}/arquivo`, { responseType: 'blob' }); }
  async getResumoSuporte(clienteId: string) { return this.client.get('/implantacoes/resumo-suporte', { params: { cliente_id: clienteId } }); }
  async getIndicadoresImplantacao(mes: string) { return this.client.get('/implantacoes/indicadores', { params: { mes } }); }
  async getMinhasPreferencias() { return this.client.get('/implantacoes/minhas-preferencias'); }
  async salvarMinhasPreferencias(data: { whatsapp: string }) { return this.client.put('/implantacoes/minhas-preferencias', data); }
  async criarTesteConversao(id: string, item: string) { return this.client.post(`/implantacoes/${id}/testes-conv`, { item }); }
  async atualizarTesteConversao(tid: string, data: { resultado?: string; observacao?: string; excluir?: boolean }) { return this.client.patch(`/implantacoes/testes-conv/${tid}`, data); }
  async anexarImplantacao(id: string, data: { nome: string; link?: string; arquivo?: string; descricao?: string }) { return this.client.post(`/implantacoes/${id}/anexos`, data); }
  async baixarAnexoImplantacao(aid: string) { return this.client.get(`/implantacoes/anexos/${aid}/download`, { responseType: 'blob' }); }
  // Prints e histórico do card (06/10/2026)
  async getRegistrosImplantacao(id: string, excluidos = false) { return this.client.get(`/implantacoes/${id}/registros`, { params: excluidos ? { excluidos: '1' } : {} }); }
  async criarRegistroImplantacao(id: string, data: { tipo: 'PRINT' | 'OBS'; categoria?: string | null; texto?: string | null; imagem?: string | null; nome?: string | null }) { return this.client.post(`/implantacoes/${id}/registros`, data); }
  async editarRegistroImplantacao(rid: string, texto: string) { return this.client.patch(`/implantacoes/registros/${rid}`, { texto }); }
  async excluirRegistroImplantacao(rid: string, motivo?: string) { return this.client.delete(`/implantacoes/registros/${rid}`, { data: { motivo: motivo || null } }); }
  async imagemRegistroImplantacao(rid: string) { return this.client.get(`/implantacoes/registros/${rid}/imagem`, { responseType: 'blob' }); }
  async getHistoricoImplantacao(id: string) { return this.client.get(`/implantacoes/${id}/historico`); }
  async removerAnexoImplantacao(aid: string) { return this.client.delete(`/implantacoes/anexos/${aid}`); }
  async getInventarioImplantacao(id: string) { return this.client.get(`/implantacoes/${id}/inventario`); }
  async salvarInventarioImplantacao(id: string, data: { itens: any[]; versao_sistema?: string; observacoes?: string }) { return this.client.put(`/implantacoes/${id}/inventario`, data); }
  async getInventarioCliente(clienteId: string) { return this.client.get('/implantacoes/inventario-cliente', { params: { cliente_id: clienteId } }); }
  async reenviarTermoAceite(id: string) { return this.client.post(`/implantacoes/${id}/termo-aceite`, {}); }
  async baixarRelatorioImplantacao(id: string, termo = false) { return this.client.get(`/implantacoes/${id}/relatorio.pdf`, { params: termo ? { termo: '1' } : {}, responseType: 'blob' }); }
  async getPosVenda() { return this.client.get('/implantacoes/pos-venda'); }
  async registrarPosVenda(pid: string, data: { usa_todo_dia: string; usa_financeiro: string; sngpc: string; satisfacao: number; dificuldade?: string; observacao?: string }) { return this.client.post(`/implantacoes/pos-venda/${pid}`, data); }
  async pedirValidacao(id: string) { return this.client.post(`/implantacoes/${id}/pedir-validacao`, {}); }
  async devolverDemanda(id: string, motivo: string) { return this.client.post(`/implantacoes/${id}/devolver`, { motivo }); }
  async buscarDemandas(q: string) { return this.client.get('/implantacoes/busca', { params: { q } }); }
  async designarTecnico(id: string, tecnico_id: string) {
    return this.client.post(`/implantacoes/${id}/designar`, { tecnico_id });
  }
  /** Técnico de apoio do card (null tira o apoio). */
  async designarApoio(id: string, tecnico_id: string | null) {
    return this.client.post(`/implantacoes/${id}/apoio`, { tecnico_id });
  }
  async moverEtapaImplantacao(id: string, etapa: string) {
    return this.client.post(`/implantacoes/${id}/etapa`, { etapa });
  }
  async treinamentoImplantacao(id: string, acao: 'INICIAR' | 'ENCERRAR') {
    return this.client.post(`/implantacoes/${id}/treinamento`, { acao });
  }
  async addAtividadeImplantacao(id: string, descricao: string, tipo?: string) {
    return this.client.post(`/implantacoes/${id}/atividades`, { descricao, tipo });
  }
  async addTesteImplantacao(id: string, item: string) {
    return this.client.post(`/implantacoes/${id}/testes`, { item });
  }
  async updateTesteImplantacao(testeId: string, data: { resultado?: string; observacao?: string }) {
    return this.client.patch(`/implantacoes/testes/${testeId}`, data);
  }
  async addArquivoImplantacao(id: string, data: { nome: string; tipo: string; url: string; descricao?: string }) {
    return this.client.post(`/implantacoes/${id}/arquivos`, data);
  }
  async delArquivoImplantacao(arquivoId: string) {
    return this.client.delete(`/implantacoes/arquivos/${arquivoId}`);
  }
  async addChecklistImplantacao(id: string, titulo: string, grupo?: string) {
    return this.client.post(`/implantacoes/${id}/checklist`, { titulo, grupo });
  }
  async toggleChecklistImplantacao(itemId: string, feito: boolean) {
    return this.client.patch(`/implantacoes/checklist/${itemId}`, { feito });
  }

  async getRegrasComissao() {
    return this.client.get('/comissoes/regras');
  }

  async getUsuarios() {
    return this.client.get('/usuarios');
  }

  // Vendedores (dropdown de atribuição) + atribuir/distribuir leads
  async getVendedores() {
    return this.client.get('/usuarios/vendedores');
  }
  // Usuários ativos (id, nome, cargo) para o dropdown de responsável das metas
  async getResponsaveis() {
    return this.client.get('/usuarios/responsaveis');
  }
  // Perfil completo do usuário logado (inclui telefone) — auto-preenche o vendedor
  async getMeuPerfil() {
    return this.client.get('/usuarios/me');
  }
  // O próprio colaborador completa o perfil (foto, nome, telefone).
  async salvarMeuPerfil(dados: { nome?: string; telefone?: string | null; foto?: string | null }) {
    return this.client.put('/usuarios/me/perfil', dados);
  }
  // Auditoria consolidada (só CEO/Supervisão)
  async getAuditoria(params?: { modulo?: string; ator_id?: string; tipo?: string; data_inicio?: string; data_fim?: string; busca?: string; page?: number; limit?: number }) {
    return this.client.get('/auditoria', { params });
  }

  // ── Lançamentos retroativos (só gestão) ──
  async retroativoVenda(data: { razao_social: string; nome_fantasia?: string; cnpj?: string; segmento?: string; data: string; setup: number; mensalidade: number; plano?: string; vendedor_id?: string; vendedor_nome?: string; gerar_comissao: boolean; comissao_paga: boolean; mes_pagamento_comissao?: string; observacoes?: string }) {
    return this.client.post('/retroativos/venda', data);
  }
  async retroativoComissao(data: { vendedor_id: string; descricao?: string; valor: number; data: string; paga: boolean; mes_pagamento_comissao?: string; tipo?: string }) {
    return this.client.post('/retroativos/comissao', data);
  }
  // Remarcar o mês de pagamento de uma comissão (gestão).
  async remarcarMesComissao(id: string, mes_pagamento: string) {
    return this.client.patch(`/comissoes/${id}/mes-pagamento`, { mes_pagamento });
  }
  // Relatório de comissões agrupado por mês de pagamento (aba A Pagar por mês).
  async getComissoesRelatorio(params?: { mes_pagamento?: string; estagio?: string }) {
    return this.client.get('/comissoes/relatorio', { params });
  }
  // Aprovar comissão indicando o mês de pagamento (gestão).
  async aprovarComissao(id: string, mes_pagamento: string) {
    return this.client.post(`/comissoes/${id}/aprovar`, { mes_pagamento });
  }
  // Ordem de pagamento mensal (comissões a pagar do mês, por vendedor/supervisão).
  async getOrdemPagamento(mes_pagamento: string) {
    return this.client.get('/comissoes/ordem-pagamento', { params: { mes_pagamento } });
  }
  // Lançar o bônus trimestral (paga no mês seguinte ao fim do trimestre).
  async lancarBonusTrimestral(ref?: string) {
    return this.client.post('/comissoes/bonus-trimestral/lancar', ref ? { ref } : {});
  }
  async retroativoSaida(data: { cliente_id?: string; nome?: string; razao_social?: string; data: string; mrr_perdido: number; motivo?: string; grupo_tecnico?: string }) {
    return this.client.post('/retroativos/saida', data);
  }
  async atribuirLeads(lead_ids: string[], vendedor_id: string) {
    return this.client.post('/leads/atribuir', { lead_ids, vendedor_id });
  }
  async distribuirLeads(payload?: { lead_ids?: string[]; vendedor_ids?: string[] }) {
    return this.client.post('/leads/distribuir', payload || {});
  }

  // ── Distribuição/devolução de leads qualificados (SDR ↔ supervisão) ──
  async getLeadsProntosParaDistribuir() {
    return this.client.get('/leads/prontos-para-distribuir');
  }
  async distribuirLeadSdr(id: string, vendedorId: string) {
    return this.client.post(`/leads/${id}/distribuir-sdr`, { para_usuario_id: vendedorId });
  }
  async devolverLeadSdr(id: string, motivo: string) {
    return this.client.post(`/leads/${id}/devolver-sdr`, { motivo });
  }

  // ── Kanban próprio do SDR (funil de prospecção/qualificação) ──
  async getMeuFunilSdr(sdrId?: string) {
    return this.client.get('/leads/meu-funil-sdr', { params: sdrId ? { sdr_id: sdrId } : {} });
  }
  async moverEtapaSdr(id: string, etapa_sdr: string) {
    return this.client.patch(`/leads/${id}/etapa-sdr`, { etapa_sdr });
  }

  // Auditoria / trilha do lead + ciclo de vendas agregado
  async getLeadAuditoria(leadId: string) {
    return this.client.get(`/leads/${leadId}/auditoria`);
  }
  async getCicloVendas(params?: { data_inicio?: string; data_fim?: string }) {
    return this.client.get('/leads/ciclo-vendas', { params });
  }

  // Vendas Adicionais endpoints
  async getParceiros() {
    return this.client.get('/parceiros');
  }

  async createParceiro(data: any) {
    return this.client.post('/parceiros', data);
  }

  async updateParceiro(id: string, data: any) {
    return this.client.patch(`/parceiros/${id}`, data);
  }

  async deleteParceiro(id: string) {
    return this.client.delete(`/parceiros/${id}`);
  }

  // Relatório de Retenção: ranking dos motivos de saída e LTV de cada cliente.
  async getRelatorioRetencao() {
    return this.client.get('/clientes/relatorio-retencao');
  }

  // Leads em números para o Painel do CEO (no lugar da Central de Leads).
  async getLeadsResumoCEO() {
    return this.client.get('/dashboard/leads-resumo');
  }

  // Painel da IA: visão panorâmica do Escritório virtual (hoje | 7d | 30d).
  async getPainelIa(periodo: 'hoje' | '7d' | '30d') {
    return this.client.get('/assistente/painel-ia', { params: { periodo } });
  }

  // Dashboard de cross-sell e up-sell (período pela data da venda, YYYY-MM-DD).
  async getDashboardCrossSell(params?: { inicio?: string; fim?: string }) {
    return this.client.get('/vendas-adicionais/dashboard', { params });
  }

  async getVendasAdicionais(params?: { status?: string; vendedor_id?: string; parceiro_id?: string; periodo?: string }) {
    return this.client.get('/vendas-adicionais', { params });
  }

  async createVendaAdicional(data: any) {
    return this.client.post('/vendas-adicionais', data);
  }

  async etapaVendaAdicional(id: string, data: { etapa: string; autorizador_nome?: string; autorizador_cpf?: string; motivo?: string }) { return this.client.post(`/vendas-adicionais/${id}/etapa`, data); }
  async notaVendaAdicional(id: string, texto: string) { return this.client.post(`/vendas-adicionais/${id}/nota`, { texto }); }
  async textosVendaAdicional(id: string) { return this.client.get(`/vendas-adicionais/${id}/textos`); }
  async updateVendaAdicional(id: string, data: any) {
    return this.client.patch(`/vendas-adicionais/${id}`, data);
  }

  async resumoFinanceiroVenda(id: string) {
    return this.client.get(`/vendas-adicionais/${id}/resumo-financeiro`);
  }
  async deleteVendaAdicional(id: string) {
    return this.client.delete(`/vendas-adicionais/${id}`);
  }

  // Health Score endpoints
  async getHealthScores(params?: { nivel?: string; page?: number }) {
    return this.client.get('/health-scores', { params });
  }

  async calcularHealthScore(clienteId: string) {
    return this.client.post(`/health-scores/${clienteId}/calcular`);
  }

  async calcularHealthScores() {
    return this.client.post('/health-scores/calcular-todos');
  }

  async getRankingTecnicos() {
    return this.client.get('/health-scores/ranking-tecnicos');
  }

  // NPS
  async getNpsDashboard() {
    return this.client.get('/nps/dashboard');
  }

  // Dashboard Power
  async getDashboardPower(vendedor_id?: string) {
    return this.client.get('/dashboard/power', { params: vendedor_id ? { vendedor_id } : {} });
  }

  async getDashboardComercial(vendedor_id?: string) {
    return this.client.get('/dashboard/comercial', { params: vendedor_id ? { vendedor_id } : {} });
  }

  // Propostas Comerciais endpoints
  async getPropostasComerciais(params?: { status?: string; vendedor?: string; page?: number; limit?: number }) {
    return this.client.get('/propostas-comerciais', { params });
  }

  async getPropostaComercialById(id: string) {
    return this.client.get(`/propostas-comerciais/${id}`);
  }

  // Métricas do gerador (produção, fechamento, segmentos e tempos/SLA).
  // Respeita os mesmos filtros da tela; os tempos vêm do histórico de status.
  // Comportamento do cliente no link da proposta (23/10/2026).
  async getComportamentoProposta(id: string) {
    return this.client.get(`/propostas-comerciais/${id}/comportamento`);
  }

  async getVisitasPropostas() {
    return this.client.get('/propostas-comerciais-visitas');
  }

  async getMetricasPropostas(params?: { mes?: string; de?: string; ate?: string; status?: string; segmento?: string; vendedor?: string }) {
    return this.client.get('/propostas-comerciais/metricas', { params });
  }

  async createPropostaComercial(data: any) {
    return this.client.post('/propostas-comerciais', data);
  }

  async updatePropostaComercial(id: string, data: any) {
    return this.client.patch(`/propostas-comerciais/${id}`, data);
  }

  async deletePropostaComercial(id: string, motivo?: string) {
    return this.client.delete(`/propostas-comerciais/${id}`, { data: motivo ? { motivo } : undefined });
  }

  async regenerarTokenProposta(id: string) {
    return this.client.post(`/propostas-comerciais/${id}/regenerar-token`);
  }

  async renegociarProposta(id: string, data: any) {
    return this.client.post(`/propostas-comerciais/${id}/renegociar`, data);
  }

  async getPropostaHistorico(id: string) {
    return this.client.get(`/propostas-comerciais/${id}/historico`);
  }

  async getRelatorioComissoes(params?: { mes?: string; vendedor_id?: string; status?: string }) {
    return this.client.get('/propostas-comerciais/relatorio/comissoes', { params });
  }

  // WhatsApp Inbox
  async getWhatsappInstancia() {
    return this.client.get('/whatsapp/instancia');
  }

  async conectarWhatsapp() {
    return this.client.post('/whatsapp/conectar');
  }

  async desconectarWhatsapp() {
    return this.client.post('/whatsapp/desconectar');
  }

  async getRetornos() { return this.client.get('/assistente/retornos'); }
  async getWhatsappConversasAtencao() { return this.client.get('/whatsapp/conversas/atencao'); }
  async getWhatsappConversas(instanciaId?: string, escopo?: 'todos' | 'pool' | 'quadro', tipoContato?: string, finalizadas?: boolean, limite?: number) {
    const params: any = {};
    if (limite) params.limite = limite;
    if (finalizadas) params.finalizadas = '1';
    if (instanciaId) params.instanciaId = instanciaId;
    if (escopo) params.escopo = escopo;
    if (tipoContato) params.tipo_contato = tipoContato;
    return this.client.get('/whatsapp/conversas', { params });
  }
  // Uma conversa pelo id (link de notificação), com a mesma regra de acesso da lista.
  async getWhatsappConversaPorId(id: string) {
    return this.client.get('/whatsapp/conversas', { params: { id } });
  }
  // Finalizar / reabrir atendimento (sai e volta para as listas).
  async finalizarConversaWhatsapp(id: string) {
    return this.client.post(`/whatsapp/conversas/${id}/finalizar`);
  }
  async reabrirConversaWhatsapp(id: string) {
    return this.client.post(`/whatsapp/conversas/${id}/reabrir`);
  }
  // WhatsApp da empresa (instância única — gestão configura o token)
  async getWhatsappEmpresa() {
    return this.client.get('/whatsapp/empresa');
  }
  async salvarWhatsappEmpresa(instance_token: string) {
    return this.client.put('/whatsapp/empresa', { instance_token });
  }
  // Números extras da empresa (vagas 2 e 6 na UAZAPI, em qualquer conta; vagas 3–5 na API gratuita).
  async getNumerosWhatsapp() {
    return this.client.get('/whatsapp/numeros');
  }
  async getNumeroWhatsapp(vaga: string) {
    return this.client.get(`/whatsapp/numeros/${encodeURIComponent(vaga)}`);
  }
  async conectarNumeroWhatsapp(vaga: string, instance_token?: string, servidor?: string) {
    return this.client.post(`/whatsapp/numeros/${encodeURIComponent(vaga)}/conectar`, instance_token ? { instance_token, servidor } : {});
  }
  async salvarNumeroWhatsapp(vaga: string, dados: { apelido?: string; rodizio?: boolean; limite_dia?: number | null }) {
    return this.client.put(`/whatsapp/numeros/${encodeURIComponent(vaga)}`, dados);
  }
  async desconectarNumeroWhatsapp(vaga: string) {
    return this.client.post(`/whatsapp/numeros/${encodeURIComponent(vaga)}/desconectar`, {});
  }
  // Escritório virtual (estado dos agentes do assistente).
  async getPesquisasSofia() {
    return this.client.get('/assistente/pesquisas');
  }
  async baixarCadernoSofia() {
    return this.client.get('/assistente/pesquisas/caderno', { responseType: 'blob' });
  }
  async pesquisarSofia(tema: string | null) {
    return this.client.post('/assistente/pesquisas', { tema });
  }
  async getConversaAgente(id: string) {
    return this.client.get(`/assistente/escritorio/agentes/${id}/conversa`);
  }
  async falarComAgente(id: string, data: { tipo: 'PERGUNTA' | 'INSTRUCAO'; texto: string; equipe?: boolean }) {
    return this.client.post(`/assistente/escritorio/agentes/${id}/mensagem`, data);
  }
  async removerInstrucao(id: string) {
    return this.client.delete(`/assistente/escritorio/instrucoes/${id}`);
  }
  async getHistoricoAgente(id: string) {
    return this.client.get(`/assistente/escritorio/agentes/${id}/historico`);
  }
  // Mural da equipe de agentes (06/10/2026)
  async getMuralEquipe(params: { tipo?: string; agente?: string } = {}) { return this.client.get('/assistente/escritorio/mural', { params }); }
  async reuniaoEquipe() { return this.client.post('/assistente/escritorio/reuniao', {}, { timeout: 240_000 }); }

  async getEscritorio() {
    return this.client.get('/assistente/escritorio');
  }
  /** Escritório por setores: saúde, quadros, passagens do dia, "Esperando você" e consumo de IA (10/11/2026). */
  async getEscritorioPainel() { return this.client.get('/assistente/escritorio/painel'); }
  async salvarTetoIa(valor: number) { return this.client.post('/assistente/escritorio/teto-ia', { valor }); }
  async salvarLimiteDiarioOpenAi(valor: number) { return this.client.post('/assistente/escritorio/limite-diario-openai', { valor }); }

  // Campanhas pelo WhatsApp (novidades para clientes / reativação de leads).
  async listarCampanhasWhatsapp() {
    return this.client.get('/assistente/campanhas');
  }
  async previaCampanhaWhatsapp(f: { publico: string; segmento?: string | null; dias_parado?: number | null }) {
    return this.client.post('/assistente/campanhas/previa', f);
  }
  async criarCampanhaWhatsapp(f: { publico: string; segmento?: string | null; dias_parado?: number | null; nome: string; texto: string }) {
    return this.client.post('/assistente/campanhas', f);
  }
  async cancelarCampanhaWhatsapp(id: string) {
    return this.client.post(`/assistente/campanhas/${id}/cancelar`, {});
  }

  // IA de texto na conversa (resumo, sugestão de resposta, transcrição de áudio).
  async resumirConversaIa(conversaId: string) {
    return this.client.post(`/whatsapp/conversas/${conversaId}/ia/resumo`, {});
  }
  async sugerirRespostaIa(conversaId: string) {
    return this.client.post(`/whatsapp/conversas/${conversaId}/ia/sugestao`, {});
  }
  async transcreverAudioIa(mensagemId: string) {
    return this.client.post(`/whatsapp/mensagens/${mensagemId}/transcrever`, {});
  }

  // Próxima melhor ação (lista "o que fazer agora" no topo das conversas).
  async getProximaAcao() {
    return this.client.get('/assistente/proxima-acao');
  }

  // Proposta pelo WhatsApp (botões Aceitar/Tenho dúvidas + follow-up).
  async getPropostasConversa(conversaId: string) {
    return this.client.get(`/whatsapp/conversas/${conversaId}/propostas`);
  }
  async pedirAprovacaoDesconto(propostaId: string) {
    return this.client.post(`/assistente/propostas/${propostaId}/pedir-aprovacao-desconto`, {});
  }
  async enviarPropostaWhatsapp(conversaId: string, propostaId: string) {
    return this.client.post(`/whatsapp/conversas/${conversaId}/enviar-proposta`, { proposta_id: propostaId });
  }
  async enviarPixWhatsapp(conversaId: string) {
    return this.client.post(`/whatsapp/conversas/${conversaId}/enviar-pix`);
  }
  async cobrarEntradaWhatsapp(conversaId: string, propostaId: string) {
    return this.client.post(`/whatsapp/conversas/${conversaId}/cobrar-entrada`, { proposta_id: propostaId });
  }

  // Assistente no WhatsApp: avisos da pessoa logada + chave PIX.
  async getAssistenteConfig() {
    return this.client.get('/assistente/config');
  }
  async salvarAssistenteConfig(data: {
    avisos?: string[]; pix_chave?: string; pix_nome?: string;
    ia?: { laya_triagem?: boolean; laya_confianca?: number; risco_limite?: number; risco_so_clientes?: boolean };
    ia_texto?: { tira_duvidas?: 'desligado' | 'fora_do_horario' | 'sempre'; transcrever_auto?: boolean; gemini_chave?: string };
    posvenda?: boolean;
    desconto_limite?: number;
  }) {
    return this.client.put('/assistente/config', data);
  }

  async getWhatsappTriagem() {
    return this.client.get('/whatsapp/triagem');
  }

  // Painel da TV (gestão): metas e link com token
  async getPainelTvConfig() {
    return this.client.get('/painel-tv/config');
  }

  async salvarPainelTvConfig(data: Partial<Record<'meta_contratos_ano' | 'meta_servicos_ano' | 'meta_crosssell_ano' | 'meta_faturamento_mes', number | null>>) {
    return this.client.put('/painel-tv/config', data);
  }

  async gerarChavePainelTv() {
    return this.client.post('/painel-tv/chave');
  }

  async salvarWhatsappTriagem(data: {
    ativa: boolean;
    material: Record<'farmacia' | 'padaria', { texto: string; imagem: string | null; pdf: string | null; pdf_nome: string | null }>;
  }) {
    return this.client.put('/whatsapp/triagem', data);
  }
  // Observações da equipe sobre o contato (ligação por telefone etc.).
  async getNotasConversa(id: string) {
    return this.client.get(`/whatsapp/conversas/${id}/notas`);
  }
  async salvarNotaConversa(id: string, texto: string) {
    return this.client.post(`/whatsapp/conversas/${id}/notas`, { texto });
  }
  async assumirConversaWhatsapp(id: string) {
    return this.client.post(`/whatsapp/conversas/${id}/assumir`);
  }
  // Multi-instância
  async getWhatsappInstancias() {
    return this.client.get('/whatsapp/instancias');
  }
  async criarInstanciaWhatsapp(apelido: string) {
    return this.client.post('/whatsapp/instancias', { apelido });
  }
  async conectarInstanciaWhatsapp(id: string) {
    return this.client.post(`/whatsapp/instancias/${id}/conectar`);
  }
  async desconectarInstanciaWhatsapp(id: string) {
    return this.client.post(`/whatsapp/instancias/${id}/desconectar`);
  }
  async renomearInstanciaWhatsapp(id: string, apelido: string) {
    return this.client.patch(`/whatsapp/instancias/${id}`, { apelido });
  }
  async deletarInstanciaWhatsapp(id: string) {
    return this.client.delete(`/whatsapp/instancias/${id}`);
  }
  async excluirConversaWhatsapp(id: string) {
    return this.client.delete(`/whatsapp/conversas/${id}`);
  }
  async desvincularConversaFunil(id: string) {
    return this.client.post(`/whatsapp/conversas/${id}/desvincular`);
  }
  async desqualificarLeadConversa(id: string, motivo: string, detalhe?: string) {
    return this.client.post(`/whatsapp/conversas/${id}/desqualificar`, { motivo, detalhe });
  }
  async agendarReuniaoWhatsapp(id: string, data: { data: string; duracao_minutos?: number; link?: string; titulo?: string; mensagem?: string }) {
    return this.client.post(`/whatsapp/conversas/${id}/reuniao`, data);
  }
  // Identifica o contato por tipo (CLIENTE, LEAD, PARCEIRO, EQUIPE, TERCEIRO_CLIENTE, FORNECEDOR, OUTRO).
  async identificarConversa(id: string, data: { tipo: string; nome?: string; cargo?: string; empresa?: string; cliente_id?: string }) {
    return this.client.post(`/whatsapp/conversas/${id}/identificar`, data);
  }

  // IA Laya: confirma/corrige as etiquetas sugeridas (vira amostra de treino).
  async salvarIaRotulos(id: string, data: { segmento: string; intencao: string; cancelar: boolean } | { ignorar: true }) {
    return this.client.post(`/whatsapp/conversas/${id}/ia-rotulos`, data);
  }
  async getIaResumo() {
    return this.client.get('/ia/laya/resumo');
  }
  // Caroline (SDR): painel, entrada de leads, aprovação e configuração.
  async getCaroline(agente = 'caroline') {
    return this.client.get('/assistente/caroline', { params: { agente } });
  }
  async previaCaroline(texto: string) {
    return this.client.post('/assistente/caroline/previa', { texto });
  }
  async passarLeadsCaroline(texto: string, abertura_enviada: boolean) {
    return this.client.post('/assistente/caroline/leads', { texto, abertura_enviada });
  }
  async configCaroline(data: { ativa?: boolean; aprovar?: boolean; limite?: number }, agente = 'caroline') {
    return this.client.put('/assistente/caroline/config', data, { params: { agente } });
  }
  // ── Rafael, especialista em vendas ──
  async rafaelDocs(agente?: 'mila') { return this.client.get('/especialista/docs', { params: agente ? { agente } : {} }); }
  async rafaelEstudar(tema?: string | null) { return this.client.post('/especialista/estudar', { tema }); }
  async rafaelRevisar() { return this.client.post('/especialista/revisar', {}); }
  async rafaelAnalisarConversa(conversaId: string, pedido?: string | null) { return this.client.post('/especialista/analisar-conversa', { conversaId, pedido }); }
  async oliviaConcorrentes(foco?: string | null) { return this.client.post('/especialista/concorrentes', { foco }); }
  async rafaelAbordagem() { return this.client.post('/especialista/abordagem', {}); }
  async rafaelTreinar(agente: 'luiz_felipe' | 'julio' | 'caroline' = 'luiz_felipe') { return this.client.post('/especialista/treinar', { agente }); }
  async rafaelTreinamentos() { return this.client.get('/especialista/treinamentos'); }
  async milaEstudar(tema?: string | null) { return this.client.post('/especialista/mila/estudar', { tema }); }
  // Diretoria dos agentes (13/11/2026): Vitória (CEO), Gustavo e Renata (gerentes), boletim do Rafael e da Laya.
  async diretoria() { return this.client.get('/diretoria'); }
  async diretoriaRodar(quem: 'boletim' | 'vitoria' | 'gerentes') { return this.client.post(`/diretoria/rodar/${quem}`); }
  async diretoriaDesfazer(doc: string, i: number) { return this.client.post(`/diretoria/providencia/${doc}/${i}/desfazer`); }
  async joanaEdicoes() { return this.client.get('/joana/edicoes'); }
  async joanaEscrever() { return this.client.post('/joana/escrever', {}); }
  async joanaAprovar(id: string) { return this.client.post(`/joana/edicoes/${id}/aprovar`, {}); }
  async joanaArquivar(id: string) { return this.client.post(`/joana/edicoes/${id}/arquivar`, {}); }
  async rafaelDecidir(id: string, aprovar: boolean) { return this.client.post(`/especialista/docs/${id}/decidir`, { aprovar }); }
  async rafaelCaderno() { return this.client.get('/especialista/caderno', { responseType: 'blob' }); }
  // Programa de Ativos: fila do dia e indicação premiada (parte 3 do plano, 14/10/2026)
  async getAtivosHoje() { return this.client.get('/ativos/hoje'); }
  async getIndicacoesClientes() { return this.client.get('/ativos/indicacoes'); }
  async marcarPremioIndicacao(id: string, aplicado: boolean) { return this.client.post(`/ativos/indicacoes/${id}/premio`, { aplicado }); }
  async registrarIndicacaoAtivo(contatoId: string, body: { nome: string; telefone: string; empresa?: string | null; segmento?: string | null }) { return this.client.post(`/ativos/contatos/${contatoId}/indicacao`, body); }
  // Placar comercial: do interesse à demonstração e à proposta (parte 2 do plano, 14/10/2026)
  async getPlacarComercial() { return this.client.get('/comercial/placar'); }
  // Funil por origem (parte 4 do plano, 14/10/2026)
  async getFunilOrigem(dias = 30) { return this.client.get('/comercial/funil-origem', { params: { dias } }); }
  // Painel de Leads da Laya (13/11/2026): canal, funil, conversão, desempenho, o que melhorar e o porquê do Rafael.
  async painelLeads(dias = 30) { return this.client.get('/comercial/painel-leads', { params: { dias } }); }
  async painelLeadsPorque() { return this.client.post('/comercial/painel-leads/porque', {}, { timeout: 240_000 }); }
  // Analista de Resultados: relatório de sexta (21/10/2026)
  async getAnalistaResultados(semana?: string | null) { return this.client.get('/comercial/analista', { params: semana ? { semana } : {} }); }
  async gerarAnaliseResultados() { return this.client.post('/comercial/analista/gerar', {}); }
  // Perguntas do Rafael para a Jessica (14/10/2026)
  async rafaelPerguntas() { return this.client.get('/especialista/perguntas'); }
  async rafaelResponder(id: string, resposta: string) { return this.client.post(`/especialista/perguntas/${id}/responder`, { resposta }); }
  async rafaelDispensar(id: string) { return this.client.post(`/especialista/perguntas/${id}/dispensar`, {}); }
  async rafaelLevantarPerguntas() { return this.client.post('/especialista/perguntas/levantar', {}); }
  // ── Heitor (prospecção no Google Maps) ──
  async heitorPainel() { return this.client.get('/heitor/painel'); }
  async heitorConfig(dados: { ativo?: boolean; cadastros_dia?: number; envios_dia?: number; segmentos?: string[] }) { return this.client.post('/heitor/config', dados); }
  async heitorRodar() { return this.client.post('/heitor/rodar', {}); }
  // ── Cronômetro de atividades longas ──
  async cronometroAtivo() { return this.client.get('/cronometros/ativo'); }
  async cronometroIniciar(titulo: string, atividade_id?: string | null) { return this.client.post('/cronometros', { titulo, atividade_id }); }
  async cronometroPausar(id: string, motivo: string) { return this.client.post(`/cronometros/${id}/pausar`, { motivo }); }
  async cronometroRetomar(id: string) { return this.client.post(`/cronometros/${id}/retomar`, {}); }
  async cronometroFinalizar(id: string, resultado?: string | null) { return this.client.post(`/cronometros/${id}/finalizar`, { resultado }); }
  async cronometroRelatorio(dias: number) { return this.client.get('/cronometros/relatorio', { params: { dias } }); }
  async relatorioDesempenho(dias: number) { return this.client.get('/relatorios/desempenho', { params: { dias } }); }
  async getIaModelos() { return this.client.get('/configuracoes/ia-modelos'); }
  async salvarIaModelos(rotas: Record<string, { principal: string; reserva: string }>) { return this.client.put('/configuracoes/ia-modelos', { rotas }); }
  async midiaMensagem(id: string) { return this.client.get(`/whatsapp/mensagens/${id}/midia`); }
  // ── App no celular: notificações, bolinha no ícone e tela "Aprovar" ──
  async pushChave() { return this.client.get('/push/chave'); }
  async pushInscrever(sub: any, aparelho: string) { return this.client.post('/push/inscrever', { ...sub, aparelho }); }
  async pushCancelar(endpoint: string) { return this.client.post('/push/cancelar', { endpoint }); }
  async pushTeste() { return this.client.post('/push/teste', {}); }
  async pushContagem() { return this.client.get('/push/contagem'); }
  async listarAprovacoes() { return this.client.get('/assistente/aprovacoes'); }
  async decidirNegociacao(id: string, pct: 0 | 20 | 30) { return this.client.post(`/assistente/aprovacoes/${id}/negociacao`, { pct }); }
  async decidirMensagemCaroline(id: string, aprovar: boolean, texto?: string | null) {
    return this.client.post(`/assistente/caroline/mensagens/${id}`, { aprovar, texto });
  }
  async confirmarTemperaturaCaroline(id: string, temperatura: string) {
    return this.client.post(`/assistente/caroline/leads/${id}/temperatura`, { temperatura });
  }
  // Caderno da Laya: níveis, pendências e arquivos para baixar.
  async getCadernoLaya() {
    return this.client.get('/ia/laya/niveis');
  }
  async baixarCadernoLaya(tipo: 'caderno' | 'amostras') {
    return this.client.get(`/ia/laya/${tipo}`, { responseType: 'blob' });
  }

  async abrirConversaWhatsapp(numero: string, nome?: string, lead_id?: string) {
    return this.client.post('/whatsapp/abrir', { numero, nome, lead_id });
  }
  async etiquetarConversa(id: string, etiqueta: string | null, etiqueta_cor?: string) {
    return this.client.patch(`/whatsapp/conversas/${id}/etiqueta`, { etiqueta, etiqueta_cor });
  }
  async moverEstagioConversa(id: string, estagio_funil: string) {
    return this.client.patch(`/whatsapp/conversas/${id}/estagio`, { estagio_funil });
  }
  async definirPrioridadeConversa(id: string, prioridade: string) {
    return this.client.patch(`/whatsapp/conversas/${id}/prioridade`, { prioridade });
  }
  async getPainelConversaWhatsapp(id: string) {
    return this.client.get(`/whatsapp/conversas/${id}/painel`);
  }
  async transferirConversa(id: string, vendedor_id: string) {
    return this.client.post(`/whatsapp/conversas/${id}/transferir`, { vendedor_id });
  }
  async getWhatsappVendedores() {
    return this.client.get('/whatsapp/vendedores');
  }

  async getWhatsappMensagens(conversaId: string) {
    return this.client.get(`/whatsapp/conversas/${conversaId}/mensagens`);
  }

  async enviarWhatsappMensagem(conversaId: string, texto: string) {
    return this.client.post(`/whatsapp/conversas/${conversaId}/enviar`, { texto });
  }

  // Envia um áudio gravado no Inbox (mensagem de voz). audio_base64 = data URL ou base64 puro.
  async enviarWhatsappAudio(conversaId: string, audio_base64: string) {
    return this.client.post(`/whatsapp/conversas/${conversaId}/audio`, { audio_base64 });
  }

  async enviarWhatsappArquivo(conversaId: string, arquivo_base64: string, nome: string, legenda?: string) {
    return this.client.post(`/whatsapp/conversas/${conversaId}/arquivo`, { arquivo_base64, nome, legenda });
  }

  // Forecast de receita ponderado
  async getForecast() {
    return this.client.get('/dashboard/forecast');
  }

  // Análise Comercial: métricas avançadas (funil, win rate, meta%, forecast comparativo, etc.)
  async getAnaliseComercial(params?: { vendedor_id?: string; periodo_meses?: number }) {
    return this.client.get('/analise-comercial', { params: params || {} });
  }
  async getPipelineComercial() {
    return this.client.get('/pipeline-comercial');
  }

  // Comparativo anual: ano corrente (ao vivo) vs. anos anteriores (snapshot histórico)
  async getComparativoAnual(params?: { ano?: number }) {
    return this.client.get('/analise-comercial/comparativo-anual', { params: params || {} });
  }

  // Centro de custos comercial
  async getFinanceiroCategorias() {
    return this.client.get('/financeiro/categorias');
  }
  async getLancamentos(filtros?: { ano?: number; mes?: number; tipo?: string; categoria?: string }) {
    return this.client.get('/financeiro/lancamentos', { params: filtros || {} });
  }
  async createLancamento(data: any) {
    return this.client.post('/financeiro/lancamentos', data);
  }
  async deleteLancamento(id: string) {
    return this.client.delete(`/financeiro/lancamentos/${id}`);
  }
  async getFinanceiroResumo(ano: number, mes?: number) {
    return this.client.get('/financeiro/resumo', { params: mes ? { ano, mes } : { ano } });
  }

  // Balanço geral: venda comercial (contratos + vendas à base) × despesa do setor.
  async getFinanceiroBalanco(ano: number, mes?: number) {
    return this.client.get('/financeiro/balanco', { params: mes ? { ano, mes } : { ano } });
  }
  async getFinanceiroFluxoProjetado() {
    return this.client.get('/financeiro/fluxo-projetado');
  }
  async getFinanceiroChurnMensal() {
    return this.client.get('/financeiro/churn-mensal');
  }

  // Pesquisa de satisfação
  async responderPesquisa(data: any) {
    return this.client.post('/pesquisa/responder', data);
  }
  async getPesquisas(filtros?: { critico?: boolean; cliente_id?: string }) {
    return this.client.get('/pesquisa', { params: filtros || {} });
  }
  // Ficha 360 (22/12/2026): linha do tempo única e resumo do cliente.
  async getLinhaTempoCliente(clienteId: string) { return this.client.get(`/clientes/${clienteId}/linha-do-tempo`); }

  async getPesquisasCliente(clienteId: string) {
    return this.client.get(`/pesquisa/cliente/${clienteId}`);
  }
  async getPesquisasNaoCasadas() {
    return this.client.get('/pesquisa/nao-casadas');
  }

  // Relatório Comercial (CEO) — período livre por data (ISO "YYYY-MM-DD").
  async getRelatorioComercial(dataInicio: string, dataFim: string) {
    return this.client.get('/relatorio-comercial', { params: { data_inicio: dataInicio, data_fim: dataFim } });
  }
  async getRelatorioMeses() {
    return this.client.get('/relatorio-comercial/meses');
  }
  // Série anual (evolução mês a mês) p/ os gráficos de tendência.
  async getRelatorioSerieAnual(ano: number) {
    return this.client.get('/relatorio-comercial/serie-anual', { params: { ano } });
  }
  // Sincroniza manualmente comissões → despesas do Centro de Custos.
  async sincronizarComissoes(periodoDe?: string, periodoAte?: string) {
    return this.client.post('/relatorio-comercial/sincronizar-comissoes', null, {
      params: { periodoDe, periodoAte },
    });
  }
  // Sensor de Mercado (Task 8): objeções/motivos de perda + concorrentes mencionados.
  async getRelatorioSensorMercado(dataInicio?: string, dataFim?: string) {
    return this.client.get('/relatorio-comercial/sensor-mercado', { params: { data_inicio: dataInicio, data_fim: dataFim } });
  }
  // Desempenho comparativo por SDR (Task 8).
  async getRelatorioSdrs(dataInicio?: string, dataFim?: string) {
    return this.client.get('/relatorio-comercial/sdrs', { params: { data_inicio: dataInicio, data_fim: dataFim } });
  }
  // ── Painel Executivo do CEO ──
  async getPainelCEO(params: { periodo: string; ano: number; mes: number }) {
    return this.client.get('/ceo/painel', { params });
  }
  async getIndicadoresCEO(ano: number, mes: number) {
    return this.client.get('/ceo/indicadores', { params: { ano, mes } });
  }
  async salvarIndicadoresCEO(data: any) {
    return this.client.put('/ceo/indicadores', data);
  }
  async getVendasAdicionaisCEO(ano?: number) {
    return this.client.get('/ceo/vendas-adicionais', { params: ano ? { ano } : {} });
  }
  async getChurnAcompanhamentoCEO() {
    return this.client.get('/ceo/churn-acompanhamento');
  }
  async salvarRelatorioComercial(data: any) {
    return this.client.put('/relatorio-comercial', data);
  }
  async vincularPesquisa(id: string, cliente_id: string) {
    return this.client.post(`/pesquisa/${id}/vincular`, { cliente_id });
  }

  // ─── KB ───────────────────────────────────────────────────────────────────
  async getKbCategorias() { return this.client.get('/kb/categorias'); }
  async createKbCategoria(data: any) { return this.client.post('/kb/categorias', data); }
  async updateKbCategoria(id: string, data: any) { return this.client.patch(`/kb/categorias/${id}`, data); }
  async deleteKbCategoria(id: string) { return this.client.delete(`/kb/categorias/${id}`); }
  async getKbArtigos(params?: { status?: string; visibilidade?: string; categoria_id?: string; busca?: string; page?: number; limit?: number }) {
    return this.client.get('/kb/artigos', { params });
  }
  async getKbArtigo(id: string) { return this.client.get(`/kb/artigos/${id}`); }
  async createKbArtigo(data: any) { return this.client.post('/kb/artigos', data); }
  async updateKbArtigo(id: string, data: any) { return this.client.patch(`/kb/artigos/${id}`, data); }
  async deleteKbArtigo(id: string) { return this.client.delete(`/kb/artigos/${id}`); }
  async feedbackKbArtigo(id: string, util: boolean) { return this.client.post(`/kb/artigos/${id}/feedback`, { util }); }

  // ─── CSAT ────────────────────────────────────────────────────────────────
  async createCsatSurvey(data: { tipo: string; referencia_id: string; cliente_id?: string; cliente_nome?: string }) {
    return this.client.post('/csat/surveys', data);
  }
  async getCsatPublic(token: string) { return this.client.get(`/csat/public/${token}`); }
  async votarCsat(token: string, data: { nota: number; comentario?: string }) {
    return this.client.post(`/csat/public/${token}/votar`, data);
  }
  async getCsatMetricas(params?: { tipo?: string; de?: string; ate?: string }) {
    return this.client.get('/csat/metricas', { params });
  }
  async getCsatSurveys(params?: { status?: string; tipo?: string; page?: number; limit?: number }) {
    return this.client.get('/csat/surveys', { params });
  }

  // ─── Sequências de e-mail marketing ───────────────────────────────────────
  async getSequenciasEmail() {
    return this.client.get('/sequencias-email');
  }
  async entrarNaSequenciaEmail(sequenciaId: string, leadId: string) {
    return this.client.post(`/sequencias-email/${sequenciaId}/leads/${leadId}/entrar`);
  }
  async getCandidatosSequenciaEmail(sequenciaId: string) {
    return this.client.get(`/sequencias-email/${sequenciaId}/candidatos`);
  }
  async entrarLoteSequenciaEmail(sequenciaId: string, leadIds: string[]) {
    return this.client.post(`/sequencias-email/${sequenciaId}/entrar-lote`, { leadIds });
  }
  async getKanbanSequenciaEmail(sequenciaId: string) {
    return this.client.get(`/sequencias-email/${sequenciaId}/kanban`);
  }
  async moverFaseSequenciaEmail(leadSequenciaId: string, faseKanban: string, motivo?: string) {
    return this.client.patch(`/sequencias-email/leads/${leadSequenciaId}/fase`, { fase_kanban: faseKanban, motivo });
  }
}

export const apiClient = new ApiClient();
