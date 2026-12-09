const exifTypeSizes = { 1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 7: 1, 9: 4, 10: 8 }

function readAscii(view, offset, length) {
  return new TextDecoder().decode(new Uint8Array(view.buffer, view.byteOffset + offset, length)).replace(/\0+$/, '')
}

function readExifValue(view, entryOffset, littleEndian, tiffStart) {
  const type = view.getUint16(entryOffset + 2, littleEndian)
  const count = view.getUint32(entryOffset + 4, littleEndian)
  const size = exifTypeSizes[type]
  if (!size || count > 1024) return null
  const byteLength = size * count
  const valueOffset = byteLength <= 4 ? entryOffset + 8 : tiffStart + view.getUint32(entryOffset + 8, littleEndian)
  if (valueOffset < 0 || valueOffset + byteLength > view.byteLength) return null

  if (type === 2) return readAscii(view, valueOffset, count)
  if (type === 5 || type === 10) {
    return Array.from({ length: count }, (_, index) => {
      const offset = valueOffset + index * 8
      const numerator = type === 5
        ? view.getUint32(offset, littleEndian)
        : view.getInt32(offset, littleEndian)
      const denominator = type === 5
        ? view.getUint32(offset + 4, littleEndian)
        : view.getInt32(offset + 4, littleEndian)
      return denominator ? numerator / denominator : null
    })
  }
  if (type === 3 || type === 4) {
    const values = Array.from({ length: count }, (_, index) => type === 3
      ? view.getUint16(valueOffset + index * 2, littleEndian)
      : view.getUint32(valueOffset + index * 4, littleEndian))
    return count === 1 ? values[0] : values
  }
  return null
}

function readIfd(view, tiffStart, relativeOffset, littleEndian) {
  const offset = tiffStart + relativeOffset
  if (offset + 2 > view.byteLength) return {}
  const count = view.getUint16(offset, littleEndian)
  if (count > 256 || offset + 2 + count * 12 > view.byteLength) return {}
  const values = {}
  for (let index = 0; index < count; index += 1) {
    const entryOffset = offset + 2 + index * 12
    const tag = view.getUint16(entryOffset, littleEndian)
    values[tag] = readExifValue(view, entryOffset, littleEndian, tiffStart)
  }
  return values
}

