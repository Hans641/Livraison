import type { OrderStatus } from '../../core/models/api.models';

export interface DemoRow {
  id: string;
  customer: string;
  route: string;
  status: OrderStatus;
  price: number;
}

const examples = [
  { customer: 'Atelier Boréal', route: 'Analakely → Ivandry', status: 'EN_TRANSIT', price: 24_000 },
  { customer: 'Maison Sillage', route: 'Ankorondrano → Tanjombato', status: 'LIVREE', price: 18_500 },
  { customer: 'Studio Rive', route: 'Ambohijatovo → Ankadifotsy', status: 'ASSIGNEE', price: 16_000 },
  { customer: 'Comptoir Alba', route: 'Isoraka → Ambanidia', status: 'CREEE', price: 21_500 },
  { customer: 'Collectif Noro', route: 'Ivato → Antaninarenina', status: 'ANNULEE', price: 27_000 },
  { customer: 'Éditions Passerelle', route: 'Ivandry → Andohalo', status: 'RETOURNEE', price: 22_000 },
] satisfies Omit<DemoRow, 'id'>[];

export const demoRows: readonly DemoRow[] = Array.from({ length: 8 }, (_, page) =>
  examples.map((row, index) => ({ ...row, id: 'EX-' + (1001 + page * examples.length + index) })),
).flat();
