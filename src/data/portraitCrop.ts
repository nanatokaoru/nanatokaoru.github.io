/** Scale that makes the image cover a frame, with no empty edges. */
export function coverScale(imageWidth: number, imageHeight: number, frameWidth: number, frameHeight: number): number {
  if (imageWidth <= 0 || imageHeight <= 0 || frameWidth <= 0 || frameHeight <= 0) return 1
  return Math.max(frameWidth / imageWidth, frameHeight / imageHeight)
}

/** Keep a scaled image covering the frame. Offset is the image's top or left. */
export function clampOffset(offset: number, frame: number, scaled: number): number {
  const min = Math.min(0, frame - scaled)
  return Math.min(0, Math.max(min, offset))
}
