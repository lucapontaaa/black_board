// PROTOTIPO — una lezione d'esempio scritta a mano NEL FORMATO DELLO SCHEMA,
// per provare la resa senza chiave. Campi non usati a 0 / "" / [].
const o = (x) => ({ id: '', testo: '', dimensione: 'medio', x: 0, y: 0, x2: 0, y2: 0, w: 0, h: 0,
  colore: 'nero', riempimento: 'nessuno', bersaglio: '', punti: [], ...x });
const P = (...xy) => xy.map(([x, y]) => ({ x, y }));

export const sample = {
  titolo: 'Il potenziale d\'azione',
  passi: [
    { titolo: 'Il neurone a riposo', domanda: false,
      parlato: 'Un neurone a riposo ha l\'interno negativo rispetto all\'esterno: circa meno settanta millivolt.',
      disegni: [
        o({ tipo: 'testo', at: 'neurone', id: 't', testo: 'IL POTENZIALE D\'AZIONE', dimensione: 'titolo', x: 0.7, y: 1.1 }),
        o({ tipo: 'riquadro', at: 'riposo', bersaglio: 't', colore: 'rosso' }),
        o({ tipo: 'assi', at: 'interno', testo: 'tempo|mV', x: 1.5, y: 7.6, w: 7.9, h: 5.4 }),
        o({ tipo: 'curva', at: 'settanta', colore: 'blu', punti: P([1.7, 6.5], [3.0, 6.5]) }),
      ] },
    { titolo: 'La soglia', domanda: false,
      parlato: 'Se uno stimolo porta la membrana oltre la soglia, circa meno cinquantacinque, parte il potenziale d\'azione.',
      disegni: [
        o({ tipo: 'curva', at: 'soglia,', colore: 'rosso', punti: P([1.7, 5.9], [9.0, 5.9]) }),
        o({ tipo: 'testo', at: 'cinquantacinque,', testo: 'SOGLIA −55', colore: 'rosso', dimensione: 'piccolo', x: 9.5, y: 6.0 }),
        o({ tipo: 'curva', at: 'stimolo', colore: 'blu', punti: P([3.0, 6.5], [3.4, 6.2], [3.7, 5.9]) }),
      ] },
    { titolo: 'Depolarizzazione', domanda: false,
      parlato: 'I canali del sodio si aprono, il sodio entra e l\'interno diventa positivo: è la depolarizzazione.',
      disegni: [
        o({ tipo: 'curva', at: 'aprono,', colore: 'blu', punti: P([3.7, 5.9], [3.9, 4.5], [4.05, 3.2], [4.15, 2.9]) }),
        o({ tipo: 'etichetta', at: 'entra', testo: 'NA+ ENTRA', colore: 'blu', x: 10.5, y: 3.0, x2: 4.0, y2: 3.6 }),
        o({ tipo: 'etichetta', at: 'depolarizzazione.', testo: 'PICCO +30', colore: 'rosso', dimensione: 'piccolo', x: 5.0, y: 2.3, x2: 4.2, y2: 2.85 }),
      ] },
    { titolo: 'Ripolarizzazione', domanda: false,
      parlato: 'Poi si aprono i canali del potassio, il potassio esce e la membrana torna negativa, anzi un po\' troppo: è l\'iperpolarizzazione.',
      disegni: [
        o({ tipo: 'curva', at: 'potassio,', colore: 'blu', punti: P([4.15, 2.9], [4.3, 3.3], [4.5, 4.8], [4.7, 6.3], [4.9, 6.95]) }),
        o({ tipo: 'etichetta', at: 'esce', testo: 'K+ ESCE', colore: 'verde', x: 10.5, y: 4.6, x2: 4.6, y2: 4.8 }),
        o({ tipo: 'graffa', at: 'esce', testo: 'CANALI', colore: 'nero', x: 12.5, y: 2.6, y2: 4.8 }),
        o({ tipo: 'curva', at: 'troppo:', colore: 'blu', punti: P([4.9, 6.95], [5.3, 6.9], [5.9, 6.6], [7.0, 6.5], [8.8, 6.5]) }),
        o({ tipo: 'freccia', at: 'iperpolarizzazione.', colore: 'verde', x: 6.2, y: 8.2, x2: 5.1, y2: 7.05 }),
        o({ tipo: 'testo', at: 'iperpolarizzazione.', testo: 'IPERPOLARIZZAZIONE', colore: 'verde', dimensione: 'piccolo', x: 6.3, y: 8.4 }),
      ] },
    { titolo: 'Domanda per te', domanda: true,
      parlato: 'Ora pensa tu: se un farmaco blocca i canali del sodio, quale tratto della curva sparisce, e perché?',
      disegni: [
        o({ tipo: 'testo', at: 'farmaco', id: 'q', testo: 'BLOCCO I CANALI NA+ → ?', colore: 'verde', x: 9.5, y: 7.6 }),
        o({ tipo: 'riquadro', at: 'sparisce,', bersaglio: 'q', colore: 'verde' }),
      ] },
  ],
};
