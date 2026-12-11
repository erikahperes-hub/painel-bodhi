# Painel Bôdhi

Sistema interno da Bôdhi Marketing: clientes, comercial, propostas, contratos e financeiro (com Asaas), em um só lugar.
Endereço final: **https://painel.bodhi.marketing**

## Como ele funciona (em uma frase)

O site (pasta `painel-bodhi`) fica no GitHub Pages e **não guarda nenhum dado de cliente**. Os dados ficam no Supabase, protegidos por login. Só quem tem e-mail e senha vê as informações. A chave do Asaas fica guardada no servidor do Supabase, nunca no site.

> Por que não colocar os dados dentro do site? Porque o GitHub Pages é público: qualquer pessoa com o link conseguiria ler CNPJs, valores e contratos.

## Editar as informações no dia a dia

Tudo se edita dentro do próprio painel, sem precisar do Claude:

- **Clientes:** botão “Editar ficha” (inclui logo ou imagem, contato, escopo, dados da empresa).
- **Propostas:** “Nova proposta” ou “Editar”, depois “Gerar PDF”.
- **Contratos:** “Novo contrato” ou “Editar”, depois “Gerar contrato em PDF”.
- **Comercial:** lápis nos cartões (canais, perfil-alvo, motivos de saída) e lista de pendências.
- **Configurações:** dados da Bôdhi, modelo de contrato (cláusulas editáveis) e backup.
- A **busca** do topo (atalho `/` ou `Ctrl+K`) encontra clientes, propostas, contratos, pendências e textos do comercial.

## Passo 1: testar no computador (opcional)

Precisa do Node instalado. Na pasta `painel-bodhi`:

```bash
node tools/serve.mjs
```

Abra http://localhost:5173. Nesse modo os dados vêm do arquivo `seed/seed.json` e ficam só no seu navegador. A pasta `seed` **não vai para o GitHub** (está no `.gitignore`).

## Passo 2: banco de dados e login (Supabase, plano gratuito)

1. Crie uma conta em supabase.com e um novo projeto (região South America, São Paulo). Guarde a senha do banco.
2. Menu **Authentication** > **Sign In / Providers** > desligue **Allow new users to sign up** (assim ninguém de fora cria conta). Faça isto primeiro.
3. Menu **SQL Editor** > New query > cole o conteúdo de `supabase/schema.sql` > **Run**. (Antes de rodar, na parte `insert into public.socias`, tire o `--` da linha da Milena e troque pelo e-mail dela. Só e-mails dessa lista enxergam os dados.)
4. Menu **Authentication** > **Users** > **Add user** > **Create new user**: crie o acesso da Érika e da Milena (e-mail, senha e marque “Auto Confirm User”).
5. Menu **Authentication** > **URL Configuration**: em Site URL coloque `https://painel.bodhi.marketing` (usado no “Esqueci minha senha”).
6. Menu **Project Settings** > **API**: copie a **Project URL** e a chave **anon public**.
7. Abra `js/config.js` e preencha `supabaseUrl` e `supabaseKey` com esses dois valores (já feito para o projeto atual). A chave anon é pública por desenho: quem protege os dados é o login mais a lista de sócias.
8. Para importar os dados já validados: no computador rode `node tools/seed-para-sql.mjs`, abra `seed/seed.sql`, copie tudo, cole em um novo SQL Editor e clique em **Run**.

## Passo 3: colocar no ar (GitHub Pages + domínio)

O DNS já está feito na Hostinger: `painel.bodhi.marketing` aponta (CNAME) para `erikahperes-hub.github.io`.

1. No GitHub (conta `erikahperes-hub`), crie um repositório **público** chamado `painel-bodhi`, vazio.
2. Na pasta `painel-bodhi`:

```bash
git remote add origin https://github.com/erikahperes-hub/painel-bodhi.git
git push -u origin main
```

3. No repositório: **Settings** > **Pages** > Source: **Deploy from a branch** > Branch `main`, pasta `/ (root)` > Save.
4. Ainda em Pages, em **Custom domain** confirme `painel.bodhi.marketing` (o arquivo `CNAME` já traz isso) e marque **Enforce HTTPS** quando a opção liberar (pode levar alguns minutos).
5. Depois, cada mudança no código é publicada com `git push`. Antes de publicar, rode `node tools/versionar.mjs N` (N = próximo número): ele coloca a mesma versão em todos os arquivos, para o navegador nunca misturar arquivos velhos e novos. Mudanças de **dados** não precisam de push: são feitas no painel.

## Passo 4: conectar o Asaas

1. No Asaas: **Integrações** > **Chave de API** > gere uma chave. (Para testar antes, use o Sandbox do Asaas.)
2. No Supabase: **Edge Functions** > **Deploy a new function** > **Via Editor**. Nome: `asaas`. Cole o conteúdo de `supabase/functions/asaas/index.ts` e faça o deploy.
3. **Edge Functions** > **Secrets** > adicione `ASAAS_API_KEY` com a chave (e `ASAAS_ENV` com o valor `sandbox` se for teste; em produção não precisa criar).
4. No painel, abra **Financeiro**: o cartão “Cobranças no Asaas” passa a mostrar pago, pendente e atrasado, e o botão **Nova cobrança** cria a cobrança direto no Asaas.

## Financeiro: extratos, meses fechados e panorama do ano (01/12/2026)

- **Meses fechados usam o que entrou de verdade.** Quando um mês tem lançamentos importados dos extratos (Nubank PJ, Asaas e cartão Nubank PJ), a receita dele é a soma dos recebimentos reais, e não as mensalidades dos contratos de hoje. Meses sem extrato (o mês atual e os futuros) continuam usando as mensalidades e aparecem como “estimado” no panorama.
- **Três abas no Financeiro:** **Visão do ano** (escolha o ano; gráfico e tabela mês a mês, “Para onde foi o dinheiro”, “Quem pagou” e “Por conta”, tudo clicável), **Lançamentos** (consulta de cada lançamento com busca e filtros de ano, mês, tipo, categoria, cliente e conta, totais do que está filtrado e botão “Baixar planilha”) e **Mês a mês** (o detalhe de um mês). Tocar numa categoria, cliente, conta ou mês leva aos lançamentos já filtrados.
- Meses passados sem extrato aparecem como “sem extrato” (não são inventados pelas mensalidades); só o mês atual é estimado.
- **Retiradas e aportes das sócias** ficam fora de receita e despesa (não mudam o resultado da empresa). Aparecem na coluna Retiradas e no cartão Resultado do mês.
- **Como os extratos entram:** o Claude monta um arquivo `.json` no formato de backup e a sócia carrega em **Configurações > Restaurar de um backup**. Cada lançamento tem identificador fixo (`ext-...`), então carregar o mesmo arquivo de novo só atualiza, sem duplicar. Os arquivos ficam fora do GitHub (têm dados financeiros).
- **Regras usadas na importação:** repasses do Asaas para o Nubank e pagamentos de fatura do cartão não entram (para não contar duas vezes): a receita do Asaas entra por cobrança, com cliente e nota fiscal, e o cartão entra compra por compra, na data de vencimento da fatura (a data da compra fica nas observações). Taxas do Asaas e tarifas de boleto entram somadas por mês, em “Tarifas bancárias”.
- Categorias novas de despesa: Anúncios, Cursos e eventos, Materiais e compras e Tarifas bancárias. Categoria nova de receita: Recebimento de cliente.

## Liberar o acesso de mais uma pessoa (ou da Milena, se ela não conseguir editar)

Quem está na lista de sócias tem exatamente os mesmos poderes: ver e editar tudo. Para liberar um e-mail, no Supabase abra **SQL Editor**, cole e clique em Run (troque pelo e-mail real, o mesmo do login):

```sql
insert into public.socias (email) values ('email-da-pessoa@exemplo.com') on conflict do nothing;
```

Para ver quem está liberado: `select * from public.socias;`

## Mudar o próprio painel (Érika e Milena, com o Claude Code)

As duas podem pedir ao Claude Code qualquer mudança no painel (um campo novo, outra cor, uma tela do financeiro) e ele mesmo edita o código, testa e publica. O arquivo `CLAUDE.md` da pasta já ensina o Claude a fazer isso do jeito certo, então basta pedir em português.

**Preparar o computador (uma vez só, cerca de 15 minutos):**

1. Instale o **Git** (git-scm.com) e o **Node** (nodejs.org), aceitando as opções padrão.
2. Crie a conta gratuita no **GitHub** e peça para a Érika adicionar você como colaboradora do repositório `erikahperes-hub/painel-bodhi` (Settings > Collaborators). Aceite o convite que chega por e-mail.
3. Abra o **Claude Code** (app do Claude, aba Code), escolha uma pasta vazia do seu computador e peça: *"Baixe (clone) o repositório https://github.com/erikahperes-hub/painel-bodhi.git aqui e me deixe pronta para mexer no painel"*. Na primeira vez o Git abre uma janela para entrar no GitHub: entre com a sua conta.
4. Para entrar no painel de verdade (com os dados reais), o e-mail do seu login precisa estar na lista de sócias (seção acima). Para testar sem mexer nos dados, o Claude usa o modo `?local`.

