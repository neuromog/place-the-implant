// Region groups are simplified from the Desikan-Killiany atlas. `where` says which view shows them.
// "Linked to" means studies or injuries point to this area, not that it is the only cause.
const book = (id) => `https://www.ncbi.nlm.nih.gov/books/${id}/`

export const REGIONS = {
  prefrontal: {
    name: 'Prefrontal cortex', color: '#5b8cff', where: 'surface',
    does: 'Planning, judgment, personality and holding back impulses.',
    linked: ['Frontotemporal dementia', 'Personality changes after injury'],
    sources: [book('NBK554483')],
  },
  orbitofrontal: {
    name: 'Orbitofrontal cortex', color: '#8f7bff', where: 'surface',
    does: 'Weighs rewards and risks so you can choose between options.',
    linked: ['Obsessive-compulsive disorder', 'Depression', 'Addiction'],
    sources: ['https://pmc.ncbi.nlm.nih.gov/articles/PMC5406748'],
  },
  broca: {
    name: 'Broca’s area', color: '#c77dff', where: 'surface',
    does: 'Turns thoughts into speech. In most people, the left side does this.',
    linked: ['Broca’s aphasia (trouble producing speech)', 'Stuttering'],
    sources: [book('NBK526096'), book('NBK559315')],
  },
  premotor: {
    name: 'Premotor areas', color: '#4fc3f7', where: 'surface',
    does: 'Choose and prepare movements before you make them.',
    linked: ['Apraxia (trouble carrying out planned movements)'],
    sources: ['https://pubmed.ncbi.nlm.nih.gov/14597301/', 'https://pubmed.ncbi.nlm.nih.gov/3929994/'],
  },
  motor: {
    name: 'Motor cortex', color: '#ff6b5e', where: 'surface',
    does: 'Sends the commands that move the opposite side of the body. The hand area is here, which is why the implant goes here.',
    linked: ['Weakness or paralysis after a stroke'],
    sources: [book('NBK554483')],
  },
  somatosensory: {
    name: 'Somatosensory cortex', color: '#ffb03b', where: 'surface',
    does: 'Feels touch, temperature, pain and body position from the opposite side of the body.',
    linked: ['Loss of touch, temperature or pain sensation after damage'],
    sources: [book('NBK549789')],
  },
  superiorparietal: {
    name: 'Upper parietal lobe', color: '#f2dc5a', where: 'surface',
    does: 'Combines touch and body position to help plan movements.',
    linked: ['Apraxia (trouble carrying out planned movements)', 'Trouble recognizing objects by touch'],
    sources: [book('NBK538496')],
  },
  inferiorparietal: {
    name: 'Lower parietal lobe', color: '#a6e05a', where: 'surface',
    does: 'Helps with reading, writing, math and awareness of the space around you.',
    linked: ['Gerstmann syndrome (trouble with writing and math)', 'Spatial neglect (ignoring one side of the world)'],
    sources: [book('NBK549789')],
  },
  auditory: {
    name: 'Hearing and language area', color: '#3ddc97', where: 'surface',
    does: 'Processes sound. Wernicke’s area, near the back and usually on the left, helps you understand language.',
    linked: ['Wernicke’s aphasia (trouble understanding speech)'],
    sources: [book('NBK559315')],
  },
  temporal: {
    name: 'Outer temporal lobe', color: '#1fb6a6', where: 'surface',
    does: 'Stores what words and things mean, and helps you recognize what you see and hear.',
    linked: ['Frontotemporal dementia'],
    sources: [book('NBK538496'), book('NBK554483')],
  },
  fusiform: {
    name: 'Fusiform gyrus', color: '#8be0d4', where: 'surface',
    does: 'Recognizes faces. It sits on the underside of the brain.',
    linked: ['Face blindness (prosopagnosia)'],
    sources: ['https://pubmed.ncbi.nlm.nih.gov/29630208/'],
  },
  visual: {
    name: 'Visual cortex', color: '#ff7ac6', where: 'surface',
    does: 'Processes and interprets what your eyes see.',
    linked: ['Loss of some or all vision', 'Color blindness caused by brain damage'],
    sources: [book('NBK538496')],
  },
  cerebellum: {
    name: 'Cerebellum', color: '#8fb3c9', where: 'surface',
    does: 'Keeps movements smooth, balanced and well timed.',
    linked: ['Ataxia (clumsy, uncoordinated movement)', 'Balance problems', 'Slurred speech'],
    sources: ['https://pubmed.ncbi.nlm.nih.gov/32965988/'],
  },
  brainstem: {
    name: 'Brainstem', color: '#c9b79a', where: 'both',
    does: 'Runs breathing, heart rate, blood pressure and sleep, and connects the brain to the spinal cord.',
    linked: ['Locked-in syndrome', 'Brainstem stroke'],
    note: 'People with locked-in syndrome are some of those who could benefit most from a BCI.',
    sources: [book('NBK544297')],
  },
  cingulate: {
    name: 'Cingulate cortex', color: '#9aa7ff', where: 'deep',
    does: 'Links emotion, pain and self-control.',
    linked: ['Depression', 'Obsessive-compulsive disorder', 'Chronic pain'],
    sources: ['https://pmc.ncbi.nlm.nih.gov/articles/PMC3044650', 'https://academic.oup.com/book/55095'],
  },
  insula: {
    name: 'Insula', color: '#ffd1a3', where: 'deep',
    does: 'Handles taste, pain and the sense of what is happening inside your body.',
    linked: ['Insular epilepsy'],
    sources: [book('NBK570606')],
  },
  medialtemporal: {
    name: 'Inner temporal lobe', color: '#d9e06b', where: 'deep',
    does: 'Works closely with the hippocampus to form memories.',
    linked: ['Alzheimer’s disease'],
    sources: [book('NBK482171')],
  },
  hippocampus: {
    name: 'Hippocampus', color: '#ff8f3f', where: 'deep',
    does: 'Turns short-term memories into long-term ones.',
    linked: ['Alzheimer’s disease', 'Trouble forming new memories', 'Temporal lobe epilepsy'],
    sources: [book('NBK482171')],
  },
  amygdala: {
    name: 'Amygdala', color: '#ff5d8f', where: 'deep',
    does: 'Processes fear and tags memories with emotion.',
    linked: ['Post-traumatic stress disorder', 'Anxiety disorders'],
    sources: ['https://pmc.ncbi.nlm.nih.gov/articles/PMC11187309/', 'https://pmc.ncbi.nlm.nih.gov/articles/PMC6880271'],
  },
  thalamus: {
    name: 'Thalamus', color: '#7fd0ff', where: 'deep',
    does: 'The brain’s relay station. Nearly every sense except smell passes through it, and it helps control sleep and alertness.',
    linked: ['Thalamic pain syndrome after a stroke', 'Some generalized epilepsies'],
    sources: [book('NBK542184')],
  },
  basalganglia: {
    name: 'Basal ganglia', color: '#b48cff', where: 'deep',
    does: 'Choose which movements to start and which to hold back. Also involved in reward.',
    linked: ['Parkinson’s disease', 'Huntington’s disease', 'Tourette syndrome'],
    sources: [book('NBK537141')],
  },
}

export const inView = (id, view) => REGIONS[id].where === view || REGIONS[id].where === 'both'
export const listFor = (view) => Object.keys(REGIONS).filter((id) => inView(id, view))
