import type { components } from "./schema";
export type Models = components["schemas"];
export type Session = Models["BrowserState"];
export type Named = { id: number; name: string };
export type BusinessProfile = Record<string, string> & {
  gallery: { id: number; url: string }[];
};
export type Branch = Named & {
  payment_qr: string;
  phone: string;
  address: string;
  timezone: string;
  tax_percent: string;
};
export type Employee = {
  id: number;
  user__username: string;
  user__first_name: string;
  user__last_name: string;
  branch_id: number | null;
  user__is_active: boolean;
  role: string;
  is_active_shift: boolean;
};
export type Portfolio = Models["Portfolio"];
