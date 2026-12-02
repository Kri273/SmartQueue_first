export const MAX_PROFILE_IMAGE_LENGTH = 160_000;

export async function resizeProfileImage(file) {
  if (
    !["image/jpeg", "image/png", "image/webp"].includes(file.type) ||
    file.size > 10 * 1024 * 1024
  ) {
    throw new Error("invalid");
  }

  const image = await createImageBitmap(file);
  const scale = Math.min(1, 256 / Math.max(image.width, image.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(image.width * scale));
  canvas.height = Math.max(1, Math.round(image.height * scale));
  const context = canvas.getContext("2d");
  if (!context) {
    image.close();
    throw new Error("invalid");
  }
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  image.close();

  const resized = canvas.toDataURL("image/webp", 0.82);
  if (resized.length > MAX_PROFILE_IMAGE_LENGTH) throw new Error("too-large");
  return resized;
}
