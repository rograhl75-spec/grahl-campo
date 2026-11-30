# grahl-campo – regras do projeto

## Versão
- Todo pull request sobe a versão em `package.json` (e `package-lock.json`): **patch** (2.88.0 → 2.88.1) para correções, **minor** (2.88.x → 2.89.0) para recursos novos.
- A versão vai no título do PR (ex.: "v2.88.1 – …") e na mensagem ao usuário ao abrir e ao fazer o merge.
- O app mostra a versão no topo (ao lado de "Perícias") e em Configurações → Este aparelho: é por ela que o usuário confere se a publicação já chegou ao aparelho.

## Dados de clientes
- Nunca commitar laudos, CTPS, áudios ou outros dados de clientes (o repositório é público).
