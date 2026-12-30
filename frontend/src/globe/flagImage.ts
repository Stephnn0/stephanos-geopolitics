import { flagUrl } from "../flags";

const drawn = new Map<string, HTMLCanvasElement | null>();

/** The flag as a small picture, because drawing an SVG again for every frame is slow. Null until it has loaded. */
export function flagImage(iso2: string, onReady: () => void): HTMLCanvasElement | null {
  const known = drawn.get(iso2);
  if (known !== undefined) return known;
  drawn.set(iso2, null);
  const url = flagUrl(iso2);
  if (!url) return null;
  const image = new Image(60, 45);
  image.onload = () => {
    const canvas = Object.assign(document.createElement("canvas"), { width: 60, height: 45 });
    canvas.getContext("2d")!.drawImage(image, 0, 0, 60, 45);
    drawn.set(iso2, canvas);
    onReady();
  };
  image.src = url;
  return null;
}
