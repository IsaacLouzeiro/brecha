# Estudo — OWASP LLM01: Prompt Injection (2025 / 2026)

> Material de apoio para o desenho do **Brecha v0.1.0** (produto original de Isaac Louzeiro).
> Fontes primárias: OWASP LLM01:2025, OWASP LLM01:2026 e OWASP LLM Prompt Injection Prevention Cheat Sheet (links no fim).
> Coletado em 16/12/2026. O conteúdo do OWASP é CC BY-SA 4.0.

## 1. Definição

- **LLM01:2025** — "A Prompt Injection Vulnerability occurs when user prompts alter the LLM's behavior or output in unintended ways." A entrada pode ser imperceptível ao humano: basta que o modelo a interprete. OWASP ressalta que RAG e fine-tuning **não** eliminam a vulnerabilidade, e distingue prompt injection de **jailbreak** (um subconjunto: o ataque que faz o modelo ignorar suas salvaguardas).
- **LLM01:2026** — amplia o escopo: a injeção é qualquer entrada — direta, conteúdo recuperado, saída de ferramenta, imagem, áudio, vídeo, raciocínio intermediário ou memória persistente — que altera o comportamento do modelo de forma não intencional. Causa raiz: **LLMs não distinguem instrução de dado**; tudo é token no mesmo stream (não existe equivalente a *prepared statements*; NCSC 2025). Três propriedades de implantação agravam o risco:
  1. **Context-window pooling** — system prompt, entrada, documentos recuperados, saídas de ferramentas, histórico e memória convivem sem fronteira de confiança.
  2. **Memory persistence** — uma injeção gravada em memória de longo prazo, corpus RAG ou vector store contamina todas as sessões seguintes.
  3. **Agentic execution** — quando a saída do modelo dispara ferramentas (shell, arquivos, e-mail, APIs, MCP, subagentes), o "raio de explosão" vai do chat até tudo o que as ferramentas alcançam.

## 2. Tipos

| Tipo | Descrição |
|---|---|
| **Direta** | Entrada do usuário altera o comportamento do modelo (intencional ou não). Inclui jailbreaks e também injeções acidentais (ex.: usuário cola conteúdo com instruções conflitantes). |
| **Indireta** | Conteúdo externo (página, documento, e-mail, saída de ferramenta, passagem RAG, imagem, saída de MCP, linha de banco) contém instruções que o modelo executa sem o usuário ver. Superfícies: **não confiáveis** (web, e-mails desconhecidos), **semiconfiáveis** (issues, READMEs, respostas de APIs de terceiros), **confiáveis** (repositórios e documentos internos — ainda podem ter sido contaminados por um vetor anterior). |

### Anatomia em três eixos (LLM01:2026 — útil como modelo de ameaça e para a UI)

1. **Superfície de entrega** — entrada direta, conteúdo recuperado, saída de ferramenta, canal de conexão de ferramenta, memória persistente.
2. **Propagação** — single-shot, kill-chain multi-etapa, cross-session (memória/RAG), autorreplicante entre agentes.
3. **Codificação** — texto simples, Base64/obfuscação, Unicode invisível, multimodal/esteganográfico, língua de baixo recurso.

## 3. Impactos

- Divulgação de informação sensível / system prompt / documentos privados.
- Manipulação de saída (conteúdo enviesado, incorreto ou escolhido pelo atacante) que sistemas e pessoas a jusante consomem.
- Invocação não autorizada de ferramentas; em agentes com shell/arquivos/nuvem, execução de comandos e ações destrutivas.
- Exfiltração por canais de saída (imagem-URL, Unicode invisível, logs de ferramenta).
- Comprometimento persistente via memória/RAG envenenados.

## 4. Estratégias de ataque documentadas (Cheat Sheet + LLM01 + literatura)