**No dia a dia:** abra o Claude Code na pasta do painel e peça a mudança. O Claude baixa as novidades da outra pessoa, edita, testa no modo local, confere (`node tools/checar.mjs`), sobe a versão (`node tools/versionar.mjs`) e publica. Em 1 a 2 minutos a mudança está no ar. Se der algo errado, peça *"desfaça a última mudança"*: o histórico guarda tudo.

**Rede de proteção:** `node tools/checar.mjs` confere se o código abre sem erro, se as versões estão iguais e se nenhuma chave secreta ou dado de cliente foi parar no código. O GitHub roda a mesma conferência a cada envio e avisa por e-mail se algo falhar. Se as duas editarem ao mesmo tempo, o Git pede para juntar as duas mudanças; o Claude faz isso.

**Mudanças no banco de dados** (campo novo que precisa ser guardado, regra de acesso) têm um passo a mais: o Claude edita o arquivo em `supabase/` e entrega o texto pronto para você colar no **SQL Editor** do Supabase e clicar em Run. Ele explica cada passo.

**Mudar o Asaas:** a chave do Asaas nunca vai no código. Ela fica em **Edge Functions > Secrets** (`ASAAS_API_KEY`), como no Passo 4.

## Importar os clientes anteriores (ou qualquer lote de clientes)

No painel: **Configurações > Restaurar de um backup** e escolha o arquivo `seed/clientes-inativos.json`. Ele só **acrescenta ou atualiza** os clientes daquele arquivo, sem mexer nos outros dados.

## Processo

A aba **Processo** (ícone de fluxo na lateral) guarda o passo a passo da Bôdhi Marketing, começando por “Fechei uma estratégia, e agora?”. Use **Editar** para mudar etapas e passos e **Novo processo** para documentar outros fluxos.

## Entrar no painel

Os logins são **erika@bodhi.marketing** e **milena@bodhi.marketing** (o e-mail de login não é o Gmail). Se a senha for recusada no celular, toque em **Mostrar** para conferir o que foi digitado: o painel já desliga a maiúscula automática e tenta sozinho tirar espaços que o teclado do celular deixa sobrando. **Esqueci minha senha** manda um e-mail com um link que abre a tela **Criar nova senha**.

## Conteúdo e aprovação do cliente

A aba **Conteúdo** tem duas visões: **Status** (quadro por etapa) e **Calendário** (mês com as tarefas nas datas de publicação). No computador, **arraste os cartões entre as colunas** para mudar a etapa (ao soltar em Ajustes, a tarefa abre para anotar o pedido) e, no Calendário, **arraste uma tarefa para outro dia** para mudar a data de publicação. No celular valem os botões de cada cartão.

**Como as artes chegam ao cliente:**
1. As artes, carrosséis e vídeos ficam numa **pasta do Google Drive** compartilhada como **“Qualquer pessoa com o link”** (leitor). O espaço usado é o do Drive, não o do Supabase.
2. Na tarefa (Conteúdo > Nova tarefa), cole o link de cada arquivo em **Arquivos da tarefa** (imagem ou vídeo) e o link da **capa**. O painel guarda só o código do arquivo.
3. Coloque a tarefa na etapa **Aguardando aprovação**. Só as tarefas dessa etapa em diante aparecem para o cliente.
4. Em Conteúdo, escolha o cliente e use **Enviar para aprovação** para copiar o link dele; dentro dessa janela fica o botão **Prévia do cliente**, para ver como ele enxerga. O link abre sem senha e mostra só as tarefas daquele cliente. **Gerar novo link** desativa o antigo.
5. O cliente aprova ou pede alteração no próprio link. A tarefa muda sozinha para **Aprovado** ou **Ajustes** no painel (o pedido aparece no cartão e no sino).

**Adicionar em lote:** em Conteúdo, o botão ao lado de **Nova tarefa** adiciona várias tarefas de uma vez a partir de um arquivo `.json` (preparado pelo Claude a partir da pasta do Drive e das legendas). Formato simples, com o cliente pelo **nome**:

```json
{ "pecas": [ { "clienteNome": "TRE Clinic", "titulo": "Reels de teste", "formato": "reels", "publicar": "2026-10-20", "etapa": "aprovacao", "legenda": "Texto da legenda", "capa": "link ou código do arquivo no Drive", "midias": [ { "tipo": "video", "id": "link ou código do arquivo no Drive" } ] } ] }
```

**Resumo "Ideias do mês" no link do cliente (aba Planejamento):** os botões **Aprovadas, Aguardando e Com alteração** são filtros. Ao clicar em um, a lista mostra só as ideias daquele grupo e, no calendário, as outras ficam apagadas; clicar no mesmo botão de novo volta a mostrar todas. Na prévia do painel, "Ainda não enviadas" funciona do mesmo jeito. O botão "Aprovar tudo deste mês" continua valendo para todas as pendentes do mês.

**Prévia do cliente (botão dentro da janela "Link de aprovação"):** mostra exatamente o que o cliente vê na página dele (mesma regra do link: o que espera resposta, mais o aprovado ou publicado do mês passado em diante, com arte). Além disso, na prévia aparece a aba **Planejamento** também com as ideias que **ainda não foram enviadas**, marcadas como "Ainda não enviado" e sem os botões de aprovar, só para você conferir antes de usar **Enviar planejamento**. Essas ideias nunca aparecem na página real do cliente.

**Formatos e Rede:** os formatos são **Reels, Carrossel, Estático e Story**, nessa ordem, no formulário, nos filtros, nas etiquetas e na página do cliente (por dentro o estático continua guardado como `feed`, então nada que já existe muda). Cada tarefa também tem a **Rede** onde será publicada (Instagram, TikTok, Facebook, Pinterest ou LinkedIn): aparece como etiqueta colorida no cartão e como filtro **Rede** abaixo do calendário (junto de Tipo e Funil, contando só o mês). Nos arquivos do Drive o formato vai como `estatico` (`_feed_` dos arquivos antigos também é reconhecido). Na tabela colada, a coluna **Rede** é opcional.

**Adicionar em lote (várias tarefas de uma vez):** em Conteúdo, o botão **Adicionar em lote** (ao lado de **Nova tarefa**, que cria uma tarefa só) abre a escolha entre três formas, cada uma com uma explicação: **Colar planejamento** (tabela de ideias do mês), **Importar da pasta do Drive** (artes e vídeos pelo nome do arquivo) e **Arquivo de tarefas (.json)** (casos especiais, como trazer histórico de outra ferramenta). Os parágrafos abaixo descrevem cada uma.

**Processo > Fluxo de conteúdo:** além da Estratégia, a área Processo tem o passo a passo do conteúdo, no mesmo estilo: 1) Planejamento do mês, 2) Planejamento enviado ao cliente, 3) Produção e edição, 4) Aprovação do conteúdo pelo cliente, 5) Agendamento e publicação. Cada passo diz qual botão do painel usar. Os dois processos prontos podem ser editados (botão Editar, o texto fica salvo e passa a valer no lugar do pronto) ou excluídos, cada um por conta própria: excluir um não afeta o outro, e o excluído não volta sozinho.

**Mês no Status e no Calendário:** as duas abas têm o mesmo seletor de mês (setas e "Mês atual"), e o mês escolhido vale nas duas. No **Status**, o quadro de etapas e os números ("Em produção", "Aguardando aprovação", "Pedidos de ajuste") mostram o mês escolhido, mais as tarefas **sem data** (para elas não sumirem). **Atrasadas** conta todos os meses de propósito, para nenhuma tarefa atrasada ficar escondida. O botão **Nova tarefa** fica sempre à direita da linha das abas, logo abaixo dos números.

**Feed abre em "Só com arte":** a grade do Feed mostra primeiro o que já tem capa ou arquivo, para as capas mais novas aparecerem no topo. Ideias de planejamento sem arte e tarefas sem data ficam escondidas até você escolher **Tudo** (nele, as sem data vão para o fim da grade).

**Histórico da tarefa (antes "Histórico de mudanças"):** fica sempre aberto, no lado direito da tarefa, com os mais recentes primeiro. Junta o que a **equipe** mudou (etapa, responsável, data, anexos) com o que o **cliente** fez no link dele: **"Cliente aprovou o conteúdo"** (bolinha verde, com dia e hora) e **"Cliente pediu alteração"** (bolinha coral, com dia, hora e o texto do que foi pedido). Vale também para a aprovação e o pedido de alteração das ideias do Planejamento. A fonte é o campo `historico` da tarefa, gravado pela função `aprovacao_responder`.

**Quadro "O cliente pediu ajuste":** aparece no alto da tarefa só enquanto há o que fazer (etapa Ajustes, ou pedido antigo em etapa de trabalho). Quando a tarefa volta para Aguardando aprovação, é aprovada ou publicada, o quadro some; o pedido continua no Histórico.

