# Harmonize 2.1.0

Cópia de teste publicada em https://gilsonbolivar-maker.github.io/Harmonize-Teste/. A Harmonize 003 em produção permanece inalterada.

PWA da clínica Dra. Jimena Andrade para agenda, prontuário, fotos, estoque, retornos e financeiro. A secretária usa a Agenda e cadastra pacientes ao marcar. A dentista acessa os demais módulos.

## Rodar localmente

```sh
npm install
npm run dev
npm run build
```

A configuração está em [src/lib/config.ts](src/lib/config.ts), com a URL e a chave publicável do projeto da 003. Para apontar para outro ambiente, defina `VITE_SUPABASE_URL` e `VITE_SUPABASE_PUBLISHABLE_KEY` antes de iniciar ou compilar. A distribuição usa caminhos relativos.

## Banco de dados

Revise [001_harmonize.sql](supabase/migrations/001_harmonize.sql) e as políticas RLS existentes antes de aplicar manualmente a migração. O login usa Supabase Auth e a tabela `clinica_equipe`.

Antes da migração, a operação usa o esquema da 003. Termos e evoluções básicas são gravados no prontuário e continuam visíveis após a migração. A migração habilita a agenda transacional, vínculos de retorno, lotes e rastreabilidade, mapa por sessão, retornos automáticos, pacotes, detalhes de pagamento, configurações persistentes e auditoria de anonimização.

Sem conexão, o app usa o cache da agenda e dos cadastros básicos e reenvia as ações pendentes quando a conexão volta. Fotos e assinaturas aguardam conexão para serem gravadas.
