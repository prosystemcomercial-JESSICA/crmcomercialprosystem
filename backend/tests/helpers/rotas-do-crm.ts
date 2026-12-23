// Monta a tabela de rotas do CRM sem banco: importa cada módulo listado em loadRoutes() do server.ts
// (lido do próprio arquivo, para a lista nunca ficar desatualizada) num Fastify de teste.
import Fastify from 'fastify';
import { readFileSync } from 'node:fs';
import path from 'node:path';

export async function listarRotasDoCrm(): Promise<Array<{ metodo: string; url: string }>> {
  const fonte = readFileSync(path.resolve(__dirname, '../../src/server.ts'), 'utf8');
  const mods = [...fonte.matchAll(/import\('\.\/routes\/([\w-]+)'\),\s*'(\w+)'\]/g)].map(m => [m[1], m[2]] as const);
  if (mods.length < 40) throw new Error(`Só ${mods.length} módulos de rota achados no server.ts`);
  const prisma: any = new Proxy(function () {}, { get: () => prisma, apply: () => Promise.resolve([]) });
  const app = Fastify();
  const rotas: Array<{ metodo: string; url: string }> = [];
  app.addHook('onRoute', (r: any) => {
    for (const m of [].concat(r.method)) if (m !== 'HEAD') rotas.push({ metodo: m, url: r.url });
  });
  for (const [arquivo, exportado] of mods) {
    const mod: any = await import(`../../src/routes/${arquivo}`);
    await app.register(mod[exportado], { prisma });
  }
  await app.ready();
  await app.close();
  return rotas;
}
