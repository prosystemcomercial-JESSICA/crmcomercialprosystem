import { NextRequest, NextResponse } from 'next/server';
import { promises as fs } from 'fs';
import path from 'path';
import { gerarHtmlPropostaUpgrade } from '@/lib/proposta-upgrade-html';

// Página pública da proposta de upgrade de plano (venda UPGRADE de Cross-sell › Vendas). 17/12/2026.
// /u/<token>/<nome-da-loja>; ?previa=1 mostra a faixa "prévia" para a vendedora.
export const dynamic = 'force-dynamic';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';
let logoCache = '';

async function logo(): Promise<string> {
  if (logoCache) return logoCache;
  try {
    const buf = await fs.readFile(path.join(process.cwd(), 'public', 'logo-prosystem-cropped.png'));
    logoCache = `data:image/png;base64,${buf.toString('base64')}`;
  } catch { /* sem logo: a página mostra o nome */ }
  return logoCache;
}

const pagina = (msg: string, status: number) => new NextResponse(
  `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Proposta Prosystem</title></head><body style="font-family:system-ui,sans-serif;text-align:center;padding:80px 20px;background:#fff;color:#081330"><h2>${msg}</h2><p style="color:#69727D">Fale com a Prosystem pelo WhatsApp para receber o link certo.</p></body></html>`,
  { status, headers: { 'Content-Type': 'text/html; charset=utf-8' } },
);

export async function GET(req: NextRequest, { params }: { params: Promise<{ token: string | string[] }> }) {
  const raw = (await params).token;
  const token = Array.isArray(raw) ? raw[0] : raw;
  try {
    const res = await fetch(`${API_URL}/proposta-upgrade/${encodeURIComponent(token)}`, { cache: 'no-store' });
    if (!res.ok) return pagina('Proposta não encontrada.', 404);
    const json = await res.json();
    if (json.status !== 'success' || !json.data) return pagina('Proposta não encontrada.', 404);
    const previa = req.nextUrl.searchParams.get('previa') === '1';
    const html = gerarHtmlPropostaUpgrade(json.data, await logo(), { previa });
    return new NextResponse(html, { headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' } });
  } catch {
    return pagina('Não foi possível abrir a proposta agora.', 500);
  }
}
