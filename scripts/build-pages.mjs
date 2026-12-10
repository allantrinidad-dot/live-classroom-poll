import { copyFile, mkdir } from 'node:fs/promises'
import { resolve } from 'node:path'
import { build } from 'vite'
import { pagesEntries } from '../src/routes.js'

await build({ mode: 'pages' })

const output = resolve('dist')
const entry = resolve(output, 'index.html')
await Promise.all([
  copyFile(entry, resolve(output, '404.html')),
  ...pagesEntries.map(async path => {
    const directory = resolve(output, path.slice(1))
    await mkdir(directory, { recursive: true })
    await copyFile(entry, resolve(directory, 'index.html'))
  }),
])
