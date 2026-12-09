# Quale Servizio IA gratuito usare

Ricerca per l'issue #2. Fonti consultate il 9 dicembre 2026 (pagine ufficiali dei fornitori; verifica CORS fatta con richieste preflight reali). I numeri cambiano spesso: ricontrollare prima di scriverli nell'interfaccia.

## Risposta breve

- **Predefinito: Google Gemini (API Gemini via Google AI Studio)**, modello `gemini-4-hydrogen` (con `gemini-3.5-flash-lite` come ripiego più economico in quota). È l'unico candidato che, nel piano gratuito, legge **PDF nativamente** oltre a immagini, ha **output strutturato con JSON Schema**, contesto da 1M token e risponde al preflight CORS dal browser.
- **Alternative selezionabili**:
  1. **Groq** (`qwen/qwen3.8-27b`): veloce, immagini (max 3 per richiesta) e JSON Schema `strict`, nessun PDF nativo (estrarre testo con PDF.js), non conserva i dati per default.
  2. **OpenRouter, modelli `:free`** (es. `google/gemma-4-31b-it:free`, `nvidia/nemotron-3.5-super-vl:free`): una sola chiave per molti modelli, ma solo 50 richieste/giorno senza acquisto di crediti e politica dati che dipende dal fornitore sottostante.
- **Scartato: Mistral**: il piano gratuito attuale **non include l'uso dell'API** (le chiamate rispondono HTTP 402).
- **Avvertenze principali** (vedi sotto): (1) i Termini Gemini vietano di offrire il piano *non a pagamento* a utenti nello SEE/UK/Svizzera tramite un'"API Client" — punto da valutare seriamente per studenti italiani; (2) nel piano gratuito Gemini i contenuti **possono essere letti da revisori umani e usati per l'addestramento**; (3) i limiti per i modelli di testo Gemini non sono pubblicati in documentazione, si vedono solo in AI Studio; (4) Gemini 3.8 Flash è gratuito solo **fino al 31 dicembre 2026**.

## Confronto

| Criterio | Google Gemini (free) | Groq (Free) | OpenRouter `:free` | Mistral |
|---|---|---|---|---|
| Uso API gratuito | Sì, per molti modelli (es. Gemini 4 Hydrogen, 3.8 Flash fino al 31/12/2026, 3.5 Flash-Lite) [1] | Sì, piano Free; il Developer richiede pagamento [6] | Sì, modelli con suffisso `:free` [8] | **No**: modalità Free "senza uso API", errore 402 [10] |
| Immagini | Sì [3] | Sì, `qwen3.8-27b`: max 3 immagini, 20 MB per richiesta con URL [5] | Sì, ~13 modelli free con input immagine [9] | — |
| PDF | **Sì, nativo**: fino a 1000 pagine, 50 MB, ~560 token/pagina (default) per Gemini 3/4 [4] | No (non menzionato) [5] | Dipende dal modello | — |
| Output strutturato | JSON Schema (sottoinsieme; alcune parole chiave ignorate) [11] | JSON Schema `strict: true` su gpt-oss-20b/120b, qwen3.8-27b [7] | Dipende dal modello | — |
| Limiti giornalieri free | Per progetto, reset a mezzanotte ora del Pacifico; valori per i modelli testo visibili solo in AI Studio [2] | Limiti esatti del Free non pubblicati; la tabella documentata (base Developer) dà p.es. 30 RPM / 1K RPD / 8K TPM / 200K TPD per `qwen3.8-27b` [5b] | 20 req/min; **50 req/giorno**, 1000/giorno se si sono acquistati ≥10 crediti [8] | — |
| CORS dal browser | Sì (preflight 200, `Access-Control-Allow-Origin` = origine) | Sì (`*`) | Sì (`*`) | Sì (`*`) ma inutile senza API gratuita |
| Dati usati per addestramento | **Sì nel free** ("Used to improve our products": Yes free / No paid); revisori umani possono leggere input e output [1][12] | Nessuna conservazione per default; log fino a 30 giorni per abuso/affidabilità; la pagina non parla di addestramento [13] | Impostazione separata per modelli free/paid; dipende dal fornitore [14] | — |
| Età minima | 18 anni; vietato in servizi rivolti a minori [12] | — | — | — |

### Qualità su contenuti universitari e in italiano

Nessun fornitore pubblica benchmark specifici per neuroanatomia, elaborazione statistica dei segnali o lezioni in italiano: su questo punto **non esistono fonti primarie** e la domanda va chiusa con un prototipo (stessa Domanda iniziale, es. un PDF di appunti di neuroanatomia, mandata ai 2–3 candidati, confrontando correttezza e italiano). Fattori oggettivi a favore di Gemini: contesto 1M token e input documento nativo (PDF, Office, OpenDocument) per Gemini 4 Hydrogen [3], quindi gli appunti dello Studente arrivano al modello con impaginazione e figure, non solo come testo estratto.

