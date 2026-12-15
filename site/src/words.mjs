// Every word of the website, once per language. `node site/build.mjs` writes the pages from it.
// A sentence that changes is changed in all three; a number (the count of checks) stands in `figures`.

const REPO = 'https://github.com/EriKirsten/Branchy'

const en = {
  name: 'English',
  title: 'Branchy: one workspace for you, your team and your AI agents',
  desc: 'Branchy is a desktop workspace for Windows, given away as open source. Talk to Claude Code, Codex or a local model, put people and agents on one task, and point at files on a board. Your work stays on your computer.',
  kicker: 'Windows 11 · open source · MIT',
  h1: 'One workspace for you, your team and your AI agents.',
  lead: 'Talk to Claude Code, Codex or a model on your own computer. Put people and their agents on one task. Point at files on a board. What an agent reads, writes and runs stays on your computer.',
  pasteHead: 'Paste this to your coding agent',
  copy: 'Copy',
  copied: 'Copied',
  prompt: `Install Branchy on this Windows computer.

It is an open-source desktop workspace for AI agents:
${REPO}

Read its README.md and follow "Install". Tell me first what is missing on this computer (WSL with Ubuntu, Node.js, the .NET 10 SDK) and ask before you install any of it. Then build Branchy and put its icon on my Desktop.

Sign in nowhere and use none of my subscriptions. When you are done, tell me what you did and how I start it.`,
  pasteFoot: 'Works with Claude Code, Codex and other coding agents.',
  shot: 'A task with a lead agent and the agents it brought in. The pictures on this page show example content.',
  shotAlt: 'A task in Branchy: a conversation with a lead agent in the middle, and at the right the lead with the two agents it gave work to',

  placesOver: 'What it is',
  placesH: 'Three places in one program',
  places: [
    ['Terminal', 'A conversation with an agent that reads, writes and runs code for you. Every step is one line, and it asks before it runs a command unless you said otherwise.', 'A conversation with an agent: the request, the answer with its steps, and the box to write in'],
    ['Groups', 'People, tasks and chat. Everyone brings their own agents to a task, and one agent can lead: it hands jobs to other models and reports back.', 'The list of groups, each with its people and its tasks'],
    ['Studio', 'The folder an agent works in, as a board. Files are tiles, folders are levels. Circle what is wrong with the pen and it goes to the agent as a picture.', 'The Studio: the files of a conversation as tiles on a board'],
  ],

  yoursOver: 'How it is put together',
  yoursH: 'Your work stays on your computer',
  yoursSub: 'Branchy has one part that is shared and one that is not. The part that runs your agents is yours alone.',
  planYours: 'Your computer',
  planShared: 'Shared',
  screens: ['Screens', 'What you see and click'],
  node: ['Node', 'Your agents, conversations and files'],
  hub: ['Hub', 'Accounts, groups, tasks, messages'],
  way: 'only what you share',
  facts: [
    ['Nothing of an agent leaves it', 'What an agent read, wrote or ran is kept by your own node. The hub runs no agent and keeps nothing one said.'],
    ['The hub can be your own machine', 'No account with anybody and no server in between. One person opens a hub, the others paste an invitation.'],
    ['Your own subscriptions', 'Branchy starts the tools you are signed in to. It has no key of yours and sells no usage.'],
  ],

  todayOver: 'Said plainly',
  todayH: 'What works today, and what does not',
  worksH: 'Works today',
  notH: 'Not built',
  works: ['Claude Code, Codex and models through Ollama', 'Tasks with a lead agent and its agents', 'Groups, chat, files and calls between two computers', 'The Studio with its pen', 'Schedules, skills and kits', 'Updates that install themselves, signed by the maker'],
  nots: ['Linux and macOS: the window is Windows only', 'Gemini and other models', 'A hub reachable from outside your network: today the same network or a VPN', 'https to a hub on another machine', 'A ready-made setup file signed for Windows', 'A pipeline and monitoring'],

  openOver: 'Given away',
  openH: 'A copy, as it is',
  open: [
    'I built Branchy in one month. I did not type the code: AI agents wrote it, under rules I wrote, and I tested what they made.',
    'This is a copy of it, given away. It is not perfect and it has bugs. I do not develop it in the open, and I will not fix it for you.',
    'Take it, fix what you need, and take it wherever you want. The rules the agents worked by are in the repository, next to the code they produced.',
  ],
  getCode: 'Get the code',
  rules: 'Read the rules',
  figures: ['1,769 automatic checks', '4 parts: window, screens, node, hub', '2 SQLite files', 'no telemetry'],

  handOver: 'By hand',
  handH: 'Install it yourself',
  needs: ['Windows 11', 'WSL with Ubuntu', 'Git and Node.js inside Ubuntu', 'the .NET 10 SDK on Windows', 'Claude Code, Codex or Ollama of your own'],
  steps: ['Inside Ubuntu', 'In Windows PowerShell, with your Ubuntu user name in place of "you"', 'Branchy opens. Make an account, add a subscription, and write to an agent.'],
  handNote: 'It writes one folder, %LOCALAPPDATA%\\BranchyNext, and an icon on your Desktop. The README in the repository says the rest, and how to remove it.',

  made: 'Made by Erich Kirsten',
  blog: 'Comments and likes are on the blog',
  licence: 'MIT licence',
}

