import assert from 'node:assert/strict'
import tape from 'tape'
import base from '../src/esm/index.js'

// Independent integer conversion, including Bitcoin-style leading zeroes.
function reference (bytes, alphabet) {
  let value = 0n
  let zeroes = 0
  for (const byte of bytes) {
    value = value * 256n + BigInt(byte)
    if (value === 0n) zeroes++
  }
  const radix = BigInt(alphabet.length)
  let result = ''
  while (value) {
    result = alphabet[Number(value % radix)] + result
    value /= radix
  }
  return alphabet[0].repeat(zeroes) + result
}

tape('conversion across all alphabet sizes', t => {
  const symbols = Array.from({ length: 254 }, (_, i) => String.fromCharCode(255 - i)).join('')
  let seed = 42
  function nextByte () {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed >>> 24
  }
  for (let size = 2; size <= 254; size++) {
    const alphabet = symbols.slice(0, size)
    const codec = base(alphabet)
    function check (bytes) {
      const expected = reference(bytes, alphabet)
      assert.equal(codec.encode(bytes), expected)
      assert.deepEqual(codec.decode(expected), bytes)
    }
    for (const length of [0, 1, 2, 3, 4, 5, 6, 7, 8, 23, 32, 64]) {
      check(new Uint8Array(length).fill(255))
      check(Uint8Array.from({ length }, nextByte).fill(0, 0, length % 3))
    }
    check(new Uint8Array(8))
    check(Uint8Array.of(0, 1, 0, 0, 0, 0, 0, 0))
    const valid = alphabet[1].repeat(32)
    for (const bad of ['\0' + valid, valid + '\u0100', valid + '\0' + valid]) {
      assert.equal(codec.decodeUnsafe(bad), undefined)
      assert.throws(() => codec.decode(bad), { message: 'Non-base' + size + ' character' })
    }
    t.pass('base ' + size)
  }
  t.end()
})

tape('preserve empty and single-character alphabet behavior', t => {
  t.equal(base('').encode([1]), '')
  t.equal(base('a').encode([0, 0]), 'aa')
  t.throws(() => base('a').encode([1]), /Non-zero carry/)
  t.same(base('a').decode('aa'), new Uint8Array(2))
  t.end()
})

tape('carry across exact powers of the digit radix', t => {
  const alphabet = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz'
  const codec = base(alphabet)
  for (const power of [4, 8, 12, 16]) {
    for (const delta of [-1n, 0n, 1n]) {
      const hex = (58n ** BigInt(power) + delta).toString(16)
      const bytes = Uint8Array.from(Buffer.from(hex.length % 2 ? '0' + hex : hex, 'hex'))
      const text = reference(bytes, alphabet)
      t.equal(codec.encode(bytes), text)
      t.same(codec.decode(text), bytes)
    }
  }
  t.end()
})
