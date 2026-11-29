// Turns the bytes of a PNG or JPEG into the details the history needs.
const THUMB_HEIGHT = 64;

const SIGNATURES = [
  ['png', Buffer.from([0x89, 0x50, 0x4e, 0x47])],
  ['jpg', Buffer.from([0xff, 0xd8, 0xff])],
];

function createDecoder(nativeImage) {
  return (bytes) => {
    const match = SIGNATURES.find(([, start]) => bytes.subarray(0, start.length).equals(start));
    if (!match) return null;
    const image = nativeImage.createFromBuffer(bytes);
    if (image.isEmpty()) return null;
    const { width, height } = image.getSize();
    const thumbBytes = image.resize({ height: Math.min(THUMB_HEIGHT, height) }).toPNG();
    return { ext: match[0], width, height, thumbBytes };
  };
}

module.exports = { createDecoder };
