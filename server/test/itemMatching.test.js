import assert from 'node:assert/strict'
import { test } from 'node:test'
import { buildItemMatches, scoreItemPair, textSimilarity } from '../src/services/itemMatching.js'

const lost = {
  _id: 'lost-1',
  owner: 'student-1',
  type: 'LOST',
  status: 'OPEN',
  name: 'Black Samsung phone',
  category: 'Electronics',
  description: 'Black Samsung smartphone with a cracked screen and blue case.',
  location: 'Central library',
}
const found = {
  _id: 'found-1',
  owner: 'student-2',
  type: 'FOUND',
  status: 'OPEN',
  name: 'Samsung black smartphone',
  category: 'Electronics',
  description: 'Found a black Samsung mobile phone with cracked display and blue cover.',
  location: 'Library central entrance',
}

test('text similarity normalizes case and punctuation', () => {
  assert.equal(textSimilarity('Black-Samsung Phone', 'black samsung phone'), 1)
})

test('scores a plausible lost/found pair using public name, category and location', () => {
  const result = scoreItemPair(lost, found)
  assert.ok(result)
  assert.ok(result.score >= 58)
  assert.ok(result.matchedOn.includes('item name'))
  assert.ok(result.matchedOn.includes('category'))
  assert.equal(result.matchedOn.includes('description'), false)
})

test('does not match unrelated items or different categories', () => {
  assert.equal(scoreItemPair(lost, { ...found, name: 'Blue water bottle', category: 'Accessories' }), null)
  assert.equal(scoreItemPair(lost, { ...found, category: 'Stationery' }), null)
})

test('builds cross-owner matches only for OPEN reports and sorts by confidence', () => {
  const secondFound = { ...found, _id: 'found-2', owner: 'student-3', name: 'Black Samsung phone' }
  const closedFound = { ...found, _id: 'found-3', status: 'HANDED_OVER' }
  const sameOwnerFound = { ...found, _id: 'found-4', owner: lost.owner }
  const matches = buildItemMatches([lost, found, secondFound, closedFound, sameOwnerFound])

  assert.equal(matches.length, 2)
  assert.ok(matches[0].score >= matches[1].score)
  assert.ok(matches.every((match) => match.lost.status === 'OPEN' && match.found.status === 'OPEN'))
})

test('private descriptions cannot affect public match inclusion or score', () => {
  assert.deepEqual(scoreItemPair(lost, found), scoreItemPair(lost, { ...found, description: 'Different private detail' }))
})
