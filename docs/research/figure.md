# Ricerca: Figure anatomiche fedeli a immagini reali

Issue: #5. Fonti consultate il 9 dicembre 2026, tutte primarie: API e pagine di Wikimedia Commons, repo degli strumenti, documentazione di Google AI Studio.

## Domanda

Come ottenere, senza spendere nulla, Figure anatomiche in stile pennarello ma fedeli all'anatomia reale (encefalo in sezione sagittale, coronale e assiale, neurone, sinapsi, midollo, organi)? Gli aspetti da coprire sono: fonti con licenza libera e obblighi di attribuzione, tracing in contorni vettoriali, possibilità di usare un Servizio IA gratuito, formato di salvataggio con parti etichettabili.

## Raccomandazione in breve

1. **La fedeltà viene dalle fonti, non dall'IA.** Si parte da illustrazioni mediche con licenza libera su Wikimedia Commons (preferibilmente PD o CC BY) e da Servier Medical Art (CC BY 4.0).
2. **Pipeline offline, eseguita dai manutentori:** sorgente SVG o raster, poi semplificazione o tracing (potrace o vtracer), pulizia manuale, assegnazione degli ID alle parti e infine commit nella Libreria di figure.
3. **Lo stile pennarello si applica a runtime**, nel browser, con Rough.js sui `path` dell'SVG pulito. Lo stesso file di Figura funziona quindi con qualsiasi stile.
4. **Formato:** un SVG per Figura, con un `<g id>` per ogni parte, e accanto un JSON di metadati con etichette in italiano, punti di ancoraggio e attribuzione.
5. **IA:** nessun modello di generazione immagini è gratuito nel free tier di Gemini. Il Servizio IA (un modello testuale gratuito) va usato per *scegliere e annotare* Figure esistenti, non per disegnarle. Quando una Figura manca, si ricorre a un fallback nel browser (ricerca su Commons e tracing con imagetracerjs) segnalato come "bozza", oppure a un semplice schema.

## 1. Fonti di immagini reali con licenza libera

### Wikimedia Commons

- Il riuso non richiede alcun permesso. Le condizioni però variano da file a file: alcune licenze richiedono di **attribuire l'autore originale**, alcune di **indicare la licenza** (con link) e alcune che **le opere derivate abbiano la stessa licenza** (ShareAlike). Per il PD l'attribuzione non è obbligatoria ma è raccomandata. Va attribuito l'autore, non chi ha caricato il file. Fonte: <https://commons.wikimedia.org/wiki/Commons:Reusing_content_outside_Wikimedia>
- Per CC BY e CC BY-SA la "credit line" deve contenere autore, titolo o fonte e licenza: <https://commons.wikimedia.org/wiki/Commons:Credit_line>
- Licenza e autore si leggono in modo automatico con l'API `prop=imageinfo&iiprop=extmetadata` (campi `LicenseShortName`, `Artist`), che permette di generare l'attribuzione in automatico. L'API risponde con `Access-Control-Allow-Origin: *` se si aggiunge `origin=*` (<https://www.mediawiki.org/wiki/API:Cross-site_requests>), e anche `upload.wikimedia.org` invia `Access-Control-Allow-Origin: *`. Questo è verificato con richieste reali ed è utile per il fallback nel browser.

Candidati verificati tramite API (licenza letta da `extmetadata`):

| Figura | File Commons | Licenza | Autore |
|---|---|---|---|
| Encefalo, sezione sagittale | `File:Brain_human_sagittal_section.svg` | CC BY 2.5 | Patrick J. Lynch |
| Encefalo, vista inferiore | `File:Brain_human_normal_inferior_view_with_labels_en.svg` | CC BY 2.5 | derivato da Patrick J. Lynch |
| Neurone | `File:Complete_neuron_cell_diagram_en.svg` | Public domain | LadyofHats (Mariana Ruiz) |
| Neurone multipolare | `File:Blausen_0657_MultipolarNeuron.png` | CC BY 3.0 | BruceBlaus (Blausen Medical) |
| Sinapsi | `File:SynapseSchematic_en.svg` | **CC BY-SA 4.0** | Thomas Splettstoesser |
| Midollo, sezione | `File:Medulla_spinalis_-_Section_-_English.svg` | CC BY 2.5 | Polarlys |
| Midollo, tratti | `File:Spinal_cord_tracts_-_English.svg` | **CC BY-SA 3.0** | Polarlys et al. |
| Tavole di Gray (es. encefalo) | `File:Gray715.png`, `File:Gray677.png` | Public domain | Henry Vandyke Carter |

