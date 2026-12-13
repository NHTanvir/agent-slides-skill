// Local images become data URIs. Only image files inside the deck's own folder are read.
import { readFileSync, realpathSync } from "node:fs";
import { extname, isAbsolute, relative, resolve, sep } from "node:path";
import { decodeEntities, schemeOf } from "./html.ts";
import { DeckError } from "./parse.ts";

const TYPES: Record<string, string> = {
  ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".gif": "image/gif",
  ".webp": "image/webp", ".avif": "image/avif", ".svg": "image/svg+xml",
};

/** True if `path` is inside `folder`. Both must be real paths, without links. */
function inside(folder: string, path: string): boolean {
  const way = relative(folder, path);
  return way !== "" && way !== ".." && !way.startsWith(`..${sep}`) && !isAbsolute(way);
}

/** Reads an image and returns it as a data URI. Throws a DeckError with the reason if it can't be used. */
export function embedImage(source: string, folder: string): string {
  let name = decodeEntities(source).trim();
  if (schemeOf(name) !== "" || name.startsWith("//")) throw new DeckError(`image "${name}" is not a local file. Save it in the deck's folder and link that file`);
  try {
    name = decodeURIComponent(name);
  } catch { /* a plain % in a file name */ }
  const type = TYPES[extname(name).toLowerCase()];
  if (!type) throw new DeckError(`image "${name}" has no supported type. Use ${Object.keys(TYPES).join(", ")}`);
  let path: string;
  try {
    path = realpathSync(resolve(folder, name));
  } catch {
    throw new DeckError(`image "${name}" does not exist`);
  }
  if (isAbsolute(name) || !inside(realpathSync(folder), path)) throw new DeckError(`image "${name}" is outside the deck's folder`);
  try {
    return `data:${type};base64,${readFileSync(path).toString("base64")}`;
  } catch {
    throw new DeckError(`image "${name}" can't be read`);
  }
}