const de = {
  name: 'Deutsch',
  title: 'Branchy: ein Arbeitsplatz für dich, dein Team und eure KI-Agenten',
  desc: 'Branchy ist ein Desktop-Arbeitsplatz für Windows, als Open Source verschenkt. Sprich mit Claude Code, Codex oder einem lokalen Modell, setz Menschen und Agenten an eine Aufgabe und zeig auf Dateien an einer Tafel. Deine Arbeit bleibt auf deinem Computer.',
  kicker: 'Windows 11 · Open Source · MIT',
  h1: 'Ein Arbeitsplatz für dich, dein Team und eure KI-Agenten.',
  lead: 'Sprich mit Claude Code, Codex oder einem Modell auf deinem eigenen Computer. Setz Menschen und ihre Agenten an dieselbe Aufgabe. Zeig auf Dateien an einer Tafel. Was ein Agent liest, schreibt und ausführt, bleibt auf deinem Computer.',
  pasteHead: 'Gib das deinem Coding-Agenten',
  copy: 'Kopieren',
  copied: 'Kopiert',
  prompt: `Installiere Branchy auf diesem Windows-Computer.

Es ist ein quelloffener Desktop-Arbeitsplatz für KI-Agenten:
${REPO}

Lies die README.md und folge dem Abschnitt "Install". Sag mir zuerst, was auf diesem Computer fehlt (WSL mit Ubuntu, Node.js, das .NET 10 SDK), und frag, bevor du etwas davon installierst. Dann baue Branchy und leg sein Symbol auf meinen Desktop.

Melde dich nirgends an und benutze keines meiner Abos. Wenn du fertig bist, sag mir, was du getan hast und wie ich es starte.`,
  pasteFoot: 'Funktioniert mit Claude Code, Codex und anderen Coding-Agenten.',
  shot: 'Eine Aufgabe mit einem leitenden Agenten und den Agenten, die er dazugeholt hat. Die Bilder auf dieser Seite zeigen Beispielinhalte.',
  shotAlt: 'Eine Aufgabe in Branchy: in der Mitte das Gespräch mit dem leitenden Agenten, rechts der Leiter mit den zwei Agenten, denen er Arbeit gegeben hat',

  placesOver: 'Was es ist',
  placesH: 'Drei Orte in einem Programm',
  places: [
    ['Terminal', 'Ein Gespräch mit einem Agenten, der für dich Code liest, schreibt und ausführt. Jeder Schritt ist eine Zeile, und er fragt, bevor er einen Befehl ausführt, außer du hast es anders gesagt.', 'Ein Gespräch mit einem Agenten: die Bitte, die Antwort mit ihren Schritten und das Feld zum Schreiben'],
    ['Gruppen', 'Menschen, Aufgaben und Chat. Jeder bringt seine eigenen Agenten an eine Aufgabe, und ein Agent kann leiten: Er gibt Arbeit an andere Modelle und berichtet zurück.', 'Die Liste der Gruppen, jede mit ihren Menschen und Aufgaben'],
    ['Studio', 'Der Ordner, in dem ein Agent arbeitet, als Tafel. Dateien sind Kacheln, Ordner sind Ebenen. Kreise mit dem Stift ein, was falsch ist, und der Agent bekommt es als Bild.', 'Das Studio: die Dateien eines Gesprächs als Kacheln auf einer Tafel'],
  ],

  yoursOver: 'Wie es gebaut ist',
  yoursH: 'Deine Arbeit bleibt auf deinem Computer',
  yoursSub: 'Branchy hat einen Teil, der geteilt wird, und einen, der es nicht wird. Der Teil, der deine Agenten ausführt, gehört dir allein.',
  planYours: 'Dein Computer',
  planShared: 'Geteilt',
  screens: ['Oberfläche', 'Was du siehst und anklickst'],
  node: ['Node', 'Deine Agenten, Gespräche und Dateien'],
  hub: ['Hub', 'Konten, Gruppen, Aufgaben, Nachrichten'],
  way: 'nur was du teilst',
  facts: [
    ['Nichts von einem Agenten verlässt ihn', 'Was ein Agent gelesen, geschrieben oder ausgeführt hat, behält dein eigener Node. Der Hub führt keinen Agenten aus und behält nichts, was einer gesagt hat.'],
    ['Der Hub kann dein eigener Rechner sein', 'Kein Konto bei irgendwem und kein Server dazwischen. Eine Person öffnet einen Hub, die anderen fügen eine Einladung ein.'],
    ['Deine eigenen Abos', 'Branchy startet die Werkzeuge, bei denen du angemeldet bist. Es hat keinen Schlüssel von dir und verkauft keine Nutzung.'],
  ],

  todayOver: 'Offen gesagt',
  todayH: 'Was heute geht und was nicht',
  worksH: 'Geht heute',
  notH: 'Nicht gebaut',
  works: ['Claude Code, Codex und Modelle über Ollama', 'Aufgaben mit einem leitenden Agenten und seinen Agenten', 'Gruppen, Chat, Dateien und Anrufe zwischen zwei Computern', 'Das Studio mit seinem Stift', 'Zeitpläne, Skills und Kits', 'Updates, die sich selbst installieren, vom Hersteller signiert'],
  nots: ['Linux und macOS: das Fenster gibt es nur für Windows', 'Gemini und andere Modelle', 'Ein Hub, der von außerhalb deines Netzes erreichbar ist: heute dasselbe Netz oder ein VPN', 'https zu einem Hub auf einem anderen Rechner', 'Eine fertige, für Windows signierte Setup-Datei', 'Eine Pipeline und Monitoring'],

  openOver: 'Verschenkt',
  openH: 'Eine Kopie, so wie sie ist',
  open: [
    'Ich habe Branchy in einem Monat gebaut. Den Code habe ich nicht getippt: KI-Agenten haben ihn geschrieben, nach Regeln, die ich geschrieben habe, und ich habe getestet, was sie gebaut haben.',
    'Das hier ist eine Kopie davon, verschenkt. Sie ist nicht perfekt und hat Fehler. Ich entwickle sie nicht öffentlich weiter, und ich repariere sie nicht für dich.',
    'Nimm sie, reparier, was du brauchst, und mach daraus, was du willst. Die Regeln, nach denen die Agenten gearbeitet haben, liegen im Repository, neben dem Code, den sie geschrieben haben.',
  ],
  getCode: 'Zum Code',
  rules: 'Die Regeln lesen',
  figures: ['1.769 automatische Prüfungen', '4 Teile: Fenster, Oberfläche, Node, Hub', '2 SQLite-Dateien', 'keine Telemetrie'],

  handOver: 'Von Hand',
  handH: 'Selbst installieren',
  needs: ['Windows 11', 'WSL mit Ubuntu', 'Git und Node.js in Ubuntu', 'das .NET 10 SDK unter Windows', 'dein eigenes Claude Code, Codex oder Ollama'],
  steps: ['In Ubuntu', 'In der Windows PowerShell, mit deinem Ubuntu-Benutzernamen statt "you"', 'Branchy öffnet sich. Leg ein Konto an, füg ein Abo hinzu und schreib einem Agenten.'],
  handNote: 'Es schreibt einen Ordner, %LOCALAPPDATA%\\BranchyNext, und ein Symbol auf deinen Desktop. Den Rest sagt die README im Repository, auch wie du es wieder entfernst.',

  made: 'Gemacht von Erich Kirsten',
  blog: 'Kommentare und Likes gibt es im Blog',
  licence: 'MIT-Lizenz',
}

