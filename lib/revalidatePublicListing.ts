import { revalidatePath } from "next/cache";

/**
 * Drops cached public copies of one listing after a mutation that already
 * succeeded. A cache error must not change that mutation's result.
 */
export function revalidatePublicListing(listingId: string): void {
  const id = listingId.trim();
  if (!id) return;
  try {
    for (const locale of ["ro", "en"] as const) {
      revalidatePath(`/${locale}/anunt/${id}`);
      revalidatePath(`/${locale}`);
      revalidatePath(`/${locale}/anunturi`);
      revalidatePath(`/${locale}/cauta`);
      revalidatePath(`/${locale}/licitatii`);
    }
  } catch {
    // the write already happened
  }
}