**Vídeo, Capa e Arte na tarefa (refeito em 24/11/2026):** o quadro **Arquivos** (lado direito da tarefa) mostra o que a tarefa precisa conforme o formato: **Reels e Story** têm dois quadros, **Vídeo** e **Capa**; **Carrossel** tem **Slides do carrossel** (vários, na ordem); **Estático** tem **Arte**. Cada quadro vazio tem o botão **Escolher da pasta do Drive**: abre uma janela com as miniaturas dos arquivos da pasta do cliente (**Aprovação / Cliente / AAAA-MM**, o mês da data de publicação já vem escolhido; dá para trocar de mês) e os arquivos cujo nome começa com a data da tarefa aparecem primeiro, marcados **Desta tarefa**. É só clicar no arquivo e **Usar**. **Não pede login do Google e não tem limite de tamanho**: o arquivo só precisa estar salvo na pasta do cliente (no PC, a pasta do Drive sincronizada). Se acabou de salvar, espere alguns segundos e clique em **Atualizar**. Quadro preenchido (miniatura pequena, uma linha por arquivo) tem **Trocar**, **Abrir** e **Tirar**. A prévia do post no feed fica recolhida em **Ver como fica no feed**, para não ocupar a tela. Em **Colar link ou enviar do computador** ficam o link manual e o envio com login do Google. O código está em `js/drive-escolher.js` (lê as pastas pela chave pública do Drive, que só vale em painel.bodhi.marketing) e em `js/tarefa.js`. Não confundir com `js/drive-pasta.js`, que é o "Importar da pasta do Drive".

**Enviar pelo celular ou computador (25/11/2026), REMOVIDO em 09/12/2026:** o botão **Enviar arquivo** e o login do Google ("O Google não verificou este app") saíram do painel. O caminho é só um: salvar o vídeo e a capa na pasta **Editados** do cliente no Drive (pelo app do Drive no celular ou pelo computador), copiar o link e colar na caixa de links da tarefa. **Baixar** (ícone de seta no Vídeo e na Capa) agora baixa pelo próprio painel: mostra "Baixando o vídeo… 40%" e, no celular, aparece **Salvar no celular**, que abre a folha de compartilhar do iPhone/Android ("Salvar vídeo" ou "Salvar imagem", direto na galeria); no computador o arquivo baixa na hora, com nome `data_titulo.ext`. Antes o botão abria o Drive numa janela interna do app que ficava só carregando (e vídeo acima de ~100 MB caía na página do antivírus). Imagem vem na qualidade original pelo endereço de imagens do Google; vídeo vem pelo Worker `bodhi-midia`. Se falhar, aparece **Tentar pelo Drive**. Código: `baixarArquivo` em `js/tarefa.js`. `js/drive-envio.js` foi apagado e `googleClientId` saiu de `js/config.js`.

**Arquivo em qualquer lugar do Drive (30/11/2026):** cada quadro vazio tem também **Colar link do Drive**. Serve para vídeo grande que a pessoa já subiu no Drive pelo celular ou computador, sem precisar seguir a pasta Aprovação: no Drive, Compartilhar > "Qualquer pessoa com o link" > Copiar link, e colar na tarefa. O painel guarda só o código do arquivo (qualidade original, sem compressão). Se o arquivo estiver privado, a tarefa avisa e explica como liberar no Drive (sem login do Google).

**Arquivos da tarefa, jeito simples (30/11/2026, substitui os botões acima):** o quadro Arquivos tem uma caixa só: **cole o link do Drive** (um ou vários, um por linha) e toque em Adicionar. O painel confere o tipo de cada arquivo e põe sozinho no lugar certo: vídeo em Vídeo; imagem em Capa (reels e story) ou em Arte/slide. Fluxo da equipe: salvar vídeo e capa na pasta **Editados** do cliente (aberta por link), copiar o link de cada arquivo, colar na tarefa. **Enviar arquivo** e **Escolher do Drive** continuam, recolhidos em "Outras formas de anexar". A caixa "Anexos" (arquivos internos da equipe, até 50 MB, só a equipe vê) está **ligada** desde 08/12/2026: `supabase/anexos.sql` rodado e `anexosAtivos: true` em `js/config.js`. Importante: a pasta **Editados** de cada cliente precisa estar com "Qualquer pessoa com o link" (a pasta de cima, não só o mês), senão o arquivo fica privado e a tarefa avisa. A opção "Ver como fica no feed" foi tirada da tarefa (ninguém usava e confundia); a prévia do cliente continua em **Link de aprovação**. Nos quadros Vídeo e Capa há três botões de ícone: **visualizar** (abre no Drive), **baixar** e **excluir da tarefa** (só desliga o arquivo da tarefa; ele continua no Drive). **Carrossel:** dá para colar o link da **pasta** do Drive com os slides (por exemplo Editados/2026-12/nome-do-carrossel). O painel lê a pasta e anexa as imagens na ordem do nome (01, 02, 03... e 10 depois do 9), ignora subpastas, e usa como capa a imagem que tiver "capa" no nome. A pasta precisa estar aberta por link, o que já vale para dentro de Editados. Na tarefa de carrossel o quadro Arquivos vira a **Sequência do carrossel**: uma fita com o vídeo (se houver) e os slides em ordem, cada um com um x pequeno no canto para tirar da tarefa (o arquivo continua no Drive). A ordem dos slides vem do nome dos arquivos (01, 02, 03...); para mudar, renomeie no Drive. **Ver em tela cheia** (ou tocar num slide) abre um visualizador com setas do teclado ou da tela, miniaturas embaixo e o vídeo tocando. Nos **reels, story e estático**, o botão **visualizar** (ícone de play ou imagem) do Vídeo e da Capa abre o mesmo visualizador em tela cheia, com o vídeo tocando e as miniaturas Vídeo e Capa embaixo para alternar (setas do teclado também).

**Arquivo privado no Drive (aviso "não visualiza"):** o cliente e a prévia do painel só abrem arquivos do Drive abertos por link. Se algum arquivo da tarefa estiver privado, aparece um quadro coral com o passo a passo (guardar na pasta **Editados** do cliente, que abre por link, ou Compartilhar > Qualquer pessoa com o link), o botão **Abrir no Drive** e **Conferir de novo**. O painel não pede mais login do Google para liberar: a liberação é feita no próprio Drive, uma vez. Dica: se a pasta Editados de cada cliente estiver aberta por link, tudo o que for salvo dentro dela já abre sozinho.

**Arrastar tarefa no calendário e no quadro (correção de 30/11/2026):** a tela se redesenha a cada mudança, e cada redesenho somava mais um "ouvinte" de arrastar. Depois de algum tempo aberta, uma única soltura salvava e mostrava o aviso várias vezes (o aviso piscava). Agora o arrastar é ligado uma vez só (`ligarArrastar` em `js/views/conteudo.js`, protegido por `data-arrastar-ligado`). Qualquer ouvinte novo em `montar(el)` precisa do mesmo cuidado.

**Calendário, cores (01/12/2026):** tarefa em aberto tem fundo forte e letra escura na cor do formato (**reels rosa, story roxo, carrossel verde, estático amarelo**; a mesma cor vale nos filtros, bolinhas e etiquetas de formato do painel). Etiquetas de rede: **Instagram em degradê** (pêssego, rosa e lilás, para não confundir com o rosa de Reels) e **LinkedIn em azul** (para não confundir com o roxo de Story). Tarefa concluída fica clareada, com o **check verde inteiro** (sem transparência) para destacar o que já foi feito, sem riscar o título. Dias de outro mês (aparecem esmaecidos no começo e no fim da grade) só têm o número claro: as tarefas deles continuam com a cor cheia.

**Excluir arquivo da tarefa (01/12/2026):** excluir a capa, o vídeo ou um slide pergunta antes ("Tem certeza?") e só tira da tarefa depois de confirmar. O arquivo nunca é apagado do Drive.

**Link de aprovação, aba Feed (03/12/2026):** a capa que espera aprovação aparece com **contorno dourado** (a cor de "Aguardando aprovação") e a etiqueta **Aprovar**; a que o cliente já aprovou ganha um **check verde**. Vale também na Prévia do painel (mesmo `js/instagram.js`). As já publicadas ficam como sempre, para o cliente ver a harmonia do feed.

**Início com "Sua semana" (08/12/2026):** a primeira coisa do Início (computador e celular) passou a ser o trabalho, não o dinheiro. O cartão **Sua semana** lista as tarefas que vencem nos próximos 7 dias e as atrasadas, separadas em Atrasadas, Hoje, Amanhã e dia da semana; o botão **Minhas / Todas** filtra pela responsável (a escolha fica salva no aparelho). Tocar numa tarefa abre ela ali mesmo. Ao lado, **Esperando o cliente** mostra o que está em Aguardando aprovação (ou ideia enviada no planejamento) e há quantos dias, do mais antigo para o mais novo; de 3 dias para cima fica em vermelho, para lembrar de cobrar. O mesmo aviso "esperando há N dias" aparece no cartão da tarefa em Conteúdo. A conta parte da última vez que a tarefa foi mandada para aprovação (Histórico). Abaixo fica só **Pede atenção agora** (contratos, propostas, Instagram e pendências; atrasadas e ajustes não se repetem porque já estão na semana). Os números de dinheiro saíram do Início: ficam no **Financeiro** (a aba do mês mostra a receita por cliente e quanto o maior cliente pesa); clientes ativos, propostas e renovações ficam nas telas deles. Código: `semana()` em `js/views/inicio.js` e `diasEsperando` em `js/conteudo.js`.

