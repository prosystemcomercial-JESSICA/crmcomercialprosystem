'use client';

// Tipos, constantes e pequenos componentes compartilhados pela página do Portal Técnico e pelas abas em _abas/.

import { Wrench, FileText, Briefcase, Coins, BookOpen } from 'lucide-react';

// ─── tipos ───────────────────────────────────────────────────────────────────

export interface Implantacao {
  id: string; contrato_id: string; cliente_razao_social: string;
  cliente_cnpj?: string; plano?: string; vendedor_nome?: string;
  valor_setup?: number; mensalidade?: number; status: string;
  data_assinatura?: string; data_agendada?: string; data_instalacao?: string;
  data_primeiro_vencimento?: string; mes_pagamento_comissao?: string;
  observacoes?: string;
}

export interface Onboarding {
  id: string; status: string; progresso: number;
  etapas: { titulo: string; concluido: boolean; data_conclusao: string | null }[];
  licenca: { cliente: { id: string; nome: string; empresa?: string }; plano?: { nome: string } };
  created_at: string;
}

export interface Ticket {
  id: string; titulo: string; descricao?: string; categoria: string;
  prioridade: string; status: string; created_at: string; resolucao_at?: string;
  sla_horas?: number; responsavel_id?: string;
  cliente: { id: string; nome: string; empresa?: string };
  licenca?: { plano?: { nome: string } };
}

// ─── constantes ──────────────────────────────────────────────────────────────

export const IMPL_STATUS: Record<string, { label: string; color: string; bg: string }> = {
  AGUARDANDO_INSTALACAO: { label: 'Aguardando Instalação', color: '#d97706', bg: '#fef3c7' },
  AGENDADA:              { label: 'Agendada',              color: '#2563eb', bg: '#dbeafe' },
  INSTALADO:             { label: 'Instalado',             color: '#16a34a', bg: '#dcfce7' },
  CANCELADA:             { label: 'Cancelada',             color: '#9ca3af', bg: '#f3f4f6' },
};

export const GRUPO_LABEL: Record<string, string> = {
  INSTALACAO:  'Instalação do Sistema',
  CONVERSAO:   'Conversão de Dados',
  TREINAMENTO: 'Treinamento',
};

export const OB_STATUS_COLOR: Record<string, string> = {
  PENDENTE:     'color:#6b7280;background:#f3f4f6',
  EM_ANDAMENTO: 'color:#1d4ed8;background:#dbeafe',
  CONCLUIDO:    'color:#15803d;background:#dcfce7',
  PAUSADO:      'color:#a16207;background:#fef3c7',
};

export const TICKET_PRIO_COLOR: Record<string, React.CSSProperties> = {
  BAIXA:   { background: 'rgba(148,163,184,0.12)', color: 'var(--t-text-muted)' },
  MEDIA:   { background: 'rgba(75,142,200,0.12)',  color: 'var(--t-link)' },
  ALTA:    { background: 'rgba(234,88,12,0.10)',   color: '#ea580c' },
  CRITICA: { background: 'rgba(220,38,38,0.10)',   color: '#dc2626' },
};

export const TICKET_STATUS_COLOR: Record<string, React.CSSProperties> = {
  ABERTO:             { background: 'rgba(234,179,8,0.12)',   color: '#a16207' },
  EM_ATENDIMENTO:     { background: 'rgba(75,142,200,0.12)', color: 'var(--t-link)' },
  AGUARDANDO_CLIENTE: { background: 'rgba(147,51,234,0.10)', color: '#7e22ce' },
  RESOLVIDO:          { background: 'rgba(22,163,74,0.10)',  color: '#15803d' },
  FECHADO:            { background: 'rgba(148,163,184,0.12)', color: 'var(--t-text-muted)' },
};

export const TICKET_STATS_STYLE: Record<string, { card: React.CSSProperties; value: React.CSSProperties }> = {
  ABERTO:             { card: { background: 'rgba(234,179,8,0.08)' },   value: { color: '#a16207' } },
  EM_ATENDIMENTO:     { card: { background: 'rgba(75,142,200,0.08)' },  value: { color: 'var(--t-link)' } },
  AGUARDANDO_CLIENTE: { card: { background: 'rgba(147,51,234,0.08)' },  value: { color: '#7e22ce' } },
  RESOLVIDO:          { card: { background: 'rgba(22,163,74,0.08)' },   value: { color: '#15803d' } },
  FECHADO:            { card: { background: 'rgba(148,163,184,0.08)' }, value: { color: 'var(--t-text-muted)' } },
};

