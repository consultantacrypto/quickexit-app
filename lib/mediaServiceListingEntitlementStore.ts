import { randomUUID } from "node:crypto";
import { Pool } from "pg";
import {
  buildGrantedEntitlement,
  canGrantListingEntitlement,
  type MediaServiceListingEntitlement,
} from "@/lib/mediaServiceListingEntitlement";
import type { MediaServicePackageId } from "@/lib/media-packages";

const memory = new Map<string, MediaServiceListingEntitlement>();
const memoryLocks = new Map<string, Promise<void>>();

async function withMemoryLock<T>(requestId: string, fn: () => Promise<T>): Promise<T> {
  const previous = memoryLocks.get(requestId) ?? Promise.resolve();
  let release: () => void = () => undefined;
  const current = new Promise<void>((resolve) => {
    release = resolve;
  });
  memoryLocks.set(requestId, previous.then(() => current));
  await previous;
  try {
    return await fn();
  } finally {
    release();
  }
}

export function resetMediaServiceEntitlementMemory(): void {
  memory.clear();
}

export async function grantListingEntitlementIfPaid(params: {
  requestId: string;
  mediaPackage: MediaServicePackageId;
  paymentStatus: string;
  customerUserId?: string | null;
}): Promise<{ granted: boolean; duplicate: boolean; entitlement: MediaServiceListingEntitlement | null }> {
  if (!canGrantListingEntitlement(params.paymentStatus)) {
    return { granted: false, duplicate: false, entitlement: null };
  }

  const grant = async () => {
  const existing = await findEntitlementByRequestId(params.requestId);
  if (existing) return { granted: false, duplicate: true, entitlement: existing };

  const row: MediaServiceListingEntitlement = {
    id: randomUUID(),
    ...buildGrantedEntitlement(params),
  };

  const pool = getPool();
  if (pool) {
    try {
      const result = await pool.query(
        `INSERT INTO public.media_service_listing_entitlements (
          request_id, customer_user_id, media_package, listing_package, duration_days, status,
          included_in_media_bundle, additional_charge_ron, publication_authorized
        ) VALUES ($1,$2,$3,$4,$5,$6,true,0,false)
        ON CONFLICT (request_id) DO NOTHING
        RETURNING *`,
        [
          row.request_id,
          row.customer_user_id,
          row.media_package,
          row.listing_package,
          row.duration_days,
          row.status,
        ],
      );
      if (!result.rows[0]) {
        const again = await findEntitlementByRequestId(params.requestId);
        return { granted: false, duplicate: true, entitlement: again };
      }
      return { granted: true, duplicate: false, entitlement: normalize(result.rows[0]) };
    } catch (error) {
      const again = await findEntitlementByRequestId(params.requestId);
      if (again) return { granted: false, duplicate: true, entitlement: again };
      throw error;
    }
  }

  memory.set(params.requestId, row);
  return { granted: true, duplicate: false, entitlement: { ...row } };
  };

  if (!getPool()) {
    return withMemoryLock(params.requestId, grant);
  }
  return grant();
}

export async function findEntitlementByRequestId(
  requestId: string,
): Promise<MediaServiceListingEntitlement | null> {
  const pool = getPool();
  if (pool) {
    const result = await pool.query(
      `SELECT * FROM public.media_service_listing_entitlements WHERE request_id = $1`,
      [requestId],
    );
    return result.rows[0] ? normalize(result.rows[0]) : null;
  }
  const row = memory.get(requestId);
  return row ? { ...row } : null;
}

export async function saveEntitlement(
  entitlement: MediaServiceListingEntitlement,
): Promise<MediaServiceListingEntitlement> {
  const pool = getPool();
  if (pool) {
    const result = await pool.query(
      `UPDATE public.media_service_listing_entitlements SET
        customer_user_id=$2, status=$3, listing_id=$4, listing_url=$5, campaign_url=$6,
        publication_authorized=$7, period_starts_at=$8, expires_at=$9, last_error=$10,
        listing_package=$11, updated_at=now()
       WHERE request_id=$1
       RETURNING *`,
      [
        entitlement.request_id,
        entitlement.customer_user_id,
        entitlement.status,
        entitlement.listing_id,
        entitlement.listing_url,
        entitlement.campaign_url,
        entitlement.publication_authorized,
        entitlement.period_starts_at,
        entitlement.expires_at,
        entitlement.last_error,
        entitlement.listing_package,
      ],
    );
    return normalize(result.rows[0]);
  }
  memory.set(entitlement.request_id, { ...entitlement });
  return { ...entitlement };
}

export async function listEntitlements(): Promise<MediaServiceListingEntitlement[]> {
  const pool = getPool();
  if (pool) {
    const result = await pool.query(`SELECT * FROM public.media_service_listing_entitlements`);
    return result.rows.map(normalize);
  }
  return [...memory.values()].map((row) => ({ ...row }));
}

let pool: Pool | null = null;
function getPool(): Pool | null {
  if (process.env.VERCEL_ENV === "production") return null;
  const url = process.env.MEDIA_SERVICE_DATABASE_URL?.trim();
  if (!url) return null;
  if (!pool) pool = new Pool({ connectionString: url, max: 4 });
  return pool;
}

function normalize(row: Record<string, unknown>): MediaServiceListingEntitlement {
  return {
    id: String(row.id),
    request_id: String(row.request_id),
    customer_user_id: row.customer_user_id ? String(row.customer_user_id) : null,
    media_package: row.media_package as MediaServiceListingEntitlement["media_package"],
    listing_package: (row.listing_package as MediaServiceListingEntitlement["listing_package"]) ?? null,
    duration_days: row.duration_days == null ? null : Number(row.duration_days),
    status: row.status as MediaServiceListingEntitlement["status"],
    listing_id: row.listing_id ? String(row.listing_id) : null,
    listing_url: row.listing_url ? String(row.listing_url) : null,
    campaign_url: row.campaign_url ? String(row.campaign_url) : null,
    included_in_media_bundle: true,
    additional_charge_ron: 0,
    publication_authorized: Boolean(row.publication_authorized),
    period_starts_at: row.period_starts_at ? String(row.period_starts_at) : null,
    expires_at: row.expires_at ? String(row.expires_at) : null,
    last_error: row.last_error ? String(row.last_error) : null,
  };
}