**To-dos pessoais (08/12/2026):** no Início, entre **Sua semana** e **Esperando o cliente** (três colunas no computador; no celular fica embaixo de Sua semana), há o cartão **To-dos**: uma lista pessoal do dia (o nome evita "tarefa", que no painel é a peça de conteúdo). Escreva e aperte Enter (ou o +). O quadradinho marca como feita (check verde, texto mais claro, sem riscar); a seta passa para amanhã; o X apaga. O que não foi feito passa sozinho para o dia seguinte com a etiqueta "de ontem" ou o dia; o que foi feito some no dia seguinte. O que foi jogado para frente fica em **Próximos dias**, com botão para trazer para hoje. Cada sócia vê só as próprias anotações (o registro guarda o e-mail de quem anotou; no banco, tecnicamente, as duas teriam acesso). Código: `paraHoje()` em `js/views/inicio.js`, tipo de registro `anotacao`.

**Proposta com aceite e assinatura online (08/12/2026):** em **Propostas**, toda proposta (mensal ou de projeto) tem o botão **Enviar para assinatura**. Ele pede as condições do contrato (serviço, início, duração, dia e forma de pagamento, validade da proposta e as cláusulas, que vêm preenchidas com as do último contrato) e gera um link do cliente (`assinar.html#código`), com botões para copiar ou mandar pelo WhatsApp com a mensagem pronta. O cliente, sem login, passa por 4 passos: vê a proposta (se houver pacotes alternativos, escolhe um), aceita ou toca em "Quero conversar antes", preenche os dados (razão social, CNPJ ou CPF conferidos, endereço com busca pelo CEP, quem assina e o CPF, e-mail e WhatsApp), lê o contrato já preenchido e assina com o dedo. Depois baixa a cópia em PDF no mesmo link. Na proposta aparece o andamento com data e hora (Enviada, Vista e quantas vezes, Aceita, Dados, Assinado) e o sino avisa quando o cliente quer conversar, aceita ou assina. Ao assinar, o banco cria sozinho o contrato em **Contratos** (com o selo "Assinado online") e cria ou atualiza o cliente em **Clientes** com a mensalidade. Falta então a Bôdhi assinar: botão **Assinar pela Bôdhi** na proposta (desenha uma vez e o painel guarda a assinatura de cada sócia para as próximas). O cliente vê a cópia final com todas as assinaturas no mesmo link. O PDF traz o registro da assinatura: data e hora, IP, aparelho e o código SHA-256 do texto. O cliente assina uma cópia congelada no momento do envio (proposta, condições, dados da Bôdhi e modelo de contrato); mudar o modelo depois não altera contratos já enviados. **Ver como o cliente** abre a página sem contar visualização e sem gravar nada. O WhatsApp do botão "Falar com a Bôdhi" vem de Configurações > Dados da Bôdhi. Recomendação: um advogado revisar o modelo de contrato (Configurações) uma vez. Banco: `supabase/orcamento.sql` (rodado em 08/12/2026). Código: `js/assinar.js` (página do cliente), `js/orcamento.js`, `js/docs/contratoTexto.js` (texto do contrato, igual no painel e no cliente) e `js/views/propostas.js`. Teste local: `?local` no painel gera um link `assinar.html?local#...` que funciona no mesmo navegador.

**Assinatura online de projeto avulso (08/12/2026):** no formulário **Enviar para assinatura**, o primeiro campo é o **Tipo de contrato**: **Mensal (valor por mês)** ou **Projeto (valor total e entrega)**. Ele já vem certo pelo tipo da proposta, e dá para trocar. No Projeto, saem duração em meses e dia do pagamento e entram **Entrega do projeto** (data; vem do "Prazo de entrega" da proposta, ou 30 dias) e **Como o valor será pago** (vem "50% na assinatura e 50% na entrega", editável). O contrato troca sozinho as cláusulas de prazo ("O projeto será realizado de... a...") e de pagamento ("valor total de..."), e não leva permanência mínima, multa por rescisão nem reajuste. A página do cliente mostra o valor sem "/mês", com o prazo do projeto. Ao assinar: cliente novo entra em **Clientes** como **Projeto pontual**; cliente que já existe só ganha os dados da empresa (a mensalidade e a situação dele não mudam). Em **Contratos** aparece o selo **Projeto**, "Valor do projeto" e "entrega em", e contrato de projeto não gera aviso de renovação. Banco: `supabase/orcamento.sql` versão 2 (rodada em 08/12/2026, testada com tudo desfeito no fim).

**Avisos automáticos de tarefa (08/12/2026):** no sino (e, os que não são de prazo, em **Pede atenção agora** no Início): (1) **Ajuste pedido** pelo cliente, com o prazo para devolver; (2) **Aprovado**: o cliente aprovou nos últimos 3 dias e a tarefa ainda está em Aprovado, "Pode agendar a publicação"; os dois vão só para a **responsável** da tarefa (sem responsável, para as duas), e tocar no aviso abre a tarefa. (3) **Sem resposta**: cliente com conteúdo esperando aprovação há 3 dias ou mais, um aviso por cliente com o botão **Lembrar no WhatsApp**, que abre o WhatsApp do cliente com a mensagem pronta e o link de aprovação. O número vem do novo campo **WhatsApp do cliente** na ficha (Clientes > Editar) ou, se vazio, do Contato principal; sem número, o WhatsApp abre para escolher o contato. Clientes que assinam pelo link já entram com o WhatsApp preenchido. Código: `alertas()` em `js/calc.js`, `alertaHTML` em `js/ui.js`, `lembrarCliente` em `js/views/inicio.js`.

**Prazo para devolver ajuste (08/12/2026):** quando o cliente pede alteração (no conteúdo ou na ideia), o painel sugere devolver em **2 dias úteis** depois do pedido. A data aparece em três lugares. Dentro da tarefa, no aviso "O cliente pediu ajuste", no campo **Devolver ao cliente até**: dá para trocar, e a troca entra no Histórico. No cartão da tarefa em Conteúdo ("devolver ajuste até 10/12", em vermelho se passou). E em **Sua semana**, onde a tarefa em ajuste entra pela data de devolver, não pela de publicar. Se o cliente pedir outro ajuste depois, vale a sugestão do pedido novo. Código: `prazoAjuste` em `js/conteudo.js` (campo `prazoAjuste` da tarefa).

**Tarefa mais curta (08/12/2026):** dentro da tarefa ficam à vista só roteiro, legenda, arquivos e comentários. Links extras (arquivo editável, vídeo no Drive, link do post, collab), **Anexos** e **Histórico** ficam no bloco recolhido **Mais detalhes**, logo abaixo de Arquivos; o título dele mostra o que tem dentro (por exemplo "links extras, 1 anexo, histórico"). Código: `extra()` e `historico()` em `js/tarefa.js`.

**Celular (08/12/2026):** topo da tarefa compacto (cliente e etiquetas numa linha que rola, título em várias linhas, círculo de concluir menor, etapas numa linha), cabeçalho das telas enxuto (logo menor, sem subtítulo), números em 2 colunas quando a grade só tem números, e nada mais "escorrega" para o lado (a busca encolhe para o sino caber). O título da tarefa agora é um campo que quebra linha também no computador.

**Anexos da equipe (dentro da tarefa):** botão **Anexar arquivo** (ou arraste o arquivo para a caixa **Anexos**). Serve para briefing, referência, contrato, print e PDF; só a equipe vê; até **50 MB** por arquivo (limite do plano grátis do Supabase). Não precisa de login do Google: o arquivo vai para o armazenamento do próprio painel (Supabase Storage, bucket privado `anexos`) e a lista fica no campo `anexos` da tarefa. **Para o bucket existir, rode uma vez `supabase/anexos.sql` no SQL Editor do Supabase.** Arte e vídeo que o cliente aprova continuam no Drive (botões **Enviar arte ao Drive** e **Enviar capa ao Drive**, que pedem login do Google; o caminho sem login é o Drive sincronizado no PC mais **Importar da pasta do Drive**).

**Conteúdo no celular (refeito em 25/11/2026):** os quatro números (Em produção, Aguardando aprovação, Pedidos de ajuste, Atrasadas) viram uma linha de cartões pequenos; a lista de clientes vira uma fileira que se arrasta de lado; e o **quadro de Status mostra uma etapa por vez**, escolhida nos botões logo acima dele (Planejamento, Em criação, Aguardando aprovação, Ajustes, Aprovado, Publicado, cada um com a quantidade). Ao abrir, ele já mostra a primeira etapa que pede ação (Ajustes, depois Aprovação, Criação, Planejamento). No computador nada muda: todas as colunas continuam lado a lado. Para abrir a tarefa, toque no título do cartão. O código está em `js/views/conteudo.js` (`etapaMovel`, ação `kol-etapa`) e no fim de `css/app.css`.

