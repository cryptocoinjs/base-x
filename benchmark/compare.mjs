// Run from the repository root with node benchmark/compare.mjs [baseline-ref]
import { execFileSync } from 'node:child_process'
import assert from 'node:assert/strict'
import { performance } from 'node:perf_hooks'
import candidate from '../src/esm/index.js'

const ref = process.argv[2] || 'b7b0cec'
const original = execFileSync('git', ['show', ref + ':src/esm/index.js'])
const { default: baseline } = await import('data:text/javascript;base64,' + original.toString('base64'))
const symbols = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz0OIl+/'
let seed = 123
function nextByte () {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
  return seed >>> 24
}

let checksum = 0
function measure (fn, inputs, count) {
  const start = performance.now()
  for (let i = 0; i < count; i++) checksum += fn(inputs[i % inputs.length]).length
  return (performance.now() - start) * 1000 / count
}

console.log(process.version, ref, 'median microseconds per call')
console.log('base,bytes,operation,baseline,candidate,speedup')
for (const size of [58, 2, 16, 32, 36, 62, 64, 254]) {
  const alphabet = size <= 64 ? symbols.slice(0, size) : Array.from({ length: size }, (_, i) => String.fromCharCode(i)).join('')
  const codecs = [baseline(alphabet), candidate(alphabet)]
  for (const length of size === 58 ? [1, 4, 16, 34, 64, 256] : [34, 64]) {
    const bytes = Array.from({ length: 128 }, () => Uint8Array.from({ length }, nextByte))
    const strings = bytes.map(codecs[0].encode)
    bytes.forEach((input, i) => {
      assert.equal(codecs[1].encode(input), strings[i])
      assert.deepEqual(codecs[1].decode(strings[i]), input)
    })
    for (const op of ['encode', 'decode']) {
      const inputs = op === 'encode' ? bytes : strings
      const samples = [[], []]
      const count = length > 64 ? 128 : size === 2 ? 512 : 4096
      for (let batch = 0; batch < 14; batch++) {
        for (const i of [batch % 2, 1 - batch % 2]) {
          const time = measure(codecs[i][op], inputs, count)
          if (batch >= 5) samples[i].push(time)
        }
      }
      const [a, b] = samples.map(times => times.sort((x, y) => x - y)[4])
      console.log([size, length, op, a.toFixed(3), b.toFixed(3), (a / b).toFixed(2)].join(','))
    }
  }
}
console.log('checksum', checksum)
