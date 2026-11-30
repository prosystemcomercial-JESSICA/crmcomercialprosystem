# Botão Sair no Portal Técnico (30/11/2026)

## Pedido
A Jessica: "não estou conseguindo entrar na tela de login, só está entrando no portal técnico".

## Causa
- A tela de login é a página inicial (`frontend/app/page.tsx`). Quem já tem sessão é mandado para a tela do seu perfil; os perfis Técnico (`ehSoPortalTecnico`: `TECNICO`, `TECNICO_IMPLANTACAO`, `TECNICO_SUPORTE`) vão para `/portal-tecnico`.
- O `DashboardLayout` também manda esses perfis de volta ao portal em qualquer outra tela.
- O Portal Técnico não tinha botão de sair: só "Fechar portal" (`window.close()`), que fecha a janela e deixa a sessão guardada no navegador.
- Resultado: depois de entrar uma vez com um usuário Técnico, o navegador ficava preso no portal até a sessão vencer (3 h sem uso).

## O que mudou
- `frontend/app/portal-tecnico/page.tsx`: botão **Sair** no topo, entre o modo escuro e o fechar, visível também no celular (no celular só o ícone). Chama `logout()` do `AuthProvider` (apaga a sessão no servidor e no navegador) e volta para `/`.
- Sem mudança de banco nem de backend.

## Conferido
- `npx tsc --noEmit -p .` no frontend: sem erro no arquivo.

## Como sair agora, se o botão ainda não estiver no ar
Abrir o site numa janela anônima, ou apagar os dados do site comercial.prosystemnet.com no navegador.

## Pendências
- A Jessica conferir: no portal, clicar Sair e entrar com o próprio usuário.
- Os seis documentos de `docs/produto/` e o manual estão com mudanças de outra sessão ainda sem commit; esta entrega não os tocou para não misturar. Registrar o botão neles junto com o próximo commit dessa sessão.
