# Voce gratuita e sincronizzazione parola-per-parola su Mac

Ricerca per l'issue #3. Data: 9 dicembre 2026. Target: Mac, Safari e Chrome, costo zero, sito statico.

## Risposta breve

- **Motore principale: Web Speech API (`speechSynthesis`) con le voci di sistema di macOS.** È gratis, non scarica nulla, copre italiano, inglese e molte altre lingue, e sia Safari sia Chrome su Mac emettono l'evento `boundary` **per ogni parola**, con `charIndex` e `charLength`. Con questo sappiamo in ogni istante quale parola del Passo il Tutor sta pronunciando.
- **Usare solo voci locali** (`voice.localService === true`). In Chrome vanno escluse le voci di rete "Google …": sono note per non emettere `boundary` e per interrompersi dopo circa 15 secondi.
- **Un'utterance per frase** (o per Passo breve), non un testo lungo. Così si limitano i bug di coda e di cancel, e pausa e ripresa restano gestibili.
- **Ripiego per la sincronizzazione:** se per 1–2 secondi non arriva nessun `boundary`, stimare la posizione con un timer proporzionale ai caratteri (tarato su `rate`) e riallinearsi a `end`.
- **Voce neurale nel browser come opzione avanzata, non predefinita.** Kokoro-82M è di buona qualità in inglese ma scarica 86–326 MB, va veloce solo con WebGPU e la sua libreria JS supporta solo l'inglese. Piper/VITS in WASM ha l'italiano ("paola", 63 MB) ma non fornisce tempi per parola: andrebbero stimati o calcolati con un allineatore.

## 1. Web Speech API su macOS

### Supporto (MDN browser-compat-data, versione 8.1.12 del 3 dicembre 2026)

Questi dati vengono dal file `data.json` di `@mdn/browser-compat-data`, letto in locale.

| Funzione | Chrome | Safari |
|---|---|---|
| `speechSynthesis.speak/pause/resume/cancel/getVoices` | 33 | 7 |
| evento `boundary` su `SpeechSynthesisUtterance` | 33 | 7 |
| `SpeechSynthesisEvent.charIndex`, `elapsedTime`, `name` | 33 | 7 |
| `SpeechSynthesisEvent.charLength` | 77 | 16 |
| evento `voiceschanged` | 33 | 16 |

Nessuna nota di implementazione parziale per Chrome o Safari. Fonti:
- https://developer.mozilla.org/en-US/docs/Web/API/SpeechSynthesisUtterance/boundary_event
- https://developer.mozilla.org/en-US/docs/Web/API/SpeechSynthesisEvent
- https://github.com/mdn/browser-compat-data

### Come funziona davvero sotto il cofano (sorgenti)

- **Safari (WebKit)** usa `AVSpeechSynthesizer`. Il delegate `willSpeakRangeOfSpeechString` chiama `boundaryEventOccurred(..., SpeechWordBoundary, location, length)`: ogni parola produce quindi un `boundary` di tipo `word` con indice e lunghezza esatti. La pausa usa `pauseSpeakingAtBoundary:AVSpeechBoundaryImmediate`, cioè si ferma subito, anche a metà parola.
  https://github.com/WebKit/WebKit/blob/main/Source/WebCore/platform/cocoa/PlatformSpeechSynthesizerCocoa.mm
- **Chrome su Mac** usa anch'esso `AVSpeechSynthesizer` per le voci native. Dichiara gli eventi `START`, `END`, `WORD`, `PAUSE` e `RESUME` e traduce `willSpeakRangeOfSpeechString` in `TTS_EVENT_WORD`. Elenca anche le voci di sistema; i nomi duplicati vengono disambiguati con la lingua, per esempio "Eddy (italiano (Italia))".
  https://chromium.googlesource.com/chromium/src/+/main/content/browser/speech/tts_mac.mm
- Nessuno dei due motori emette `boundary` di tipo `sentence`. Le frasi le delimitiamo noi, con un'utterance per frase.

