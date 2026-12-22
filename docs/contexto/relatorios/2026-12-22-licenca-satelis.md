# 22/12/2026: licença da Satelis Central no CRM Comercial

## Pedido
A Jessica quer vender todos os sistemas por assinatura: "pode ligar a licença nos outros sistemas". Ela escolheu o modelo em que a Central manda: libera e bloqueia tudo em https://central.satelis.tech.

## Feito
- `backend/src/lib/licenca-saas.ts`: regras puras, portadas do CRM jurídico (consulta, tolerância de 7 dias, modo casa e bloqueio).
- `backend/tests/licenca-saas.test.ts`: 5 testes.
- `backend/src/server.ts`, bloco 5c:
  - hook `onRequest`: com a licença em só leitura, recusa gravações de quem está logado com 403 `LICENCA`;
  - rota `GET /licenca`;
  - consulta na subida e a cada 15 min.
- Documentos: os 6 de `docs/produto`, o manual, as novidades e o ESTADO.md.

## Verificado
- `npx vitest run tests/licenca-saas.test.ts`: 5/5.
- `npx tsc --noEmit -p . --rootDir .`: nenhum erro nos arquivos tocados.
- Produção depois do deploy: ver a seção "Deploy" abaixo.

## Decisões e porquês
- Sem `SAAS_LICENCA_URL`/`SAAS_LICENCA_CHAVE`, é o modo casa: o CRM da própria Prosystem não muda.
- Ficam livres de bloqueio: webhooks, páginas públicas e rotas `/auth/*`, para o WhatsApp e o login continuarem funcionando.
- Só gravação é bloqueada, nunca leitura: o cliente em atraso não perde acesso aos dados.

## Pendente
- Faixa de aviso da licença no frontend.
- Script que cria a cópia de uma empresa nova (banco, PM2, nginx).
- Jessica: planos e preços do CRM Comercial na Central (cartão no Satelis Central).

## Próxima sessão
Para vender a primeira cópia:
1. Criar o script de nova instância.
2. Gerar a chave na Central (Assinaturas → cliente → Gerar chave).
3. Pôr a chave no `.env` da cópia.