**Cores do calendário (regra):** o cartão tem a cor do **tipo** (Reels azul-petróleo, Carrossel verde, Estático dourado, **Story cinza**), a **bolinha** no canto tem a cor da **etapa** (cinza Planejamento e Publicado, petróleo Em criação, dourado Aguardando aprovação, coral Ajustes, verde Aprovado) e **vermelho forte só para atrasada** (contorno e a palavra "Atrasada"). A faixa **Tipo** acima do calendário filtra por tipo (clique de novo para mostrar todos) e mostra quantas tarefas cada tipo tem no mês; a legenda das bolinhas fica embaixo. No quadro de Status, **Aguardando aprovação é dourado** e **Ajustes é coral**, as mesmas cores das bolinhas. A etiqueta **Collab** é petróleo (não vermelha).

**Clientes na lateral (Conteúdo):** a lista de clientes fica numa coluna à esquerda (com **Ativos | Inativos** no topo e o número de tarefas logo ao lado do nome); à direita ficam os números, as abas Status, Calendário e Feed e o conteúdo. A coluna acompanha a rolagem. O botão **Esconder clientes** (no topo da coluna) recolhe a lista e o conteúdo ocupa a tela toda; no lugar aparece **Clientes · nome** para mostrar de novo. A escolha fica gravada neste navegador. No celular e no tablet a lista passa para cima, como antes. Em `js/views/conteudo.js` é a função `lay`, e o visual está em `css/app.css` (`.cont-lay`).

**Números ao lado de cada cliente (Todos · 19, Arena Pixel · 5...):** contam só as tarefas do **mês mostrado** (o do calendário; sem calendário aberto, o mês atual). Ao trocar de mês no calendário, os números mudam, e o Status acompanha o mesmo mês. Tarefas sem data de publicação não entram na conta. Passando o mouse, aparece o mês a que o número se refere.

**Botão Filtros (Conteúdo):** ao lado de "Nova tarefa" há o botão **Filtros**, que mostra um número quando algo está ligado (por exemplo "Filtros · 2"). Ele abre um painel com **Responsável** (Todas, Minhas, a outra pessoa, Sem responsável), **Tipo**, **Funil** e **Rede** juntos, com "Limpar filtros" e "Pronto". Tipo, Funil e Rede só aparecem e valem no **Calendário**; o Responsável vale no Status, Calendário e Feed. Os números contam **só o mês que está na tela**, e a lista que aparece abaixo do calendário com um filtro ligado também. O painel fecha ao clicar fora ou com Esc. Dentro do painel, **Minhas** mostra só as tarefas de quem está logada.

**Concluir tarefa (como no Asana):** cada tarefa tem um círculo pequeno no cartão (aba Status) e no bloco do calendário. Clique nele para marcar a tarefa como **concluída**: o círculo fica verde com um visto e a tarefa continua com a cor do tipo de conteúdo, só mais apagadinha (sem riscar; ao passar o mouse ela volta a ficar mais forte). Clique de novo para reabrir. Concluir **não muda a etapa** da tarefa (Planejamento, Criação...), é só o controle de "feito" para vocês se organizarem no calendário; tarefa concluída **não conta como atrasada**. Ao mover uma tarefa para **Publicado**, ela é marcada como concluída sozinha. Também dá para marcar no campo "Tarefa" dentro da tarefa. No arquivo de lote use `"concluida": true`. O círculo do calendário funciona com o teclado (Enter ou Espaço).

**Planejamento direto pelo Claude Code (sem colar nada):** o Claude Code de quem tem uma "chave de importação" sobe as ideias direto no painel (etapa Planejamento), chamando a função `importar_planejamento` do Supabase (`supabase/importacao.sql`, instalada uma vez no SQL Editor). A chave só consegue **adicionar** ideias novas: não lê dados, não altera nem apaga nada, não cria cliente e não manda nada ao cliente. O banco guarda só o hash da chave (tabela `importacao_chaves`); a chave em si fica num arquivo no computador de cada pessoa, em `C:\Users\NOME\.bodhi\chave-painel.txt`, fora do GitHub e fora da skill. Para dar uma chave a alguém: gere 40 caracteres aleatórios, guarde o texto no arquivo da pessoa e rode `insert into public.importacao_chaves (nome, hash) values ('Nome', encode(sha256(convert_to('A-CHAVE','UTF8')),'hex'));` no SQL Editor. Para cancelar: `update public.importacao_chaves set ativa = false where nome = 'Nome';`. Para ver quem importou: as tarefas criadas ficam com "importação (Nome)" no campo `updated_by` da tabela `records`. A skill `painel-conteudo` (seção 5c) ensina o Claude Code a usar isso.

**Colar planejamento:** em Conteúdo, o botão **Colar planejamento** cria as ideias do mês direto de uma tabela colada, sem arquivo. Cole a tabela inteira que o Claude entregou no chat, com a linha "Cliente: Nome" em cima (o painel reconhece o cliente sozinho; se preferir, escolha na lista), e confirme: antes de adicionar, o painel mostra o resumo das ideias lidas. Também serve uma planilha copiada. Colunas reconhecidas pelo cabeçalho: Data, Formato, Rede (opcional), Funil, Título, Ideia e roteiro, Legenda e, se quiser, Observações internas ou Cliente. A coluna "Nome final do arquivo" é ignorada. Data sem ano (11/10) vale o ano atual. As tarefas entram na coluna Planejamento; linhas sem título são ignoradas. Usa o mesmo caminho do lote (pede confirmação, completa só o que está vazio, não apaga nada).

**Importar da pasta:** em Conteúdo, o botão **Importar da pasta** lê direto uma pasta do Drive, sem arquivo `.json`. Cole o link da pasta do cliente (ex.: Aprovação / TRE Clinic) ou de um mês (ex.: 2026-10); as subpastas entram junto (as que começam com `_` são puladas). O painel agrupa os arquivos pelo nome padrão `AAAA-MM-DD_formato_titulo[_NN|_capa].ext` (slides pelo `_NN`, capa pelo `_capa`, legenda num `.txt` com o mesmo nome da tarefa), identifica o cliente pelo nome da pasta, mostra quantas tarefas vai criar e só então adiciona, pelo mesmo caminho do lote (completa o que está vazio, não apaga nada). Arquivos fora do padrão são ignorados e o painel avisa quantos. O título sai do nome do arquivo, sem acento (ex.: "Tipos de cicatrizacao"); se a tarefa já existia no planejamento, ela mantém o título dela. Funciona com a chave do Google em `js/config.js` (`driveKey`), criada no Google Cloud (projeto "My First Project", conta erikahperes@gmail.com, API Drive ativada, sem faturamento). A chave só lê o Drive e só funciona em painel.bodhi.marketing (restrição por site); por isso o botão não funciona em localhost. Se um dia precisar trocar, crie outra chave em APIs e serviços > Credenciais com as mesmas restrições e troque no config.js.

**Aprovação do planejamento pelo cliente (opcional):** para clientes que querem aprovar as ideias antes da produção, em Conteúdo escolha o cliente e clique em **Enviar planejamento**: todas as ideias que estão no Planejamento vão para a aba **Planejamento** do link dele (dia, formato, título e o texto de "Ideia e roteiro"). Ele aprova uma a uma, pede alteração ou aprova o mês todo. No painel a tarefa mostra "Plano enviado", "Plano aprovado" ou "Plano: ajuste", e o pedido do cliente aparece no cartão e no sino. Atenção: o texto de **Ideia e roteiro** fica visível para o cliente nas tarefas enviadas; anotações internas vão em "Planejamento e observações internas". Exige rodar a versão 2 do arquivo supabase/aprovacao.sql no Supabase.

**Etapa do funil:** cada tarefa tem a **Etapa do funil** (topo, meio ou fundo), que aparece como etiqueta no cartão e num resumo "Topo 3, Meio 4, Fundo 2" acima do quadro. Nas tarefas enviadas para aprovação do planejamento, o cliente também vê a etapa.

**Planejamento primeiro, produção depois:** a tarefa tem o campo **Ideia e roteiro** (interno enquanto o planejamento não é enviado; depois de enviado, o cliente lê). Dá para adicionar só o planejamento (data, formato, título, roteiro, etapa planejamento) e, depois, adicionar outro lote com os arquivos e a legenda: o painel liga à tarefa do planejamento pela mesma data e formato (ou pelo título), completa só o que estava vazio e tira a tarefa do Planejamento. Os cartões mostram "Roteiro", "Sem arte" e "Sem legenda".

Formatos: reels, carrossel, estático e story (no arquivo de lote o código do estático é `feed`; `estatico` e `Estático` também valem). Redes: instagram, tiktok, facebook, pinterest, linkedin. Etapas: planejamento, criacao, aprovacao, ajustes, aprovado, publicado (sem etapa, entra em criacao). Notas só da equipe vão no campo `observacoes` ("Observações internas" no painel); os nomes antigos `etapa: "briefing"` e `briefing` continuam funcionando, para backups e dados antigos. Cria só o que ainda não existe, ignora clientes que não estão no painel e não apaga o que vocês editaram. Também aceita o formato de backup.

