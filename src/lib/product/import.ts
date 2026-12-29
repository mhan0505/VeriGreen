import type { Workspace } from "./contracts.ts";
import { validateWorkspace } from "./workspace.ts";

export function parseRecordPack(text: string): Workspace {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new Error("File không phải JSON hợp lệ.");
  }
  return validateWorkspace(raw);
}
