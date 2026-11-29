# Harmonize 2.1.0 — resumo da integração

- **Base A.** Mantidos a API única sobre o esquema da 003, as telas clínicas e administrativas, as transações de agenda, estoque e pacotes, o carregamento sob demanda, os ícones e os caminhos relativos da PWA.
- **Da B.** Adaptados o compositor de WhatsApp com destinatário, a seleção visual de dias no calendário, a gaveta móvel “Mais”, o botão para instalar a PWA com guia para iOS, as perguntas específicas de alergia e as cores e a sugestão de região do mapa facial. O SVG mantém as coordenadas da A para preservar a posição dos pontos existentes.
- **Modo compatível.** Termos e atendimentos sem baixa de lote, mapa ou pacote podem ser salvos no JSON do prontuário. Eles continuam visíveis depois da migração e entram nas exportações pertinentes. A baixa, os retornos automáticos e o consumo de sessões usam as transações da migração.
- **Correções.** A ficha permite registrar evoluções avulsas; o cache da agenda omite textos livres oriundos do banco; consultas de lista e alertas leem só os campos necessários. A migração preserva políticas antigas e limita seu alcance, cria o bucket privado se ele estiver ausente e rejeita gravações de estoque com saldo inválido. A assistente opera pelo fluxo de agenda com projeções restritas.

## Validação e pendências

- `npm install` passou sem opções de compatibilidade e sem alertas de auditoria na instalação final. `npm run build` passou com `tsc --noEmit`. As oito telas geraram chunks próprios e o maior arquivo JavaScript ficou em 255 kB. O manifesto e o precache gerados foram conferidos.

- A migração foi aplicada duas vezes ao mesmo esquema simulado da 003 no PostgreSQL descartável em memória (PGlite). Foram testados os papéis, uma política legada permissiva, o bucket privado, o consentimento de imagem, conflitos entre marcação e bloqueio, retorno automático, reenvio de evolução e movimento, saldo insuficiente e lote vencido. A instância foi encerrada e os arquivos temporários foram removidos.
- A revisão das políticas e do esquema efetivamente instalados no Supabase, a aplicação manual da migração e o teste integrado com contas da clínica ficam pendentes. Os modelos de consentimento permanecem editáveis para a clínica completar antes da assinatura.
