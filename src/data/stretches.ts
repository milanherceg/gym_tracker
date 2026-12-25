export type StretchMode = 'timed' | 'reps';

export interface StretchItem {
  id: string;
  name: string;
  mode: StretchMode;
  hasSides: boolean;
  durationSeconds?: number;
  targetReps?: number;
  cue: string;
}

export const STRETCH_ROUTINE: StretchItem[] = [
  {
    id: 'str_hip_flexor',
    name: 'Istezanje fleksora kuka u polukleku',
    mode: 'timed',
    hasSides: true,
    durationSeconds: 35,
    cue: 'Jedno koljeno na strunjači, trup uspravan. Lagano podvuci zdjelicu bez izvijanja donjih leđa.',
  },
  {
    id: 'str_figure_four',
    name: 'Ležeća "četvorka" (Piriformis / kuk)',
    mode: 'timed',
    hasSides: true,
    durationSeconds: 35,
    cue: 'Lezi na leđa, gležanj preko suprotnog koljena. Privlači samo do blagog zatezanja, donja leđa ravno na podu.',
  },
  {
    id: 'str_supine_hamstring',
    name: 'Ležeće istezanje stražnje lože',
    mode: 'timed',
    hasSides: true,
    durationSeconds: 35,
    cue: 'Lezi na leđa s rukama ili ručnikom iza bedra. Bez pretklona iz stajanja i bez opterećenja kralježnice.',
  },
  {
    id: 'str_open_book',
    name: 'Otvorena knjiga (Torakalna mobilnost)',
    mode: 'reps',
    hasSides: true,
    targetReps: 8,
    cue: 'Lezi na bok sa savijenim koljenima. Polako otvaraj gornju ruku na spori izdah dok kukovi ostaju mirni.',
  },
  {
    id: 'str_90_90_breathing',
    name: '90/90 disanje (potkoljenice na klupi)',
    mode: 'timed',
    hasSides: false,
    durationSeconds: 60,
    cue: 'Lezi na leđa s potkoljenicama na klupi pod 90°. Spor udah na nos i dugi, opušteni izdah.',
  },
];