**Vídeos com player próprio (já ligado):** os vídeos tocam por um Worker gratuito do Cloudflare (`https://bodhi-midia.erikahperes.workers.dev`, conta erikahperes@gmail.com), que busca o arquivo no Drive e entrega com player de verdade, sem faixa preta e sem o botão que abre o Drive. O Worker só atende pedidos vindos de painel.bodhi.marketing. O código está em `cloudflare/worker-midia.js` (legível) e `cloudflare/worker-midia.min.js` (a versão de uma linha que está publicada no Cloudflare, equivalente). O endereço fica em `js/config.js`, campo `midiaProxy`. Se o Worker falhar, a página volta sozinha para o player do Drive. **Vídeo .mov do iPhone (HEVC):** o Drive entrega o .mov como "application/octet-stream" e a versão antiga do Worker recusava, e aí o cliente via o player do Drive (com controles duplicados no iPhone). Desde 18/11/2026 o Worker **aceita .mov** (código em `cloudflare/worker-midia.js`, publicado com o `wrangler deploy`, versão c0dfaddc). **Não precisa converter para MP4.** Testado em 18/11/2026: o .mov em HEVC toca pelo Worker no iPhone (Safari) e no Chrome 157 do Windows. Se algum aparelho não decodificar HEVC, a página cai sozinha no player do Drive (que funciona bem no computador). Para publicar uma mudança do Worker sem mexer no editor do Cloudflare (que não aceita colar por automação): `npx wrangler@3 login`, `npx wrangler@3 deploy` numa pasta com `wrangler.toml` (name bodhi-midia, main worker-midia.js) e, no fim, `npx wrangler@3 logout`. Limite do plano gratuito do Cloudflare: 100 mil pedidos por dia.

**Setas na página do cliente:** com uma publicação aberta (pelo calendário, feed ou stories), o cliente passa para a anterior ou a seguinte do mesmo mês pelas setas nas laterais (no celular, no topo da publicação, com "2 de 6"). No computador também vale as teclas ← e →.

**Link de uma tarefa só (versão 4 do `aprovacao.sql`, já ativada em 22/10/2026):** na ficha da tarefa, o botão **Enviar ao cliente** gera um link só daquela tarefa e uma mensagem pronta para o WhatsApp. O cliente abre a tarefa para aprovar ou pedir alteração. Se a opção "Deixar o cliente ver também o feed e as outras tarefas dele" estiver ligada (padrão), ao fechar a tarefa ele vê o feed completo dele; desligada, vê só aquela. O link para de funcionar sozinho quando a tarefa é publicada, e **Novo link** desativa o anterior. Se a tarefa ainda não estava em Aguardando aprovação, o painel pergunta e move. Comentários, histórico de mudanças e responsável nunca vão para o cliente (o banco entrega só uma lista fixa de campos).

**Filtro por responsável (Conteúdo):** fica dentro do botão **Filtros** (veja acima) (opção "Minhas" para ver só as suas). Muda os números dos cartões e dos clientes.

**Ativar uma vez (Supabase):** abra o SQL Editor, cole o conteúdo de `supabase/aprovacao.sql` e clique em Run. Sem isso, o botão “Link de aprovação” avisa que falta ativar.

**O que o cliente vê no link (só o que importa agora):** as tarefas que **aguardam a resposta dele** (aprovação ou pedido de ajuste, mesmo que a data já tenha passado) e as aprovadas ou publicadas **do começo do mês passado em diante** (para o calendário e o feed mostrarem o mês passado inteiro e o atual). Do mês passado, só entra a tarefa que **tem arte** (sem arquivo não há o que mostrar). Mais antigo que isso não aparece, para a página ficar limpa e leve. O filtro é feito no banco (função `aprovacao_ver`, versão 3 de `supabase/aprovacao.sql`), então vale também para quem tentar ler o link por fora. Isso permite importar o histórico de um cliente (como as tarefas do Asana) sem poluir a página dele.

**O que o cliente vê neste link (chaves e modo seleção, versão 5 do `aprovacao.sql`):** na janela **Link de aprovação** há quatro opções por cliente. **Feed**, **Stories** e **Calendário** ligam e desligam cada aba da página do cliente (pelo menos uma fica sempre ligada; o Planejamento aparece quando há ideias enviadas). **Escolher exatamente quais tarefas ele vê** liga o **modo seleção**: o cliente passa a ver **só as tarefas marcadas** (botão **Escolher as tarefas**: lista com caixinhas, busca e atalhos "Só as que esperam resposta", "Marcar todas" e "Limpar"). As desmarcadas continuam no painel, só ficam escondidas dele. Ao ligar o modo pela primeira vez, nada está marcado, então o cliente vê a página vazia até você escolher. Desligando o modo, volta a regra automática (o que espera resposta mais o aprovado ou publicado do mês passado em diante). A **Prévia do cliente** segue a mesma regra. Por dentro: `verNoLink` no cliente (`feed`, `stories`, `calendario`, `selecao`) e `clienteVe` em cada tarefa. A regra do modo seleção vale no banco (função `aprovacao_ver`): **antes de usar, rode a versão 6 no Supabase**, senão o link continua mostrando tudo. No modo seleção vale o que você marcou **de qualquer data** (a regra do "mês passado em diante" só vale com o modo desligado).

**Filtro por responsável à vista (Conteúdo):** ao lado das abas Status, Calendário e Feed ficam os botões **Todas | Minhas | (a outra pessoa)**, com o número de tarefas de cada um no mês mostrado. Vale em cada cliente e em **Todos os clientes**. A escolha fica gravada **neste navegador**: cada uma abre o painel já no seu filtro. "Sem responsável" continua em **Filtros**. O responsável de cada tarefa se troca dentro da tarefa.

**Collab, link do Instagram e vídeo no Drive (dentro da tarefa, em Mais opções):** marque **Collab** só quando **outro perfil postou** e nos chamou como colaborador (a gente não tem o arquivo, é só para controle do que saiu no nosso perfil). Quando a gente posta em collab com alguém, é um post normal e não se marca. O quadro e o calendário mostram a etiqueta **Collab**. **Link do post no Instagram** e **Vídeo no Drive** (só a equipe vê) viram botões **Instagram** e **Vídeo** no cartão. Tarefas importadas do Asana do TRE sem arquivo ficam assim: concluídas, com o link do Instagram quando for collab.

**Enviar arquivo do computador para o Drive (dentro da tarefa), REMOVIDO em 09/12/2026:** ver o parágrafo "Enviar pelo celular ou computador" acima. Não há mais nenhum login do Google no painel.

**Arquivar tarefas (tirar do quadro, do calendário e do feed sem apagar):** dentro da tarefa, o botão de **arquivo** (ao lado da lixeira) arquiva. A tarefa some do Status, do Calendário, do Feed, dos números e alertas (Atrasadas etc.), da busca e do link do cliente, mas **continua guardada** e continua contando nas Métricas e no relatório. Para ver ou restaurar: **Filtros > Mostrar > Arquivadas**, abra a tarefa e use o mesmo botão (agora "Restaurar tarefa"). O que fica gravado é o campo `arquivada` na tarefa. Para o link do cliente também ignorar as arquivadas, rode de novo o `supabase/aprovacao.sql` (só a função `aprovacao_ver` mudou).

**Janela "Link de aprovação" e link curto:** o link e o botão **Copiar link** ficam no topo. Embaixo, **O que o cliente vê** mostra um cartão liga e desliga para Planejamento, Feed, Stories e Calendário ("Para aprovar" sempre aparece); dentro do cartão do Feed escolha **Por mês** ou **Igual ao Instagram**. Em **Quais tarefas aparecem**, escolha **Tudo que espera resposta** (automático) ou **Eu escolho** (você marca uma por uma em **Escolher as tarefas**). **Escolher as tarefas** (janela "O que o cliente vê no link") tem um resumo no topo ("O cliente vai ver: N em Para aprovar, N no Feed, N no calendário") e a lista em blocos que dizem onde a tarefa aparece: **Para o cliente aprovar** (Aguardando aprovação e Em criação com arte; ao marcar uma Em criação ela vai para Aguardando aprovação), **Só no Feed e no calendário** (ajustes, aprovadas e publicadas; não entram em "Para aprovar") e **Ideias do planejamento** (aba Planejamento). Cada bloco tem **Marcar todas** e **Desmarcar todas** só para ele; a caixinha **No calendário** de cada linha decide se ela entra no calendário do cliente. Ideias sem arte não aparecem. A faixa **O cliente vai ver** resume o resultado. O link novo tem o formato `painel.bodhi.marketing/a#` + 12 letras e números (página `a.html` leva para `aprovar.html`). O link curto passa por `a.html`, que abre a página de aprovação com um número no endereço (`?r=`) para o navegador sempre baixar a versão atual: sem isso, quem abriu o link nos 10 minutos antes de uma publicação podia ver a página antiga. **Links antigos, compridos, continuam funcionando**; para trocar um antigo pelo curto, use **Gerar novo link** (o antigo deixa de valer, então envie o novo ao cliente).

