const assert = require('node:assert/strict')
const { readFileSync } = require('node:fs')
const { test } = require('node:test')

const manifest = require('../package.json')

test('client bundle registers its manifest package name', async () => {
  const bundle = readFileSync(require.resolve(manifest.name + '/client'), 'utf8')
  const factories = new Map()
  const window = {
    __ModuleLoader__: {
      load({ id, factory }) { factories.set(id, factory) },
    },
  }

  new Function('window', bundle)(window)
  assert.deepEqual([...factories.keys()], [manifest.name])
  const browserPlugin = factories.get(manifest.name)(() => ({}))
  const hostPlugin = await import(manifest.name)
  assert.equal(browserPlugin.name, manifest.name)
  assert.equal(hostPlugin.name, manifest.name)
  assert.equal(typeof browserPlugin.apply, 'function')
})
