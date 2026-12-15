// base-x encoding / decoding
// Copyright (c) 2018 base-x contributors
// Copyright (c) 2014-2018 The Bitcoin Core developers (base58.cpp)
// Distributed under the MIT software license, see the accompanying
// file LICENSE or http://www.opensource.org/licenses/mit-license.php.

function base (ALPHABET: string): base.BaseConverter {
  if (ALPHABET.length >= 255) throw new TypeError('Alphabet too long')

  const BASE_MAP = new Uint8Array(256)
  for (let j = 0; j < BASE_MAP.length; j++) {
    BASE_MAP[j] = 255
  }

  for (let i = 0; i < ALPHABET.length; i++) {
    const x = ALPHABET.charAt(i)
    const xc = x.charCodeAt(0)

    if (BASE_MAP[xc] !== 255) throw new TypeError(x + ' is ambiguous')
    BASE_MAP[xc] = i
  }

  const BASE = ALPHABET.length
  const LEADER = ALPHABET.charAt(0)
  // Group three bytes and as many digits as fit in 24 bits. Each
  // multiply-add is below BYTE_BASE * digitBase <= 2^48 and exact.
  const BYTE_BASE = 0x1000000
  let digits = 1
  const radix = Math.max(BASE, 2)
  let digitBase = radix
  while (digitBase * radix <= BYTE_BASE) {
    digitBase *= radix
    digits++
  }

  function encode (source: Uint8Array | number[]): string {
    //eslint-disable-next-line no-empty
    if (source instanceof Uint8Array) {}
    else if (ArrayBuffer.isView(source)) {
      source = new Uint8Array(source.buffer, source.byteOffset, source.byteLength)
    } else if (Array.isArray(source)) {
      source = Uint8Array.from(source)
    }
    if (!(source instanceof Uint8Array)) throw new TypeError('Expected Uint8Array')
    if (source.length === 0) return ''

    let zeroes = 0
    while (source[zeroes] === 0) zeroes++
    if (zeroes === source.length || BASE === 0) return LEADER.repeat(zeroes)
    if (BASE === 1) throw new Error('Non-zero carry')

    // Up to four bytes fit directly in an unsigned 32-bit integer.
    let result = ''
    if (source.length - zeroes <= 4) {
      let word = 0
      for (let k = zeroes; k < source.length; k++) word = word * 256 + source[k]
      while (word) {
        result = ALPHABET.charAt(word % BASE) + result
        word = (word / BASE) >>> 0
      }
      return LEADER.repeat(zeroes) + result
    }

    // Accumulate in little-endian groups. Only the first input group
    // may be short, so every subsequent shift is by three bytes.
    const groups: number[] = []
    let pos = zeroes
    let end = pos + ((source.length - pos) % 3 || 3)
    for (; pos < source.length; end += 3) {
      let carry = 0
      while (pos < end) carry = carry * 256 + source[pos++]
      for (let i = 0; i < groups.length; i++) {
        const value = groups[i] * BYTE_BASE + carry
        carry = Math.floor(value / digitBase)
        groups[i] = value - carry * digitBase
      }
      while (carry) {
        groups.push(carry % digitBase)
        carry = Math.floor(carry / digitBase)
      }
    }

    // Emit exactly 'digits' characters except for the highest group.
    for (let j = 0; j < groups.length; j++) {
      let remaining = groups[j]
      let count = j === groups.length - 1 ? 1 : digits
      do {
        result = ALPHABET.charAt(remaining % BASE) + result
        remaining = (remaining / BASE) >>> 0
        count--
      } while (remaining || count > 0)
    }
    return LEADER.repeat(zeroes) + result
  }

  function decodeUnsafe (source: string): Uint8Array | undefined {
    if (typeof source !== 'string') throw new TypeError('Expected String')
    let zeroes = 0
    while (source[zeroes] === LEADER) zeroes++
    if (zeroes === source.length) return new Uint8Array(zeroes)

    const groups: number[] = []
    let pos = zeroes
    let end = pos + ((source.length - pos) % digits || digits)
    for (; pos < source.length; end += digits) {
      let carry = 0
      while (pos < end) {
        const digit = BASE_MAP[source.charCodeAt(pos++)]
        if (digit === undefined || digit === 255) return
        carry = carry * BASE + digit
      }
      for (let i = 0; i < groups.length; i++) {
        const value = groups[i] * digitBase + carry
        groups[i] = value & 0xffffff
        carry = Math.floor(value / BYTE_BASE)
      }
      // digitBase <= BYTE_BASE, so the carry fits in one group.
      if (carry) groups.push(carry)
    }

    const top = groups[groups.length - 1]
    const width = top < 256 ? 1 : top < 65536 ? 2 : 3
    let offset = zeroes + 3 * (groups.length - 1) + width
    const result = new Uint8Array(offset)
    for (let j = 0; j < groups.length; j++) {
      const group = groups[j]
      result[--offset] = group
      if (offset > zeroes) result[--offset] = group >>> 8
      if (offset > zeroes) result[--offset] = group >>> 16
    }
    return result
  }

  function decode (string: string): Uint8Array {
    const buffer = decodeUnsafe(string)
    if (buffer) return buffer

    throw new Error('Non-base' + BASE + ' character')
  }

  return {
    encode: encode,
    decodeUnsafe: decodeUnsafe,
    decode: decode
  }
}

export default base;

declare namespace base {
    interface BaseConverter {
        encode(buffer: Uint8Array | number[]): string;
        decodeUnsafe(string: string): Uint8Array | undefined;
        decode(string: string): Uint8Array;
    }
}
