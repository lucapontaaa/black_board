# black_board

Un tutor alla lavagna per studiare insieme: fai una domanda (o carica appunti, PDF, foto) e il tutor ti spiega l'argomento disegnando passo passo su una lavagna in stile pennarello, parlando nella tua lingua. Puoi interromperlo, farti guidare col metodo socratico e ripassare con appunti e quiz.

Pensato per studenti di neuroanatomia, scienze cognitive ed elaborazione statistica dei segnali. Gratuito: ogni utente usa la propria chiave di un servizio IA con piano free.

> 🚧 In costruzione. Il sito è su https://lucapontaaa.github.io/black_board/; il piano è nella issue con label `wayfinder:map`.

Il glossario del dominio è in [CONTEXT.md](CONTEXT.md).

## Sviluppo

Serve Node 26.

```bash
npm install
npm run dev      # sito in locale
npm run check    # lint, controllo dei tipi e test
npm run build    # versione da pubblicare, in dist/
```

Ogni modifica arriva con una pull request; quando viene unita a `main`, GitHub Actions esegue i controlli e pubblica il sito su GitHub Pages.

Codice e nomi tecnici sono in inglese; i testi dell'interfaccia sono in `src/strings.ts`. Il nome usato nel codice per ogni termine del dominio è nel glossario.

I font Architects Daughter e Permanent Marker sono sotto SIL Open Font License e inclusi tramite Fontsource.