Conseguenza: su Mac **Safari e Chrome hanno lo stesso motore e la stessa granularità** (parola), purché in Chrome si usi una voce nativa.

### Voci disponibili (verifica locale, macOS 27.2.1)

Comando `say -v '?'` su questo Mac. Le voci it_IT preinstallate sono: Alice, Eddy, Flo, Grandma, Grandpa, Reed, Rocko, Sandy e Shelley. Ci sono più voci anche per en_US/en_GB (Samantha, Daniel, Eddy, Flo…), fr_FR, de_DE ed es_ES. Le voci "Eddy/Flo/Reed/Sandy/Shelley…" esistono in molte lingue, quindi si può dare al Tutor **la stessa identità vocale in lingue diverse**.

Le voci "Enhanced" o "Premium" scaricabili da Impostazioni di Sistema > Accessibilità > Contenuti letti suonano meglio. Il sito non può installarle, quindi va mostrato un suggerimento allo Studente. Le voci Siri e Personal Voice non sono esposte al web. Questo è da verificare a runtime: affidarsi solo a ciò che restituisce `getVoices()`.

### Bug noti e mitigazioni

| Problema | Dove | Mitigazione |
|---|---|---|
| Le voci "Google …" (remote, `localService=false`) non emettono `boundary` e si fermano dopo ~15 s senza `end` (Chromium bug 679437) | Chrome | Filtrare `localService === true`; utterance corte. Fonte: https://github.com/phetsims/utterance-queue/issues/60 |
| Un'utterance accodata subito dopo `cancel()` non riceve `start`/`end`/`boundary` | Safari (macOS e iOS), bug aperto | Dopo `cancel()` attendere un tick (`setTimeout` ~50–100 ms) prima di `speak()`. Fonte: https://bugs.webkit.org/show_bug.cgi?id=238189 |
| `getVoices()` vuoto al primo accesso | entrambi | Attendere `voiceschanged` (con timeout). |
| `speak()` può richiedere un gesto utente | entrambi (policy autoplay) | Avviare la Lezione da un click ("Inizia"). |
| `onboundary = …` sovrascrive altri handler | spec | Usare `addEventListener`. Fonte: MDN sopra. |

### Pausa e ripresa

`pause()` e `resume()` sono supportati e su Mac mappano su `AVSpeechSynthesizer` in entrambi i browser. Per un'interruzione dello Studente (Modalità continua) è più robusto fare così: `cancel()`, ricordare l'ultima `charIndex` ricevuta e, alla ripresa, riparlare dal confine di parola o di frase. Si evitano così stati inconsistenti dopo pause lunghe. Il workaround pause/resume periodico di PhET serve solo per le voci Google e non ci riguarda se le escludiamo.

## 2. Alternative neurali gratuite nel browser

### Kokoro-82M (kokoro-js / transformers.js)

