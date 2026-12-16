# Acesso do técnico Felipe ao Portal Técnico (16/12/2026)

## Pedido
A Jessica pediu para cadastrar o técnico Felipe (felipe@prosystemnet.com.br), autorizado só no Portal Técnico, para ver as demandas enviadas a ele, e passar o login e a senha na conversa.

## O que encontrei
- O cadastro já existia em produção desde 08/12/2026: Felipe Nacimento, cargo `TECNICO_IMPLANTACAO`, status ATIVO, ainda com a troca de senha pendente (nunca trocou a senha inicial).
- A senha fica guardada só em hash (bcrypt), então não havia como recuperar a original.

## O que foi feito
- Senha nova gerada (10 caracteres, mesma regra do `gerarSenha` de `routes/usuarios.ts`), gravada em hash com `hashSenha`, com `precisa_trocar_senha = 1`.
- Registro em `AuditoriaUsuario` (`REDEFINIU_SENHA`, ator "Claude (pedido da Jessica)").
- Nenhum e-mail foi enviado ao Felipe; a Jessica repassa o acesso.
- A senha não foi gravada em nenhum arquivo nem no Git.

## Conferido
- `POST /api/auth/login` em produção com o e-mail e a senha nova: sucesso, perfil `TECNICO_IMPLANTACAO`.
- Esse perfil só usa o Portal Técnico: a tela de login manda para `/portal-tecnico` e o `DashboardLayout` devolve qualquer outra tela do CRM para o portal (`ehSoPortalTecnico` em `frontend/lib/auth-context.tsx`).
- No portal, ele vê os cards em que é responsável ou apoio (hoje: apoio na Estação Raiz e na Sara Lauriano Perfumaria).

## Código e banco
Nenhum código mudou. Banco: só a senha e a auditoria desse usuário.
