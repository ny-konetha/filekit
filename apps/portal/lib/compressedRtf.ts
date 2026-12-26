// Outlook's compressed RTF, in which winmail.dat files keep the message text.
// Written from Microsoft's published specification, [MS-OXRTFCP].

/** Not compressed RTF, or damaged. */
export class CompressedRtfError extends Error {}

const COMPRESSED = 0x75465A4C // "LZFu"
const UNCOMPRESSED = 0x414C454D // "MELA"

// What the dictionary starts with, as given in the specification
const PRESET = '{\\rtf1\\ansi\\mac\\deff0\\deftab720{\\fonttbl;}{\\f0\\fnil \\froman \\fswiss \\fmodern '
  + '\\fscript \\fdecor MS Sans SerifSymbolArialTimes New RomanCourier{\\colortbl\\red0\\green0\\blue0'
  + '\r\n\\par \\pard\\plain\\f0\\fs20\\b\\i\\u\\tab\\tx'

export const PRESET_LENGTH = PRESET.length

/** The RTF document in compressed RTF data. */
export function decompressRtf(data: Uint8Array): Uint8Array {
  if (data.length < 16)
    throw new CompressedRtfError('Too short')
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength)
  const compressedSize = view.getUint32(0, true) // counted from the 5th byte
  const rawSize = view.getUint32(4, true)
  const type = view.getUint32(8, true)
  const end = Math.min(data.length, compressedSize + 4)

  if (type === UNCOMPRESSED)
    return data.slice(16, Math.min(end, 16 + rawSize))
  if (type !== COMPRESSED)
    throw new CompressedRtfError('Unknown type')

  const dictionary = new Uint8Array(4096)
  for (let i = 0; i < PRESET.length; i++)
    dictionary[i] = PRESET.charCodeAt(i)
  let write = PRESET.length
  // One 2-byte reference gives at most 17 bytes: a damaged size can't ask for more
  const out = new Uint8Array(Math.min(rawSize, (end - 16) * 9))
  let length = 0
  const put = (byte: number) => {
    if (length < out.length)
      out[length++] = byte
    dictionary[write] = byte
    write = (write + 1) & 4095
  }

  let i = 16
  run: while (i < end) {
    const control = data[i++]!
    for (let bit = 0; bit < 8; bit++) {
      if (i >= end)
        break run
      if (!(control & (1 << bit))) {
        put(data[i++]!)
        continue
      }
      if (i + 1 >= end)
        break run
      const reference = (data[i]! << 8) | data[i + 1]!
      i += 2
      const offset = reference >> 4
      // A reference to where the next byte goes marks the end
      if (offset === write)
        break run
      const count = (reference & 15) + 2
      for (let k = 0; k < count; k++)
        put(dictionary[(offset + k) & 4095]!)
    }
  }
  return out.slice(0, length)
}
