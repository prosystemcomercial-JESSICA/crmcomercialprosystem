import { describe, it, expect } from 'vitest';
import {
  gerarConvite, lerConvite, linkPesquisa, escolherSemestral, elegivelPosVirada, pedeIndicacao, emailPesquisa, DIA_MS,
} from '../src/lib/nps-automatico';

const SEG = 'segredo-teste';
const agora = new Date('2026-12-23T13:00:00Z');
const diasAtras = (n: number) => new Date(agora.getTime() - n * DIA_MS);

describe('convite da pesquisa', () => {
  it('ida e volta', () => {
    const t = gerarConvite('cmabc123xyz', 'S', SEG);
    expect(lerConvite(t, SEG)).toEqual({ clienteId: 'cmabc123xyz', origem: 'S' });
  });
  it('recusa assinatura errada, outro segredo, origem trocada e lixo', () => {
    const t = gerarConvite('cmabc123xyz', 'V', SEG);
    expect(lerConvite(t, 'outro')).toBeNull();
    expect(lerConvite(t.replace('.V.', '.S.'), SEG)).toBeNull();
    expect(lerConvite(t.replace('cmabc123xyz', 'cmoutro9999'), SEG)).toBeNull();
    expect(lerConvite('', SEG)).toBeNull();
    expect(lerConvite(undefined, SEG)).toBeNull();
    expect(lerConvite('a.b.c', SEG)).toBeNull();
  });
  it('link com e sem convite', () => {
    expect(linkPesquisa('https://x.com/', null)).toBe('https://x.com/pesquisa');
    expect(linkPesquisa('https://x.com', 'a.S.b', '&sair=1')).toBe('https://x.com/pesquisa?t=a.S.b&sair=1');
  });
});

describe('pesquisa semestral', () => {
  const base = {
    ultimaResposta: new Map<string, Date>(), ultimoEnvio: new Map<string, Date>(), sairam: new Set<string>(),
    emailsQueSairam: new Set<string>(), casosAbertos: new Set<string>(), agora, limite: 10,
  };
  const cli = (id: string, email: string | null, casaDias = 400, situacao = 'ATIVA') => ({ id, email, situacao, created_at: diasAtras(casaDias) });

  it('pula sem e-mail, inativo, cliente novo, quem saiu e caso aberto', () => {
    const r = escolherSemestral({
      ...base,
      clientes: [cli('a', 'a@x.com'), cli('b', null), cli('c', 'c@x.com', 400, 'INATIVA'), cli('d', 'd@x.com', 30), cli('e', 'e@x.com'), cli('f', 'f@x.com'), cli('g', 'G@X.com ')],
      sairam: new Set(['e']), casosAbertos: new Set(['f']), emailsQueSairam: new Set(['g@x.com']),
    });
    expect(r.map(x => x.clienteId)).toEqual(['a']);
  });

  it('respeita 180 dias desde a última resposta ou envio', () => {
    const r = escolherSemestral({
      ...base,
      clientes: [cli('a', 'a@x.com'), cli('b', 'b@x.com'), cli('c', 'c@x.com')],
      ultimaResposta: new Map([['a', diasAtras(100)], ['c', diasAtras(200)]]),
      ultimoEnvio: new Map([['b', diasAtras(10)]]),
    });
    expect(r.map(x => x.clienteId)).toEqual(['c']);
  });

  it('um envio por e-mail (dono com várias lojas) e todas as lojas marcadas', () => {
    const r = escolherSemestral({ ...base, clientes: [cli('a', 'dono@x.com', 500), cli('b', 'Dono@x.com', 300)] });
    expect(r).toEqual([{ clienteId: 'a', email: 'dono@x.com', mesmoEmail: ['a', 'b'] }]);
  });

  it('loja do mesmo e-mail ouvida há pouco segura o grupo', () => {
    const r = escolherSemestral({ ...base, clientes: [cli('a', 'dono@x.com'), cli('b', 'dono@x.com')], ultimaResposta: new Map([['b', diasAtras(20)]]) });
    expect(r).toEqual([]);
  });

  it('quem nunca foi ouvido vem primeiro, e respeita o limite', () => {
    const r = escolherSemestral({
      ...base, limite: 2,
      clientes: [cli('velho', 'v@x.com'), cli('nunca', 'n@x.com', 200), cli('nunca2', 'n2@x.com', 600)],
      ultimaResposta: new Map([['velho', diasAtras(300)]]),
    });
    expect(r.map(x => x.clienteId)).toEqual(['nunca2', 'nunca']);
  });
});

describe('pesquisa 30 dias depois da virada', () => {
  const p = { agora, jaEnviada: false, noFluxoWhatsapp: false, respondeuDepoisDaVirada: false, cancelada: false };
  it('entre 30 e 60 dias', () => {
    expect(elegivelPosVirada({ ...p, virada: diasAtras(29) })).toBe(false);
    expect(elegivelPosVirada({ ...p, virada: diasAtras(30) })).toBe(true);
    expect(elegivelPosVirada({ ...p, virada: diasAtras(60) })).toBe(true);
    expect(elegivelPosVirada({ ...p, virada: diasAtras(61) })).toBe(false);
    expect(elegivelPosVirada({ ...p, virada: null })).toBe(false);
  });
  it('não repete nem duplica com os botões do WhatsApp', () => {
    const v = diasAtras(35);
    expect(elegivelPosVirada({ ...p, virada: v, jaEnviada: true })).toBe(false);
    expect(elegivelPosVirada({ ...p, virada: v, noFluxoWhatsapp: true })).toBe(false);
    expect(elegivelPosVirada({ ...p, virada: v, respondeuDepoisDaVirada: true })).toBe(false);
    expect(elegivelPosVirada({ ...p, virada: v, cancelada: true })).toBe(false);
  });
});

describe('nota alta e e-mail', () => {
  it('pede indicação só com nota alta', () => {
    expect(pedeIndicacao(95, 5)).toBe(true);
    expect(pedeIndicacao(80, 4)).toBe(true);
    expect(pedeIndicacao(79, 5)).toBe(false);
    expect(pedeIndicacao(90, 3)).toBe(false);
  });
  it('e-mail escapa o nome e traz os dois links', () => {
    const e = emailPesquisa({ origem: 'S', empresa: 'Farmácia <b>X</b> & Cia', link: 'https://x.com/pesquisa?t=1', linkSair: 'https://x.com/pesquisa?t=1&sair=1' });
    expect(e.html).toContain('Farmácia &lt;b&gt;X&lt;/b&gt; &amp; Cia');
    expect(e.html).toContain('https://x.com/pesquisa?t=1&amp;sair=1');
    expect(e.html).toContain('Não quero mais receber');
    expect(emailPesquisa({ origem: 'V', empresa: 'Loja', link: 'l', linkSair: 's' }).assunto).toContain('Um mês');
  });
});
