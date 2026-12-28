import { z } from "zod";

/** Shared by the collection endpoints. The slug is derived once and then fixed. */
export const collectionSchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(80),
  description: z.string().trim().max(600).nullable().optional(),
  bannerImage: z.string().trim().max(500).nullable().optional(),
  sortOrder: z.number().int().min(0).max(999).optional(),
  isVisible: z.boolean().optional(),
});
