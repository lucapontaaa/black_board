# black_board — Glossario

Tra parentesi il nome usato nel codice.

**Studente** (`Student`): chi usa il sito per studiare; nessun account, tutto vive nel suo browser.

**Domanda iniziale** (`InitialQuestion`): ciò da cui parte una Lezione: testo scritto, eventualmente con un Allegato.

**Allegato** (`Attachment`): un PDF o un'immagine (appunti, slide, foto) che lo Studente carica con la Domanda iniziale; possono essere più d'uno. Può essere incluso a scelta nel File di lezione.

**Appunti del materiale** (`MaterialNotes`): ciò che il Tutor ricava dagli Allegati, blocco per blocco e con le pagine di provenienza. La Lezione si scrive da questi, e restano con la Lezione.

**Argomento** (`Topic`): una parte del materiale, con le sue pagine, fra cui lo Studente sceglie quando il materiale è lungo e non ha scritto una domanda.

**File di lezione** (`LessonFile`): una Lezione esportata come singolo file `.blackboard.json`, da passare ai compagni o aggiungere come Lezione di classe.

**Lezione** (`Lesson`): una spiegazione completa alla Lavagna generata a partire da una Domanda iniziale; è una sequenza ordinata di Passi.

**Passo** (`Step`): l'unità minima di una Lezione: cosa il Tutor dice e cosa disegna in sincrono.

**Lavagna** (`Board`): la superficie su cui il Tutor disegna, in stile pennarello su lavagna bianca (stampatello a mano, riquadri, frecce colorate, graffe, campiture tratteggiate).

**Figura** (`Figure`): un disegno anatomico o strutturale riusabile (es. sezione sagittale dell'encefalo, neurone), ricavato da un'immagine reale con licenza libera, che il Tutor posiziona sulla Lavagna e annota. Senza una Figura adatta il Tutor disegna a mano libera.

**Libreria di figure** (`FigureLibrary`): l'insieme delle Figure già pronte, condiviso nella repo, ognuna con la sua Fonte.

**Parte** (`FigurePart`): una struttura con nome dentro una Figura (es. talamo nella sezione sagittale) che il Tutor può evidenziare o etichettare senza indicarne la posizione.

**Fonte** (`Attribution`): autore, licenza e link dell'immagine da cui è ricavata una Figura; si mostra quando la Figura è sulla Lavagna.

**Tutor** (`Tutor`): uno dei personaggi predefiniti che spiegano (Marta, Leo, Sara): nome, stile di insegnamento e voci preferite. Lo Studente lo sceglie per una Lezione, e la Lezione lo ricorda.
_Da evitare_: avatar, assistente

**Stile di insegnamento** (`TeachingStyle`): il modo di spiegare di un Tutor (rigoroso, intuitivo, essenziale). Vale per tutto ciò che il Tutor dice, non per il Ripasso.

**Parlato** (`Speech`): ciò che il Tutor dice in un Passo, scritto per essere ascoltato: frasi scorrevoli, senza simboli né elenchi, numeri e formule come si pronunciano.

**Modalità continua** (`ContinuousMode`): il Tutor spiega tutta la Lezione di seguito; lo Studente può interromperlo scrivendo.
_Da evitare_: modalità video, autoplay

**Modalità interattiva** (`InteractiveMode`): il Tutor si ferma alla fine di ogni Passo e attende che lo Studente vada avanti.

**Metodo socratico** (`SocraticMethod`): opzione attivabile in qualsiasi momento, in entrambe le modalità: prima di ogni Passo chiave il Tutor pone una Domanda socratica e mostra il Passo solo dopo la risposta dello Studente.

**Passo chiave** (`KeyStep`): un Passo che contiene un concetto da far ragionare allo Studente; ha una Domanda socratica, una risposta attesa e un Indizio. Una Lezione ne ha di solito 2–4.

**Domanda socratica** (`SocraticQuestion`): la domanda con cui il Tutor fa arrivare lo Studente al contenuto di un Passo chiave. Al primo errore il Tutor dà l'Indizio, al secondo dà la soluzione.

**Indizio** (`Hint`): l'aiuto che il Tutor dà dopo la prima risposta sbagliata a una Domanda socratica.

**Foglio volante** (`SideSheet`): una mini-lezione di 1–3 Passi che appare sopra la Lavagna quando lo Studente dice di non aver capito un Passo; rispiega in modo diverso, poi si chiude.
_Da evitare_: popup, spiegazione extra

**Ripartenza** (`ResumePoint`): il Passo, scelto dal Tutor, da cui la Lezione riprende dopo che lo Studente si è bloccato; può essere precedente a quello in cui si trovava.

**Ripasso** (`Review`): ciò che segue una Lezione, quando lo Studente lo chiede: Appunti e Quiz. Si salva con la Lezione e viaggia nel File di lezione.

**Appunti** (`Notes`): il riassunto scritto di una Lezione, accompagnato dalla Lavagna finale di ogni Passo; si possono stampare.

**Quiz** (`Quiz`): domande di verifica su una Lezione: scelta multipla, flashcard e, se lo Studente le attiva, risposte aperte corrette dall'IA. Ogni domanda viene da un Passo, che lo Studente può rivedere se sbaglia.

**Altra spiegazione** (`Reexplanation`): una nuova Lezione sulla stessa Domanda iniziale, spiegata con un altro approccio; a differenza del Foglio volante rifà tutta la Lezione, non un solo Passo.

**Lezione di classe** (`ClassLesson`): un File di lezione, senza Allegato, aggiunto alla repo sotto una Materia e consultabile da tutti senza chiamare l'IA. Uno Studente la propone, il proprietario della repo la approva.

**Materia** (`Subject`): il gruppo di Lezioni di classe di un corso, per esempio "Neuroanatomia e scienze cognitive".

**Catalogo** (`Catalog`): l'elenco delle Lezioni di classe, rigenerato a ogni pubblicazione del sito, in cui lo Studente le cerca per Materia, titolo o domanda.

**Servizio IA** (`AIProvider`): un fornitore di modelli linguistici (Gemini, Claude, Groq…). Non c'è un predefinito: lo Studente mette la Chiave di uno o più servizi, scelti da un confronto.

**Compito** (`Task`): ciò che il sito chiede a un Servizio IA: leggere il materiale, scrivere la Lezione, valutare una risposta, preparare un Foglio volante. Ogni Compito va al Servizio IA più adatto fra quelli con la Chiave; se non risponde, al successivo.

**Chiave** (`ApiKey`): la chiave API personale dello Studente per un Servizio IA; resta solo nel suo browser. Può essere di un piano gratuito o a pagamento.
