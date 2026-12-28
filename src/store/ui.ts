"use client";

import { create } from "zustand";
import type { ProductCardData } from "@/lib/product-select";

/** What the customer was looking at when they asked to speak to the house. */
export interface EnquirySubject {
  intent: "appointment" | "prebook" | "custom";
  productName?: string;
  size?: string;
}

interface UIStore {
  searchOpen: boolean;
  stylistOpen: boolean;
  /** A message to auto-send when the stylist opens (e.g. from a product page). */
  stylistSeed: string | null;
  /** The piece shown in the quick-view drawer. */
  quickView: ProductCardData | null;
  enquiry: EnquirySubject | null;
  openSearch: () => void;
  closeSearch: () => void;
  openStylist: () => void;
  openStylistWith: (message: string) => void;
  closeStylist: () => void;
  clearStylistSeed: () => void;
  openQuickView: (product: ProductCardData) => void;
  closeQuickView: () => void;
  openEnquiry: (subject: EnquirySubject) => void;
  closeEnquiry: () => void;
}

/** Global open-state for the overlays any page can raise. Only one shows at a time. */
const CLOSED = { searchOpen: false, stylistOpen: false, quickView: null, enquiry: null } as const;

export const useUIStore = create<UIStore>((set) => ({
  ...CLOSED,
  stylistSeed: null,
  openSearch: () => set({ ...CLOSED, searchOpen: true }),
  closeSearch: () => set({ searchOpen: false }),
  openStylist: () => set({ ...CLOSED, stylistOpen: true }),
  openStylistWith: (message) => set({ ...CLOSED, stylistOpen: true, stylistSeed: message }),
  closeStylist: () => set({ stylistOpen: false }),
  clearStylistSeed: () => set({ stylistSeed: null }),
  openQuickView: (product) => set({ ...CLOSED, quickView: product }),
  closeQuickView: () => set({ quickView: null }),
  openEnquiry: (subject) => set({ ...CLOSED, enquiry: subject }),
  closeEnquiry: () => set({ enquiry: null }),
}));