## Avvertenze in dettaglio

### 1. Termini Gemini e utenti nello SEE (critico)

Nei Termini aggiuntivi dell'API Gemini (in vigore dal 23 marzo 2026), sezione *Use Restrictions* [12]:

> "You may use only Paid Services when making API Clients available to users in the European Economic Area, Switzerland, or the United Kingdom."

Un "API Client" è definito come un sito/app che usa i Servizi; un accesso è "Paid Service" solo tramite un progetto Cloud con fatturazione attiva [12]. black_board è un sito che rende disponibile l'API a Studenti italiani. Il fatto che ogni Studente usi **la propria Chiave** (quindi lo Studente è a sua volta il cliente Google che accetta i Termini) attenua ma non chiarisce il punto: il testo non distingue. Non è una valutazione legale. Opzioni pratiche:
- presentare Gemini come scelta dello Studente, che accetta i termini Google con il proprio account, e mostrare il link ai Termini al momento dell'inserimento della Chiave;
- oppure suggerire di attivare la fatturazione sul proprio progetto (diventa "Paid": dati non usati per addestramento, ma possibili costi);
- tenere pronte le alternative (Groq/OpenRouter) se si preferisce evitare l'ambiguità.

### 2. Privacy degli appunti

Nel piano gratuito Gemini, Google usa i contenuti per migliorare i prodotti e "human reviewers may read, annotate, and process your API input and output"; i Termini chiedono di non inviare informazioni personali o riservate [12]. Va detto chiaramente allo Studente nella schermata della Chiave.

### 3. Chiave nel browser

La documentazione Gemini sconsiglia chiavi nel codice client e suggerisce un proxy backend [15]. Nel nostro modello la Chiave non è nel codice ma inserita dallo Studente e salvata solo nel suo browser, quindi il rischio è limitato alla sua macchina; resta buona pratica suggerire una chiave dedicata e un progetto senza fatturazione.

### 4. Limiti e modelli che cambiano

- I limiti del piano gratuito Gemini per i modelli di testo **non sono nella documentazione**: la pagina rimanda alla vista in AI Studio (https://aistudio.google.com/rate-limit), si applicano per progetto e non per Chiave [2]. L'app deve gestire errori 429 e mostrare un messaggio comprensibile.
- Gemini 3.8 Flash è gratuito solo fino al 31/12/2026 [1]: non usarlo come predefinito.
- Rendere il nome del modello configurabile (impostazioni), non cablato.

### 5. Effetto su altre decisioni

Il piano gratuito Gemini include anche modelli TTS (Gemini 3.8 Flash TTS, 3.8 Flash-Lite TTS) [1], potenzialmente utili per la voce sincronizzata con la stessa Chiave: da valutare nell'issue sulla voce.

## Fonti

1. Prezzi API Gemini (free tier e riga "Used to improve our products"): https://aistudio.google.com/docs/pricing (già https://ai.google.dev/gemini-api/docs/pricing)
2. Limiti di frequenza Gemini: https://aistudio.google.com/docs/rate-limits
3. Modelli Gemini (input di Gemini 4 Hydrogen, contesto 1M): https://aistudio.google.com/docs/models
4. Elaborazione documenti/PDF Gemini: https://aistudio.google.com/docs/document-processing
5. Groq vision: https://console.groq.com/docs/vision — 5b. Groq rate limits: https://console.groq.com/docs/rate-limits
6. Groq billing FAQ (piani Free/Developer): https://console.groq.com/docs/billing-faqs
7. Groq structured outputs: https://console.groq.com/docs/structured-outputs
8. OpenRouter limiti: https://openrouter.ai/docs/api/reference/limits
9. OpenRouter modelli gratuiti con input immagine: https://openrouter.ai/models?max_price=0&input_modalities=image
10. Mistral, uso e limiti (modalità Free senza API): https://docs.mistral.ai/admin/billing-usage/usage-limits
11. Gemini structured output: https://aistudio.google.com/docs/structured-output
12. Termini aggiuntivi API Gemini: https://aistudio.google.com/docs/terms (già https://ai.google.dev/gemini-api/terms)
13. Groq, i tuoi dati: https://console.groq.com/docs/your-data
14. OpenRouter, logging e training dei fornitori: https://openrouter.ai/docs/guides/privacy/provider-logging
15. Gemini, chiavi API: https://aistudio.google.com/docs/api-key
16. CORS: preflight `OPTIONS` con `Origin: https://lucapontaaa.github.io` verso `generativelanguage.googleapis.com`, `api.groq.com`, `openrouter.ai`, `api.mistral.ai` (9/12/2026): tutti rispondono con `Access-Control-Allow-Origin` valido.
