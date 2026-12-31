/**
 * Optional multi-user / tenant adapter (feature-flagged, OFF by default).
 *
 * VeriGreen's shipped mode is single-user and local: IndexedDB holds the
 * workspace, PDFs, analysis snapshots and reviews on the reviewer's device.
 * When a deployment turns on `VITE_AUTH_ENABLED=true` (platform auth), this
 * module scopes those local records to the signed-in user so two people
 * sharing a browser profile never see each other's review state.
 *
 * What this is NOT: it is not server-side sync. Workspaces still live in the
 * browser, so a signed-in user who opens another device starts empty. A
 * server-side tenant store (Postgres + authMiddleware) is a separate step and
 * stays disabled unless a deployment provides a database — see README.
 */

export const AUTH_DISABLED_TENANT: AuthTenant = {
  enabled: false,
  tenantKey: "local",
  storagePrefix: "",
  label: "local",
  anonymous: false,
};

export type AuthTenant = {
  /** True when platform auth is enabled for this build. */
  enabled: boolean;
  /** Stable tenant namespace for IndexedDB/localStorage keys. */
  tenantKey: string;
  /** Prefix applied to local key names; empty in single-user mode. */
  storagePrefix: string;
  /** Human-facing tenant label (team/workspace name), or "local". */
  label: string;
  /** True when sign-in is enabled but no user is signed in. */
  anonymous: boolean;
};

/** Turn a user id into a filesystem/indexedDB-safe key fragment. */
export function tenantKeyFor(userId: string): string {
  const trimmed = userId.trim();
  if (!trimmed) return "anonymous";
  let hash = 0x811c9dc5;
  for (let i = 0; i < trimmed.length; i += 1) {
    hash ^= trimmed.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return `u-${hash.toString(16).padStart(8, "0")}`;
}

/**
 * Resolve the tenant for a build + current user.
 * - Auth disabled → always the shared local tenant (no change for existing users).
 * - Auth enabled, user missing (pending or signed out) → anonymous tenant;
 *   the UI must not read or write workspace records in this state.
 */
export function resolveTenant(input: {
  authEnabled: boolean;
  user: { id: string; displayName?: string | null; isDevFallback?: boolean } | null;
}): AuthTenant {
  if (!input.authEnabled) {
    return { ...AUTH_DISABLED_TENANT };
  }
  const id = input.user?.id?.trim();
  if (!id || input.user?.isDevFallback) {
    return {
      enabled: true,
      tenantKey: "anonymous",
      storagePrefix: "tenant:anonymous:",
      label: "anonymous",
      anonymous: true,
    };
  }
  const key = tenantKeyFor(id);
  return {
    enabled: true,
    tenantKey: key,
    storagePrefix: `tenant:${key}:`,
    label: input.user?.displayName?.trim() || key,
    anonymous: false,
  };
}

/**
 * Namespaced storage key for the current tenant. In single-user mode the key
 * is returned unchanged so existing records keep working.
 */
export function tenantStorageKey(tenant: AuthTenant, key: string): string {
  return tenant.storagePrefix ? `${tenant.storagePrefix}${key}` : key;
}

/**
 * Which local IndexedDB database a tenant should use. Single-user mode keeps
 * the original `fingraph-product-v1` database; a signed-in tenant gets its own
 * database so large PDF blobs never collide between users.
 */
export function tenantDatabaseName(tenant: AuthTenant, base = "fingraph-product-v1"): string {
  if (!tenant.enabled || tenant.anonymous) return base;
  return `${base}::${tenant.tenantKey}`;
}
