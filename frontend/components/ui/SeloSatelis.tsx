// Assinatura "Desenvolvido por Satelis" (pedido da Jessica, 22/12/2026). O logo é máscara: pega a cor do texto do tema.
const MASCARA = "url(/satelis-logo.svg) center / contain no-repeat";

export function SeloSatelis({ className = "" }: { className?: string }) {
  return (
    <a
      href="https://satelis.tech"
      target="_blank"
      rel="noopener"
      className={`flex w-fit items-center gap-1.5 px-1.5 py-1 text-[11px] opacity-80 hover:opacity-100 print:hidden ${className}`}
      style={{ color: "var(--t-text-muted)", textDecoration: "none" }}
    >
      Desenvolvido por
      <span role="img" aria-label="Satelis" style={{ display: "block", width: 61, height: 14, background: "currentColor", WebkitMask: MASCARA, mask: MASCARA }} />
    </a>
  );
}
