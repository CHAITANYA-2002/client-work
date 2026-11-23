import type { Faq, Region, Vertical } from "../core/types";

export interface PackService {
  id: string;
  name: string;
  aliases: string[];
  category: string;
  durationMin: number;
  price: Record<Region, number>;
  /** "from" pricing is shown as "from $149" */
  from?: boolean;
  /** replaces the generated price text, e.g. "$12 per unit, about $360 a visit" */
  label?: Partial<Record<Region, string>>;
  who: number[];
  blurb: string;
  downtime: string;
  recallDays?: number;
}

export interface PackProvider {
  name: Record<Region, string>;
  short: Record<Region, string>;
  title: Record<Region, string>;
  color: string;
}

export interface VerticalPack {
  vertical: Vertical;
  label: string;
  tagline: string;
  brand: string;
  providers: PackProvider[];
  services: PackService[];
  faqs: Omit<Faq, "id">[];
}
