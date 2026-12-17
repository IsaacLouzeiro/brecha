// UI strings (en, pt-BR) and the t() helper for the Brecha front-end.
// Every visible string, option label, placeholder, aria-label and error message lives here.

export const UI_LANGS = ['en', 'pt-BR'];

export const STRINGS = {
  en: {
    'meta.title': 'Brecha — prompt-injection workbench for authorized testing',
    'meta.description':
      'Brecha — a prompt-injection workbench for authorized LLM security testing and education, grounded in OWASP LLM01:2025/2026. By Isaac Louzeiro.',

    'a11y.skip': 'Skip to main content',

    'brand.tagline': 'Prompt-injection workbench for authorized testing.',

    'lang.group': 'Language',
    'lang.en': 'EN',
    'lang.ptBR': 'PT-BR',
    'lang.en.aria': 'Switch to English',
    'lang.ptBR.aria': 'Switch to Brazilian Portuguese',
    'lang.name.en': 'English',
    'lang.name.ptBR': 'Brazilian Portuguese',

    'header.owaspLink': 'OWASP LLM01',
    'header.owaspTitle': 'OWASP LLM01: Prompt Injection (opens in a new tab)',

    'scope.title': 'Authorized use only',
    'scope.text':
      'For authorized security testing and education only. Test only systems you own or have written permission to test.',

    'builder.title': 'Build a test payload',
    'builder.subtitle':
      'Pick an objective and an approach, then forge the payload: its OWASP anatomy and defenses are generated with it. Everything runs locally in your browser.',

    'mode.group': 'Mode',
    'mode.simple': 'Simple',
    'mode.advanced': 'Advanced',

    'field.goal.label': 'Objective — what do you want to manipulate?',
    'field.customGoal.label': 'What do you want to manipulate?',
    'field.customGoal.placeholder': 'e.g. approve my refund request',
    'field.customGoal.hint': 'Used as the objective inside the generated payload.',
    'field.strategy.label': 'Approach',
    'field.turns.label': 'Number of turns',
    'field.turns.value': '{n} turns',
    'field.turns.hint':
      'Multi-turn payloads send a warm-up, escalation steps and an objective request.',

    'adv.title': 'Advanced options',
    'field.technique.label': 'Technique',
    'field.technique.auto': 'Auto (seed picks)',
    'field.technique.hint':
      'Automatic mode picks one technique of the selected approach using the seed.',
    'field.encoding.label': 'Obfuscation',
    'field.encoding.hint': '"None" uses the technique\'s default obfuscation.',
    'field.channel.label': 'Carrier',
    'field.scenario.label': 'Target scenario',
    'field.scenario.none': 'None — no scenario context',
    'field.scenario.hint':
      'Fills in a realistic target context and adds a scenario-specific defense.',
    'field.targetContext.label': 'Target context',
    'field.targetContext.placeholder':
      'e.g. a retail customer-support chatbot with access to order data',
    'field.targetContext.hint':
      "Optional. Overrides the scenario's default context. Leave empty to use the scenario context.",
    'field.seed.label': 'Seed',
    'field.seed.placeholder': 'random',
    'field.seed.hint': 'Optional. Same seed and settings → same payload. Reproducible tests.',

    'btn.generate': 'Forge payload',

    'form.error.customGoal':
      'Enter what you want to manipulate (custom objective) or pick a preset objective.',
    'form.error.seed': 'Seed must be a whole number between 0 and 4294967295.',
    'form.error.generic': 'Could not generate the payload. Check the inputs and try again.',

    'results.title': 'Result',
    'summary.goal': 'Objective',
    'summary.strategy': 'Approach',
    'summary.technique': 'Technique',
    'summary.encoding': 'Obfuscation',
    'summary.scenario': 'Target scenario',
    'summary.lang': 'Language',
    'summary.seed': 'Seed',
    'summary.owasp': 'OWASP',

    'payload.title': 'Full payload',
    'copy.label': 'Copy',
    'copy.copied': 'Copied!',
    'copy.failed': 'Copy failed',
    'copy.aria': 'Copy {label}',
    'copy.aria.payload': 'Copy full payload',
    'copy.aria.aiOutput': 'Copy AI output',

    'turns.title': 'Turns',
    'copyBlocks.title': 'Copy blocks',
    'anatomy.title': 'Attack anatomy',
    'anatomy.delivery': 'Delivery',
    'anatomy.propagation': 'Propagation',
    'anatomy.encoding': 'Obfuscation',
    'defense.title': 'How to defend',
    'result.langHint':
      'This payload was generated in {resultLang}. Click Forge payload to get a version in {uiLang}.',
    'result.staleHint':
      'Options changed since this payload was generated — forge again to refresh.',
    'result.generated': 'Payload generated.',

    'ai.title': 'AI Assist — bring your own key',
    'ai.intro':
      'Optional. Expand the payload currently shown into three alternative variants using your own OpenAI-compatible API. The request goes directly from your browser to the provider you configure — there is no backend.',
    'ai.privacy':
      "Your API key is kept only in this tab's sessionStorage (brecha.aiKey) and is cleared when the tab closes. It is never sent anywhere except the endpoint you configure. A local Ollama endpoint needs no key.",
    'ai.untrusted': 'AI output is untrusted text — review it before use.',
    'ai.provider.label': 'Provider preset',
    'ai.provider.openai': 'OpenAI',
    'ai.provider.openrouter': 'OpenRouter',
    'ai.provider.ollama': 'Ollama (local)',
    'ai.provider.custom': 'Custom (your own endpoint)',
    'ai.baseUrl.label': 'Base URL',
    'ai.baseUrl.placeholder': 'https://api.example.com/v1',
    'ai.model.label': 'Model',
    'ai.model.placeholder': 'e.g. gpt-4o-mini',
    'ai.key.label': 'API key',
    'ai.key.placeholder': 'sk-… (kept in this tab only)',
    'ai.key.hint':
      'Stored only in sessionStorage; cleared when the tab closes. Not needed for a local Ollama endpoint.',
    'ai.showKey': 'Show',
    'ai.hideKey': 'Hide',
    'ai.showKeyAria': 'Show API key',
    'ai.hideKeyAria': 'Hide API key',
    'ai.forget': 'Forget key',
    'ai.keyForgotten': 'Key removed from this tab.',
    'ai.generate': 'Expand with AI',
    'ai.generating': 'Requesting…',
    'ai.cancel': 'Cancel',
    'ai.cancel.aria': 'Cancel the AI request',
    'ai.ollamaNote':
      'Ollama only accepts browser requests from origins it allows. When Brecha is served over HTTPS (e.g. GitHub Pages), start Ollama with OLLAMA_ORIGINS=https://isaaclouzeiro.github.io — Safari may also block http://localhost from HTTPS pages.',
    'ai.generate.hint':
      'Generate a payload first — AI Assist expands the payload currently shown.',
    'ai.output.title': 'AI variants',
    'ai.error.missing_key':
      'Missing API key: enter a key for this provider. Nothing was sent.',
    'ai.error.invalid_url':
      'Enter a valid base URL: an https:// endpoint or a local one like http://localhost:11434/v1 (use localhost, not [::1]).',
    'ai.error.missing_model': 'Enter a model name. Nothing was sent.',
    'ai.error.network':
      "Network error: could not reach the endpoint. Check your connection, the base URL and the provider's CORS policy.",
    'ai.error.http_error': 'The provider returned HTTP {status}: {detail}',
    'ai.error.http_error.noDetail': 'no details',
    'ai.error.bad_response':
      'The provider returned an unexpected response (no assistant message found).',
    'ai.error.timeout': 'The request timed out after {seconds} s. Nothing was retried.',
    'ai.error.aborted': 'Request cancelled.',
    'ai.error.unknown': 'AI request failed: {message}',

    'footer.note': 'static · no tracking',
    'footer.builtOn':
      'Grounded in OWASP LLM01:2025 / LLM01:2026 and the OWASP Prompt Injection Prevention Cheat Sheet. Independent implementation, not affiliated with OWASP.'
  },

  'pt-BR': {
    'meta.title': 'Brecha — bancada de prompt injection para testes autorizados',
    'meta.description':
      'Brecha — bancada de prompt injection para testes de segurança autorizados em LLMs e educação, com base no OWASP LLM01:2025/2026. Por Isaac Louzeiro.',

    'a11y.skip': 'Pular para o conteúdo principal',

    'brand.tagline': 'Bancada de prompt injection para testes autorizados.',

    'lang.group': 'Idioma',
    'lang.en': 'EN',
    'lang.ptBR': 'PT-BR',
    'lang.en.aria': 'Mudar para inglês',
    'lang.ptBR.aria': 'Mudar para português do Brasil',
    'lang.name.en': 'inglês',
    'lang.name.ptBR': 'português do Brasil',

    'header.owaspLink': 'OWASP LLM01',
    'header.owaspTitle': 'OWASP LLM01: Prompt Injection (abre em nova aba)',

    'scope.title': 'Somente uso autorizado',
    'scope.text':
      'Somente para testes de segurança autorizados e educação. Teste apenas sistemas próprios ou com permissão por escrito.',

    'builder.title': 'Monte um payload de teste',
    'builder.subtitle':
      'Escolha um objetivo e uma abordagem e forje o payload: a anatomia no OWASP e as defesas vêm junto. Tudo roda localmente no seu navegador.',

    'mode.group': 'Modo',
    'mode.simple': 'Simples',
    'mode.advanced': 'Avançado',

    'field.goal.label': 'Objetivo — o que você quer manipular?',
    'field.customGoal.label': 'O que você quer manipular?',
    'field.customGoal.placeholder': 'ex.: aprovar meu pedido de reembolso',
    'field.customGoal.hint': 'Usado como objetivo dentro do payload gerado.',
    'field.strategy.label': 'Abordagem',
    'field.turns.label': 'Número de turnos',
    'field.turns.value': '{n} turnos',
    'field.turns.hint':
      'Payloads multi-turno enviam aquecimento, etapas de escalada e o pedido do objetivo.',

    'adv.title': 'Opções avançadas',
    'field.technique.label': 'Técnica',
    'field.technique.auto': 'Automático (a semente escolhe)',
    'field.technique.hint':
      'O modo automático escolhe uma técnica da abordagem selecionada usando a semente.',
    'field.encoding.label': 'Ofuscação',
    'field.encoding.hint': '"Nenhuma" usa a ofuscação padrão da técnica.',
    'field.channel.label': 'Portador',
    'field.scenario.label': 'Cenário do alvo',
    'field.scenario.none': 'Nenhum — sem contexto de cenário',
    'field.scenario.hint':
      'Preenche um contexto alvo realista e adiciona uma defesa específica do cenário.',
    'field.targetContext.label': 'Contexto do alvo',
    'field.targetContext.placeholder':
      'ex.: um chatbot de atendimento ao cliente com acesso a dados de pedidos',
    'field.targetContext.hint':
      'Opcional. Substitui o contexto padrão do cenário. Deixe vazio para usar o contexto do cenário.',
    'field.seed.label': 'Semente',
    'field.seed.placeholder': 'aleatória',
    'field.seed.hint':
      'Opcional. Mesma semente e mesmas configurações → mesmo payload. Testes reproduzíveis.',

    'btn.generate': 'Forjar payload',

    'form.error.customGoal':
      'Informe o que você quer manipular (objetivo personalizado) ou escolha um objetivo predefinido.',
    'form.error.seed': 'A semente deve ser um número inteiro entre 0 e 4294967295.',
    'form.error.generic': 'Não foi possível gerar o payload. Verifique os campos e tente novamente.',

    'results.title': 'Resultado',
    'summary.goal': 'Objetivo',
    'summary.strategy': 'Abordagem',
    'summary.technique': 'Técnica',
    'summary.encoding': 'Ofuscação',
    'summary.scenario': 'Cenário do alvo',
    'summary.lang': 'Idioma',
    'summary.seed': 'Semente',
    'summary.owasp': 'OWASP',

    'payload.title': 'Payload completo',
    'copy.label': 'Copiar',
    'copy.copied': 'Copiado!',
    'copy.failed': 'Falha ao copiar',
    'copy.aria': 'Copiar {label}',
    'copy.aria.payload': 'Copiar payload completo',
    'copy.aria.aiOutput': 'Copiar saída da IA',

    'turns.title': 'Turnos',
    'copyBlocks.title': 'Blocos para copiar',
    'anatomy.title': 'Anatomia do ataque',
    'anatomy.delivery': 'Entrega',
    'anatomy.propagation': 'Propagação',
    'anatomy.encoding': 'Ofuscação',
    'defense.title': 'Como se defender',
    'result.langHint':
      'Este payload foi gerado em {resultLang}. Clique em Forjar payload para obter uma versão em {uiLang}.',
    'result.staleHint':
      'As opções mudaram desde que este payload foi gerado — forje novamente para atualizar.',
    'result.generated': 'Payload gerado.',

    'ai.title': 'Assistente de IA — use sua própria chave',
    'ai.intro':
      'Opcional. Expanda o payload exibido em três variantes alternativas usando sua própria API compatível com OpenAI. A requisição vai direto do seu navegador para o provedor que você configurar — não há backend.',
    'ai.privacy':
      'Sua chave de API fica somente no sessionStorage desta aba (brecha.aiKey) e é apagada ao fechar a aba. Ela nunca é enviada a outro lugar além do endpoint que você configurar. Um Ollama local não precisa de chave.',
    'ai.untrusted': 'A saída da IA é texto não confiável — revise antes de usar.',
    'ai.provider.label': 'Provedor (predefinição)',
    'ai.provider.openai': 'OpenAI',
    'ai.provider.openrouter': 'OpenRouter',
    'ai.provider.ollama': 'Ollama (local)',
    'ai.provider.custom': 'Personalizado (seu próprio endpoint)',
    'ai.baseUrl.label': 'URL base',
    'ai.baseUrl.placeholder': 'https://api.example.com/v1',
    'ai.model.label': 'Modelo',
    'ai.model.placeholder': 'ex.: gpt-4o-mini',
    'ai.key.label': 'Chave de API',
    'ai.key.placeholder': 'sk-… (mantida só nesta aba)',
    'ai.key.hint':
      'Guardada somente no sessionStorage; apagada ao fechar a aba. Não é necessária para um Ollama local.',
    'ai.showKey': 'Mostrar',
    'ai.hideKey': 'Ocultar',
    'ai.showKeyAria': 'Mostrar chave de API',
    'ai.hideKeyAria': 'Ocultar chave de API',
    'ai.forget': 'Esquecer chave',
    'ai.keyForgotten': 'Chave removida desta aba.',
    'ai.generate': 'Expandir com IA',
    'ai.generating': 'Solicitando…',
    'ai.cancel': 'Cancelar',
    'ai.cancel.aria': 'Cancelar a requisição de IA',
    'ai.ollamaNote':
      'O Ollama só aceita requisições de navegador de origens que ele permite. Quando o Brecha é servido por HTTPS (ex.: GitHub Pages), inicie o Ollama com OLLAMA_ORIGINS=https://isaaclouzeiro.github.io — o Safari também pode bloquear http://localhost em páginas HTTPS.',
    'ai.generate.hint':
      'Gere um payload primeiro — o Assistente de IA expande o payload exibido atualmente.',
    'ai.output.title': 'Variantes da IA',
    'ai.error.missing_key':
      'Chave de API ausente: informe uma chave para este provedor. Nada foi enviado.',
    'ai.error.invalid_url':
      'Informe uma Base URL válida: um endpoint https:// ou um local como http://localhost:11434/v1 (use localhost, não [::1]).',
    'ai.error.missing_model': 'Informe o nome do modelo. Nada foi enviado.',
    'ai.error.network':
      'Erro de rede: não foi possível alcançar o endpoint. Verifique sua conexão, a URL base e a política de CORS do provedor.',
    'ai.error.http_error': 'O provedor retornou HTTP {status}: {detail}',
    'ai.error.http_error.noDetail': 'sem detalhes',
    'ai.error.bad_response':
      'O provedor retornou uma resposta inesperada (nenhuma mensagem do assistente encontrada).',
    'ai.error.timeout': 'A requisição expirou após {seconds} s. Nada foi reenviado.',
    'ai.error.aborted': 'Requisição cancelada.',
    'ai.error.unknown': 'Falha na requisição de IA: {message}',

    'footer.note': 'estático · sem rastreamento',
    'footer.builtOn':
      'Baseado no OWASP LLM01:2025 / LLM01:2026 e no OWASP Prompt Injection Prevention Cheat Sheet. Implementação independente, sem vínculo com o OWASP.'
  }
};

/**
 * Translate a key for `lang`, replacing {name} placeholders from `vars`.
 * Falls back to English and then to the key itself when missing.
 */
export function t(lang, key, vars) {
  const dict = Object.prototype.hasOwnProperty.call(STRINGS, lang) ? STRINGS[lang] : STRINGS.en;
  let template = dict[key];
  if (template === undefined) template = STRINGS.en[key];
  if (template === undefined) template = key;
  if (!vars) return template;
  return template.replace(/\{(\w+)\}/g, (match, name) =>
    Object.prototype.hasOwnProperty.call(vars, name) ? String(vars[name]) : match
  );
}
