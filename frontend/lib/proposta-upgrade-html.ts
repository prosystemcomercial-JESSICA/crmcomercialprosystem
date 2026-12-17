// Página pública da proposta de upgrade de plano (17/12/2026). Mesmo design system da proposta comercial
// (app/p): Inter, navy #081330, azul Prosystem #417ABC, destaque ciano na linha Farma e laranja na linha Loja.
// Página rolável (não slides), feita para abrir bem no celular pelo WhatsApp.

export interface Beneficio { problema: string; solucao: string; recurso: string; pilar: string; video?: string }
export interface Video { titulo: string; url: string; capa: string; tipo: 'video' | 'playlist' }
export interface DadosUpgrade {
  loja: { nome: string; razao: string; cnpj: string; cidade: string; uf: string; codigo: string; responsavel: string; clienteDesde: number | null };
  linha: 'farma' | 'loja';
  planoAtual: string; planoNovo: string;
  mensalidadeAtual: number; mensalidadeNova: number; acrescimo: number;
  maoDeObra: { total: number; entrada: number; parcelas: number; valorParcela: number; primeiroVenc: string | null };
  beneficios: Beneficio[];
  videos?: Video[];
  comparativo: { recurso: string; atual: boolean; novo: boolean }[];
  emitidaEm: string; validaAte: string;
  vendedor: { nome: string; telefone: string };
  cancelada: boolean;
}