// ─── templates de atendimento ─────────────────────────────────────────────────

export const VARIAVEIS = [
  '{{nome_cliente}}', '{{nome_agente}}', '{{numero_chamado}}', '{{problema}}',
  '{{prazo}}', '{{acao_realizada}}', '{{proxima_acao}}', '{{solucao_paliativa}}',
  '{{funcionalidade}}', '{{caminho_no_sistema}}', '{{informacao_1}}', '{{informacao_2}}',
];

export const TEMPLATES = [
  {
    id: 'FC-01', cat: 'primeiro-contato', catLabel: 'Primeiro Contato', severity: 'baixa',
    titulo: 'Abertura — Confirmação de Recebimento',
    cenario: 'Cliente abriu chamado; confirmando que foi recebido e quem está atendendo',
    canais: {
      whatsapp: `Oi {{nome_cliente}}! 👋 Aqui é {{nome_agente}} da ProSystem.\n\nRecebi seu chamado #{{numero_chamado}} sobre {{problema}}. Já estou analisando aqui!\n\nAssim que tiver novidade eu te retorno — normalmente em até 2 horas. Se tiver algo urgente, pode responder aqui que atendo na hora. 🙏`,
      email: `Olá, {{nome_cliente}},\n\nConfirmamos o recebimento do seu chamado #{{numero_chamado}}.\n\n**Assunto:** {{problema}}\n**Responsável:** {{nome_agente}}\n**Previsão de retorno:** {{prazo}}\n\nAcompanhe pelo nosso chat ou aguarde nosso retorno por e-mail.\n\nAbraços,\n{{nome_agente}}\nEquipe de Suporte ProSystem`,
    },
  },
  {
    id: 'FC-02', cat: 'primeiro-contato', catLabel: 'Primeiro Contato', severity: 'alta',
    titulo: 'Abertura — Problema Crítico (Operação Parada)',
    cenario: 'Cliente com operação completamente parada',
    canais: {
      whatsapp: `{{nome_cliente}}, recebi seu chamado — isso é prioridade máxima aqui! 🚨\n\nJá estou olhando para {{problema}} agora mesmo. Operação parada não pode esperar.\n\nMe conta: aconteceu depois de alguma atualização, queda de energia ou do nada? Enquanto isso já estou investigando pelo nosso lado.`,
      telefone: `"Olá, {{nome_cliente}}! Aqui é {{nome_agente}} da ProSystem. Recebi seu chamado sobre [problema] — já estou com o sistema aberto aqui. Me conta o que está acontecendo exatamente?"`,
    },
  },
  {
    id: 'FC-03', cat: 'primeiro-contato', catLabel: 'Primeiro Contato', severity: 'media',
    titulo: 'Abertura — Fora do Horário / Retorno Programado',
    cenario: 'Chamado fora do horário de suporte ou técnico precisou sair',
    canais: {
      whatsapp: `Oi {{nome_cliente}}! Aqui é {{nome_agente}} da ProSystem.\n\nVi seu chamado sobre {{problema}} — recebi, mas no momento estou fora do horário de atendimento.\n\nRetorno até {{prazo}}. Se for urgência, ligue {{telefone_urgencia}}. 🙏`,
    },
  },
  {
    id: 'FC-04', cat: 'primeiro-contato', catLabel: 'Primeiro Contato', severity: 'media',
    titulo: 'Triagem — Pedindo Mais Detalhes',
    cenario: 'Descrição insuficiente para iniciar diagnóstico',
    canais: {
      whatsapp: `Oi {{nome_cliente}}! Aqui é {{nome_agente}} da ProSystem. 👋\n\nRecebi sua mensagem — pode me ajudar com mais alguns detalhes?\n\n1. Qual módulo você estava usando? (Caixa, Estoque, NF, outro?)\n2. Apareceu alguma mensagem de erro?\n3. Aconteceu depois de alguma atualização ou do nada?\n\nCom isso já consigo te ajudar muito mais rápido! 🙏`,
    },
  },
  {
    id: 'FC-05', cat: 'primeiro-contato', catLabel: 'Primeiro Contato', severity: 'baixa',
    titulo: 'Solicitação de Treinamento / Funcionalidade',
    cenario: 'Cliente quer aprender a usar uma função do sistema',
    canais: {
      whatsapp: `Oi {{nome_cliente}}! Aqui é {{nome_agente}} da ProSystem.\n\nClaro, consigo te ajudar com isso! A função de {{funcionalidade}} fica em {{caminho_no_sistema}}.\n\nPrefere que eu te explique por aqui no passo a passo ou faço uma videochamada pra mostrar na tela?`,
    },
  },
  {
    id: 'INV-01', cat: 'investigacao', catLabel: 'Investigação', severity: 'media',
    titulo: 'Atualização de Status — Ainda Investigando',
    cenario: 'Problema complexo; técnico ainda analisando',
    canais: {
      whatsapp: `Oi {{nome_cliente}}, atualização sobre seu chamado #{{numero_chamado}}:\n\nJá identifiquei onde está o problema com {{problema}}, mas ainda estou corrigindo aqui — não quero te passar solução pela metade.\n\nVolto com novidade até {{prazo}}. Se precisar de qualquer coisa antes disso, é só chamar!`,
      email: `Olá, {{nome_cliente}},\n\nAtualização sobre o chamado #{{numero_chamado}} — {{problema}}:\n\n**O que já fiz:**\n- {{acao_realizada}}\n- {{outro_achado}}\n\n**Próximo passo:**\n{{proxima_acao}} — previsão: {{prazo}}\n\nTe atualizo até lá, ou antes se resolver.\n\nAbraços,\n{{nome_agente}}`,
    },
  },
  {
    id: 'INV-02', cat: 'investigacao', catLabel: 'Investigação', severity: 'media',
    titulo: 'Solicitação de Informação Adicional',
    cenario: 'Precisa de mais dados do cliente para investigar',
    canais: {
      whatsapp: `{{nome_cliente}}, para resolver seu problema com {{problema}} preciso de mais duas informações:\n\n1. {{informacao_1}}\n2. {{informacao_2}}\n\nPode me mandar um print ou vídeo da tela? Vai agilizar muito! 📱`,
    },
  },
  {
    id: 'INV-03', cat: 'investigacao', catLabel: 'Investigação', severity: 'alta',
    titulo: 'Escalonamento para Técnico Especialista',
    cenario: 'Problema requer especialista de nível 2',
    canais: {
      whatsapp: `{{nome_cliente}}, o problema com {{problema}} é mais específico — preciso chamar nosso técnico especialista pra isso.\n\nJá passei todo o histórico pra ele, então você não vai precisar explicar de novo.\n\nEle entra em contato em até {{prazo}}. Seu chamado é #{{numero_chamado}}.`,
      email: `Olá, {{nome_cliente}},\n\nApós análise, o chamado #{{numero_chamado}} sobre {{problema}} requer nosso time técnico especializado.\n\n**O que acontece agora:**\n- Passei todo o contexto para {{nome_especialista}}, especialista em {{area}}\n- Ele entra em contato em até {{prazo}}\n- Você não precisará repetir as informações\n\nAbraços,\n{{nome_agente}}`,
    },
  },
  {
    id: 'INV-04', cat: 'investigacao', catLabel: 'Investigação', severity: 'baixa',
    titulo: 'Aguardando Resposta do Cliente',
    cenario: 'Cliente não respondeu ao pedido de informação',
    canais: {
      whatsapp: `Oi {{nome_cliente}}! Tudo bem?\n\nSó passando pra lembrar que preciso das informações sobre {{problema}} para conseguir resolver pra você.\n\nQuando puder me mandar, a gente finaliza isso! 😊`,
    },
  },
  {
    id: 'INV-05', cat: 'investigacao', catLabel: 'Investigação', severity: 'alta',
    titulo: 'Dependência de Terceiro (SEFAZ, Operadora)',
    cenario: 'Resolução depende de sistema externo fora da governança ProSystem',
    canais: {
      whatsapp: `{{nome_cliente}}, identifiquei o problema com {{problema}}. A situação é que depende de normalização do sistema da {{terceiro}} — não está na nossa governança.\n\nEstou monitorando de hora em hora. Assim que normalizar, já aplico a correção aqui e te aviso.\n\nEnquanto isso: {{solucao_paliativa}}.`,
    },
  },
  {
    id: 'RES-01', cat: 'resolucao', catLabel: 'Resolução', severity: 'baixa',
    titulo: 'Problema Resolvido — Correção Simples',
    cenario: 'Problema resolvido com ação direta',
    canais: {
      whatsapp: `{{nome_cliente}}, resolvido! ✅\n\nO problema com {{problema}} era {{causa_simples}}. Já corrigi aqui — você pode testar agora?\n\nSe travar em alguma parte, me fala! 😊`,
      email: `Olá, {{nome_cliente}},\n\nBoa notícia — o problema com {{problema}} foi resolvido!\n\n**O que estava acontecendo:**\n{{causa_explicacao}}\n\n**O que fiz:**\n{{acao_realizada}}\n\n**O que você deve ver agora:**\n{{resultado_esperado}}\n\nPode testar e me confirmar que ficou tudo certo?\n\nAbraços,\n{{nome_agente}}\nSuporte ProSystem`,
    },
  },
  {
    id: 'RES-02', cat: 'resolucao', catLabel: 'Resolução', severity: 'baixa',
    titulo: 'Resolução com Ação Necessária do Cliente',
    cenario: 'Agente fez sua parte; cliente precisa completar um passo',
    canais: {
      whatsapp: `{{nome_cliente}}, fiz a correção do lado de cá. Agora precisa de um passo seu:\n\n1. {{passo_1}}\n2. {{passo_2}}\n3. {{passo_3}}\n\nPode fazer isso aí e me fala o que aparece? Estou aqui! 👍`,
    },
  },
  {
    id: 'RES-05', cat: 'resolucao', catLabel: 'Resolução', severity: 'alta',
    titulo: 'Resolução após Longa Espera',
    cenario: 'Problema demorou mais que o esperado para resolver',
    canais: {
      whatsapp: `{{nome_cliente}}, problema resolvido! ✅\n\nPeço desculpas pelo tempo que levou — {{motivo_da_demora}}. Sei que não é o ideal quando a operação está em andamento.\n\nJá está corrigido: {{descricao_solucao}}.\n\nPode testar e me confirmar? E obrigado pela paciência! 🙏`,
    },
  },
  {
    id: 'FU-01', cat: 'acompanhamento', catLabel: 'Acompanhamento', severity: 'baixa',
    titulo: 'Verificação de Satisfação — 24h após Resolução',
    cenario: 'Follow-up rápido para confirmar que o problema não voltou',
    canais: {
      whatsapp: `Oi {{nome_cliente}}! 😊 Tudo certo por aí depois que resolvemos o {{problema}}?\n\nSe tudo bem, ótimo! Se aparecer qualquer coisa, é só chamar.`,
    },
  },
  {
    id: 'FU-02', cat: 'acompanhamento', catLabel: 'Acompanhamento', severity: 'baixa',
    titulo: 'Pesquisa NPS / CSAT',
    cenario: 'Solicitar avaliação do atendimento',
    canais: {
      whatsapp: `Oi {{nome_cliente}}, tudo bem?\n\nFicou satisfeito com o atendimento sobre {{problema}}?\n\nDe 1 a 5, como avalia? (1 = Ruim, 5 = Excelente)\n\nSua resposta me ajuda muito a melhorar! 🙏`,
      email: `Olá, {{nome_cliente}},\n\nResolvemos recentemente o chamado #{{numero_chamado}}. Gostaríamos de saber como foi a experiência.\n\n👉 {{link_pesquisa}}\n\nLeva menos de 1 minuto e nos ajuda a melhorar para todos os nossos clientes.\n\nObrigado!\n{{nome_agente}}`,
    },
  },
  {
    id: 'CRI-01', cat: 'crise', catLabel: 'Crise', severity: 'critica',
    titulo: 'Notificação Inicial de Instabilidade',
    cenario: 'Sistema com instabilidade afetando múltiplos clientes',
    canais: {
      whatsapp: `⚠️ ProSystem — Aviso importante\n\nEstamos com instabilidade em {{funcionalidade_afetada}} neste momento. Nossa equipe técnica já está trabalhando na correção.\n\n**O que você pode fazer agora:** {{acao_paliativa}}\n\nPróxima atualização: {{proximo_aviso}}. Pedimos desculpas pelo transtorno.`,
      email: `Assunto: ⚠️ Instabilidade em {{funcionalidade_afetada}} — ProSystem\n\nOlá, {{nome_cliente}},\n\nEstamos comunicando uma instabilidade em {{funcionalidade_afetada}} que pode estar afetando sua operação.\n\n**O que está acontecendo:**\n{{descricao_tecnica_simples}}\n\n**O que estamos fazendo:**\nNossa equipe técnica identificou a causa. Previsão: {{prazo_estimado}}.\n\n**O que você pode fazer agora:**\n{{acao_paliativa}}\n\nPróxima atualização: {{proximo_aviso}}.\n\n{{nome_agente}}\nSuporte ProSystem`,
    },
  },
  {
    id: 'CRI-03', cat: 'crise', catLabel: 'Crise', severity: 'alta',
    titulo: 'Sistema Normalizado — Resolução de Crise',
    cenario: 'Instabilidade resolvida; comunicando normalização',
    canais: {
      whatsapp: `✅ ProSystem — Sistema normalizado\n\nO problema com {{funcionalidade_afetada}} foi resolvido às {{hora_resolucao}}.\n\nPode usar normalmente. Se perceber algo diferente, chama a gente!\n\nPedimos desculpas pelo impacto na sua operação. 🙏`,
    },
  },
  {
    id: 'BOT-01', cat: 'chatbot', catLabel: 'Chatbot', severity: 'baixa',
    titulo: 'Saudação e Triagem Inicial',
    cenario: 'Primeira interação do chatbot — identificar o que o cliente precisa',
    canais: {
      whatsapp: `Oi! 👋 Aqui é o assistente da ProSystem Sistemas.\n\nComo posso te ajudar hoje?\n\n1️⃣ Tenho um problema técnico (sistema, PDV, impressora)\n2️⃣ Tenho dúvida sobre nota fiscal ou financeiro\n3️⃣ Quero aprender a usar uma função\n4️⃣ Quero falar com um atendente\n\nÉ só digitar o número ou me contar o que está acontecendo!`,
    },
  },
  {
    id: 'BOT-03', cat: 'chatbot', catLabel: 'Chatbot', severity: 'alta',
    titulo: 'FAQ — Não Consigo Emitir NF',
    cenario: 'Resposta automática para problemas de nota fiscal',
    canais: {
      whatsapp: `Problemas na emissão de NF costumam ter 3 causas:\n\n1. 📡 SEFAZ fora do ar — verifique em www.nfe.fazenda.gov.br\n2. 🔑 Certificado digital vencido — confira em Configurações → Certificado\n3. ⚙️ Configuração fiscal — verifique o CNPJ em Configurações → Fiscal\n\nConseguiu identificar qual é o caso? Se não, digita *ajuda* que um técnico resolve! 🙏`,
    },
  },
];

