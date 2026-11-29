export const MAX_PHOTO_WIDTH = 1200;

const ASPECT_WIDTH = 4;
const ASPECT_HEIGHT = 3;

interface Size {
  width: number;
  height: number;
}

interface CropPlan {
  sx: number;
  sy: number;
  sw: number;
  sh: number;
  dw: number;
  dh: number;
}

/** Plans a centre crop to 4:3 and a shrink to at most 1200 px wide. */
export function planCrop({ width, height }: Size): CropPlan {
  const wide = width * ASPECT_HEIGHT >= height * ASPECT_WIDTH;
  const sw = wide ? Math.floor((height * ASPECT_WIDTH) / ASPECT_HEIGHT) : width;
  const sh = wide ? height : Math.floor((width * ASPECT_HEIGHT) / ASPECT_WIDTH);
  const dw = Math.min(MAX_PHOTO_WIDTH, sw);
  return {
    sx: Math.floor((width - sw) / 2),
    sy: Math.floor((height - sh) / 2),
    sw,
    sh,
    dw,
    dh: Math.round((dw * ASPECT_HEIGHT) / ASPECT_WIDTH),
  };
}

async function decode(file: Blob): Promise<ImageBitmap | HTMLImageElement> {
  if (typeof createImageBitmap === "function") {
    return createImageBitmap(file, { imageOrientation: "from-image" });
  }
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    return image;
  } finally {
    URL.revokeObjectURL(url);
  }
}

function sizeOf(source: ImageBitmap | HTMLImageElement): Size {
  return source instanceof HTMLImageElement
    ? { width: source.naturalWidth, height: source.naturalHeight }
    : source;
}

function encode(canvas: HTMLCanvasElement, type: string, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, type, quality));
}

/** Crops a picked image to 4:3, shrinks it, and encodes WebP or, when unsupported, JPEG. */
export async function resizePhoto(file: Blob): Promise<Blob> {
  const source = await decode(file);
  const plan = planCrop(sizeOf(source));
  const canvas = document.createElement("canvas");
  canvas.width = plan.dw;
  canvas.height = plan.dh;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("The browser has no canvas");
  context.drawImage(source, plan.sx, plan.sy, plan.sw, plan.sh, 0, 0, plan.dw, plan.dh);
  if (source instanceof ImageBitmap) source.close();

  const webp = await encode(canvas, "image/webp", 0.8);
  if (webp?.type === "image/webp") return webp;
  const jpeg = await encode(canvas, "image/jpeg", 0.85);
  if (!jpeg) throw new Error("The browser could not encode the photo");
  return jpeg;
}