function parseExifBuffer(buffer) {
  const view = new DataView(buffer)
  if (view.byteLength < 4 || view.getUint16(0, false) !== 0xffd8) {
    throw new Error('This photo does not contain readable JPEG EXIF metadata. Use the original camera photo, not a screenshot or a re-saved copy.')
  }

  let offset = 2
  while (offset + 4 <= view.byteLength) {
    if (view.getUint8(offset) !== 0xff) break
    const marker = view.getUint8(offset + 1)
    const segmentLength = view.getUint16(offset + 2, false)
    if (segmentLength < 2 || offset + 2 + segmentLength > view.byteLength) break

    if (marker === 0xe1 && readAscii(view, offset + 4, 6).startsWith('Exif')) {
      const tiffStart = offset + 10
      const byteOrder = readAscii(view, tiffStart, 2)
      const littleEndian = byteOrder === 'II'
      if (!littleEndian && byteOrder !== 'MM') throw new Error('The photo EXIF metadata is invalid.')
      if (view.getUint16(tiffStart + 2, littleEndian) !== 42) throw new Error('The photo EXIF metadata is invalid.')

      const ifd0 = readIfd(view, tiffStart, view.getUint32(tiffStart + 4, littleEndian), littleEndian)
      const exifIfd = ifd0[0x8769]
      const gpsIfd = ifd0[0x8825]
      const exif = typeof exifIfd === 'number'
        ? readIfd(view, tiffStart, exifIfd, littleEndian)
        : {}
      const gps = typeof gpsIfd === 'number'
        ? readIfd(view, tiffStart, gpsIfd, littleEndian)
        : {}

      const latitudeParts = gps[2]
      const longitudeParts = gps[4]
      const latitudeRef = gps[1]
      const longitudeRef = gps[3]
      let latitude = null
      let longitude = null

      if (Array.isArray(latitudeParts) && latitudeParts.length >= 3
        && Array.isArray(longitudeParts) && longitudeParts.length >= 3) {
        latitude = latitudeParts[0] + latitudeParts[1] / 60 + latitudeParts[2] / 3600
        longitude = longitudeParts[0] + longitudeParts[1] / 60 + longitudeParts[2] / 3600
        if (latitudeRef === 'S') latitude *= -1
        else if (latitudeRef !== 'N') latitude = null
        if (longitudeRef === 'W') longitude *= -1
        else if (longitudeRef !== 'E') longitude = null

        if (
          !Number.isFinite(latitude) || !Number.isFinite(longitude)
          || Math.abs(latitude) > 90 || Math.abs(longitude) > 180
        ) {
          latitude = null
          longitude = null
        }
      }

      const dateTime = typeof exif[0x9003] === 'string'
        ? exif[0x9003]
        : typeof ifd0[0x0132] === 'string'
          ? ifd0[0x0132]
          : null
      const dateMatch = dateTime?.match(/^([0-9]{4}):([0-9]{2}):([0-9]{2}) ([0-9]{2}):([0-9]{2}):([0-9]{2})$/)
      const offsetTime = typeof exif[0x9011] === 'string' ? exif[0x9011].trim() : ''
      let capturedAt = dateMatch
        ? dateMatch[1] + '-' + dateMatch[2] + '-' + dateMatch[3] + 'T' + dateMatch[4] + ':' + dateMatch[5] + ':' + dateMatch[6]
        : null

      if (capturedAt && /^[+-][0-9]{2}:[0-9]{2}$/.test(offsetTime)) {
        const absoluteCaptureTime = new Date(capturedAt + offsetTime)
        if (!Number.isNaN(absoluteCaptureTime.getTime())) {
          const pad = (value) => String(value).padStart(2, '0')
          capturedAt = absoluteCaptureTime.getFullYear() + '-' + pad(absoluteCaptureTime.getMonth() + 1) + '-' + pad(absoluteCaptureTime.getDate()) + 'T' + pad(absoluteCaptureTime.getHours()) + ':' + pad(absoluteCaptureTime.getMinutes()) + ':' + pad(absoluteCaptureTime.getSeconds())
        }
      }
      return { latitude, longitude, capturedAt, hasGps: latitude !== null && longitude !== null }
    }
    offset += 2 + segmentLength
  }

  throw new Error('No EXIF metadata was found. Use the original photo file with location tagging enabled in your camera settings.')
}

export async function readPhotoMetadata(file) {
  if (file.type !== 'image/jpeg' && file.type !== 'image/jpg') {
    throw new Error('Automatic geotag reading currently supports original JPEG photos. Other image formats may remove or store metadata differently.')
  }
  return parseExifBuffer(await file.arrayBuffer())
}

export async function reverseGeocode(latitude, longitude, { approximate = false } = {}) {
  const url = new URL('https://photon.komoot.io/reverse')
  url.searchParams.set('lat', String(approximate ? latitude.toFixed(3) : latitude))
  url.searchParams.set('lon', String(approximate ? longitude.toFixed(3) : longitude))
  const response = await fetch(url, { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(8000) })
  if (!response.ok) throw new Error('The photo GPS was read, but its place name could not be looked up.')
  const result = await response.json()
  const place = result.features?.[0]?.properties
  if (!place) throw new Error('The photo GPS was read, but no readable address was found.')
  return [
    place.name,
    approximate ? null : (place.housenumber && place.street ? `${place.housenumber} ${place.street}` : place.street),
    place.suburb || place.district,
    place.city || place.town || place.village,
    place.state,
    place.postcode,
    place.country,
  ].filter(Boolean).filter((part, index, all) => all.indexOf(part) === index).join(', ')
}