**Aba "Para aprovar" e o fluxo "Começar a aprovar" (página do cliente):** é a primeira aba e a que abre sozinha quando há algo esperando resposta. No topo, um cartão azul-petróleo diz **"Olá! Há N itens esperando a sua resposta"** e traz o botão **Começar a aprovar**. Ao clicar, o cliente vê **um item de cada vez** (conteúdos prontos primeiro, depois as ideias do planejamento), com **"Item 1 de N"** e uma barra de andamento. Ele toca em **Aprovar** ou **Pedir alteração**; ao responder, a tela passa sozinha para o próximo, e há **Pular por agora**. No fim aparece "Tudo certo. Obrigado!". Abaixo do cartão, a lista **Ou escolha um item** deixa abrir qualquer um direto. Sem nada pendente, a aba mostra "Tudo em dia". Também existe a chave **Planejamento** em Link de aprovação para esconder a aba Planejamento do cliente.

**Cores do quadro Status (Conteúdo):** cada coluna tem uma cor suave própria (Planejamento cinza, Em criação azul-petróleo, Aguardando aprovação coral, Ajustes dourado, Aprovado verde, Publicado azul-acinzentado), com o título em pílula da mesma família, e cada cartão ganha uma faixa fina no topo com a cor do formato (Reels azul-petróleo, Carrossel verde, Estático dourado, Story coral). É só CSS no fim de `css/app.css` (bloco "Quadro de status", atributos `data-etapa` da coluna e `data-fm` do cartão, com versão para o modo noturno). Para trocar uma cor, mude as variáveis `--kc-bg`, `--kc-cab` e `--kc-tx` da etapa, ou `--fm-cor` do formato.

**Enviar planejamento (você escolhe quais ideias o cliente vê):** o botão **Enviar planejamento** abre uma lista com as ideias do Planejamento (**Para enviar**) e as que **já estão no link do cliente**. Marque as que o cliente deve ver e clique em **Salvar escolha**; desmarcar uma já enviada a tira do link (volta para o Planejamento). Ideias enviadas por aqui já ficam marcadas para o cliente no modo seleção. Na **Prévia do cliente**, com o modo seleção ligado, as ideias ainda não enviadas só aparecem se estiverem marcadas.

**Janela "Escolher as tarefas" (Lista e Calendário):** tem duas visões. **Lista**: cada linha mostra a capa pequena, o título, a data, o tipo e a etapa; **Ver detalhes** abre a capa maior e o texto da legenda ou do roteiro, para reconhecer a tarefa. Dá para buscar e filtrar (**Todas**, **Só as marcadas**, **Só as que esperam resposta**). **Calendário**: o mês com cada tarefa como um botão; clique para ela aparecer (✓) ou sumir do link do cliente, com setas para trocar de mês e as tarefas sem data embaixo. As duas visões usam as mesmas marcações.

**Calendário escolhido tarefa por tarefa:** na janela **Escolher as tarefas** cada linha tem duas escolhas: a caixa principal (aparece no feed e nos stories do cliente) e a caixinha **Calendário** (aparece também no calendário dele). Assim o cliente não vê no calendário coisas que não fazem sentido para ele aprovar. Atalhos: "Calendário: só o que espera resposta" e "Calendário: nenhuma". Por dentro: `noCalendario: true` na tarefa.

**Feed igual ao Instagram (capas que não abrem):** a chave **Feed igual ao do Instagram** mostra no Feed todas as publicações juntas, **as fixadas primeiro e depois as mais novas**, sem dividir por mês. Para espelhar o perfil real do cliente, o Claude Code pega as capas das últimas publicações no Instagram (com a conta da Érika logada no Chrome), salva no Drive em `Aprovação / Cliente / _instagram` (a pasta com `_` é ignorada pelo "Importar da pasta") e cria tarefas **Publicado** com `somenteCapa: true` (a capa aparece na grade, mas **não abre**, porque o conteúdo não está no painel), `fixado: true` nas fixadas e `noCalendario: true`. Não atualiza sozinho: para atualizar, peça de novo. Primeiro caso: TRE Clinic (@tre.clinic), em 16/11/2026.

**Observações:** o título da tarefa aparece para o cliente na lista do calendário, então use nomes que ele possa ler. Os vídeos tocam no player do Drive. O Google às vezes demora ou recusa uma imagem; a página tenta de novo sozinha.

## Ativos, Inativos e histórico do Asana (Conteúdo)

Em **Conteúdo**, o seletor **Ativos · Inativos** (acima dos nomes dos clientes) separa quem está com a Bôdhi de quem já saiu.
- **Ativos** (TRE Clinic, Dr Caio, Dr Germano, Arena Pixel, PTE Smart e Bôdhi Marketing): as tarefas antigas do Asana entraram como tarefas normais, então aparecem no **Status** e no **Calendário** (volte os meses para ver). Cada uma já vem com a **legenda** (tirada dos comentários da Milena e da Érika), a ideia/roteiro, a data, o formato, o funil e o responsável. O resto dos comentários (conversa com o cliente, aprovações), as subtarefas e a lista de arquivos anexados ficam em **Observações internas** da tarefa.
- **Inativos**: abrem direto o **Histórico do Asana** em formato de **calendário** (volte os meses; as concluídas aparecem marcadas), com busca, filtro Em aberto/Concluídas e, quando o cliente teve mais de um projeto (Hope, HC...), filtro por projeto. Dá para trocar para a visão em Lista. Cada tarefa abre com descrição, comentários, subtarefas e nomes dos arquivos.
- Os **arquivos** (artes, vídeos, PDFs) estão no Drive, na pasta **Histórico Asana (backup)**, uma subpasta por projeto.
- **No calendário**, cada tarefa mostra, depois do círculo de concluir, a **inicial de quem cuida dela** (Érika = É, Milena = M; círculo tracejado = sem responsável).

**Como o Asana foi trazido (uma vez; arquivos em `seed/`, dados reais que ficam só no computador, nunca no GitHub):**
1. **Conteúdo > Adicionar em lote > Histórico do Asana (.json)** com `seed/asana-historico.json`: cria os clientes que não existem (Dr Caio, Dr Germano e os inativos) e guarda o histórico de todos, à parte.
2. **Conteúdo > Adicionar em lote > Arquivo de tarefas (.json)** com `seed/asana-tarefas-ativos.json`: coloca as tarefas dos ativos no Status e no Calendário. O painel mostra o resumo e pede confirmação; tarefas que já existem só têm os campos vazios completados.
Rodar de novo não duplica.

**O que não entrou no calendário dos ativos (fica só no histórico guardado):** tarefas canceladas, tarefas em aberto há mais de 60 dias e as que não são conteúdo (pautas de reunião, bastidores, listas de leads).

**Por que não pesa:** o histórico é guardado com o tipo `historico` no banco e **não** entra na carga normal do painel (`store.recarregar` o ignora); só é buscado quando alguém abre um cliente inativo. A carga normal também passou a ler em páginas de 1.000 linhas, porque o Supabase corta pedidos maiores sem avisar.

**Testar sem o banco:** `?local` lê os mesmos arquivos de `seed/` (se existirem).

## Métricas, relatório do cliente e Instagram

No menu lateral esta área se chama **Métricas** (por dentro a rota continua `relatorio`). Tem três abas: **Métricas** (conta conectada, indicadores do mês com a variação em relação ao mês anterior e a evolução dos últimos 6 meses), **Relatório mensal** (o relatório completo, com a leitura do mês, metas e PDF) e **Contas** (conectar o Instagram do cliente, atualizar os números, ler stories e importar dados). O botão **Enviar relatório mensal**, na aba Métricas e na aba Relatório mensal, abre uma janela com a mensagem pronta (editável), o link que o cliente abre sem senha, **Copiar link**, **Copiar mensagem**, **Abrir no WhatsApp** e **Salvar em PDF**. Só aparece no painel publicado (o link precisa do Supabase). Hoje só o Instagram é lido.

**Filtro por data (aba Métricas).** Ao lado do mês há o seletor **Período**: *Últimos 7 dias*, *Últimos 30 dias* e *Escolher datas* (de uma data até outra, no máximo 30 dias, porque é o limite do Instagram por consulta). O painel lê o período na hora, direto do Instagram (ação `periodo` da função `instagram`), compara com o período anterior do mesmo tamanho e lista as publicações do período. **Voltar ao mês** retorna à visão mensal. O período **não é guardado** (só o mês fechado fica no banco), os stories não entram e **Seguidores** mostra o total de hoje, sem comparação. Só aparece para clientes com o Instagram conectado e só funciona no painel publicado. Depois de mudar `supabase/functions/instagram/index.ts`, é preciso publicar a função de novo no Supabase (Edge Functions > instagram > Deploy updates, com "Verify JWT" desligado).

Na aba **Relatório** cada cliente com Instagram tem um relatório mensal (no estilo do Reportei, com insights a mais), e o cliente pode abrir o dele por um link.

**Como os números chegam (tudo grátis, sem ferramenta paga):**
- O painel usa um app da Meta ("Painel Bodhi Marketing", só leitura: perfil e insights). O dono do Instagram toca em **Permitir** uma vez; o token fica só no Supabase (tabela `ig_conexoes`, que ninguém lê pela internet) e a função `instagram` renova sozinha a cada 60 dias.
- **Conectar um cliente novo:** em Relatório, escolha o cliente, clique em **Conectar Instagram** (ou em **Link para autorizar**, que copia um link para o dono do Instagram abrir no celular; vale por 7 dias). Antes, em developers.facebook.com, abra o app, **Funções do app**, **Adicionar pessoas**, **Testador do Instagram**, e coloque o @ do cliente. O dono aceita o convite no Instagram (Configurações, Apps e sites, Convites de testador).
- **Leitura automática** (rotinas no Supabase, arquivo `supabase/instagram-cron.sql`): de hora em hora copia os **stories** (o Instagram só entrega cada um por 24 horas), e todo dia às 5h30 atualiza o mês atual e o anterior de cada cliente conectado. Se uma leitura falhar ou parar, aparece um aviso no sino e na tela do Relatório.
- **Atualizar do Instagram** faz a leitura do mês mostrado na hora; **Ler stories agora** lê os stories ativos na hora.

