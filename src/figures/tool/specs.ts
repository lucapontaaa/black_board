// Le Figure della Libreria e come si ricavano dalla loro fonte su Wikimedia Commons.
// Le ancore delle Parti sono nel riquadro della Figura (larghezza 1000): lo strumento le mostra
// sull'anteprima e, cliccando, dice le coordinate di un punto.
import type { Names } from '../figure.ts'
import type { ExtractOptions } from './extract.ts'

export interface PartSpec {
  id: string
  name: Names
  anchor: [number, number]
  /** Indice del contorno da campire; assente: il più piccolo contorno chiuso attorno all'ancora; null: nessuno. */
  region?: number | null
}

export interface FigureSpec {
  id: string
  /** Titolo del file su Commons, con "File:". */
  file: string
  title: Names
  aliases: string[]
  options: Partial<ExtractOptions>
  /** Contorni da togliere dopo l'estrazione (indici dell'anteprima). */
  drop?: number[]
  /** dopo `drop`, stringe la cornice sui contorni rimasti */
  refit?: boolean
  parts: PartSpec[]
}

export const SPECS: FigureSpec[] = [
  {
    id: 'brain-sagittal',
    file: 'File:Brain_human_sagittal_section.svg',
    title: { it: 'Encefalo, sezione sagittale mediana', en: 'Brain, midsagittal section' },
    aliases: ['sagittale', 'emisezione', 'midsagittal', 'medial view'],
    options: {},
    parts: [
      { id: 'frontal-lobe', name: { it: 'Lobo frontale', en: 'Frontal lobe' }, anchor: [128, 202], region: null },
      { id: 'parietal-lobe', name: { it: 'Lobo parietale', en: 'Parietal lobe' }, anchor: [669, 70], region: null },
      { id: 'occipital-lobe', name: { it: 'Lobo occipitale', en: 'Occipital lobe' }, anchor: [930, 333], region: null },
      { id: 'cingulate-gyrus', name: { it: 'Giro del cingolo', en: 'Cingulate gyrus' }, anchor: [401, 169], region: null },
      { id: 'corpus-callosum', name: { it: 'Corpo calloso', en: 'Corpus callosum' }, anchor: [447, 229], region: null },
      { id: 'thalamus', name: { it: 'Talamo', en: 'Thalamus' }, anchor: [541, 375], region: null },
      { id: 'hypothalamus', name: { it: 'Ipotalamo', en: 'Hypothalamus' }, anchor: [443, 442], region: null },
      { id: 'pituitary-gland', name: { it: 'Ipofisi', en: 'Pituitary gland' }, anchor: [360, 577], region: null },
      { id: 'midbrain', name: { it: 'Mesencefalo', en: 'Midbrain' }, anchor: [631, 419], region: null },
      { id: 'pons', name: { it: 'Ponte', en: 'Pons' }, anchor: [504, 566], region: null },
      { id: 'medulla-oblongata', name: { it: 'Midollo allungato', en: 'Medulla oblongata' }, anchor: [541, 726], region: null },
      { id: 'cerebellum', name: { it: 'Cervelletto', en: 'Cerebellum' }, anchor: [770, 651] },
      { id: 'spinal-cord', name: { it: 'Midollo spinale', en: 'Spinal cord' }, anchor: [546, 854], region: null },
    ],
  },
  {
    id: 'brain-lateral',
    file: 'File:Lobes_of_the_brain_NL.svg',
    title: { it: 'Encefalo, vista laterale con i lobi', en: 'Brain, lateral view with the lobes' },
    aliases: ['lobi', 'lobes', 'lateral', 'corteccia'],
    options: {},
    parts: [
      { id: 'frontal-lobe', name: { it: 'Lobo frontale', en: 'Frontal lobe' }, anchor: [181, 275], region: null },
      { id: 'parietal-lobe', name: { it: 'Lobo parietale', en: 'Parietal lobe' }, anchor: [679, 140], region: null },
      { id: 'occipital-lobe', name: { it: 'Lobo occipitale', en: 'Occipital lobe' }, anchor: [927, 365], region: null },
      { id: 'temporal-lobe', name: { it: 'Lobo temporale', en: 'Temporal lobe' }, anchor: [566, 500], region: null },
      { id: 'cerebellum', name: { it: 'Cervelletto', en: 'Cerebellum' }, anchor: [746, 590], region: null },
      { id: 'brainstem', name: { it: 'Tronco encefalico', en: 'Brainstem' }, anchor: [631, 670], region: null },
    ],
  },
  {
    id: 'brain-coronal',
    file: 'File:Brain_human_coronal_section.svg',
    title: { it: 'Encefalo, sezione coronale', en: 'Brain, coronal section' },
    aliases: ['coronale', 'frontale', 'coronal', 'frontal section'],
    options: {},
    // sezione posteriore: niente talamo né ventricoli, che a questo livello non si riconoscono con certezza
    parts: [
      { id: 'longitudinal-fissure', name: { it: 'Scissura longitudinale', en: 'Longitudinal fissure' }, anchor: [500, 90], region: null },
      { id: 'cerebral-cortex', name: { it: 'Corteccia cerebrale', en: 'Cerebral cortex' }, anchor: [51, 395], region: null },
      { id: 'white-matter', name: { it: 'Sostanza bianca', en: 'White matter' }, anchor: [194, 559], region: null },
      { id: 'corpus-callosum', name: { it: 'Corpo calloso', en: 'Corpus callosum' }, anchor: [437, 228], region: null },
      { id: 'temporal-lobe', name: { it: 'Lobo temporale', en: 'Temporal lobe' }, anchor: [119, 618], region: null },
      { id: 'hippocampus', name: { it: 'Ippocampo', en: 'Hippocampus' }, anchor: [375, 641], region: null },
      { id: 'cerebellum', name: { it: 'Cervelletto', en: 'Cerebellum' }, anchor: [194, 856], region: null },
      { id: 'brainstem', name: { it: 'Tronco encefalico', en: 'Brainstem' }, anchor: [493, 900], region: null },
    ],
  },
  {
    id: 'neuron',
    file: 'File:Healthy_neuron_(NIH_BioArt_197).svg',
    title: { it: 'Neurone', en: 'Neuron' },
    aliases: ['cellula nervosa', 'nerve cell', 'assone', 'dendriti'],
    options: {},
    parts: [
      { id: 'dendrites', name: { it: 'Dendriti', en: 'Dendrites' }, anchor: [167, 170], region: null },
      { id: 'soma', name: { it: 'Corpo cellulare (soma)', en: 'Cell body (soma)' }, anchor: [400, 250], region: null },
      { id: 'nucleus', name: { it: 'Nucleo', en: 'Nucleus' }, anchor: [326, 278] },
      { id: 'axon-hillock', name: { it: 'Cono di emergenza', en: 'Axon hillock' }, anchor: [449, 343], region: null },
      { id: 'axon', name: { it: 'Assone', en: 'Axon' }, anchor: [700, 385], region: null },
      { id: 'myelin-sheath', name: { it: 'Guaina mielinica', en: 'Myelin sheath' }, anchor: [580, 394] },
      { id: 'node-of-ranvier', name: { it: 'Nodo di Ranvier', en: 'Node of Ranvier' }, anchor: [529, 383], region: null },
      { id: 'axon-terminals', name: { it: 'Terminali assonici', en: 'Axon terminals' }, anchor: [949, 170], region: null },
    ],
  },
  {
    id: 'synapse',
    file: 'File:Synapse_Illustration_unlabeled-es.svg',
    title: { it: 'Sinapsi chimica', en: 'Chemical synapse' },
    aliases: ['sinapsi', 'synapse', 'neurotrasmettitore', 'neurotransmitter'],
    options: {},
    // frecce delle etichette e parentesi graffe sul lato destro
    drop: [2, 3, 4, 5, 6, 7, 8, 9, 21],
    parts: [
      { id: 'axon', name: { it: 'Assone', en: 'Axon' }, anchor: [350, 80], region: null },
      { id: 'presynaptic-terminal', name: { it: 'Terminale presinaptico', en: 'Presynaptic terminal' }, anchor: [440, 330], region: null },
      { id: 'synaptic-vesicle', name: { it: 'Vescicola sinaptica', en: 'Synaptic vesicle' }, anchor: [360, 451] },
      { id: 'neurotransmitter', name: { it: 'Neurotrasmettitore', en: 'Neurotransmitter' }, anchor: [430, 684], region: null },
      { id: 'synaptic-cleft', name: { it: 'Fessura sinaptica', en: 'Synaptic cleft' }, anchor: [610, 700], region: null },
      { id: 'receptors', name: { it: 'Recettori postsinaptici', en: 'Postsynaptic receptors' }, anchor: [465, 740], region: null },
      { id: 'postsynaptic-neuron', name: { it: 'Neurone postsinaptico', en: 'Postsynaptic neuron' }, anchor: [150, 830], region: null },
    ],
  },
  {
    id: 'spinal-cord',
    file: 'File:Medulla_spinalis_-_Section_-_English.svg',
    title: { it: 'Midollo spinale, sezione trasversale', en: 'Spinal cord, cross-section' },
    aliases: ['midollo', 'spinal cord', 'sostanza grigia', 'grey matter'],
    options: {},
    // due cornici e il riquadro vuoto della legenda; le ancore sono nella cornice prima di `refit`
    drop: [0, 1, 2],
    refit: true,
    parts: [
      { id: 'grey-matter', name: { it: 'Sostanza grigia', en: 'Grey matter' }, anchor: [573, 359], region: null },
      { id: 'white-matter', name: { it: 'Sostanza bianca', en: 'White matter' }, anchor: [366, 247], region: null },
      { id: 'dorsal-horn', name: { it: 'Corno dorsale (posteriore)', en: 'Dorsal (posterior) horn' }, anchor: [517, 240], region: null },
      { id: 'ventral-horn', name: { it: 'Corno ventrale (anteriore)', en: 'Ventral (anterior) horn' }, anchor: [495, 430], region: null },
      { id: 'central-canal', name: { it: 'Canale centrale', en: 'Central canal' }, anchor: [613, 368], region: null },
      { id: 'posterior-median-sulcus', name: { it: 'Solco mediano posteriore', en: 'Posterior median sulcus' }, anchor: [613, 120], region: null },
      { id: 'anterior-median-fissure', name: { it: 'Fessura mediana anteriore', en: 'Anterior median fissure' }, anchor: [613, 520], region: null },
      { id: 'dorsal-root', name: { it: 'Radice dorsale', en: 'Dorsal root' }, anchor: [312, 112], region: null },
      { id: 'dorsal-root-ganglion', name: { it: 'Ganglio della radice dorsale', en: 'Dorsal root ganglion' }, anchor: [110, 278], region: null },
      { id: 'ventral-root', name: { it: 'Radice ventrale', en: 'Ventral root' }, anchor: [290, 495], region: null },
    ],
  },
]
