const assert = require('node:assert/strict')
const { readFileSync } = require('node:fs')
const { join } = require('node:path')
const { setImmediate } = require('node:timers/promises')
const { test } = require('node:test')

function extractFunction(source, name) {
  const start = source.indexOf('function ' + name + '(')
  const end = source.indexOf('\n    }', start)
  assert.ok(start >= 0 && end > start, 'cannot locate ' + name)
  return source.slice(start, end + '\n    }'.length)
}

function mountTicker(path, request, symbols) {
  const source = readFileSync(join(__dirname, '..', path), 'utf8')
  const hooks = []
  let cursor = 0
  let nextPoll
  const React = {
    createElement: (type, props, ...children) => ({ type, props, children }),
    useRef(initial) {
      const index = cursor++
      hooks[index] ??= { current: initial }
      return hooks[index]
    },
    useState(initial) {
      const state = this.useRef(initial)
      return [state.current, (value) => {
        state.current = typeof value === 'function' ? value(state.current) : value
      }]
    },
    useEffect(effect) {
      const index = cursor++
      hooks[index] ??= effect()
    },
  }
  const context = {
    ...React,
    useState: React.useState.bind(React),
    React,
    h: React.createElement,
    GRAY: '#8f96a3',
    REFRESH_MS: 5000,
    hhmmss: () => '12:00:00',
    colorFor: () => '#ff3b30',
    fmt: (value) => value.toFixed(2),
    sign: (value) => value > 0 ? '+' : '',
    useSettings: () => [{ symbols, visible: true, colorMode: 'red-up' }, () => {}],
    makeDragController: () => ({ props: () => ({}), orderOf: () => null }),
    fetch: async () => ({ json: async () => request() }),
    host: { call: request },
    setTimeout: (callback) => { nextPoll = callback; return 1 },
  }
  const functions = ['Item', 'RefreshRing', 'TickerBar']
    .map((name) => extractFunction(source, name)).join('\n')
  const TickerBar = new Function(...Object.keys(context),
    functions + '\nreturn TickerBar;')(...Object.values(context))
  const render = () => {
    cursor = 0
    const bar = TickerBar()
    return { ring: bar.children[0].children[1], rows: bar.children[1].children[0] }
  }
  return {
    async poll() {
      assert.equal(typeof nextPoll, 'function', 'next refresh should be scheduled')
      const callback = nextPoll
      nextPoll = undefined
      callback()
      await setImmediate()
      return render()
    },
    render,
  }
}

for (const path of ['lib/client.js', 'client.js']) {
  test(path + ': failed refreshes keep old prices marked stale until recovery', async () => {
    const first = { code: 'sh000001', name: 'Index', price: 100, changePct: 1 }
    const second = { code: 'hkHSI', name: 'HSI', price: 200, changePct: 2 }
    const full = { ok: true, items: [first, second], missing: [] }
    const partial = { ok: true, items: [first], missing: [second.code] }
    const recovery = { ok: true, items: [{ ...first, price: 101 }, second], missing: [] }
    const replies = [full, partial, new Error('offline'), recovery, { ok: false }]
    const request = async () => {
      const reply = replies.shift()
      if (reply instanceof Error) throw reply
      return reply
    }
    const ticker = mountTicker(path, request, [first, second])
    const price = (row) => row.children.find((child) => child.props.className === 'shq-price')
    const stale = (view) => view.rows.map((row) => row.props.className.includes('shq-stale'))
    const assertFailed = (view, key, prices) => {
      assert.equal(view.ring.props.className, 'shq-ring shq-ring-bad')
      assert.equal(view.ring.props.key, key)
      assert.equal(view.ring.children[2].props.style.animationName, 'none')
      assert.deepEqual(stale(view), [true, true])
      assert.deepEqual(view.rows.map((row) => price(row).children[0]), prices)
      assert.deepEqual(view.rows.map((row) => price(row).props.style.color), ['#8f96a3', '#8f96a3'])
      assert.ok(view.rows.every((row) => row.props.title.includes('上一次有效报价')))
    }

    ticker.render()
    await setImmediate()
    assert.deepEqual(stale(ticker.render()), [false, false])

    const partialView = await ticker.poll()
    assert.equal(partialView.ring.props.className, 'shq-ring shq-ring-partial')
    assert.deepEqual(stale(partialView), [false, true])

    assertFailed(await ticker.poll(), partialView.ring.props.key, ['100.00', '200.00'])

    const recovered = await ticker.poll()
    assert.equal(recovered.ring.props.className, 'shq-ring')
    assert.notEqual(recovered.ring.props.key, partialView.ring.props.key)
    assert.deepEqual(stale(recovered), [false, false])
    assert.equal(price(recovered.rows[0]).children[0], '101.00')

    assertFailed(await ticker.poll(), recovered.ring.props.key, ['101.00', '200.00'])
  })
}
