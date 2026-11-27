import type { Answer, Storage } from "./app.contract.d.ts";

export const grants = 'fs.read app:/tmp\nfs.write app:/tmp';

export async function saveCrop(storage: Storage, from: string, to: string, edit: { ok: boolean; rotate: number; flip: "" | "horizontal" | "vertical"; crop: { x: number; y: number; width: number; height: number }; resizeWidth: number; resizeHeight: number }) {
  if (!edit.ok) return null;
  const { rotate, crop, resizeWidth, resizeHeight } = edit;
  return storage.fs.transformImage(from, to, { rotate, crop, resizeWidth, resizeHeight, ...(edit.flip ? { flip: edit.flip } : {}), type: 'image/png' });
}

export const appId = "dev.example.controls";

export const answer: Answer = async () => ({ label: "saveCrop builds" });
