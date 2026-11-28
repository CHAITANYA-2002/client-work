/** Shrink a chosen photo in the browser, so only a small JPEG is ever sent. */
export async function shrinkPhoto(file: File, longest = 720): Promise<string> {
  if (!/^image\/(jpeg|png|webp)$/.test(file.type)) throw new Error("Choose a JPG, PNG or WebP photo.");
  if (file.size > 15_000_000) throw new Error("That photo is too large. Choose one under 15 MB.");
  const bitmap = await createImageBitmap(file).catch(() => {
    throw new Error("That photo could not be opened.");
  });
  const scale = Math.min(1, longest / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("This browser can't prepare photos.");
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  // step the quality down until it fits what the server accepts
  for (const q of [0.8, 0.68, 0.56, 0.44, 0.34]) {
    const url = canvas.toDataURL("image/jpeg", q);
    if (url.length < 185_000) return url;
  }
  throw new Error("That photo is still too large after shrinking. Try a smaller one.");
}