**O que cada parte do relatório mostra:** resumo do mês em frases; visibilidade (alcance, visualizações), interesse (visitas ao perfil, seguidores) e qualidade (taxa de engajamento, visualizações por pessoa, interesse pelo perfil, salvos e compartilhados), sempre comparados com o mês anterior e com a média dos 3 meses antes; metas do mês; evolução de 6 meses; tabela das publicações; melhores formatos, dias e períodos do dia; stories; perfil do público (gênero, idade, cidades); o que a Bôdhi entregou; a **leitura do mês** (texto escrito por vocês, com rascunho automático) e, só para a equipe, o desempenho por etapa do funil.

**Link do cliente:** em Relatório, **Copiar link do cliente**. A página `relatorio.html#codigo` só mostra os números daquele cliente (nada de valores, contratos ou briefing). **Novo link** desativa o anterior.

**Limites do Instagram que vale saber:**
- Stories: só existem os guardados **depois** que a leitura automática foi ligada para aquele cliente (não dá para recuperar o passado) e só com 5 visualizações ou mais.
- Seguidores por mês passado, perfil do público e horário dos seguidores são "retratos de hoje": o Instagram não guarda o histórico.
- Cada consulta de números aceita no máximo 30 dias; em mês de 31 dias o último dia fica de fora.
- Enquanto o app da Meta estiver em modo de teste, só clientes adicionados como "Testador do Instagram" podem conectar.

**Instalar do zero** (se um dia precisar refazer o projeto Supabase): rode no SQL Editor, nesta ordem, `supabase/instagram.sql`, `supabase/relatorio.sql` e `supabase/instagram-cron.sql`; publique a função `supabase/functions/instagram/index.ts` com **Verify JWT desligado**; guarde `IG_APP_ID` e `IG_APP_SECRET` em Edge Functions, Secrets; e cadastre no app da Meta o endereço de retorno `https://SEU-PROJETO.supabase.co/functions/v1/instagram`.

## Modelo de contrato

O modelo padrão é uma **minuta em revisão**. Edite as cláusulas em **Configurações > Modelo de contrato** (permanência mínima, multa e reajuste só aparecem no contrato quando preenchidas). Recomenda-se revisão jurídica antes de usar com clientes.

## Backup

**Configurações > Baixar backup** salva um arquivo `.json` com tudo. Guarde uma cópia de vez em quando.

## Estrutura da pasta

```
index.html           entrada do painel (com login)
aprovar.html         página pública de aprovação do cliente (sem login, só com o link)
manifest.webmanifest, sw.js, offline.html   app instalável (ver "App no celular")
css/app.css          visual (paleta, fontes e formas da marca)
js/                  telas, busca, geração de PDF, ligação com Supabase e Asaas
assets/              fontes e logo oficiais da Bôdhi
supabase/            schema.sql (banco), funções do Asaas e do Instagram, SQL do relatório e das leituras automáticas
tools/               servidor local, conferência antes de publicar (checar) e numeração de versão (versionar)
seed/                dados validados (fica só no seu computador)
CNAME                domínio do painel
CLAUDE.md            regras que o Claude Code segue ao mexer no painel
```

## App no celular (instalar o painel)

O painel pode ser instalado como app, sem loja. **iPhone:** abra painel.bodhi.marketing no **Safari**, toque em Compartilhar e em **Adicionar à Tela de Início**. **Android:** no Chrome, menu ⋮ e **Instalar app** (ou Adicionar à tela inicial). O ícone é a logo da Bôdhi Marketing e o painel abre em tela cheia, sem a barra do navegador. Para desinstalar, é só apagar o ícone como qualquer app.

Como foi feito: `manifest.webmanifest` (nome, cores e ícones), ícones em `assets/icons/`, `sw.js` (service worker mínimo) e `offline.html` (tela de "Sem internet"). O `sw.js` **não guarda os arquivos do painel**: tudo vem da internet, então cada versão publicada chega na hora, como no site. Ele só mostra a tela "Sem internet" se o painel for aberto sem conexão. Não mexe na página do cliente (`aprovar.html`). No `?local` ele fica desligado. Para trocar o ícone, gere de novo os quatro PNGs de `assets/icons/` (192, 512, maskable 512 e apple-touch 180) e publique. Notificações no celular ainda não existem (ficam para junto do agendamento).

## Aparência (claro e noturno)

Em Configurações > Aparência cada pessoa escolhe, só no próprio navegador, entre **Claro** (fundo cinza azulado, o padrão) e **Noturno** (azul escuro). Não há mais as opções de visual atual, areia, rosa e verde: quem tinha uma delas guardada volta ao Claro ou ao Noturno sozinho. As cores de cada aparência ficam em variáveis no começo de `css/visual-novo.css` (a de cima é o Claro, a seguinte é o Noturno), então para ajustar um tom basta mudar a variável. A página de aprovação do cliente usa o mesmo fundo claro.

## Link na bio (links.html)

Página pública da Bôdhi Marketing para a bio do Instagram, sem Linktree: perfil, redes, serviços, Método Consolidar, links e o botão "Como podemos ajudar seu negócio?", que abre uma conversa de 5 perguntas, pede nome, WhatsApp e @ e mostra uma indicação de serviço.
- **Mudar textos, links, perguntas ou indicações:** arquivo `js/links-dados.js` (cada pergunta soma pontos para uma indicação; ganha a de mais pontos). O número de WhatsApp vai em `whatsapp` (vazio = botões de WhatsApp escondidos).
- **Contatos e cliques:** só gravam depois de rodar `supabase/linkbio.sql` no SQL Editor. Os contatos entram como `lead` (origem "Link na bio") e os cliques na tabela `linkbio_cliques`. A página só grava, nunca lê.
- **Teste local:** `http://localhost:5173/links.html` não grava nada no banco (mostra no console). Para testar gravando de verdade, use `links.html?gravar`.

**Concluída = Publicado (09/12/2026):** marcar a tarefa como concluída (o círculo no calendário, no quadro e na tarefa) agora leva a etapa para **Publicado**; reabrir devolve para **Aprovado**. E o contrário: mover para Publicado conclui, e tirar de Publicado reabre. Código: `concluirPorEtapa` em `js/views/conteudo.js` e `trocarEtapa`/`concluir` em `js/tarefa.js`. Tarefas antigas já concluídas fora de Publicado não foram alteradas; mudam quando forem reabertas ou movidas.

**Legenda do calendário (09/12/2026):** tirada a palavra "Bolinha" antes das cores das etapas; ficam só as bolinhas com o nome da etapa.

**Concluir em tarefa nova (11/12/2026):** o círculo de concluir estava travado ("Crie a tarefa primeiro") enquanto a tarefa ainda era rascunho. Agora dá para marcar antes de criar, e o "Criar tarefa" guarda a tarefa já concluída e em Publicado.

**Enviar para aprovação, tela nova (11/12/2026, substitui as janelas "Link de aprovação", "Escolher as tarefas" e "Enviar planejamento" descritas acima):** em Conteúdo, com o cliente escolhido, um botão só: **Enviar para aprovação**. A janela tem abas por tipo (**Posts** = reels, carrosséis e estáticos; **Grid do feed** = capas e posts já publicados, só para o cliente ver como o feed fica; **Stories**; **Ideias do planejamento**) e, em cada aba, duas colunas: **O cliente não vê** e **O cliente vê**. Tocar numa tarefa passa de uma coluna para a outra. O rodapé soma tudo e tem **Ver como o cliente vê**, **Copiar link** e **Enviar no WhatsApp** (abre o WhatsApp do cliente, se estiver na ficha, com a mensagem pronta); copiar e enviar já salvam a escolha. **Gerar um link novo** fica em texto pequeno embaixo. Ao salvar, o modo seleção do cliente (`verNoLink.selecao`) é ligado e cada tarefa recebe `clienteVe`; uma tarefa Em criação que vai para a direita passa a Aguardando aprovação, e uma ideia do planejamento passa a aguardar resposta (`planejamento: aprovacao`). Tirar da direita uma ideia já enviada pede confirmação. Saíram da tela, sem mudar o que já estava gravado: as chaves de Feed, Stories, Calendário, Planejamento e "Feed igual ao Instagram" (continuam como estavam em `verNoLink`, padrão tudo ligado) e a caixinha "No calendário" por tarefa (`noCalendario`). O botão "Enviar ao cliente" dentro da tarefa continua para mandar o link de uma tarefa só. Código: `enviarParaAprovacao` em `js/views/conteudo.js`, estilos `.ap-*` em `css/app.css`.
