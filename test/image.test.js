const test = require('node:test');
const assert = require('node:assert');
const { createDecoder } = require('../src/image');

const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1]);
const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1]);

function fakeNativeImage({ width = 400, height = 200, empty = false } = {}) {
  return {
    createFromBuffer: () => ({
      isEmpty: () => empty,
      getSize: () => ({ width, height }),
      resize: (o) => ({ toPNG: () => Buffer.from(`thumb ${o.height}`) }),
    }),
  };
}

test('decoder rejects bytes that are not PNG or JPEG', () => {
  assert.strictEqual(createDecoder(fakeNativeImage())(Buffer.from('GIF89a')), null);
});

test('decoder rejects a picture that cannot be opened', () => {
  assert.strictEqual(createDecoder(fakeNativeImage({ empty: true }))(PNG), null);
});

test('decoder reports type, size and thumbnail', () => {
  const decode = createDecoder(fakeNativeImage());
  assert.deepStrictEqual(decode(PNG),
    { ext: 'png', width: 400, height: 200, thumbBytes: Buffer.from('thumb 64') });
  assert.strictEqual(decode(JPEG).ext, 'jpg');
});

test('a thumbnail is never larger than the picture', () => {
  const decode = createDecoder(fakeNativeImage({ height: 20 }));
  assert.deepStrictEqual(decode(PNG).thumbBytes, Buffer.from('thumb 20'));
});
