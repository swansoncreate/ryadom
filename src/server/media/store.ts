import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { AppError } from "../errors";

export function dataDir(): string {
  return path.resolve(process.env.DATA_DIR || "data");
}

export function resolveDataPath(relative: string): string {
  const root = dataDir();
  const full = path.resolve(root, relative);
  if (full !== root && !full.startsWith(`${root}${path.sep}`)) {
    throw new AppError("Неверный путь файла.", { status: 400 });
  }
  return full;
}

export async function saveImage(
  relativePath: string,
  bytes: Uint8Array,
): Promise<{ filePath: string; thumbPath: string }> {
  const image = sharp(bytes).rotate();
  const full = await image.clone().jpeg({ quality: 90 }).toBuffer();
  const thumb = await image
    .clone()
    .resize({ width: 480, withoutEnlargement: true })
    .jpeg({ quality: 80 })
    .toBuffer();
  const filePath = relativePath.replace(/\.[a-z0-9]+$/i, "") + ".jpg";
  const thumbPath = filePath.replace(/\.jpg$/, "-thumb.jpg");
  await writeUnder(filePath, full);
  await writeUnder(thumbPath, thumb);
  return { filePath, thumbPath };
}

export async function readImage(relativePath: string): Promise<Uint8Array> {
  return readFile(resolveDataPath(relativePath));
}

async function writeUnder(relativePath: string, bytes: Buffer) {
  const full = resolveDataPath(relativePath);
  await mkdir(path.dirname(full), { recursive: true });
  await writeFile(full, bytes);
}
