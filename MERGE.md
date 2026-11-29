# Tarefa: comparar duas versões do Harmonize e produzir UMA versão final (o melhor de cada)

Pastas (as duas de referência são SOMENTE LEITURA — não altere nada nelas):
- A = ~/harmonize-novo (feita pelo Codex a partir de ~/harmonize-novo/PROMPT.md). Tem migração com funções transacionais (RPC), validada num Postgres local; base './'; config do Supabase preenchida.
- B = ~/harmonize-studio-ref (feita pelo Google AI Studio a partir do MESMO prompt). Build passa com `npm install --legacy-peer-deps` (conflito de peer do esbuild 0.25 em devDependencies). Pontos já notados: config do Supabase vazia (só via VITE_*), `base: '/'`, dependências sem uso (@google/genai, express, dotenv, motion?, tsx), bundle >500 kB sem code-splitting, sem RPC (baixa de estoque e conflito de agenda só no cliente), migração mais simples; parece ter interface mais rica (Tailwind, calendário, mapa facial SVG maior, modal de WhatsApp, botão de instalar PWA, gaveta "Mais" no celular, funciona antes da migração gravando em clinica_prontuarios).
- Especificação de referência: ~/harmonize-novo/PROMPT.md (é o critério de completude).
- Versão antiga, só para consultar nomes reais de tabelas/colunas: ~/harmonize-ref/Harmonize-003/src/lib/clinicaApi.ts e src/lib/config.ts.

Trabalhe SOMENTE em ~/harmonize-final (já existe, com git iniciado). Regras:
- NÃO faça git push, NÃO publique, NÃO crie remotos. NÃO execute SQL nem faça qualquer chamada de escrita/leitura ao Supabase real. Pode usar Postgres local descartável (por exemplo um cluster temporário em /tmp com pg_ctl, se existir, ou pg-mem) para validar a migração, e deve apagá-lo/pará-lo ao final. Não mexa no Postgres que já está rodando na máquina (é de outro serviço).
- Não adicione funcionalidades além do PROMPT.md. Não gere imagens novas (pode reaproveitar os ícones PWA de A ou B).
- Não deixe servidores rodando ao final.
- Máquina pequena (1 CPU): use npm. Commits locais frequentes (git config local já definido).

Passos:
1. Leia as duas versões tela por tela (Agenda + calendário, Nova marcação/conflitos/bloqueios/status/retornos/WhatsApp; Pacientes/ficha/anamnese/alertas; Termos+assinatura; Evolução; Fotos; Mapa facial; Lotes/rastreabilidade; Estoque; Retornos; Financeiro/pacotes; Relatórios; Catálogo/Configurações; Backup/LGPD; PWA/offline; papéis/permissões) e escreva ~/harmonize-final/COMPARACAO.md: uma tabela curta (módulo | A | B | melhor e por quê) + bugs encontrados em cada uma + a base escolhida e o motivo.
2. Escolha UMA base (a que exige menos trabalho para chegar ao melhor resultado) e copie para ~/harmonize-final (sem node_modules, dist, .npm-cache, codex.log, codex_final.txt). Depois porte da outra as partes claramente melhores (telas, componentes, campos da anamnese, textos, UX no celular). Mantenha um único jeito de acessar o banco (camada de API única e coerente); não deixe código duplicado ou morto.
3. Requisitos da versão final:
   - Supabase: mesmo projeto, URL e chave pública (publishable) da 003 em src/lib/config.ts (pode aceitar VITE_* como override). Nunca service_role.
   - `base: './'` no Vite; manifest com start_url/scope relativos.
   - Dependências mínimas (remova as sem uso). `npm install` deve funcionar SEM --legacy-peer-deps. `npm run build` deve rodar `tsc --noEmit` e passar sem erros. Code-splitting das telas (lazy) para não ter chunk gigante.
   - Secretária: só Agenda (+ cadastro básico ao marcar) e Sair, sem buscar dados clínicos/financeiros.
   - O app deve funcionar (com aviso discreto) se as tabelas novas ainda não existirem; dados clínicos nunca em localStorage (cache local só agenda/cadastro básico/fila offline; limpar ao sair).
   - Garantias importantes no banco quando a migração existir: conflito de horário, baixa de estoque/lote idempotente e não negativa, lote vencido bloqueado.
4. Migração única: ~/harmonize-final/supabase/migrations/001_harmonize.sql, combinando o melhor das duas, revisada: idempotente (create ... if not exists, drop policy if exists antes de create policy, create or replace function com `set search_path`), compatível com as tabelas/colunas existentes (não renomeie nem apague colunas/tabelas existentes, não apague dados), RLS por papel (dentista tudo; assistente só agenda, bloqueios, serviços e cadastro básico de pacientes), bucket 'clinica-fotos' privado. No topo, um comentário em português listando: o que cria/altera, e o ALERTA de que podem já existir políticas RLS antigas nas tabelas existentes que precisam ser conferidas (políticas permissivas se somam) antes de aplicar. Valide num Postgres local descartável se possível (criando um esquema simulado mínimo das tabelas existentes, auth.uid()/auth.jwt() e storage.objects simulados).
5. README.md curto em português (o que é, como rodar, config, o que depende da migração). Atualize VERSAO para '2.1.0'.
6. Final: `npm run build` passando. Escreva ~/harmonize-final/RESUMO_MERGE.md: base escolhida, o que veio de A, o que veio de B, bugs corrigidos, pendências. Faça o commit final.
