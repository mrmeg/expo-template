import { expect, test } from 'bun:test'

import AsyncStorage from '@mrmeg/web-ui/platform/async-storage'

test('on the server every read finds nothing and every write is dropped', async () => {
  expect(typeof window).toBe('undefined')
  await AsyncStorage.setItem('key', 'value')
  expect(await AsyncStorage.getItem('key')).toBeNull()
  expect(await AsyncStorage.getAllKeys()).toEqual([])
  expect(await AsyncStorage.multiGet(['a', 'b'])).toEqual([['a', null], ['b', null]])
  await AsyncStorage.clear()
})
