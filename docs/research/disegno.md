# Disegno stile pennarello animato

Ricerca per l'issue #4. Fonti primarie consultate il 9 dicembre 2026 (repo GitHub, registro npm, documentazione ufficiale, repo `google/fonts`).

## Domanda

Con quali librerie e tecniche si ottiene nel browser (Mac: Safari, Chrome, Firefox) una **Lavagna** in stile pennarello disegnata tratto per tratto: tratti "a mano", animazione progressiva, stampatello a mano con licenza libera, campiture tratteggiate, frecce e graffe, formule e grafici di segnali nello stesso stile, durata controllabile per sincronizzarsi con la voce?

## Raccomandazione in breve

| Esigenza | Scelta | Licenza |
|---|---|---|
| Forme, riquadri rossi, frecce, graffe, contorni, campiture tratteggiate | **Rough.js** 4.6.6, renderer SVG | MIT |
| Tratto a pennarello con spessore variabile (contorni spessi degli organi, sottolineature) | **perfect-freehand** 1.2.3 | MIT |
| Stampatello a mano | **Architects Daughter** (principale), alternative **Gochi Hand**, **Patrick Hand SC**; titoli: **Permanent Marker** | OFL 1.1 / Apache 2.0 |
| Formule | **MathJax 4** `tex2svg` con `fontCache: 'none'` (glifi come `<path>`) | Apache 2.0 |
| Grafici di segnali | Campionare la funzione e passare i punti a `rough.curve`/`linearPath` (o a perfect-freehand) | MIT |
| Animazione | **SVG + Web Animations API** nativa (`pathLength=1` + `stroke-dashoffset`), nessuna libreria | standard web |
| Sincronia voce | Un'unica timeline per Passo, con durate in ms calcolate dalla lunghezza dei tratti e "seek" tramite `Animation.currentTime` | standard web |

