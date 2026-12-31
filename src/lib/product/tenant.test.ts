import test from "node:test";
import assert from "node:assert/strict";
import {
  AUTH_DISABLED_TENANT,
  resolveTenant,
  tenantDatabaseName,
  tenantKeyFor,
  tenantStorageKey,
} from "./tenant.ts";

test("auth disabled keeps the shared local tenant and original database", () => {
  const tenant = resolveTenant({ authEnabled: false, user: null });
  assert.equal(tenant.enabled, false);
  assert.equal(tenant.anonymous, false);
  assert.deepEqual(tenant, { ...AUTH_DISABLED_TENANT, anonymous: false });
  assert.equal(tenantStorageKey(tenant, "verigreen.language"), "verigreen.language");
  assert.equal(tenantDatabaseName(tenant), "fingraph-product-v1");
});

test("auth enabled without a signed-in user resolves an anonymous tenant", () => {
  const tenant = resolveTenant({ authEnabled: true, user: null });
  assert.equal(tenant.enabled, true);
  assert.equal(tenant.anonymous, true);
  assert.equal(tenant.tenantKey, "anonymous");
  assert.equal(tenantDatabaseName(tenant), "fingraph-product-v1");
  assert.equal(tenantStorageKey(tenant, "verigreen.language"), "tenant:anonymous:verigreen.language");
});

test("auth enabled scopes keys and database per user id", () => {
  const alice = resolveTenant({
    authEnabled: true,
    user: { id: "user-a", displayName: "Alice" },
  });
  const bob = resolveTenant({
    authEnabled: true,
    user: { id: "user-b", displayName: "Bob" },
  });
  assert.notEqual(alice.tenantKey, bob.tenantKey);
  assert.notEqual(alice.storagePrefix, bob.storagePrefix);
  assert.notEqual(tenantDatabaseName(alice), tenantDatabaseName(bob));
  assert.equal(tenantStorageKey(alice, "verigreen.language"), `tenant:${alice.tenantKey}:verigreen.language`);
  assert.equal(tenantDatabaseName(alice), `fingraph-product-v1::${alice.tenantKey}`);
});

test("tenant keys are stable, safe and distinct for similar ids", () => {
  assert.equal(tenantKeyFor("user-a"), tenantKeyFor("user-a"));
  assert.notEqual(tenantKeyFor("user-a"), tenantKeyFor("user-b"));
  assert.match(tenantKeyFor("../../etc/passwd"), /^u-[0-9a-f]{8}$/);
  assert.equal(tenantKeyFor("   "), "anonymous");
});

test("a dev fallback user never becomes a named tenant", () => {
  const tenant = resolveTenant({
    authEnabled: true,
    user: { id: "dev-user", isDevFallback: true },
  });
  assert.equal(tenant.anonymous, true);
});
