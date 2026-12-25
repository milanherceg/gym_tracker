export type StretchMode = 'timed' | 'reps';

export interface StretchItem {
  id: string;
  name: string;
  mode: StretchMode;
  hasSides: boolean;
  durationSeconds?: number;
  targetReps?: number;
  postureCue: string;
  breathingCue: string;
}

export const STRETCH_ROUTINE: StretchItem[] = [
  {
    id: 'str_hip_flexor',
    name: 'Fleksor kuka (poluklek)',
    mode: 'timed',
    hasSides: true,
    durationSeconds: 35,
    postureCue: 'Jedno koljeno na podlozi, lagano podvuci zdjelicu.',
    breathingCue: 'Trup uspravan, miran izdah bez uvijanja križa.',
  },
  {
    id: 'str_figure_four',
    name: 'Ležeća "četvorka" (kuk)',
    mode: 'timed',
    hasSides: true,
    durationSeconds: 35,
    postureCue: 'Na leđima, gležanj preko koljena, nježno privuci bedro.',
    breathingCue: 'Donja leđa ravno na podu, opušten izdah.',
  },
  {
    id: 'str_supine_hamstring',
    name: 'Stražnja loža (na leđima)',
    mode: 'timed',
    hasSides: true,
    durationSeconds: 35,
    postureCue: 'Na leđima, ispruži jednu nogu uz podršku rukama/ručnikom.',
    breathingCue: 'Spusti napetost u ramenima, diši sporo.',
  },
  {
    id: 'str_open_book',
    name: 'Otvorena knjiga',
    mode: 'reps',
    hasSides: true,
    targetReps: 8,
    postureCue: 'Na boku sa savijenim koljenima, otvaraj gornju ruku u stranu.',
    breathingCue: 'Izdah dok se prsa otvaraju, kukovi mirni.',
  },
  {
    id: 'str_90_90_breathing',
    name: '90/90 opuštanje',
    mode: 'timed',
    hasSides: false,
    durationSeconds: 60,
    postureCue: 'Na leđima, potkoljenice podignute na klupu pod 90°.',
    breathingCue: 'Spor udah na nos, dugi opušteni izdah.',
  },
];
