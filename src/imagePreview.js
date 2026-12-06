// Keep the same limit for the composer, saved messages and reloaded attachments.
export const maxPreviewLength = 280000;

export function validImagePreview(url) {
  return typeof url === "string" && url.length <= maxPreviewLength &&
    /^data:image\/(?:png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(url);
}

export async function createImagePreviewUrl(blob, maxEdge = 1024) {
  let bitmap, canvas;
  try {
    bitmap = await createImageBitmap(blob);
    canvas = document.createElement("canvas");
    const edge = Math.max(bitmap.width, bitmap.height);
    for (let size = Math.min(maxEdge, edge); size >= 1; size = Math.floor(size * 0.75)) {
      canvas.width = Math.max(1, Math.round(bitmap.width * size / edge));
      canvas.height = Math.max(1, Math.round(bitmap.height * size / edge));
      canvas.getContext("2d").drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      for (const quality of [0.84, 0.65]) {
        const url = canvas.toDataURL("image/jpeg", quality);
        if (validImagePreview(url)) return url;
      }
    }
  } catch {
    return null;
  } finally {
    bitmap?.close?.();
    if (canvas) canvas.width = canvas.height = 0;
  }
  return null;
}