const pt = {
  name: 'Português',
  title: 'Branchy: um espaço de trabalho para você, seu time e seus agentes de IA',
  desc: 'Branchy é um espaço de trabalho de desktop para Windows, entregue como código aberto. Converse com Claude Code, Codex ou um modelo local, coloque pessoas e agentes na mesma tarefa e aponte para arquivos em um quadro. Seu trabalho fica no seu computador.',
  kicker: 'Windows 11 · código aberto · MIT',
  h1: 'Um espaço de trabalho para você, seu time e seus agentes de IA.',
  lead: 'Converse com Claude Code, Codex ou um modelo no seu próprio computador. Coloque pessoas e os agentes delas na mesma tarefa. Aponte para arquivos em um quadro. O que um agente lê, escreve e executa fica no seu computador.',
  pasteHead: 'Cole isto no seu agente de código',
  copy: 'Copiar',
  copied: 'Copiado',
  prompt: `Instale o Branchy neste computador com Windows.

É um espaço de trabalho de desktop, de código aberto, para agentes de IA:
${REPO}

Leia o README.md e siga a seção "Install". Antes de tudo, me diga o que falta neste computador (WSL com Ubuntu, Node.js, o .NET 10 SDK) e pergunte antes de instalar qualquer coisa. Depois compile o Branchy e coloque o ícone dele na minha área de trabalho.

Não faça login em lugar nenhum e não use nenhuma das minhas assinaturas. Quando terminar, me diga o que você fez e como eu abro o programa.`,
  pasteFoot: 'Funciona com Claude Code, Codex e outros agentes de código.',
  shot: 'Uma tarefa com um agente líder e os agentes que ele chamou. As imagens desta página mostram conteúdo de exemplo.',
  shotAlt: 'Uma tarefa no Branchy: no meio a conversa com o agente líder, à direita o líder com os dois agentes a quem ele passou trabalho',

  placesOver: 'O que é',
  placesH: 'Três lugares em um programa',
  places: [
    ['Terminal', 'Uma conversa com um agente que lê, escreve e executa código para você. Cada passo é uma linha, e ele pergunta antes de executar um comando, a não ser que você tenha dito outra coisa.', 'Uma conversa com um agente: o pedido, a resposta com seus passos e a caixa para escrever'],
    ['Grupos', 'Pessoas, tarefas e chat. Cada um traz seus próprios agentes para a tarefa, e um agente pode liderar: ele passa trabalho para outros modelos e traz o resultado.', 'A lista de grupos, cada um com suas pessoas e tarefas'],
    ['Studio', 'A pasta em que um agente trabalha, como um quadro. Arquivos são blocos, pastas são níveis. Circule com a caneta o que está errado e isso vai para o agente como imagem.', 'O Studio: os arquivos de uma conversa como blocos em um quadro'],
  ],

  yoursOver: 'Como é montado',
  yoursH: 'Seu trabalho fica no seu computador',
  yoursSub: 'O Branchy tem uma parte que é compartilhada e uma que não é. A parte que roda os seus agentes é só sua.',
  planYours: 'Seu computador',
  planShared: 'Compartilhado',
  screens: ['Telas', 'O que você vê e clica'],
  node: ['Node', 'Seus agentes, conversas e arquivos'],
  hub: ['Hub', 'Contas, grupos, tarefas, mensagens'],
  way: 'só o que você compartilha',
  facts: [
    ['Nada de um agente sai dele', 'O que um agente leu, escreveu ou executou fica guardado no seu próprio node. O hub não roda nenhum agente e não guarda nada do que um deles disse.'],
    ['O hub pode ser a sua própria máquina', 'Sem conta com ninguém e sem servidor no meio. Uma pessoa abre um hub, as outras colam um convite.'],
    ['Suas próprias assinaturas', 'O Branchy abre as ferramentas em que você já está logado. Ele não tem nenhuma chave sua e não vende uso.'],
  ],

  todayOver: 'Dito de forma direta',
  todayH: 'O que funciona hoje e o que não funciona',
  worksH: 'Funciona hoje',
  notH: 'Não foi feito',
  works: ['Claude Code, Codex e modelos pelo Ollama', 'Tarefas com um agente líder e os agentes dele', 'Grupos, chat, arquivos e chamadas entre dois computadores', 'O Studio com a caneta', 'Agendamentos, skills e kits', 'Atualizações que se instalam sozinhas, assinadas por quem fez'],
  nots: ['Linux e macOS: a janela é só para Windows', 'Gemini e outros modelos', 'Um hub acessível de fora da sua rede: hoje, a mesma rede ou uma VPN', 'https para um hub em outra máquina', 'Um instalador pronto e assinado para Windows', 'Pipeline e monitoramento'],

  openOver: 'De presente',
  openH: 'Uma cópia, do jeito que está',
  open: [
    'Eu fiz o Branchy em um mês. Não digitei o código: agentes de IA escreveram, seguindo regras que eu escrevi, e eu testei o que eles fizeram.',
    'Isto é uma cópia dele, de presente. Não está perfeito e tem bugs. Eu não desenvolvo ele em aberto e não vou consertar para você.',
    'Pegue, arrume o que você precisar e leve para onde quiser. As regras que os agentes seguiram estão no repositório, ao lado do código que eles produziram.',
  ],
  getCode: 'Pegar o código',
  rules: 'Ler as regras',
  figures: ['1.769 verificações automáticas', '4 partes: janela, telas, node, hub', '2 arquivos SQLite', 'sem telemetria'],

  handOver: 'Na mão',
  handH: 'Instale você mesmo',
  needs: ['Windows 11', 'WSL com Ubuntu', 'Git e Node.js dentro do Ubuntu', 'o .NET 10 SDK no Windows', 'seu próprio Claude Code, Codex ou Ollama'],
  steps: ['Dentro do Ubuntu', 'No Windows PowerShell, com o seu usuário do Ubuntu no lugar de "you"', 'O Branchy abre. Crie uma conta, adicione uma assinatura e escreva para um agente.'],
  handNote: 'Ele grava uma pasta, %LOCALAPPDATA%\\BranchyNext, e um ícone na sua área de trabalho. O README do repositório explica o resto, e como remover.',

  made: 'Feito por Erich Kirsten',
  blog: 'Comentários e curtidas ficam no blog',
  licence: 'Licença MIT',
}

export const repo = REPO
export const words = { en, de, pt }