Note:
- Le **tavole di Gray's Anatomy (1918)** sono di pubblico dominio e anatomicamente autorevoli. Sono raster a tratteggio fitto, quindi vanno ricalcate a mano o semplificate parecchio prima del tracing. Sono la fonte migliore per le sezioni coronali e assiali.
- **ShareAlike (BY-SA):** una Figura derivata da un file BY-SA deve uscire anch'essa in BY-SA. Si può fare, purché la licenza resti indicata *per singola Figura* nel suo file di metadati. In alternativa si preferiscono fonti PD o CC BY.
- I file SVG di Commons sono già vettoriali: in quei casi il tracing **non serve**. Si estraggono i path dei contorni principali, scartando campiture, gradienti e testo.

### Servier Medical Art (SMART)

- Più di 3.000 illustrazioni mediche gratuite, tutte **CC BY 4.0** ("Every image is free to use under the Creative Commons Attribution 4.0 license"). Il riuso, l'adattamento e l'uso commerciale sono consentiti con attribuzione. Fonte: <https://smart.servier.com/>
- Lo stile è pulito e a contorni, quindi adatto alla semplificazione. Copre bene organi, neuroni e sinapsi.

### Obblighi pratici per il repo

- Per ogni Figura va salvato in `metadata.json`: URL della fonte, autore, licenza (con URL), e la nota "modificata (semplificata e ridisegnata)".
- L'interfaccia mostra la credit line quando la Figura è sulla Lavagna, ad esempio come tooltip o piè di pagina, e in una pagina "Crediti figure" generata dai metadati.

## 2. Dal riferimento al contorno vettoriale

| Strumento | Cosa fa | Licenza | Uso consigliato |
|---|---|---|---|
| **potrace** 1.16 | Bitmap in bianco e nero (PBM/PGM/PPM/BMP) convertita in SVG/PDF con curve lisce. Insieme a `mkbitmap` per sogliare grigi e colori. <https://potrace.sourceforge.net/> | GPL (programma) | Offline, CLI, da parte dei manutentori. L'SVG prodotto non eredita la GPL. |
| esm-potrace-wasm | Build ESM e WASM di potrace per il browser. <https://github.com/tomayac/esm-potrace-wasm> | GPL-2.0 | Da evitare nel codice del sito, a meno di accettare la GPL per il sito. |
| **vtracer** | Raster a colori convertito in vettoriale (Rust, con CLI e WASM). <https://github.com/visioncortex/vtracer> | MIT | Alternativa offline o WASM senza vincoli GPL. |
| **imagetracerjs** | Tracing raster-SVG in JS puro. <https://github.com/jankovicsandras/imagetracerjs> | Unlicense / pubblico dominio | Fallback nel browser. |
| **simplify-js** | Semplificazione di polilinee (Ramer-Douglas-Peucker e distanza radiale). <https://github.com/mourner/simplify-js> | BSD-2-Clause | Riduce i punti del tracing per ottenere un tratto più "a mano". |
| **SVGO** | Ottimizzazione e pulizia degli SVG. <https://github.com/svg/svgo> | MIT | Rimuove metadati e gruppi inutili. Va configurato per **preservare gli `id`**. |
| **Rough.js** | Disegno "sketchy" su Canvas e SVG, meno di 9 kB, con `rc.path(d, {roughness, bowing, strokeWidth, fillStyle:'hachure'})`. <https://github.com/rough-stuff/rough> | MIT | Stile pennarello a runtime, con campiture tratteggiate. |
| perfect-freehand | Tratti a pressione variabile. <https://github.com/steveruizok/perfect-freehand> | MIT | Opzionale, per un tratto pennarello più spesso o variabile. |

Pipeline consigliata (offline, uno script nel repo):

1. **Sorgente.** Se è un SVG di Commons o Servier, si estraggono i contorni dei path. Se è un raster (Gray), si fa `mkbitmap` più `potrace -s`, oppure si usa `vtracer`.
2. **Pulizia manuale** in Inkscape: si tengono solo i contorni anatomici significativi, cioè circa 5–25 parti per Figura, ognuna come path chiuso o aperto. Si eliminano testo, ombre e gradienti.
3. **Semplificazione** con simplify-js o con "Simplify" di Inkscape. Pochi punti danno un tratto più credibile come "disegnato a mano".
4. **Nomina delle parti:** `id` stabili in inglese kebab-case (`corpus-callosum`, `cerebellum`), etichette italiane nel JSON.
5. **SVGO** con `cleanupIds` disattivato.
6. A runtime, Rough.js ridisegna ogni `path` con `roughness` intorno a 1–1.5 e `strokeWidth` intorno a 3–4. Il seed è fisso per Figura, così il tratto resta identico a ogni render. Le campiture tratteggiate si usano per evidenziare una parte.