- Modello Apache-2.0, 82M parametri, audio a 24 kHz. https://huggingface.co/hexgrad/Kokoro-82M
- Peso dei file ONNX: q8f16 86 MB, q8 92 MB, fp16 163 MB, fp32 326 MB. https://huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX/tree/main/onnx
- Il modello supporta en, ja, zh, es, fr, hi, **it** e pt-br. Le voci italiane `if_sara` e `im_nicola` hanno però **voto C**, e il README avverte che il supporto non inglese può essere scarso. https://huggingface.co/hexgrad/Kokoro-82M/blob/main/VOICES.md
- **kokoro-js supporta solo inglese US/UK**: la fonemizzazione accetta soltanto `"a"|"b"` (`en-us`/`en`). Supporta lo streaming (`TextSplitterStream`) e i device `wasm` e `webgpu`; su WebGPU è consigliato fp32. https://github.com/hexgrad/kokoro/tree/main/kokoro.js
- **Tempi per parola:** kokoro-js non li espone. Esiste la variante `onnx-community/Kokoro-82M-v1.0-ONNX-timestamped`, stesse dimensioni, che HeadTTS usa per restituire tempi per parola e visemi. HeadTTS è MIT ma **solo inglese**. https://huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX-timestamped , https://unpkg.com/@met4citizen/headtts@1.0.0/README.md
- **Latenza** (misure dell'autore di HeadTTS su MacBook Air M2): Chrome WebGPU fp32 dà ~1 s al primo byte e RTF 0,30; Chrome WASM q4 dà ~8,8 s al primo byte e RTF 2,87, cioè più lento del tempo reale e inutilizzabile. WebGPU è attivo di default in Safari 26 su macOS (https://webkit.org/blog/16993/news-from-wwdc25-web-technology-coming-this-fall-in-safari-26-beta/), ma non ho trovato misure di Kokoro su Safari: da testare.

### Piper / VITS (vits-web, onnxruntime-web WASM)

- `@diffusionstudio/vits-web`: `predict({text, voiceId})` restituisce un blob WAV; i modelli vengono messi in cache in OPFS. Non menziona WebGPU né timestamp. https://github.com/diffusionstudio/vits-web
- Le voci Piper coprono 37 lingue. In italiano ci sono `paola` (medium, **63 MB**) e `riccardo` (x_low). https://github.com/rhasspy/piper/blob/master/VOICES.md , https://huggingface.co/rhasspy/piper-voices/tree/main/it/it_IT/paola/medium
- Niente tempi per parola. Ci sono due strade: stima proporzionale ai caratteri e fonemi, oppure allineamento forzato con un modello CTC (wav2vec2), che aggiunge però un altro download.

### Confronto sintetico

| | Web Speech (voci macOS) | Kokoro (browser) | Piper/VITS (browser) |
|---|---|---|---|
| Costo/download | 0 / 0 MB | 0 / 86–326 MB | 0 / ~60 MB per voce |
| Italiano | sì, molte voci | modello sì (voto C), kokoro-js no | sì (paola) |
| Altre lingue | tutte quelle di macOS | 9 nel modello, 2 nella lib JS | 37 |
| Sync per parola | nativa (`boundary` + `charIndex`/`charLength`) | solo variante timestamped, solo EN | assente, va stimata |
| Latenza | immediata | ~1 s con WebGPU, inutilizzabile in WASM | da misurare (WASM) |
| Safari vs Chrome | stesso motore su Mac | WebGPU: Chrome ok, Safari 26 da testare | WASM ovunque |

## 3. Raccomandazione per black_board

1. **Modulo "Voce"** con un'interfaccia unica: `parla(frase, lingua) → eventi {parola: charIndex, charLength}`, più `pausa`, `riprendi` e `ferma`. La prima implementazione usa Web Speech.
2. Scelta della voce: filtrare `getVoices()` per `lang` e `localService`, preferire le voci "Enhanced/Premium" se presenti, poi le multilingua (Eddy, Flo, Sandy…) per dare coerenza al Tutor.
3. Ogni Passo viene diviso in frasi; ogni frase è un'utterance. L'animazione della Lavagna si aggancia ai `boundary` di parola (mappa `charIndex` → token del Passo).
4. Watchdog: se non arriva nessun `boundary` entro ~1,5 s da `start`, passare alla stima temporale (caratteri / velocità tarata), e riallinearsi a ogni `end`.
5. Dopo `cancel()`, un breve ritardo prima del prossimo `speak()` (bug WebKit 238189).
6. Più avanti, come opzione: una voce neurale inglese (Kokoro timestamped, solo se c'è WebGPU), con download esplicito e cache. Per l'italiano neurale non c'è oggi un'opzione browser con buona qualità e sync per parola.

## Domande aperte / da verificare con un prototipo

- Le voci Premium scaricate dall'utente compaiono in `getVoices()` sia in Safari sia in Chrome?
- Quanto è precisa `elapsedTime` e quanto ritardo c'è tra `boundary` e audio udibile? Serve una misura empirica.
- Kokoro WebGPU su Safari 26: funziona, e con quali tempi e quanta memoria?