Tutto è gratuito, open source e funziona offline in un sito statico. Da evitare **GSAP/DrawSVG**: è gratuito ma distribuito con la "GSAP Standard License", non con una licenza open source ([npm `gsap`](https://registry.npmjs.org/gsap/latest), campo `license`).

## 1. Tratti "a mano": Rough.js

- Repo: <https://github.com/rough-stuff/rough>. Licenza **MIT**. Ultima versione npm **4.6.6**, pubblicata il 20/11/2023 ([registro npm](https://registry.npmjs.org/roughjs)). È stabile ma poco attivo: ultimo push sul repo a luglio 2024. Per noi è accettabile, perché è una libreria piccola e senza dipendenze.
- Disegna linee, curve, archi, poligoni, rettangoli, ellissi e **path SVG arbitrari** (`rc.path(d, opts)`), sia su Canvas sia su SVG ([README](https://github.com/rough-stuff/rough#readme)).
- Opzioni utili ([wiki delle opzioni](https://github.com/rough-stuff/rough/wiki)):
  - `roughness` (predefinito 1; 0 = perfetto) e `bowing` (curvatura delle linee): servono a calibrare l'effetto "mano".
  - `seed`: rende il disegno **deterministico**. È essenziale perché una Lezione rigiocata o una Lezione di classe si ridisegnino identiche.
  - `fillStyle`: `hachure` (predefinito), `cross-hatch`, `zigzag`, `zigzag-line`, `dots`, `dashed`, `solid`. Coprono le **campiture tratteggiate/scarabocchiate** richieste. Si regolano con `hachureAngle` (predefinito -41°), `hachureGap` e `fillWeight`.
  - `strokeWidth`, `stroke` per i colori del pennarello (rosso, blu, verde, nero).
  - `disableMultiStroke` / `disableMultiStrokeFill`: Rough.js ripassa ogni linea due volte per l'effetto schizzo. Disattivarlo produce un tratto singolo, più simile al pennarello e più semplice da animare.
  - `preserveVertices`: tiene fermi gli estremi, utile per le punte delle frecce.
- Il `generator` produce oggetti `Drawable` che si convertono in stringhe di path con `generator.toPaths(drawable)` e `opsToPath` ([src/generator.ts](https://github.com/rough-stuff/rough/blob/master/src/generator.ts)). Il nostro motore può quindi ottenere i **singoli path** (contorno e ogni linea di tratteggio) e animarli uno per uno.

**Mappatura sullo stile richiesto**
- *Termine chiave in riquadro rosso*: `rectangle` con `stroke:'#d22'`, `roughness≈1`, `bowing≈1`, attorno al bounding box del testo.
- *Frecce colorate*: `curve` o `line` per l'asta, più due `line` per la punta con `preserveVertices:true`.
- *Graffe*: non esistono come primitiva. Si costruiscono come path SVG (due curve cubiche per metà) e si passano a `rc.path(...)`, oppure come punti a perfect-freehand.
- *Campiture*: `fill` + `fillStyle:'hachure'|'cross-hatch'|'zigzag'`, con colore semitrasparente.

## 2. Tratto a pennarello spesso: perfect-freehand

- Repo: <https://github.com/steveruizok/perfect-freehand>. Licenza **MIT**, versione **1.2.3** del 01/02/2026 ([release](https://github.com/steveruizok/perfect-freehand/releases)). È usata da tldraw/Excalidraw.
- `getStroke(points, options)` restituisce il **poligono di contorno** di un tratto. Le opzioni principali sono `size`, `thinning`, `smoothing`, `streamline`, `simulatePressure`, `start/end.taper` e `last` ([README](https://github.com/steveruizok/perfect-freehand#readme)). Con `thinning: 0` lo spessore è costante, come un pennarello a punta tonda.
- Il risultato è un'area **piena**, non una linea, quindi non si anima con `stroke-dashoffset`. Ci sono due modi di animarla:
  1. ricalcolare `getStroke(points.slice(0, k))` a ogni frame (è economico, la libreria è pensata per l'input live; `last:false` durante il disegno);
  2. usare come **maschera** una linea centrale animata con dashoffset e spessore ≥ `size`, applicata al poligono pieno.
- Uso consigliato: **contorni neri spessi degli organi** delle Figure, sottolineature, graffe e frecce enfatiche. Per i tratteggi resta Rough.js.

## 3. Font in stampatello a mano (licenze libere)

Verificati sui file `METADATA.pb` del repo ufficiale <https://github.com/google/fonts>. Le cartelle `ofl/` e `apache/` indicano la licenza, il cui testo si trova in `OFL.txt` o `LICENSE.txt` nella stessa cartella.

| Font | Designer | Licenza | Note |
|---|---|---|---|
| **Architects Daughter** | Kimberly Geswein | OFL 1.1 ([cartella](https://github.com/google/fonts/tree/main/ofl/architectsdaughter)) | Stampatello tecnico da lavagna, molto leggibile in maiuscolo. **Scelta principale.** |
| Gochi Hand | HT Fonts | OFL 1.1 ([cartella](https://github.com/google/fonts/tree/main/ofl/gochihand)) | Più "pennarello", tratto più spesso |
| Patrick Hand SC | Patrick Wagesreiter | OFL 1.1 ([cartella](https://github.com/google/fonts/tree/main/ofl/patrickhandsc)) | Solo maiuscoletto, include latin-ext (accenti italiani sicuri) |
| Covered By Your Grace | Kimberly Geswein | OFL 1.1 ([cartella](https://github.com/google/fonts/tree/main/ofl/coveredbyyourgrace)) | Alternativa più irregolare |
| Kalam | Indian Type Foundry | OFL 1.1 ([cartella](https://github.com/google/fonts/tree/main/ofl/kalam)) | Tre pesi (Light/Regular/Bold) |
| **Permanent Marker** | Font Diner | Apache 2.0 ([cartella](https://github.com/google/fonts/tree/main/apache/permanentmarker)) | Pennarello vero e proprio, per titoli ed enfasi |
| Schoolbell | Font Diner | Apache 2.0 ([cartella](https://github.com/google/fonts/tree/main/apache/schoolbell)) | Alternativa |
| Virgil (font storico di Excalidraw) | Excalidraw | OFL 1.1 ([repo](https://github.com/excalidraw/virgil)) | Coerente con l'estetica Rough.js |

Note:
- Il testo va forzato in maiuscolo con `text-transform: uppercase` o lato dati, e i font vanno **inclusi nel sito** (self-hosting dei `.ttf`/`.woff2` con il file di licenza accanto). OFL e Apache 2.0 lo permettono. Così non si dipende da Google Fonts CDN, a vantaggio di privacy e funzionamento offline.
- Prima di adottare un font va controllato che abbia i glifi italiani (à è é ì ò ù). Alcuni font "latin" del 2010-2011 coprono solo latin base: va verificato aprendo il file (per esempio con opentype.js).

### Scrivere il testo "tratto per tratto"

Un font normale ha glifi a **contorno chiuso**: animare il loro `stroke` disegna il bordo della lettera, non la lettera. Le tecniche possibili sono tre:

1. **Rivelazione a tendina per lettera (consigliata)**. Si ottengono i path dei glifi con **opentype.js** (MIT, v2.0.0, <https://github.com/opentypejs/opentype.js>), con `font.getPath(text, x, y, size)` o per glifo. Ogni lettera si rivela con un `clipPath`/`mask` che si allarga da sinistra a destra (o dall'alto in basso), in circa 60–120 ms per lettera. A velocità normale l'effetto è "scritto a mano", costa poco e funziona con qualunque font della tabella.
2. **Maschera con linea centrale animata**. Rende un tratto vero, ma richiede lo scheletro di ogni glifo: troppo lavoro per un font a mano.
3. **Font a linea singola** (glifi a tracciato aperto), per esempio **Relief SingleLine** (OFL 1.1, <https://github.com/isdat-type/Relief-SingleLine>, disponibile anche in formato SVG font a tracciati aperti nella cartella `fonts/open_svg`). Il tratto si anima davvero con dashoffset, e con perfect-freehand o un leggero jitter Rough.js lungo il tracciato diventa "a mano". Lo stile di partenza però è un sans geometrico, non uno stampatello a mano. Va tenuto come **esperimento** (vedi Domande aperte). I font Hershey hanno licenze poco chiare tra i vari repository e non li consigliamo.

## 4. Animazione progressiva

**Base: SVG + Web Animations API (WAAPI)**, senza librerie.

- Su ogni `<path>` che rappresenta un tratto si imposta `pathLength="1"`, `stroke-dasharray: 1` e si anima `stroke-dashoffset` da 1 a 0. MDN documenta che le dash sono calcolate rispetto al `pathLength` dichiarato ([MDN pathLength](https://developer.mozilla.org/en-US/docs/Web/SVG/Reference/Attribute/pathLength)), quindi non serve misurare con `getTotalLength()` (che resta utile per calcolare la **durata**, proporzionale alla lunghezza reale).
- `element.animate(keyframes, {duration, delay, fill})` restituisce un oggetto `Animation` con `play()`, `pause()`, `currentTime` (posizionamento in ms), `updatePlaybackRate()` e la promise `finished` ([MDN, Using the Web Animations API](https://developer.mozilla.org/en-US/docs/Web/API/Web_Animations_API/Using_the_Web_Animations_API)). Basta questo per pausa, ripresa e salto quando lo Studente interrompe il Tutor.
- I tratti di Rough.js (contorno + ogni linea di tratteggio, ottenuti con `toPaths`) diventano path separati animati in sequenza: prima il contorno, poi il tratteggio a "zig-zag" veloce, come una mano che campisce.
- Il testo usa la tendina della sezione 3, le formule la sezione 5, il tratto pieno di perfect-freehand la sezione 2.
- **SVG o Canvas?** SVG: DOM ispezionabile, testo accessibile, nitido in zoom/Retina, salvabile come immagine per gli Appunti. Canvas conviene solo con migliaia di tratti contemporanei, che una Lavagna non dovrebbe raggiungere.
- Librerie opzionali, non necessarie: Vivus (MIT, <https://github.com/maxwellito/vivus>, fermo dal 2022), anime.js (MIT, v5.0.1, <https://github.com/juliangarnier/anime>). Rough Notation (MIT, <https://github.com/rough-stuff/rough-notation>) offre già evidenziazioni animate (box, cerchi, sottolineature) su elementi DOM ed è utile come riferimento per il riquadro rosso animato.

## 5. Formule matematiche nello stesso stile

- **MathJax 4** (`@mathjax/src` 4.1.3, Apache 2.0, <https://github.com/mathjax/MathJax-src>). Nell'output SVG i caratteri matematici sono **path SVG**, non testo con font ([MathJax docs, SVG output](https://docs.mathjax.org/en/latest/output/svg.html)). Con `fontCache: 'none'` ogni carattere ha il proprio path esplicito ([opzioni output SVG](https://docs.mathjax.org/en/latest/options/output/svg.html)). Ogni glifo si può quindi **rivelare in sequenza** (tendina come per il testo) e i path si possono deformare con un leggero jitter. Il font predefinito della v4 è `mathjax-newcm` (New Computer Modern), visibile nel `package.json` del repo.
- Limite: il risultato rimane "tipografico" (Computer Modern), non a mano. Per avvicinarsi allo stile:
  - formule semplici (es. `V = R · I`, frazioni, pedici) si scrivono **direttamente nel font a mano** con un piccolo layout nostro (frazione = riga Rough.js, pedice = scala 0.6 e offset);
  - formule complesse (integrali, matrici) passano per MathJax con glifi rivelati in sequenza, colore del pennarello, eventuale `stroke` sottile dello stesso colore per "ingrassare" il tratto, più riquadro o graffe Rough.js attorno.
- KaTeX (MIT, v0.19.1, <https://github.com/KaTeX/KaTeX>) produce HTML+CSS con font, non path SVG, quindi si presta peggio all'animazione tratto per tratto. Va usato al massimo per gli Appunti statici.

## 6. Grafici di segnali

Non serve una libreria di grafici:
- si campiona la funzione (es. `sin`, onda quadra, potenziale d'azione) in N punti nelle coordinate della Lavagna;
- gli assi si disegnano con `rough.line` + punte di freccia, le etichette con il font a mano;
- la curva si disegna con `generator.curve(points, {roughness: 0.6, bowing: 0.3})` o `linearPath`, poi `toPaths` e animazione dashoffset: il segnale "scorre" da sinistra a destra in sincrono con la voce;
- aree sotto la curva con il poligono chiuso + `fillStyle:'hachure'`.

roughViz (MIT, <https://github.com/jwilber/roughViz>) fa grafici a barre, torte e linee in stile Rough.js, ma è fermo dal 2024 e pensato per dashboard, non per l'animazione a tratti. Va usato al massimo come riferimento.

## 7. Controllo della durata e sincronia con la voce

- Ogni Passo produce una lista ordinata di **tratti** con `durata_ms`. Di default la durata è proporzionale alla lunghezza (`getTotalLength()` / velocità della mano, es. 600–900 px/s), con tetto e minimo. Il testo ha una durata per lettera.
- Se la durata dell'audio del Passo è nota (TTS che restituisce un file o uno stream con durata), si **riscalano** le durate dei tratti perché la somma coincida con la frase. Se si hanno marcatori di parola (es. l'evento `boundary` di `SpeechSynthesisUtterance`, [MDN](https://developer.mozilla.org/en-US/docs/Web/API/SpeechSynthesisUtterance/boundary_event)), si ancora l'inizio di un tratto a una parola. Il supporto reale in Safari va verificato nel ticket sulla voce.
- Implementazione: tutte le `Animation` WAAPI del Passo con `delay` cumulativi, gestite da un orchestratore che sulla pausa chiama `pause()` su tutte e sul salto imposta `currentTime`. È un modulo profondo (interfaccia: `play(passo)`, `pause()`, `seek(ms)`) che nasconde Rough.js, perfect-freehand, opentype.js e MathJax.

## Rischi e domande aperte

- **Copertura glifi italiani** dei font scelti: verificarla con opentype.js prima di fissare il font.
- **Prestazioni Safari** con molte decine di `<mask>` / `clipPath` animati contemporaneamente: serve un prototipo di una Lavagna piena (encefalo + 30 etichette) su un Mac reale.
- **Font a linea singola "a mano"**: se la rivelazione a tendina non convince, valutare uno scheletro a mano (Relief SingleLine + jitter, oppure un piccolo set di glifi maiuscoli tracciati da noi come path aperti, solo A–Z, 0–9 e i segni base).
- Rough.js è poco manutenuto. Se servisse un fork, il codice è piccolo e MIT.

## Fonti

- Rough.js: <https://github.com/rough-stuff/rough> · opzioni <https://github.com/rough-stuff/rough/wiki> · npm <https://registry.npmjs.org/roughjs> (MIT)
- perfect-freehand: <https://github.com/steveruizok/perfect-freehand> (MIT)
- opentype.js: <https://github.com/opentypejs/opentype.js> (MIT)
- MathJax 4: <https://github.com/mathjax/MathJax-src> (Apache-2.0) · <https://docs.mathjax.org/en/latest/output/svg.html> · <https://docs.mathjax.org/en/latest/options/output/svg.html>
- KaTeX: <https://github.com/KaTeX/KaTeX> (MIT)
- Google Fonts, metadati e licenze: <https://github.com/google/fonts> (cartelle `ofl/…`, `apache/…` citate sopra)
- Virgil: <https://github.com/excalidraw/virgil> (OFL-1.1) · Relief SingleLine: <https://github.com/isdat-type/Relief-SingleLine> (OFL-1.1)
- MDN: `pathLength` <https://developer.mozilla.org/en-US/docs/Web/SVG/Reference/Attribute/pathLength> · Web Animations API <https://developer.mozilla.org/en-US/docs/Web/API/Web_Animations_API/Using_the_Web_Animations_API> · `boundary` event <https://developer.mozilla.org/en-US/docs/Web/API/SpeechSynthesisUtterance/boundary_event>
- Librerie opzionali o di riferimento: Vivus <https://github.com/maxwellito/vivus> · anime.js <https://github.com/juliangarnier/anime> · Rough Notation <https://github.com/rough-stuff/rough-notation> · roughViz <https://github.com/jwilber/roughViz> (tutte MIT) · GSAP <https://gsap.com/standard-license> (licenza non open source)