La fedeltà è garantita perché le *geometrie* restano quelle della fonte. Lo stile modifica solo il tratto e non la forma.

## 3. Si può usare un Servizio IA gratuito?

- **Generazione di immagini:** nella pagina prezzi dell'API Gemini *tutti* i modelli di immagine (Nano Banana, Nano Banana 2/2.1/3, Nano Banana Pro) risultano "Free Tier: Not available". I modelli testuali Flash e Flash-Lite invece sono "Free of charge", ma i dati del free tier possono essere usati per migliorare i prodotti. Fonte: <https://aistudio.google.com/docs/pricing> (in precedenza ai.google.dev/gemini-api/docs/pricing). Con una Chiave gratuita, quindi, non si possono generare raster.
- **Comprensione di immagini:** Gemini accetta immagini in input (inline fino a 20 MB per richiesta) e restituisce bounding box (coordinate 0–1000) e, da Gemini 2.5, maschere di segmentazione con etichetta. Fonte: <https://aistudio.google.com/docs/image-understanding>. Questo è utile per **posizionare le etichette** su una Figura, o su un'immagine caricata dallo Studente, ma non per produrre un contorno anatomico affidabile.
- **SVG scritto da un LLM** (il codice `path` generato dal modello testuale): costa zero, ma non è fedele. Le forme anatomiche complesse escono inventate. Il risultato è accettabile solo per schemi semplici (frecce, riquadri, un neurone stilizzato) e va marcato come schema.

Conclusione: all'IA conviene affidare la **selezione** della Figura dalla Libreria (tramite un indice con id, sinonimi e parti), la **scelta delle parti da evidenziare** e il **testo delle etichette**, non il disegno.

Fallback per Figura mancante, tutto nel browser e gratuito:
1. Il Tutor propone una query. Il sito interroga l'API di Commons (`list=search`, namespace File, `origin=*`) e filtra per licenza (PD, CC0, CC BY, CC BY-SA) leggendo `extmetadata`.
2. Si scarica l'immagine da `upload.wikimedia.org` (CORS aperto) e la si traccia con imagetracerjs più simplify-js, poi la si disegna con Rough.js.
3. La Figura viene marcata "bozza non verificata", con la credit line generata. Lo Studente può segnalarla come candidata alla Libreria: a quel punto entra nella pipeline offline e un manutentore la rivede.

## 4. Formato delle Figure nella Libreria

```
figures/
  brain-sagittal/
    figure.svg        # solo contorni puliti, un <g id> per parte
    figure.json       # metadati
```

`figure.svg` (estratto):

```svg
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 800">
  <g id="cerebral-cortex"><path d="..."/></g>
  <g id="corpus-callosum"><path d="..."/></g>
  <g id="cerebellum"><path d="..."/></g>
</svg>
```

`figure.json`:

```json
{
  "id": "brain-sagittal",
  "title": "Encefalo – sezione sagittale mediana",
  "aliases": ["sagittale", "emisezione mediana"],
  "view": "sagittal",
  "parts": {
    "corpus-callosum": { "label": "Corpo calloso", "anchor": [520, 310] },
    "cerebellum": { "label": "Cervelletto", "anchor": [760, 600] }
  },
  "source": {
    "url": "https://commons.wikimedia.org/wiki/File:Brain_human_sagittal_section.svg",
    "author": "Patrick J. Lynch",
    "license": "CC BY 2.5",
    "licenseUrl": "https://creativecommons.org/licenses/by/2.5/",
    "modified": "contorni semplificati e ridisegnati"
  }
}
```

Motivi della scelta:
- Il **SVG puro** si apre e si corregge con Inkscape, è leggibile nelle diff git e non porta con sé lo stile.
- Gli **`id` sui gruppi** permettono al Passo di dire "evidenzia `corpus-callosum`" e di animarne il tracciamento (con `stroke-dasharray` o ridisegnando con Rough.js il path della parte).
- Le **ancore delle etichette** sono nel JSON e non nell'SVG. Così le etichette vengono disegnate in stampatello a mano con le frecce dalla Lavagna e restano localizzabili.
- Il campo **`source`** rende verificabile l'obbligo di attribuzione e permette di generare la pagina dei crediti.

## Domande aperte

- Le sezioni coronali e assiali hanno pochi SVG puliti su Commons. Va valutato se ricalcarle dalle tavole di Gray (PD) o da Servier (CC BY).
- Va deciso se accettare fonti BY-SA nella Libreria (con licenza per singola Figura) o limitarsi a PD e CC BY.
- Le Figure di bozza promosse dagli Studenti vanno revisionate: questo dipende dal flusso delle Lezioni di classe.