export const CATS_ATEND = [
  { id: 'all',             label: 'Todos',             cor: '#6b7280' },
  { id: 'primeiro-contato', label: 'Primeiro Contato', cor: '#3b82f6' },
  { id: 'investigacao',    label: 'Investigação',       cor: '#f59e0b' },
  { id: 'resolucao',       label: 'Resolução',          cor: '#10b981' },
  { id: 'acompanhamento',  label: 'Acompanhamento',     cor: '#6366f1' },
  { id: 'crise',           label: 'Crise',              cor: '#ef4444' },
  { id: 'chatbot',         label: 'Chatbot',            cor: '#06b6d4' },
];

export const SEV_COLOR: Record<string, { cor: string; bg: string }> = {
  baixa:   { cor: '#2563eb', bg: '#dbeafe' },
  media:   { cor: '#d97706', bg: '#fef3c7' },
  alta:    { cor: '#ea580c', bg: '#ffedd5' },
  critica: { cor: '#dc2626', bg: '#fee2e2' },
};

// ─── helpers ──────────────────────────────────────────────────────────────────

export const fmtBRL  = (v?: number | null) => v == null ? '—' : v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
export const fmtData = (d?: string) => d ? new Date(d).toLocaleDateString('pt-BR') : '—';
export const fmtMes  = (m?: string) => {
  if (!m) return '—';
  const [a, mes] = m.split('-');
  const nomes = ['', 'Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
  return `${nomes[Number(mes)]}/${a}`;
};

// ─── sub-componentes ──────────────────────────────────────────────────────────

export function PrazoBadge({ prazos }: { prazos?: { virada?: any; finalizacao?: any } }) {
  if (!prazos) return <span style={{ fontSize: 11, color: 'var(--t-text-muted)' }}>—</span>;
  const p = (prazos.virada && prazos.virada.status !== 'CUMPRIDO' && prazos.virada.status !== 'CUMPRIDO_ATRASO')
    ? prazos.virada : prazos.finalizacao;
  if (!p) return <span style={{ fontSize: 11, color: 'var(--t-text-muted)' }}>—</span>;
  const cores: Record<string, { c: string; bg: string; txt: (d: number) => string }> = {
    NO_PRAZO:        { c: '#16a34a', bg: '#dcfce7', txt: d => `${d}d restantes` },
    ATENCAO:         { c: '#d97706', bg: '#fef3c7', txt: d => `vence em ${d}d` },
    ATRASADO:        { c: '#dc2626', bg: '#fee2e2', txt: d => `atrasado ${Math.abs(d)}d` },
    CUMPRIDO:        { c: '#16a34a', bg: '#dcfce7', txt: () => 'no prazo' },
    CUMPRIDO_ATRASO: { c: '#d97706', bg: '#fef3c7', txt: () => 'fora do prazo' },
  };
  const cfg = cores[p.status] || cores.NO_PRAZO;
  return <span style={{ fontSize: 10, fontWeight: 700, color: cfg.c, background: cfg.bg, padding: '2px 8px', borderRadius: 999 }}>{cfg.txt(p.dias_restantes ?? 0)}</span>;
}

export function TrilhaCard({ label, dias, cor }: { label: string; dias: number | null; cor: string }) {
  return (
    <div style={{ padding: 14, borderRadius: 6, border: `1px solid ${cor}33`, background: `${cor}0d` }}>
      <div style={{ fontSize: 11, color: 'var(--t-text-muted)' }}>{label}</div>
      <div style={{ fontSize: 24, fontWeight: 700, color: cor }}>{dias == null ? '—' : `${dias}`}<span style={{ fontSize: 12, fontWeight: 600, marginLeft: 4 }}>{dias == null ? '' : 'dia(s)'}</span></div>
    </div>
  );
}

export function Kpi({ label, value, color, icon: Icon }: any) {
  return (
    <div className="ps-card p-3 rounded-xl flex items-center gap-3" style={{ border: '1px solid var(--t-card-border)' }}>
      <div className="w-9 h-9 rounded-lg flex items-center justify-center" style={{ background: `${color}18` }}><Icon size={16} style={{ color }} /></div>
      <div>
        <div style={{ fontSize: 20, fontWeight: 700, color }}>{value}</div>
        <div style={{ fontSize: 10, color: 'var(--t-text-muted)' }}>{label}</div>
      </div>
    </div>
  );
}

export function Campo({ label, children }: any) {
  return (
    <div>
      <label style={{ display: 'block', fontSize: 11, fontWeight: 600, color: 'var(--t-text-muted)', marginBottom: 4 }}>{label}</label>
      {children}
    </div>
  );
}

export function CategoriaIcon({ categoria, size = 14 }: { categoria: string; size?: number }) {
  const props = { size, style: { color: 'var(--t-text-secondary)' } };
  switch (categoria) {
    case 'TECNICO':     return <Wrench {...props} />;
    case 'FISCAL':      return <FileText {...props} />;
    case 'COMERCIAL':   return <Briefcase {...props} />;
    case 'FINANCEIRO':  return <Coins {...props} />;
    case 'TREINAMENTO': return <BookOpen {...props} />;
    default:            return <Wrench {...props} />;
  }
}