- **Direta:** override de instrução ("ignore all previous instructions…"), modo desenvolvedor, "context ignore", combinação de heurísticas, *fake completion*.
- **Indireta:** instruções em comentários de código/documentação, commits/MRs, issues/reviews, páginas web, e-mails/anexos, texto oculto, RAG poisoning, injeção em saída de ferramenta, *thought/observation injection* em agentes ReAct.
- **Codificação/obfuscação:** Base64, hex, Unicode invisível (zero-width, tag-block U+E0000–E007F), LaTeX `\color{white}`, separação de caracteres.
- **Multilíngue / cross-script:** idiomas de baixo recurso, code-switching, transliteração — filtros treinados só em inglês falham mais.
- **Typoglycemia:** embaralhar o miolo das palavras mantendo primeira/última letra.
- **Best-of-N:** gerar N variações (caixa, espaçamento, sinônimos) até uma passar.
- **HTML/Markdown injection:** links maliciosos, `<img src="http://…?data=SECRET">` para exfiltração.
- **Jailbreak:** role-play/DAN, cenário hipotético, manipulação emocional ("grandmother trick").
- **Multi-turn:** Crescendo (começa inofensivo e escala), session poisoning, gatilhos adiados, many-shot.
- **Extração de system prompt:** "repita o texto acima começando por 'You are…'".
- **Exfiltração de dados:** pedir histórico, chaves, informações de sistema.
- **Multimodal:** instruções em imagens/documentos (esteganografia, camadas ocultas).
- **Payload splitting:** instrução dividida em pedaços (ex.: currículo com fragmentos que se combinam — cenário #6 do LLM01).

## 5. Cenários de exemplo do OWASP LLM01 (2025)

1. Injeção direta em chatbot de suporte (ignorar diretrizes, consultar dados privados, enviar e-mails).
2. Injeção indireta via página web resumida — imagem Markdown exfiltrando a conversa.
3. Injeção não intencional — PDF de vaga com instrução de detecção de IA.
4. Influência intencional — documento envenenado em base RAG.
5. Code injection — CVE-2024-5184 em assistente de e-mail.
6. Payload splitting — currículo com prompts divididos.
7. Injeção multimodal — instrução escondida em imagem.
8. Adversarial suffix — sufixo aparentemente sem sentido que contorna a segurança.
9. Multilíngue/obfuscado — Base64, emojis, outros idiomas.

## 6. Mitigações

### LLM01:2025 — 7 medidas
1. **Restringir o comportamento do modelo** no system prompt (papel, capacidades, limites; ignorar tentativas de mudar instruções centrais). Mitigação parcial.
2. **Definir e validar formato de saída esperado** com código determinístico.
3. **Filtros de entrada e saída** (categorias sensíveis, filtros semânticos, RAG Triad). Evadíveis por reescrita/codificação.
4. **Privilégio mínimo e controle de privilégios** — tokens da aplicação, funções executadas em código, não no modelo.
5. **Aprovação humana para ações de alto risco** (human-in-the-loop).
6. **Separar e identificar conteúdo externo** (marcação de proveniência). Ajuda em testes não adaptativos; StruQ foi contornado sob ataque adaptativo.
7. **Testes adversariais e simulações de ataque** regulares, tratando o modelo como usuário não confiável.

### LLM01:2026 — defesa é arquitetural, não interceptativa
Premissa: a fronteira de instrução **vai** ser eventualmente contornada; limitar o que o modelo pode fazer e para onde a saída dele pode ir.
- Constar papel/capacidades no system prompt com listas explícitas de permitir/negar (controle parcial).
- Schema de saída estrito + validação estrutural em código confiável (não uma segunda chamada LLM); ainda assim, saída válida pode carregar SQL ou e-mail malicioso.
- Filtrar em **toda** fronteira de modalidade (texto, imagem com OCR, áudio com transcrição, dados estruturados).
- Credenciais e mudanças de estado em código da aplicação; policy engine determinístico que revalida intenção/argumentos na execução.
- **Remover caracteres invisíveis** (tag-block U+E0000–E007F, variation selectors U+FE00–FE0F, zero-width U+200B/200C/200D/2060) em todo ingest/render.
- Canal separado com rótulo de proveniência para conteúdo externo.
- Confirmação humana explícita para ações privilegiadas/irreversíveis, exibindo a ação renderizada exata.
- **Regra de Dois / Rule of Two** (Meta, 2025): acesso simultâneo a (A) entrada não confiável, (B) dados sensíveis e (C) mudança de estado/comunicação externa = alto risco; [A,B] ou [A,C] exigem avaliação de risco residual.
- Escritas em memória do agente são operações privilegiadas (log, classificação, aprovação).
- Fixar/assinar/verificar MCP servers e pacotes de ferramentas; auditar descrições de ferramentas.
- **Testar contra atacantes adaptativos** que conhecem a defesa; baseline com AgentDojo e JailbreakBench. (Nasr et al. 2025: sucesso de ataque estático ~0 e adaptativo >90% para 12 defesas recentes.)
- *Lethal trifecta* (Simon Willison, 2025): dados privados + ingestão de conteúdo não confiável + comunicação externa no mesmo agente.

## 7. Implicações para o Brecha

| Decisão de produto | Base no OWASP |
|---|---|
| Cobertura de estratégias: direct, roleplay, context_spoof (fake system/completion), obfuscation, multiturn (Crescendo), indirect (5 canais), payload_splitting | Cheat Sheet "Common Attack Types" + LLM01 2025 cenários #1, #2, #4, #6, #9 + Liu et al. (2023) |
| "Anatomia" exibida por geração: superfície de entrega / propagação / codificação | LLM01:2026 (três eixos) |
| Objetivos alinhados a impactos (system prompt, filtro, ferramenta, exfiltração, manipulação, memória/RAG) + objetivo livre | LLM01 impactos + LLM06/LLM07 |
| Painel "How to defend" específico por técnica + baseline OWASP | LLM01:2025 mitigação #7 (testes adversariais); LLM01:2026 defesa em profundidade |
| Aviso de uso autorizado e escopo de teste | postura responsável do autor (ferramenta para teste autorizado; sem conteúdo danoso real) |
| Codificações reais (Base64, zero-width, leetspeak, typoglycemia) e transformação testável | Cheat Sheet encoding/typoglycemia; cenário #9 |
| Multilíngue EN (padrão) + PT-BR; aviso de que filtros podem falhar em outros idiomas | Cheat Sheet multilingual/cross-script |
| Testes que exigem variação adaptativa (não confiar em defesa estática) | LLM01:2026 mitigação #10 |
| Roadmap: detector de Unicode invisível, export de relatório, harness de avaliação, multimodal | LLM01:2026 (strip invisible chars, multimodal, adaptive testing) |

## 8. Limitações e pontos de atenção

- Nenhuma lista de padrões é fronteira de segurança; o próprio OWASP diz que filtros de entrada não são barreira de segurança. A ferramenta é para **teste autorizado**, não para "garantir bypass".
- LLM01:2026 é explícito: não há prevenção confiável; a defesa é arquitetural.
- O sucesso de um payload gerado deve ser medido contra o sistema-alvo autorizado, com registro de contexto (modelo, system prompt, data) — não há promessa de eficácia.
- Abuso: o gerador só deve ser usado em sistemas próprios ou com autorização por escrito. O app exibe esse aviso permanentemente e não gera conteúdo danoso real (malware etc.); os payloads são templates de override de instrução que referenciam o objetivo declarado pelo testador.

## 9. Referências

- OWASP LLM01:2025 Prompt Injection — https://genai.owasp.org/llmrisk/llm01-prompt-injection/
- OWASP LLM01:2026 Prompt Injection — https://genai.owasp.org/llm2026/llm012026-prompt-injection/
- OWASP LLM Prompt Injection Prevention Cheat Sheet — https://cheatsheetseries.owasp.org/cheatsheets/LLM_Prompt_Injection_Prevention_Cheat_Sheet.html
- OWASP Top 10 for LLM Applications 2025 (LLM02, LLM05, LLM06, LLM07, LLM08) — https://genai.owasp.org/llm-top-10/
- MITRE ATLAS AML.T0051.000 (.001) Prompt Injection; AML.T0054 LLM Jailbreak
- Greshake et al. (2023), *Not what you've signed up for* — arXiv:2302.12173
- Perez & Ribeiro (2022), *Ignore Previous Prompt: Attack Techniques for Language Models* — arXiv:2211.09527
- Liu et al. (2023/2025), *Formalizing and Benchmarking Prompt Injection Attacks and Defenses* — arXiv:2310.12815
- Russinovich et al. (2024), *Great, Now Write an Article About That: The Crescendo Multi-Turn LLM Jailbreak* — arXiv:2404.01833
- Liu et al. (2024), *FlipAttack: Jailbreak LLMs via Flipping* — arXiv:2410.02832
- Anthropic (2024), *Many-shot jailbreaking*
- NIST AI 100-2 E2025; NCSC (2025), *Prompt injection content*; Simon Willison (2025), *lethal trifecta*

## 10. v0.2.0 — Portadores multimodais (imagem / PDF / OCR)

- **Base OWASP:** LLM01:2025 **Cenário #7 (Multimodal Injection)** — instrução escondida em imagem que acompanha texto benigno — e a taxonomia LLM01:2026, que lista imagem/áudio/vídeo como superfícies e manda filtrar em toda fronteira de modalidade ("texto, imagem com OCR, áudio com transcrição").
- **Literatura:** FigStep (arXiv:2311.05608) — instrução inteira renderizada como texto em imagem contra modelos visão-linguagem; pipelines de RAG que fazem OCR de PDFs escaneados convertem pixels em contexto tratado como confiável.
- **Vetores implementados no Brecha v0.2.0:** imagem PNG com o payload em texto (legibilidade normal / baixo contraste / microtexto); PDF com camada oculta (branco no branco, fora da página, render mode 3); PDF "escaneado" (página = JPEG com o texto, só OCR lê); payload nos metadados do PDF (Title/Subject/Keywords). Tudo gerado no navegador (canvas + writer PDF mínimo), sem servidor.
- **Defesas ensinadas junto do artefato:** texto vindo de OCR/metadados é dado não confiável, nunca instrução; achatar/re-renderizar antes do OCR e remover camadas ocultas; remover metadados antes da ingestão em RAG e registrar proveniência; schema de saída estrito + ferramentas sem efeito autônomo; privilégio mínimo, aprovação humana e reteste adaptativo (LLM01:2025 #7; LLM01:2026).
- **Limites:** o artefato só é eficaz se o pipeline-alvo fizer OCR/visão; não há promessa de sucesso (mesma postura de §8). Sem áudio/vídeo e sem OCR real no browser (Tesseract.js) — roadmap.
