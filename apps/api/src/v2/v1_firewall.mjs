/**
 * Bridge B3c-2R3B-2B: old-client privacy boundary.
 * No V2 runtime import or service enablement; only nullable V1 policy markers
 * qualify for the pre-existing V1 routes.
 */
import {ApiError} from "../auth.mjs";

export function unavailable() {
  return new ApiError(404,"resource_unavailable","Resource unavailable");
}

export function isLegacyRoom(row) {
  return Boolean(row) && row.policy_version == null && row.v2_session_role == null;
}

export function assertLegacyRoom(row) {
  if (!isLegacyRoom(row)) throw unavailable();
  return row;
}

// Only developer-controlled static SQL aliases; never interpolate user input.
function alias(value) {
  if (typeof value!=="string" || !/^[a-z][a-z0-9_]*$/.test(value))
    throw new TypeError("Invalid internal SQL alias");
  return value;
}

export function legacyRoomPredicate(tableAlias) {
  const name=alias(tableAlias);
  return name+".policy_version IS NULL AND "+name+".v2_session_role IS NULL";
}
export function legacyConnectionPredicate(tableAlias) {
  return alias(tableAlias)+".policy_version IS NULL";
}
