import assert from 'node:assert/strict'
import { test } from 'node:test'
import { suggestItemDetails } from '../src/services/itemVision.js'

const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xd9])
const suggestions = { name: 'Black backpack', category: 'Bags', color: 'Black', description: 'Two visible zipper compartments', brand: null }

function providerResponse(value) {
  return Response.json({
    output: [{ type: 'message', content: [{ type: 'output_text', text: JSON.stringify(value) }] }],
  })
}

test('vision sends only the supplied image to the configured provider and validates suggestions', async () => {
  const response = await suggestItemDetails(jpeg, 'fixture-key', 'fixture-model', async (url, options) => {
    assert.equal(url, 'https://api.openai.com/v1/responses')
    assert.equal(options.redirect, 'error')
    assert.equal(options.headers.Authorization, 'Bearer fixture-key')
    const request = JSON.parse(options.body)
    assert.equal(request.store, false)
    assert.equal(request.text.format.strict, true)
    assert.equal(request.input[0].content[0].image_url, 'data:image/jpeg;base64,' + jpeg.toString('base64'))
    return providerResponse(suggestions)
  })
  assert.deepEqual(response, suggestions)
})

test('vision rejects unsupported categories and additional fields', async () => {
  await assert.rejects(suggestItemDetails(jpeg, 'fixture-key', 'fixture-model', async () =>
    providerResponse({ ...suggestions, category: 'Unknown', owner: 'Untrusted' })))
})

test('vision treats provider errors and refusals as failed suggestions', async () => {
  await assert.rejects(suggestItemDetails(jpeg, 'fixture-key', 'fixture-model', async () =>
    new Response(null, { status: 429 })))
  await assert.rejects(suggestItemDetails(jpeg, 'fixture-key', 'fixture-model', async () =>
    Response.json({ output: [{ type: 'message', content: [{ type: 'refusal' }] }] })))
})
