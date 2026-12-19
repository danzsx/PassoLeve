# Passo Leve

Um guia de estudos para concursos com a Cora, uma capivara. O projeto usa React, TypeScript e Vite. A versão local funciona sem conta. A pasta `dist` contém o aplicativo compilado.

## Primeiro acesso no Windows

1. Abra **Iniciar Passo Leve.cmd** e use [Passo Leve neste computador](http://127.0.0.1:4173/). Se o servidor já estiver ativo, o atalho abre a mesma instalação.
2. Escolha **Explorar um exemplo** para testar com dados fictícios. Saia do exemplo para começar de verdade.
3. Em **Importar meu histórico**, selecione o JSON do TotalControle 2.0.0. Revise as quantidades e os vínculos antes de confirmar. A importação preserva os registros já conhecidos pelos identificadores. O arquivo original fica intacto.
4. Abra **Plano → Ajustar plano** para escolher o tempo diário e o modo de estudo. **Hoje** mostra a próxima ação. Clique no nome do concurso para criar outro espaço ou alternar entre os existentes.
5. Use **Configurações → Exportar JSON** com frequência. Guarde a cópia fora da pasta do aplicativo. O arquivo contém anotações e imagens. Importar outra vez adiciona itens novos e preserva versões que já estão no aparelho.

Use sempre o mesmo navegador, perfil e endereço. Os registros locais ficam no IndexedDB desse perfil. Limpar os dados do site ou usar navegação privada pode apagar o histórico. O endereço local atende somente este computador. A sincronização entre aparelhos depende da instalação em HTTPS descrita abaixo.

## Do edital ao estudo

- **Criar meu concurso** aceita texto digitado, colado ou PDF. Indique as páginas do conteúdo programático, por exemplo `12-16, 20`. O app tenta reconhecer páginas com pouco texto usando OCR em português. Confira cargo, especialidade, matérias comuns e trechos com colunas na prévia. O reconhecimento pode errar. Ajuste os títulos e quebras de linha antes de salvar.
- Um exemplo de preenchimento manual é

```text
# Tecnologia da Informação
## Infraestrutura
Redes de computadores
Modelo OSI
# Português
Concordância verbal
```

- Cada linha simples é um tópico. Disciplinas e grupos organizam o edital. Para cadastrar apenas uma disciplina use uma linha com `#` e o nome. Também é possível acrescentar disciplinas e tópicos individualmente em **Plano**.
- **Trilha** segue o primeiro tópico pendente. **Ciclo** percorre blocos ponderados e avança quando a sessão do ciclo é salva. Peso zero retira uma disciplina da sequência. **Cronograma** repete horários por dia da semana. **Livre** permite escolher a disciplina e um tópico opcional. Em qualquer modo, registre com ou sem cronômetro.
- Clique no tópico para editar, concluir, reabrir ou mover. A transferência leva sessões, questões, erros e revisões para a disciplina de destino. Para consultar ou corrigir uma sessão abra **Progresso → Histórico**.
- **Cobertura** é a proporção de tópicos concluídos entre todos os tópicos do recorte. A primeira sessão inicia o tópico. A conclusão exige confirmação. **Aproveitamento** divide a soma dos acertos pela soma de questões. Registros do caderno não aumentam a contagem de questões.
- Em **Progresso**, alterne entre **Atividade** e **Questões**. A cobertura é atual. O intervalo afeta tempo e questões. Semana, mês, semestre e ano usam janelas móveis de 7, 30, 182 e 365 dias. No histórico longo, o mapa mostra as últimas 52 semanas e os totais abrangem todo o período.
- Na conversão do TotalControle, sessões puladas ficam preservadas fora das somas. Os totais de questões sem data de resolução entram em **Todo o histórico**. Os itens superados ficam separados. Registros ligados a disciplinas arquivadas são ignorados. Cartões colecionáveis e logs administrativos continuam no arquivo original.

## Cora e revisões

Na sessão, registre quantas questões resolveu e acertou. É opcional detalhar um ou mais erros, com correção, link e foto. Também é possível criar um cartão diretamente no **Caderno**. A primeira revisão fica para amanhã, com opção de reagendar. Tente responder, revele a correção e avalie sua lembrança. O agendador local usa ts-fsrs. Se dois dispositivos avaliarem a mesma rodada offline, a avaliação com maior dificuldade define o próximo intervalo. A outra fica no histórico como prática extra.

Os critérios de sugestão são heurísticas ajustáveis no código. Para comparar horários, a Cora procura o mesmo tópico e dificuldade em pelo menos três datas e 30 questões por turno. Requer uma diferença de 12 pontos percentuais e repetição em pelo menos dois terços dos dias de cada turno. Uma sugestão de reforço pode aparecer para tópico concluído com menos de 70% de aproveitamento em pelo menos 20 questões e dois dias no último mês. Os dados antigos sem horário de resolução não entram nessas comparações.

A instalação local oferece avisos do navegador com o app aberto e autorizado. A aba precisa conseguir executar a verificação dentro de dez minutos do horário escolhido. Aos domingos o resumo inclui a semana anterior. O segundo aviso depende de revisão pendente. O calendário de revisões fica disponível mesmo sem permissão de notificações.

## Desenvolvimento e verificação

Com Node.js 24 e npm, execute na raiz do projeto

```powershell
npm.cmd ci
npm.cmd run typecheck
npm.cmd test
npm.cmd run build
npm.cmd run preview -- --host 127.0.0.1 --port 4173 --strictPort
```

Para desenvolver, use `npm.cmd run dev`. A versão de produção registra o service worker e salva a interface, as fontes e os recursos de PDF e OCR no primeiro carregamento. Depois de uma atualização feche as abas abertas e reabra o app. O cronômetro em andamento fica no aparelho onde foi iniciado. As sessões finalizadas são sincronizáveis.

Com o preview ativo, Python, Playwright e Chrome, rode `python -X utf8 tests/fluxos.py`. O teste usa perfis temporários e grava capturas sintéticas em `.verificacao`. O argumento opcional adicional é o caminho do backup de validação com os totais esperados pelo teste. Para auditar outro arquivo sem persistir dados use `npm.cmd run auditbackup -- "caminho-do-arquivo.json"`.

Os testes SQL usam PGlite em memória, com papéis e tabelas simulados para Auth e Storage. Para checar as funções use `node_modules\.bin\deno.cmd check --node-modules-dir=none supabase/functions/avisos/index.ts supabase/functions/interpretar/index.ts`.

Para reproduzir o teste de dois navegadores em PowerShell, execute em um terminal separado e feche o terminal depois do teste. O servidor simulado usa dados fictícios em memória.

```powershell
$env:VITE_SUPABASE_URL='https://sync.invalid'
$env:VITE_SUPABASE_ANON_KEY='public-test'
node_modules\.bin\vite.cmd build --outDir .verificacao/cloud
python -X utf8 tests/sincronizacao.py
```

## Instalação web com sincronização

A instalação local não inclui credenciais nem publica dados. O procedimento abaixo é para quem administra a versão web.

1. Em um projeto Supabase dedicado, ative login por e-mail e senha e configure a URL do site e o retorno da confirmação de e-mail. Aplique uma vez [a migração](supabase/migrations/202612190001_passo_leve.sql). Ela cria tabelas, políticas por usuário, funções de gravação e um bucket privado para fotos. Use um projeto vazio para evitar conflitos com políticas existentes.
2. Copie `.env.example` para `.env.local`. Configure `VITE_SUPABASE_URL` e a chave pública de cliente em `VITE_SUPABASE_ANON_KEY`. Todas as variáveis com prefixo `VITE_` ficam visíveis no navegador. Chaves privadas ficam somente nos segredos do servidor.
3. Compile novamente e publique somente o conteúdo de `dist` na raiz de um domínio HTTPS. Abra esse mesmo endereço nos dois aparelhos e entre com a mesma conta. Para usar offline, aguarde o primeiro carregamento completo e a sincronização inicial. No celular, use a opção de instalação ou de adicionar à tela inicial do navegador.
4. Antes de usar dados reais, faça um ensaio com duas contas de teste. Valide isolamento de registros e fotos, alterações sem internet, retomada da sincronização e dois resultados diferentes para a mesma revisão. Confirme um único novo intervalo e as duas tentativas no histórico. Faça também uma exportação e restauração em perfil vazio.
5. Para migrar do endereço local ao domínio publicado, exporte o JSON no primeiro e importe-o na conta do segundo. **Copiar dados locais** serve para o mesmo endereço e perfil. Reabrir a página, retornar à janela ou recuperar a rede dispara uma tentativa de sincronização. Uma edição comum concorrente do mesmo registro usa a marca de tempo mais recente. Mantenha relógios automáticos nos aparelhos. Revisões são registros separados.
6. O armazenamento offline permanece no navegador após sair da conta. Use um perfil pessoal em aparelho de confiança. Para remover a cópia local confirme a sincronização, exporte um backup e limpe os dados do site.

### Web Push com o aplicativo fechado

- Gere um par VAPID para o serviço. Disponibilize a chave pública na compilação em `VITE_VAPID_PUBLIC_KEY`. Configure os segredos `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_CONTACT` (um endereço mailto válido) e `CRON_SECRET` no servidor. Use um segredo aleatório exclusivo para o agendador.
- Publique a função `avisos` com a configuração de [supabase/config.toml](supabase/config.toml). O acesso exige o segredo do agendador. Ative pg_cron e pg_net, guarde no Vault `pl_url` com a URL do projeto sem barra final e `pl_cron_secret` com o mesmo segredo. Aplique [cron.sql](supabase/cron.sql).
- Autorize os avisos em cada aparelho. O agendador escolhe um computador ativo nos últimos dois minutos e, na ausência dele, um celular autorizado. Sem destino elegível, consulte **Hoje**. O limite é de duas tentativas diárias por conta. Falhas de entrega e restrições do sistema operacional podem impedir a exibição. Teste com a tela bloqueada e o app encerrado antes de depender dos avisos.

### Ajuda opcional de IA

Publique `interpretar` e configure no servidor `APP_ORIGIN` com a origem HTTPS sem barra final, `AI_ENDPOINT` com a URL completa de chat completions compatível, `AI_MODEL` e `AI_KEY`. Informe o nome público do provedor em `VITE_AI_PROVIDER` e recompile. A função exige sessão autenticada e limita o uso a dez chamadas por hora por conta. Confira custos e tratamento de dados do provedor escolhido. Use a prévia editável para selecionar até 6.000 caracteres e autorize o trecho antes do envio. A rotina pedagógica, as estatísticas e o agendamento de revisões funcionam no aparelho.

## Referências

As duas imagens fornecidas orientaram o uso de superfícies suaves e do mapa de atividade. O [DayDream](https://github.com/suhanoir/day-dream-app) inspirou a hierarquia das prioridades diárias. O [Habit Tracker](https://github.com/jcortesdev/habit-tracker) inspirou o mapa filtrável. A identidade Sálvia combina Lora e Manrope, com ilustração própria da Cora.
