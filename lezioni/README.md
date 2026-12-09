# Lezioni di classe

Qui stanno le lezioni che tutta la classe può guardare su black_board, senza chiave e senza IA.
Ogni cartella è una materia, con il nome da mostrare in `materia.json`.

| Cartella | Materia |
|---|---|
| `neuroanatomia-scienze-cognitive/` | Neuroanatomia e scienze cognitive |
| `segnali/` | Elaborazione statistica dei segnali |

## Proporre una lezione

1. Sul sito apri **Le mie lezioni** e, sulla lezione, **🏫 Proponi alla classe**.
2. Scegli la materia e premi **Copia la lezione e apri GitHub**: il sito copia la lezione (senza allegato né punteggi) e apre la pagina GitHub "crea un nuovo file" nella cartella giusta, con il nome del file già scritto.
3. Incolla nel riquadro grande (⌘V o Ctrl+V) e conferma con **Propose changes**. Serve un account GitHub gratuito.

Chi non è collaboratore della repo riceve da GitHub una propria copia (fork) e una pull request. La pagina "Upload files" invece non va bene: GitHub la blocca a chi non ha accesso in scrittura. Il controllo automatico verifica che il file si legga, che stia nella cartella di una materia e che non abbia allegati; poi la lezione entra nel catalogo quando viene approvata. Un file con lo stesso nome di uno già presente lo sostituisce.

Non hai GitHub? Manda il file a chi gestisce la repo.

## Una materia nuova

Crea una cartella con un nome breve (minuscole e trattini) e dentro un `materia.json`:

```json
{
  "name": "Nome della materia"
}
```
