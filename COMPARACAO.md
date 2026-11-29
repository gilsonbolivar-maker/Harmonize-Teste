# Comparação das versões Harmonize

| Módulo | A (Codex) | B (AI Studio) | Escolha |
|---|---|---|---|
| Agenda e calendário | Lista diária agrupada e calendário recolhível | Calendário em componente próprio com destaque de seleção | A no fluxo, B na apresentação |
| Marcação, conflitos, bloqueios, status e retorno | Horários livres, vinculação e RPC | Fluxo detalhado com verificação no cliente | A pelas garantias de concorrência |
| WhatsApp | Texto editável dentro dos detalhes | Compositor com destinatário e ação própria | B pela clareza do envio |
| Pacientes, ficha e anamnese | Busca, filtros, histórico, alertas e leitura da 003 | Alergias individualizadas | A pela compatibilidade, com perguntas de B |
| Termos e assinatura | Canvas, impressão e imagem com consentimentos separados | Canvas e gravação alternativa no prontuário | A no modelo, B na compatibilidade |
| Evolução | Linha do tempo com lotes, retornos e sessão em transação | Linha do tempo com gravação alternativa no prontuário | A na operação, B para registro básico sem migração |
| Fotos | Guia na câmera, comparação, compressão e URLs assinadas | Captura, classificação e comparação por ângulo | A pelo guia e pelo consentimento no banco |
| Mapa facial | Histórico por evolução, foto e revalidação de lotes ao copiar | SVG destacado, cores por produto e sugestão de região | A nos dados e coordenadas, com elementos visuais de B |
| Lotes e rastreabilidade | Baixa atômica com validade e pesquisa por lote | Registro e baixa em etapas | A pela atomicidade |
| Estoque | Lotes em linhas legadas, movimentos por RPC e lista de compras | Lotes em JSON e movimentos no cliente | A pela compatibilidade e pelo saldo protegido |
| Retornos | Prazos por serviço e vínculo com agenda | Lista com WhatsApp e ações de contato | A pelo vínculo e geração transacional |
| Financeiro e pacotes | Parcelas, desconto, venda e consumo transacionais | Interface detalhada, sessão abatida em chamada separada | A pela consistência |
| Relatórios | Barras CSS e CSV por tabela | Barras CSS com CSV em seções específicas | A pela cobertura de exportação |
| Catálogo e configurações | Complementos separados das tabelas legadas | Catálogo integrado com sugestões iniciais | A pelo reaproveitamento do esquema |
| Backup e LGPD | Exportação, impressão, dupla confirmação e auditoria | Exportação e anonimização em chamadas sucessivas | A pela auditoria e pela transação de anonimização |
| PWA e offline | Caminhos relativos, cache por conta e fila | Botão de instalação e guia iOS, cache por papel | A na infraestrutura, B na instalação |
| Papéis | Agenda restrita e projeções explícitas por RPC | Menu restrito, política de pacientes permite leitura da linha inteira | A pela proteção dos campos clínicos |

## Bugs e lacunas identificados

- A: a migração removia todas as políticas públicas das tabelas da clínica e só tornava o bucket privado se ele já existisse. Termos e evoluções ficavam indisponíveis antes da migração. Na evolução, a ausência de uma marcação selecionada podia ser interpretada como vínculo com um atendimento anterior.
- B: faltavam valores padrão do Supabase e os caminhos da PWA partiam da raiz. Havia conflito de peer do esbuild, o build pulava a verificação TypeScript e as telas entravam no mesmo bundle. Conflitos, débito de lotes e consumo de sessões eram tratados no cliente, com risco de gravação parcial. A política de pacientes expunha linhas completas à assistente.

## Base

A exige menos retrabalho. Já tem API compatível com a 003, telas sob demanda, projeções restritas à secretária e transações para os fluxos sensíveis. Da B entram melhorias de interação e a gravação compatível no prontuário.
