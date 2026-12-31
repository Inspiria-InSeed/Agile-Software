import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const source = readFileSync(new URL('../src/features/documentation/Documentation.tsx', import.meta.url), 'utf8')

test('documentation table has the designed columns', () => {
  assert.ok(source.includes('<th>Document</th><th>Added by</th><th>Date added</th></tr>'))
})

test('file size is shown under the file name', () => {
  assert.ok(source.includes('<small>{fileSize(item.sizeBytes)}</small>'))
})