import { tr } from './i18n';
export interface Level {
  id: number;
  name: string;
  skill: number; // Stockfish "Skill Level", 0-20
  depth: number; // kedalaman pencarian
  random: number; // peluang bot jalan asal, 0-1
}

export const LEVELS: Level[] = [
  { id: 1, name: tr('Beginner', 'Pemula'), skill: 0, depth: 1, random: 0.4 },
  { id: 2, name: tr('Easy', 'Mudah'), skill: 3, depth: 3, random: 0.2 },
  { id: 3, name: tr('Medium', 'Sedang'), skill: 7, depth: 5, random: 0.05 },
  { id: 4, name: tr('Hard', 'Sulit'), skill: 13, depth: 9, random: 0 },
  { id: 5, name: tr('Master', 'Master'), skill: 20, depth: 15, random: 0 },
];
