# Servizi IA cinesi gratuiti (Qwen, DeepSeek, GLM, Kimi, SiliconFlow)

Ricerca per l'issue #11. Fonti consultate il 9 dicembre 2026 (documentazione, prezzi e termini ufficiali dei fornitori). La verifica CORS è stata fatta con richieste preflight reali (`OPTIONS` con `Origin: https://lucapontaaa.github.io`, `Access-Control-Request-Headers: authorization,content-type`), senza chiave. Criteri e confronto sono gli stessi della ricerca #2 (`docs/research/servizio-ia.md` sul branch `research/servizio-ia`), che raccomandava Google Gemini.

## Risposta breve

- **Nessun servizio cinese sostituisce Gemini come predefinito.** Nessuno offre insieme un piano gratuito **permanente**, lettura di immagini e PDF, output con JSON Schema e chiamate dal browser.
- **Unico candidato utile come alternativa: Zhipu / Z.ai, modelli `GLM-4.6V-Flash` (visione) e `GLM-4.7-Flash` (testo)**, segnati "Free" sul listino, quindi gratuiti in modo permanente e non con crediti di prova [Z1]. **Però oggi non si può chiamare dal browser**: il preflight CORS di `api.z.ai` risponde 200 **senza** `Access-Control-Allow-Origin` (vedi CORS). Finché è così, per black_board (sito statico senza backend) è inutilizzabile.
- **Qwen (Alibaba Cloud Model Studio, Singapore)**: è il migliore sul piano tecnico (immagini, JSON Schema `strict`, CORS ok), ma il gratuito è una **quota di prova per nuovi utenti**: in genere 1M token per modello, **valida 90 giorni**, poi pay‑as‑you‑go [A1]. Va bene come alternativa "per provare", non come predefinito.
- **Scartati**: **DeepSeek** (nessun piano gratuito, solo saldo prepagato; dati conservati in Cina) [D1][D4]; **Moonshot Kimi** (ricarica minima di 1 $ obbligatoria per usare l'API) [M1]; **SiliconFlow** (sul sito internazionale solo 1 $ di credito iniziale; i modelli gratuiti sono piccoli e con limiti fissi) [S1][S2].
- **Raccomandazione aggiornata**: resta **Gemini** come predefinito, con **Groq** e **OpenRouter `:free`** come alternative (da #2). **Qwen/Model Studio** si aggiunge come alternativa opzionale a tempo (prova 90 giorni). **Z.ai GLM Flash** va ricontrollato più avanti (CORS).

## Confronto

| Criterio | Google Gemini (free, da #2) | Qwen – Alibaba Model Studio (Singapore) | Z.ai GLM Flash | DeepSeek | Moonshot Kimi | SiliconFlow (.com) |
|---|---|---|---|---|---|---|
| Gratuito nel tempo? | **Sì**, piano free permanente (limiti per progetto) | **No**: quota nuovi utenti, ~1M token per modello, **90 giorni**, poi a pagamento; c'è l'opzione "Free Quota Only" per non pagare mai [A1] | **Sì**: `GLM-4.7-Flash`, `GLM-4.5-Flash`, `GLM-4.6V-Flash` segnati "Free" [Z1] | **No**: prepagato; nessun piano gratuito pubblicato [D1][D4] | **No**: serve una ricarica minima di 1 $ [M1] | **No** (solo 1 $ di crediti iniziali); modelli a 0 $ piccoli, limiti fissi [S1][S2] |
| Immagini | Sì | Sì (Qwen‑VL / Qwen3.x) [A3] | Sì (`GLM-4.6V-Flash`: "Video / Image / Text / File") [Z3] | Sì su `deepseek-flash` (fino a 600 immagini/richiesta) [D2] | — | Sì su alcuni modelli [S3] |
| PDF | **Nativo** (fino a 1000 pagine) | Solo PDF come immagini ("document parsing" Qwen‑VL); altrimenti testo estratto con PDF.js [A3] | Input "File" dichiarato per 4.6V; da verificare con un prototipo [Z3] | Servizio di parsing file/OCR a pagamento [D1] | — | — |
| Output strutturato | JSON Schema (sottoinsieme) | **JSON Schema `strict: true`** su Qwen3.7/3.8 Plus, Flash, Max e qwen4‑max; JSON Object sulla maggior parte [A2] | Solo JSON Object (`json_object`), nessun JSON Schema [Z2] | Solo JSON Object; può restituire contenuto vuoto [D3] | — | — |
| Contesto | 1M | Dipende dal modello | 128K (GLM‑4.6V) [Z3] | 1M [D1] | — | — |
| CORS dal browser | Sì | **Sì** su `dashscope-intl.aliyuncs.com` (origine riflessa); per i nuovi URL per workspace (`{WorkspaceId}.ap-southeast-1.maas.aliyuncs.com`) non verificabile senza account [A4] | **No**: preflight 200 senza `Access-Control-Allow-Origin` (sia `api.z.ai` sia `open.bigmodel.cn`) | Sì | Sì | Sì (`*`) |
| Uso dei dati | Nel free i dati **possono essere usati per l'addestramento** e letti da revisori | "will never use your data for model training" [A5] | API = servizio business: niente addestramento sui contenuti dell'utente finale, salvo sicurezza/abusi [Z4] | Dati trattati e **conservati nella Repubblica Popolare Cinese**; la policy prevede l'uso per migliorare e addestrare i modelli [D4] | — | — |
| Titolare / sede | Google | Alibaba Cloud (regione Singapore) | Jingsheng Hengxing Technology Pte. Ltd., Singapore [Z4] | Hangzhou DeepSeek AI Co., Cina [D4] | — | — |

### Qualità su contenuti universitari e in italiano

Nessun fornitore pubblica benchmark su neuroanatomia, elaborazione statistica dei segnali o italiano. Come in #2, **non ci sono fonti primarie**: la qualità va verificata con un prototipo, a parità di prompt. I modelli gratuiti di Z.ai sono le varianti "Flash"/leggere (la pagina descrive 4.6V‑Flash come "Lightweight, Completely Free" [Z3]), quindi ci si aspetta una qualità inferiore ai modelli di punta.

## Dettagli per fornitore

### Qwen – Alibaba Cloud Model Studio
- La quota gratuita esiste **solo nella regione Singapore**. Viene assegnata alla prima attivazione e dura **90 giorni**. Ogni modello ha la sua quota, "typically 1 million tokens", e ogni snapshot conta come modello separato. Dopo la scadenza o l'esaurimento si passa al **pay‑as‑you‑go**. Creare un nuovo account non dà altra quota [A1].
- Con **"Free Quota Only"** (spenta di default), finita la quota il servizio risponde **HTTP 403 `AllocationQuota.FreeTierOnly`** invece di addebitare. Per gli Studenti va consigliata esplicitamente [A1].
- Dal 15 settembre bisogna "complete your account information" prima di attivare Model Studio [A1]. Non ho verificato se serva una carta di pagamento: **la registrazione dall'Italia va provata a mano**.
- JSON Schema `strict` solo su alcuni modelli (vedi tabella) [A2].

### Z.ai (Zhipu GLM, versione internazionale)
- Gratuiti a listino: `GLM-4.7-Flash`, `GLM-4.5-Flash` (testo) e `GLM-4.6V-Flash` (visione). Per gli altri modelli c'è solo "Limited-time Free" sul *cached input storage*, il che **non** li rende gratuiti [Z1].
- I limiti dei modelli Flash non compaiono nel testo statico della documentazione (la pagina dei limiti si carica via JavaScript) [Z5].
- Output strutturato solo `json_object` [Z2].
- **Blocco CORS**: un `POST` senza chiave risponde 401 *con* `Access-Control-Allow-Origin`, ma il preflight `OPTIONS` risponde senza le intestazioni CORS. Un browser blocca quindi qualunque richiesta con `Authorization`. Si potrebbe aggirare solo con un proxy, che è escluso (niente backend).

### DeepSeek
- Prezzi solo a consumo (es. `deepseek-flash` 0,15–0,30 $/M token in input). Si scala dal "topped-up balance or granted balance" [D1], ma nessuna pagina ufficiale promette un saldo gratuito ai nuovi utenti.
- I termini chiedono di **non esporre la chiave "in browser or other client-side code"** [D5]: con la Chiave inserita dallo Studente il rischio resta sulla sua macchina, ma è in contrasto con la lettera dei termini.

### Moonshot Kimi
- "a minimum recharge of $1 is required to start using the API" [M1]: quindi non è gratuito.

### SiliconFlow
- Sul sito internazionale "start with $1 in free credits" [S1]. I limiti dei modelli gratuiti sono "fixed" [S2]. Secondo tracker di terzi (non primari) i modelli a 0 $ sono piccoli (es. Qwen3‑8B) e stanno soprattutto sul sito cinese, che richiede verifica dell'identità. Non adatto.

## Avvertenze (UE, dati, registrazione)
1. **Trasferimento dati extra‑UE**: tutti i candidati trattano i dati fuori dall'UE (Singapore per Alibaba e Z.ai, Cina per DeepSeek). Lo Studente va informato nella schermata della Chiave, come per Gemini. Non caricare dati personali.
2. **Età**: i termini DeepSeek parlano di minori di 18 anni "in the presence of a legal guardian" [D5]. Per Gemini il minimo è 18 anni. Gli studenti universitari di norma sono maggiorenni.
3. **Registrazione dall'Italia**: non verificata (niente iscrizioni in questa ricerca). Da provare a mano per Alibaba (dati account obbligatori) e Z.ai.
4. **Dati che cambiano**: le quote di prova e i modelli "Free" cambiano spesso. Il nome del modello e l'URL base vanno resi configurabili; gli errori 403/429 vanno gestiti con messaggi chiari.

## Fonti
- A1. Alibaba Model Studio, quota gratuita nuovi utenti (aggiornata 7/12/2026): https://www.alibabacloud.com/help/en/model-studio/new-free-quota
- A2. Alibaba, output strutturato Qwen: https://www.alibabacloud.com/help/en/model-studio/qwen-structured-output
- A3. Alibaba, visione (immagini, document parsing): https://www.alibabacloud.com/help/en/model-studio/vision
- A4. Alibaba, compatibilità OpenAI e base URL: https://www.alibabacloud.com/help/en/model-studio/compatibility-of-openai-with-dashscope
- A5. Alibaba Model Studio, sicurezza e privacy (aggiornata 11/10/2026): https://www.alibabacloud.com/help/en/model-studio/privacy-notice
- Z1. Z.ai, prezzi: https://docs.z.ai/guides/overview/pricing
- Z2. Z.ai, output strutturato: https://docs.z.ai/guides/capabilities/struct-output
- Z3. Z.ai, GLM‑4.6V: https://docs.z.ai/guides/vlm/glm-4.6v
- Z4. Z.ai, privacy policy e Data Processing Addendum API: https://docs.z.ai/legal-agreement/privacy-policy
- Z5. Z.ai, rate limit: https://docs.z.ai/api-reference/rate-limit
- D1. DeepSeek, modelli e prezzi: https://api-docs.deepseek.com/quick_start/pricing
- D2. DeepSeek, visione: https://api-docs.deepseek.com/guides/vision
- D3. DeepSeek, JSON Output: https://api-docs.deepseek.com/guides/json_mode
- D4. DeepSeek, privacy policy: https://cdn.deepseek.com/policies/en-US/deepseek-privacy-policy.html
- D5. DeepSeek, termini Open Platform: https://cdn.deepseek.com/policies/en-US/deepseek-open-platform-terms-of-service.html
- M1. Moonshot/Kimi, ricarica e limiti: https://platform.moonshot.ai/docs/pricing/limits
- S1. SiliconFlow, prezzi (FAQ): https://www.siliconflow.com/pricing
- S2. SiliconFlow, rate limits: https://docs.siliconflow.com/en/userguide/rate-limits/rate-limit-and-upgradation
- S3. SiliconFlow, visione: https://docs.siliconflow.com/en/userguide/capabilities/vision
- CORS (9/12/2026), preflight verso `api.deepseek.com`, `dashscope-intl.aliyuncs.com`, `api.moonshot.ai`, `api.siliconflow.com`/`.cn`: `Access-Control-Allow-Origin` valido. Verso `api.z.ai` e `open.bigmodel.cn`: 200 senza intestazioni CORS.
