/** Where a picture is drawn so it fills a preview of the given size, cropped. */
export interface DrawRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/**
 * Shrinks a picture to fill the preview and says where to draw it. A wide picture (a photo of a room)
 * is cropped from its middle. A tall one (a phone screenshot of messages) is kept from its top, where its
 * header and first message are: from the middle, a chat screenshot loses who it's with and what was said
 * first.
 */
export function coverRect(source: { width: number; height: number }, preview: { width: number; height: number }): DrawRect {
  const scale = Math.max(preview.width / source.width, preview.height / source.height);
  const width = source.width * scale;
  const height = source.height * scale;
  const tall = source.height > source.width;
  return { x: (preview.width - width) / 2, y: tall ? 0 : (preview.height - height) / 2, width, height };
}