const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
const brl = (n: number) => (Number(n) || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const data = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' }) : '');
const primeiroNome = (n: string) => {
  const p = String(n || '').trim().split(/\s+/)[0] || '';
  return p ? p.charAt(0).toUpperCase() + p.slice(1).toLowerCase() : '';
};

const PILARES: Record<string, { titulo: string; texto: string; icone: string }> = {
  controle:        { titulo: 'Mais controle', texto: 'Dinheiro, contas e equipe dentro do sistema, sem planilha paralela.', icone: '<path d="M12 3l7 3v5c0 4.5-3 8.5-7 10-4-1.5-7-5.5-7-10V6l7-3z"/><path d="M9 12l2 2 4-4"/>' },
  previsibilidade: { titulo: 'Mais previsibilidade', texto: 'Saber antes o que vai entrar e sair, e quanto sobra no fim do mês.', icone: '<path d="M3 17l6-6 4 4 8-8"/><path d="M14 7h7v7"/>' },
  visao:           { titulo: 'Visão em gráficos', texto: 'Os números da loja num painel visual, para decidir em minutos.', icone: '<rect x="3" y="12" width="4" height="9" rx="1"/><rect x="10" y="7" width="4" height="14" rx="1"/><rect x="17" y="3" width="4" height="18" rx="1"/>' },
  equipe:          { titulo: 'Equipe com meta', texto: 'Cada funcionário sabe o que precisa vender e você acompanha.', icone: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.8-3.6 3.4-5.5 6.5-5.5s5.7 1.9 6.5 5.5"/><path d="M16 4.5a3.5 3.5 0 010 7M18.5 14.8c1.7.8 2.7 2.5 3 5.2"/>' },
  cliente:         { titulo: 'Cliente acompanhado', texto: 'Quem volta à loja é reconhecido e bem atendido.', icone: '<path d="M12 21s-7-4.4-7-10a4 4 0 017-2.6A4 4 0 0119 11c0 5.6-7 10-7 10z"/>' },
  operacao:        { titulo: 'Operação completa', texto: 'Mais rotinas da loja resolvidas no mesmo sistema.', icone: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M4.2 4.2l2.1 2.1M17.7 17.7l2.1 2.1M2 12h3M19 12h3M4.2 19.8l2.1-2.1M17.7 6.3l2.1-2.1"/>' },
};
const ORDEM_PILARES = ['controle', 'previsibilidade', 'visao', 'equipe', 'cliente', 'operacao'];

const svg = (path: string, cls = 'ico') => `<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${path}</svg>`;
const CHECK = svg('<path d="M5 12.5l4.5 4.5L19 7.5"/>', 'ok');
const TRACO = '<span class="no" aria-label="não incluso">—</span>';

/** Ilustração de painel (não são números da loja): mostra o tipo de visão que o Dashboard entrega. */
function painelIlustrativo(farma: boolean): string {
  const barras = [42, 55, 48, 63, 58, 71, 66, 78, 74, 86, 80, 92];
  const bw = 18, gap = 9, h = 120;
  const bars = barras.map((v, i) => `<rect x="${i * (bw + gap)}" y="${h - v}" width="${bw}" height="${v}" rx="4" fill="${i >= 9 ? 'var(--accent)' : 'var(--blue)'}" opacity="${i >= 9 ? 1 : 0.75}"/>`).join('');
  const linha = [30, 34, 31, 40, 44, 41, 52, 57, 55, 63, 68, 72];
  const pts = linha.map((v, i) => `${i * 26 + 6},${90 - v}`).join(' ');
  return `
  <div class="dash" role="img" aria-label="Ilustração do painel de indicadores do Plus">
    <div class="dash-top"><span class="dot"></span><span class="dot"></span><span class="dot"></span><b>Dashboard ${farma ? 'Farma' : 'Loja'} Plus</b></div>
    <div class="kpis">
      <div class="kpi"><span>Ticket médio</span><b>R$ ··,··</b><i class="up">▲</i></div>
      <div class="kpi"><span>CMV</span><b>··%</b><i class="down">▼</i></div>
      <div class="kpi"><span>Desconto médio</span><b>·,·%</b><i class="down">▼</i></div>
      <div class="kpi"><span>Vendas do mês</span><b>R$ ··.···</b><i class="up">▲</i></div>
    </div>
    <div class="charts">
      <figure><figcaption>Vendas por semana</figcaption>
        <svg viewBox="0 0 ${12 * (bw + gap) - gap} ${h}" preserveAspectRatio="none">${bars}</svg></figure>
      <figure><figcaption>Fluxo de caixa projetado</figcaption>
        <svg viewBox="0 0 300 90" preserveAspectRatio="none">
          <polyline points="6,88 ${pts} 292,88" fill="var(--accent-soft)" stroke="none"/>
          <polyline points="${pts}" fill="none" stroke="var(--accent)" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"/>
          <circle cx="292" cy="${90 - 72}" r="5" fill="var(--accent)"/>
        </svg></figure>
    </div>
    <p class="dash-nota">Ilustração. No Plus, o painel mostra os números reais da sua loja.</p>
  </div>`;
}

export function gerarHtmlPropostaUpgrade(d: DadosUpgrade, logo: string, opcoes: { previa?: boolean } = {}): string {
  const farma = d.linha === 'farma';
  const ACC = farma ? '#00BFD1' : '#FF8103';
  const ACC_INK = farma ? '#0B7384' : '#C2540A';
  const ACC_RGB = farma ? '0,191,209' : '255,129,3';
  const nome = d.loja.nome || d.loja.razao;
  const resp = primeiroNome(d.loja.responsavel);
  const anos = d.loja.clienteDesde ? new Date().getFullYear() - d.loja.clienteDesde : 0;
  const pilares = ORDEM_PILARES.filter(p => d.beneficios.some(b => b.pilar === p)).slice(0, 4);
  const md = d.maoDeObra;
  const tel = (d.vendedor.telefone || '').replace(/\D/g, '');
  const wa = tel ? `https://wa.me/${tel.startsWith('55') ? tel : '55' + tel}?text=${encodeURIComponent(`Olá! Vi a proposta de upgrade da ${nome} para o ${d.planoNovo} e quero seguir.`)}` : '';
  const formaMao = md.total <= 0 ? 'Sem custo de mão de obra'
    : md.entrada > 0 ? `Entrada de ${brl(md.entrada)} + ${md.parcelas}x de ${brl(md.valorParcela)}`
    : md.parcelas > 1 ? `${md.parcelas}x de ${brl(md.valorParcela)}` : 'À vista';
  const vencida = new Date(d.validaAte).getTime() < Date.now();

  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>Upgrade ${esc(d.planoNovo)} · ${esc(nome)}</title>
<meta name="robots" content="noindex">
<meta property="og:title" content="Proposta de upgrade · ${esc(nome)}">
<meta property="og:description" content="${esc(d.planoAtual)} → ${esc(d.planoNovo)}: mais controle, previsibilidade e visão da loja em gráficos.">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800;900&display=swap" rel="stylesheet">
<style>
:root{
  --navy:#081330;--navy-2:#16264a;--blue:#417ABC;--blue-ink:#356AA6;
  --accent:${ACC};--accent-ink:${ACC_INK};--accent-soft:rgba(${ACC_RGB},.16);--accent-line:rgba(${ACC_RGB},.45);
  --green:#1FA45A;--green-soft:rgba(31,164,90,.12);--red-soft:rgba(214,69,69,.10);--red:#C0392B;
  --bg:#FFFFFF;--bg-soft:#F5F8FB;--bg-mid:#EAF1F7;--card:#FFFFFF;
  --ink:#1B2A3D;--muted:#69727D;--line:#E1E8F0;
  --shadow:0 16px 44px rgba(8,19,48,.10);--r:16px;--r-lg:24px;
  --font:'Inter',system-ui,-apple-system,'Segoe UI',sans-serif;
}
*,*::before,*::after{box-sizing:border-box;margin:0;padding:0}
html{scroll-behavior:smooth}
body{font-family:var(--font);background:var(--bg);color:var(--ink);font-size:16px;line-height:1.6;-webkit-font-smoothing:antialiased}
.wrap{max-width:1040px;margin:0 auto;padding-left:max(20px,env(safe-area-inset-left));padding-right:max(20px,env(safe-area-inset-right))}
section{padding-block:64px}
.eyebrow{display:inline-flex;align-items:center;gap:8px;font-size:12px;font-weight:800;letter-spacing:.14em;text-transform:uppercase;color:var(--blue);margin-bottom:14px}
.eyebrow::before{content:'';width:24px;height:2px;background:currentColor;border-radius:2px}
h1{font-size:clamp(34px,6vw,64px);font-weight:900;line-height:1.02;letter-spacing:-.045em;text-wrap:balance}
h2{font-size:clamp(26px,3.6vw,40px);font-weight:900;line-height:1.08;letter-spacing:-.035em;text-wrap:balance;max-width:22ch}
.lead{font-size:clamp(16px,1.6vw,19px);color:var(--muted);max-width:60ch;margin-top:14px}
.ico{width:26px;height:26px}
.ok{width:20px;height:20px;color:var(--green);stroke-width:2.6}
.no{color:#B8C2CE;font-weight:700}
/* topo */
.topbar{position:sticky;top:0;z-index:20;background:rgba(255,255,255,.92);backdrop-filter:blur(14px);border-bottom:1px solid var(--line)}
.topbar .wrap{display:flex;align-items:center;justify-content:space-between;gap:12px;height:60px}
.topbar img{height:30px;width:auto}
.topbar .pill{font-size:12px;font-weight:700;color:var(--blue-ink);border:1px solid rgba(65,122,188,.3);padding:6px 12px;border-radius:999px;white-space:nowrap}
.previa{background:#FFF4D6;color:#7A5300;text-align:center;font-size:13px;font-weight:600;padding:8px 16px}
/* hero */
.hero{background:radial-gradient(1200px 500px at 85% -10%,rgba(${ACC_RGB},.28),transparent 60%),linear-gradient(160deg,var(--navy) 0%,var(--navy-2) 100%);color:#fff;padding-block:72px 80px;overflow:hidden}
.hero .eyebrow{color:var(--accent)}
.hero .lead{color:rgba(255,255,255,.78)}
.hero h1 em{font-style:normal;color:var(--accent)}
.rota{display:flex;flex-wrap:wrap;align-items:center;gap:12px;margin-top:32px}
.plano-tag{padding:12px 18px;border-radius:14px;border:1px solid rgba(255,255,255,.22);font-weight:800;font-size:18px;letter-spacing:-.02em}
.plano-tag small{display:block;font-size:11px;font-weight:700;letter-spacing:.1em;text-transform:uppercase;opacity:.65}
.plano-tag.novo{background:var(--accent);border-color:var(--accent);color:var(--navy)}
.seta{font-size:26px;opacity:.7}
.hero-meta{display:flex;flex-wrap:wrap;gap:10px 22px;margin-top:28px;font-size:14px;color:rgba(255,255,255,.72)}
.hero-meta b{color:#fff}
/* pilares */
.pilares{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,220px),1fr));gap:16px;margin-top:36px}
.pilar{background:var(--card);border:1px solid var(--line);border-radius:var(--r-lg);padding:24px;box-shadow:var(--shadow)}
.pilar .ico{color:var(--accent-ink);background:var(--accent-soft);border-radius:12px;padding:10px;width:46px;height:46px;margin-bottom:14px}
.pilar h3{font-size:19px;font-weight:800;letter-spacing:-.02em;margin-bottom:6px}
.pilar p{font-size:15px;color:var(--muted)}
/* problemas */
.soft{background:var(--bg-soft)}
.probs{display:grid;gap:14px;margin-top:36px}
.prob{display:grid;grid-template-columns:1fr auto 1fr;gap:0;background:var(--card);border:1px solid var(--line);border-radius:var(--r);overflow:hidden}
.prob>div{padding:18px 22px;min-width:0}
.prob .hoje{background:var(--red-soft)}
.prob .tag{display:block;font-size:11px;font-weight:800;letter-spacing:.1em;text-transform:uppercase;margin-bottom:4px}
.prob .hoje .tag{color:var(--red)}
.prob .plus .tag{color:var(--accent-ink)}
.prob .hoje p{color:var(--ink)}
.prob .plus p{color:var(--ink)}
.prob .plus b{display:block;font-size:16px;font-weight:800;margin-bottom:2px}
.prob .arrow{display:grid;place-items:center;padding:0 6px;background:linear-gradient(90deg,var(--red-soft) 50%,transparent 50%);color:var(--accent-ink);font-weight:900;font-size:20px}
/* dashboard */
.dash-grid{display:grid;grid-template-columns:1fr 1.2fr;gap:40px;align-items:center}
.dash-grid ul{list-style:none;display:grid;gap:12px;margin-top:22px}
.dash-grid li{display:flex;gap:10px;align-items:flex-start}
.dash{background:var(--navy);border-radius:var(--r-lg);padding:18px;box-shadow:0 24px 60px rgba(8,19,48,.28);color:#fff;min-width:0}
.dash-top{display:flex;align-items:center;gap:6px;font-size:13px;margin-bottom:14px}
.dash-top b{margin-left:8px;font-weight:700;opacity:.85}
.dot{width:9px;height:9px;border-radius:50%;background:rgba(255,255,255,.25)}
.kpis{display:grid;grid-template-columns:repeat(4,1fr);gap:8px}
.kpi{background:rgba(255,255,255,.07);border-radius:12px;padding:10px;position:relative;min-width:0}
.kpi span{display:block;font-size:10px;opacity:.65;text-transform:uppercase;letter-spacing:.06em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.kpi b{font-size:15px;font-weight:800}
.kpi i{position:absolute;top:8px;right:8px;font-style:normal;font-size:10px}
.kpi .up{color:#5BE39A}.kpi .down{color:var(--accent)}
.charts{display:grid;grid-template-columns:1.2fr 1fr;gap:8px;margin-top:8px}
.charts figure{background:rgba(255,255,255,.07);border-radius:12px;padding:12px;min-width:0}
.charts figcaption{font-size:11px;opacity:.7;margin-bottom:8px}
.charts svg{width:100%;height:110px;display:block}
.dash-nota{font-size:11px;opacity:.55;margin-top:10px}
/* vídeos */
.vlink{display:inline-block;margin-top:8px;font-size:14px;font-weight:700;color:var(--accent-ink);text-decoration:none}
.vlink:hover{text-decoration:underline}
.videos{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,290px),1fr));gap:18px;margin-top:32px}
.video{display:grid;gap:10px;text-decoration:none;color:var(--ink);min-width:0}
.video b{font-size:15px;line-height:1.35}
.thumb{position:relative;display:block;aspect-ratio:16/9;max-width:100%;border-radius:14px;overflow:hidden;background:var(--bg-mid);box-shadow:var(--shadow)}
.thumb img{width:100%;height:100%;object-fit:cover;display:block;transition:transform .3s}
.video:hover .thumb img{transform:scale(1.04)}
.play{position:absolute;inset:0;margin:auto;width:54px;height:54px;border-radius:50%;background:rgba(8,19,48,.78);color:#fff;display:grid;place-items:center;font-size:20px;padding-left:4px}
.lista{position:absolute;right:8px;bottom:8px;background:var(--navy);color:#fff;font-size:11px;font-weight:800;letter-spacing:.06em;text-transform:uppercase;padding:3px 8px;border-radius:6px}
.video:focus-visible{outline:3px solid var(--accent);outline-offset:4px;border-radius:14px}
/* comparativo */
.tbl{overflow-x:auto;margin-top:32px;border:1px solid var(--line);border-radius:var(--r);background:var(--card)}
table{width:100%;border-collapse:collapse;min-width:520px}
th,td{padding:14px 18px;border-bottom:1px solid var(--line);text-align:left;font-size:15px}
tr:last-child td{border-bottom:0}
th{font-size:12px;font-weight:800;letter-spacing:.08em;text-transform:uppercase;color:var(--muted);background:var(--bg-soft)}
th.c,td.c{text-align:center;width:150px}
th.novo{color:var(--accent-ink);background:var(--accent-soft)}
td.novo{background:rgba(${ACC_RGB},.05)}
tr.ganho td:first-child{font-weight:700}
tr.ganho td:first-child::after{content:'novo';margin-left:8px;font-size:10px;font-weight:800;letter-spacing:.08em;text-transform:uppercase;color:var(--accent-ink);background:var(--accent-soft);padding:2px 7px;border-radius:999px;vertical-align:2px}
/* investimento */
.invest{display:grid;grid-template-columns:1fr 1fr;gap:18px;margin-top:32px}
.box{border:1px solid var(--line);border-radius:var(--r-lg);padding:26px;background:var(--card);display:grid;gap:10px;align-content:start}
.box.dest{border:2px solid var(--accent);box-shadow:0 14px 40px rgba(${ACC_RGB},.18)}
.box .rot{font-size:12px;font-weight:800;letter-spacing:.1em;text-transform:uppercase;color:var(--muted)}
.box .de{font-size:15px;color:var(--muted)}
.box .de s{color:var(--muted)}
.box .val{font-size:clamp(34px,4.6vw,46px);font-weight:900;letter-spacing:-.04em;line-height:1;font-variant-numeric:tabular-nums}
.box .val small{font-size:16px;font-weight:600;color:var(--muted);letter-spacing:0}
.chip{display:inline-flex;width:fit-content;gap:6px;align-items:center;font-weight:800;font-size:14px;padding:6px 12px;border-radius:999px;background:var(--accent-soft);color:var(--accent-ink)}
.box .linha{display:flex;justify-content:space-between;gap:12px;font-size:15px;border-top:1px dashed var(--line);padding-top:10px}
.box .linha b{font-variant-numeric:tabular-nums}
.nota{font-size:14px;color:var(--muted);margin-top:16px;max-width:70ch}
/* passos */
.passos{list-style:none;counter-reset:p;display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:14px;margin-top:32px}
.passos li{counter-increment:p;background:var(--card);border:1px solid var(--line);border-radius:var(--r);padding:20px;font-size:15px;color:var(--muted)}
.passos li::before{content:counter(p);display:grid;place-items:center;width:32px;height:32px;border-radius:50%;background:var(--navy);color:#fff;font-weight:800;margin-bottom:10px}
.passos b{display:block;color:var(--ink);font-size:16px;margin-bottom:2px}
/* cta */
.cta{background:linear-gradient(160deg,var(--navy) 0%,var(--navy-2) 100%);color:#fff;border-radius:var(--r-lg);padding:44px 36px;display:grid;gap:18px;justify-items:start}
.cta h2{color:#fff}
.cta p{color:rgba(255,255,255,.75);max-width:60ch}
.btn{display:inline-flex;align-items:center;gap:10px;background:var(--green);color:#fff;font-weight:800;font-size:16px;padding:15px 26px;border-radius:999px;text-decoration:none;box-shadow:0 12px 30px rgba(31,164,90,.35)}
.btn:hover{transform:translateY(-2px)}
.btn:focus-visible{outline:3px solid var(--accent);outline-offset:3px}
.contato{font-size:15px;color:rgba(255,255,255,.8)}
.contato b{color:#fff;user-select:all}
footer{padding-block:28px 40px;font-size:13px;color:var(--muted);text-align:center}
.aviso{background:#FDECEA;color:#8A1F11;text-align:center;font-weight:600;padding:10px 16px;font-size:14px}
@media (max-width:760px){
  section{padding-block:48px}
  .dash-grid,.invest{grid-template-columns:1fr}
  .prob{grid-template-columns:1fr}
  .prob .arrow{display:none}
  .prob .plus{border-top:2px solid var(--accent-line)}
  .kpis{grid-template-columns:repeat(2,1fr)}
  .charts{grid-template-columns:1fr}
  .topbar .pill{display:none}
  .cta{padding:32px 22px}
}
@media (prefers-reduced-motion:reduce){html{scroll-behavior:auto}.btn:hover{transform:none}}
</style>
</head>
<body>
${opcoes.previa ? '<div class="previa">Prévia da vendedora: é assim que o cliente vê a proposta.</div>' : ''}
${d.cancelada ? '<div class="aviso">Esta proposta foi cancelada. Fale com a Prosystem para uma nova.</div>' : (vencida ? `<div class="aviso">Proposta válida até ${data(d.validaAte)}. Fale com a Prosystem para confirmar as condições.</div>` : '')}
<header class="topbar"><div class="wrap">
  ${logo ? `<img src="${logo}" alt="Prosystem">` : '<b>Prosystem</b>'}
  <span class="pill">Proposta de upgrade · válida até ${data(d.validaAte)}</span>
</div></header>

<section class="hero"><div class="wrap">
  <span class="eyebrow">Proposta de upgrade · ${esc(nome)}</span>
  <h1>${resp ? esc(resp) + ', sua' : 'Sua'} loja pronta para o <em>${esc(d.planoNovo)}</em></h1>
  <p class="lead">Mais controle do dinheiro, previsão do mês e os números da loja em gráficos. Tudo no mesmo sistema que a equipe já usa, sem trocar de programa nem perder histórico.</p>
  <div class="rota">
    <div class="plano-tag"><small>Hoje</small>${esc(d.planoAtual)}</div>
    <span class="seta" aria-hidden="true">→</span>
    <div class="plano-tag novo"><small>Com o upgrade</small>${esc(d.planoNovo)}</div>
  </div>
  <div class="hero-meta">
    ${anos > 0 ? `<span>Parceiros desde <b>${d.loja.clienteDesde}</b></span>` : ''}
    ${d.loja.cidade ? `<span><b>${esc(d.loja.cidade)}${d.loja.uf ? '/' + esc(d.loja.uf) : ''}</b></span>` : ''}
    ${d.loja.codigo ? `<span>Código <b>${esc(d.loja.codigo)}</b></span>` : ''}
    <span>Emitida em <b>${data(d.emitidaEm)}</b></span>
  </div>
</div></section>

<section><div class="wrap">
  <span class="eyebrow">O que muda no dia a dia</span>
  <h2>${anos > 0 ? `${anos} anos depois, a loja pede mais gestão` : 'A loja cresceu e pede mais gestão'}</h2>
  <p class="lead">O ${esc(d.planoAtual)} cuida bem da venda e do estoque. O ${esc(d.planoNovo)} acrescenta o que falta para administrar a loja pelos números.</p>
  <div class="pilares">
    ${pilares.map(p => `<div class="pilar">${svg(PILARES[p].icone)}<h3>${PILARES[p].titulo}</h3><p>${PILARES[p].texto}</p></div>`).join('')}
  </div>
</div></section>

<section class="soft"><div class="wrap">
  <span class="eyebrow">Problemas que o ${esc(d.planoNovo)} resolve</span>
  <h2>Do jeito que é hoje para o jeito que fica</h2>
  <div class="probs">
    ${d.beneficios.map(b => `<div class="prob">
      <div class="hoje"><span class="tag">Hoje</span><p>${esc(b.problema)}</p></div>
      <div class="arrow" aria-hidden="true">→</div>
      <div class="plus"><span class="tag">Com o ${esc(d.planoNovo)}</span><b>${esc(b.recurso)}</b><p>${esc(b.solucao)}</p>${b.video ? `<a class="vlink" href="${esc(b.video)}" target="_blank" rel="noopener">▶ Ver funcionando</a>` : ''}</div>
    </div>`).join('')}
  </div>
</div></section>

${d.beneficios.some(b => b.pilar === 'visao') ? `<section><div class="wrap dash-grid">
  <div>
    <span class="eyebrow">Painéis de Dashboard</span>
    <h2>A loja inteira numa tela</h2>
    <p class="lead">Abra o painel e veja, em gráficos, como a loja está hoje. Sem montar relatório e sem precisar estar no balcão.</p>
    <ul>
      <li>${CHECK}<span><b>Ticket médio e vendas</b>: quanto cada cliente deixa e como o mês está indo.</span></li>
      <li>${CHECK}<span><b>CMV e desconto médio</b>: onde a margem está escapando.</span></li>
      <li>${CHECK}<span><b>Fluxo de caixa e DRE</b>: o que vai entrar, o que vai sair e quanto sobra.</span></li>
    </ul>
  </div>
  ${painelIlustrativo(farma)}
</div></section>` : ''}

${(d.videos || []).length ? `<section><div class="wrap">
  <span class="eyebrow">Veja funcionando</span>
  <h2>Os recursos do ${esc(d.planoNovo)} em vídeo</h2>
  <p class="lead">Vídeos curtos do canal da Prosystem, com o sistema na tela.</p>
  <div class="videos">
    ${(d.videos || []).map(v => `<a class="video" href="${esc(v.url)}" target="_blank" rel="noopener">
      <span class="thumb"><img src="${esc(v.capa)}" alt="" loading="lazy"><span class="play" aria-hidden="true">▶</span>${v.tipo === 'playlist' ? '<span class="lista">Playlist</span>' : ''}</span>
      <b>${esc(v.titulo)}</b>
    </a>`).join('')}
  </div>
</div></section>` : ''}

<section class="soft"><div class="wrap">
  <span class="eyebrow">Comparativo</span>
  <h2>Tudo o que a loja já tem, e mais</h2>
  <div class="tbl"><table>
    <thead><tr><th>Recurso</th><th class="c">${esc(d.planoAtual)}<br><span style="font-weight:600;letter-spacing:0;text-transform:none">hoje</span></th><th class="c novo">${esc(d.planoNovo)}</th></tr></thead>
    <tbody>
      ${d.comparativo.map(r => `<tr class="${r.novo && !r.atual ? 'ganho' : ''}"><td>${esc(r.recurso)}</td><td class="c">${r.atual ? CHECK : TRACO}</td><td class="c novo">${r.novo ? CHECK : TRACO}</td></tr>`).join('')}
    </tbody>
  </table></div>
</div></section>

<section><div class="wrap">
  <span class="eyebrow">Investimento</span>
  <h2>Quanto custa subir de plano</h2>
  <div class="invest">
    <div class="box dest">
      <span class="rot">Mensalidade</span>
      <span class="de">Hoje: <s>${brl(d.mensalidadeAtual)}</s></span>
      <span class="val">${brl(d.mensalidadeNova)} <small>/mês</small></span>
      ${d.acrescimo > 0 ? `<span class="chip">+ ${brl(d.acrescimo)} por mês</span>` : ''}
      <span class="nota" style="margin-top:4px">A nova mensalidade começa no ciclo seguinte à liberação do plano.</span>
    </div>
    <div class="box">
      <span class="rot">Mão de obra da mudança de plano</span>
      <span class="val">${md.total > 0 ? brl(md.total) : 'Sem custo'}</span>
      ${md.total > 0 ? `<div class="linha"><span>Forma de pagamento</span><b>${esc(formaMao)}</b></div>` : ''}
      ${md.total > 0 && md.primeiroVenc ? `<div class="linha"><span>1º vencimento</span><b>${data(md.primeiroVenc)}</b></div>` : ''}
      <span class="nota" style="margin-top:4px">Configuração do plano novo, liberação dos recursos e orientação da equipe.</span>
    </div>
  </div>
</div></section>

<section class="soft"><div class="wrap">
  <span class="eyebrow">Como funciona</span>
  <h2>Do aceite ao plano novo funcionando</h2>
  <ol class="passos">
    <li><b>Aceite</b>Você confirma com ${esc(primeiroNome(d.vendedor.nome) || 'a Prosystem')} pelo WhatsApp.</li>
    <li><b>Liberação</b>A Prosystem libera o ${esc(d.planoNovo)} na sua loja, sem trocar de sistema.</li>
    <li><b>Orientação</b>A equipe aprende a usar os recursos novos.</li>
    <li><b>Nova mensalidade</b>${brl(d.mensalidadeNova)} a partir do ciclo seguinte.</li>
  </ol>
</div></section>

<section><div class="wrap">
  <div class="cta">
    <span class="eyebrow">Próximo passo</span>
    <h2>Vamos liberar o ${esc(d.planoNovo)} na ${esc(nome)}?</h2>
    <p>Responda pelo WhatsApp e a gente cuida do resto. Proposta válida até ${data(d.validaAte)}.</p>
    ${wa ? `<a class="btn" href="${wa}" target="_blank" rel="noopener">${svg('<path d="M20 11.5a8.5 8.5 0 01-12.6 7.4L3 20l1.2-4.2A8.5 8.5 0 1120 11.5z"/>', 'ico')}Quero fazer o upgrade</a>` : ''}
    <span class="contato">${esc(d.vendedor.nome)}${d.vendedor.telefone ? ` · <b>${esc(d.vendedor.telefone)}</b>` : ''}</span>
  </div>
</div></section>

<footer>Prosystem · Proposta de upgrade para ${esc(d.loja.razao || nome)}${d.loja.cnpj ? ` (CNPJ ${esc(d.loja.cnpj)})` : ''}. Recursos conforme a tabela oficial de planos Prosystem.</footer>
</body>
</html>`;
}
