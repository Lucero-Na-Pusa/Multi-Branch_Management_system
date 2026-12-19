import {
  isDirectory,
  type DirectoryBranch,
} from "../../../backend/src/directoryContract";
export type { DirectoryBranch } from "../../../backend/src/directoryContract";

export async function fetchDirectory(
  signal: AbortSignal,
): Promise<DirectoryBranch[]> {
  const response = await fetch("/api/directory", { signal, cache: "no-store" });
  if (!response.ok) throw new Error("Directory unavailable");
  const data = await response.json();
  if (!isDirectory(data?.branches))
    throw new Error("Invalid directory response");
  return data.branches;
}
