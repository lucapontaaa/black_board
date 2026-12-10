# black_board

A whiteboard tutor for studying together. Ask a question (or upload notes, PDFs, photos) and the tutor explains the topic by drawing step by step on a marker-style whiteboard, speaking your language. You can interrupt it, ask for a Socratic walkthrough, and review with notes and quizzes.

Built for students of neuroanatomy, cognitive science and statistical signal processing. Free to use: each user brings their own key for an AI service with a free tier.

**Live:** https://lucapontaaa.github.io/black_board/

<!-- ![screenshot](docs/screenshot.png) -->

## Status
🚧 Work in progress. The roadmap is in the issue labelled `wayfinder:map`.

<!-- Fill in: what already works, e.g.
- Marker-style whiteboard with step-by-step drawing
- ...
-->

## Development
Requires Node 26.

```bash
npm install
npm run dev      # local site
npm run check    # lint, type check and tests
npm run build    # production build, in dist/
```

Every change lands through a pull request; when it is merged into `main`, GitHub Actions runs the checks and publishes the site to GitHub Pages.

Code and technical names are in English; UI strings are in `src/strings.ts`. The code name for each domain term is in the glossary, [CONTEXT.md](CONTEXT.md).

## How it was built
Designed and specified by me; implementation assisted by AI coding agents.

## Credits
The Architects Daughter and Permanent Marker fonts are under the SIL Open Font License and included via Fontsource.
