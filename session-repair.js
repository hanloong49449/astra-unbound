import { constants, zstdCompressSync, zstdDecompressSync } from 'node:zlib'
import {
  copyFileSync, existsSync, readFileSync, readdirSync, renameSync, statSync, writeFileSync,
} from 'node:fs'
import path from 'node:path'

/**
 * Repair DSH session logs whose stored message events carry the wrong role.
 *
 * DSH validates every message event on resume: a `user/message` event's data
 * must be a message with role `user`. A single wrong role field makes the whole
 * session unloadable ("message must have role ..."), even though the event data
 * itself is intact. This module rewrites only the role field, backs up the
 * original artifact, and reports what changed.
 */

const ZSTD_MAGIC = 0xFD2FB528
const EXPECTED_ROLE = {
  'user/message': 'user',
  'assistant/message': 'assistant',
  'system/message': 'system',
  'developer/message': 'developer',
  'tool/result': 'tool',
}

export function scanZstdFrames(buffer) {
  const frames = []
  let offset = 0
  while (offset < buffer.length) {
    const start = offset
    if (buffer.length - offset < 4) return { frames, tornStart: start }
    if (buffer.readUInt32LE(offset) !== ZSTD_MAGIC) {
      throw new Error(`invalid frame magic at byte ${offset}`)
    }
    offset += 4
    if (offset === buffer.length) return { frames, tornStart: start }
    const descriptor = buffer.readUInt8(offset)
    offset += 1
    if ((descriptor & 0x18) !== 0) throw new Error('reserved frame-header bit set')
    const contentSizeFlag = descriptor >>> 6
    const singleSegment = (descriptor & 0x20) !== 0
    const checksum = (descriptor & 0x04) !== 0
    const dictionaryFlag = descriptor & 0x03
    const dictionaryBytes = dictionaryFlag === 3 ? 4 : dictionaryFlag
    const contentSizeBytes = contentSizeFlag === 0 ? (singleSegment ? 1 : 0) : 1 << contentSizeFlag
    const remainingHeaderBytes = (singleSegment ? 0 : 1) + dictionaryBytes + contentSizeBytes
    if (buffer.length - offset < remainingHeaderBytes) return { frames, tornStart: start }
    offset += remainingHeaderBytes
    for (;;) {
      if (buffer.length - offset < 3) return { frames, tornStart: start }
      const blockHeader = buffer.readUIntLE(offset, 3)
      offset += 3
      const lastBlock = (blockHeader & 1) !== 0
      const blockType = (blockHeader >>> 1) & 0x03
      const blockSize = blockHeader >>> 3
      if (blockType === 0x03) throw new Error('reserved block type set')
      const payloadBytes = blockType === 0x01 ? 1 : blockSize
      if (buffer.length - offset < payloadBytes) return { frames, tornStart: start }
      offset += payloadBytes
      if (lastBlock) break
    }
    if (checksum) {
      if (buffer.length - offset < 4) return { frames, tornStart: start }
      offset += 4
    }
    frames.push({ start, end: offset })
  }
  return { frames, tornStart: undefined }
}

export function readSessionLogPlaintext(buffer) {
  const scan = scanZstdFrames(buffer)
  if (scan.tornStart !== undefined) throw new Error(`torn zstd frame at byte ${scan.tornStart}`)
  const parts = scan.frames.map(frame => zstdDecompressSync(buffer.subarray(frame.start, frame.end)))
  return Buffer.concat(parts).toString('utf8')
}

export function encodeSessionLogPlaintext(text) {
  const lines = text.split('\n')
  while (lines.length > 0 && lines[lines.length - 1] === '') lines.pop()
  const options = { params: { [constants.ZSTD_c_checksumFlag]: 1 } }
  const frames = [zstdCompressSync(Buffer.from(lines[0] + '\n', 'utf8'), options)]
  const events = lines.slice(1)
  for (let index = 0; index < events.length; index += 256) {
    const chunk = events.slice(index, index + 256).join('\n') + '\n'
    frames.push(zstdCompressSync(Buffer.from(chunk, 'utf8'), options))
  }
  return Buffer.concat(frames)
}

/**
 * Fix every message event whose role does not match its event type.
 * @param {string} text - full JSONL session log content (header first).
 * @returns {{ text: string, changed: number, fixes: Array<object>, problems: Array<string> }}
 */
export function normalizeMessageRoles(text) {
  const lines = text.split('\n')
  const eventsText = []
  for (const line of lines) {
    if (line === '') continue
    eventsText.push(line)
  }
  if (eventsText.length === 0) return { text, changed: 0, fixes: [], problems: ['empty session log'] }
  const header = eventsText[0]
  const out = [header]
  const fixes = []
  const problems = []
  let changed = 0
  for (let index = 1; index < eventsText.length; index += 1) {
    let event
    try {
      event = JSON.parse(eventsText[index])
    } catch {
      problems.push(`line ${index + 1}: invalid JSON`)
      out.push(eventsText[index])
      continue
    }
    const expected = EXPECTED_ROLE[event && event.type]
    if (!expected) {
      out.push(eventsText[index])
      continue
    }
    const payload = event.type === 'user/message' ? event.data : event.data && event.data.message
    if (!payload || typeof payload !== 'object') {
      problems.push(`seq ${event.seq}: ${event.type} has no message payload`)
      out.push(eventsText[index])
      continue
    }
    if (payload.role !== expected) {
      fixes.push({
        seq: event.seq,
        type: event.type,
        from: payload.role === undefined ? null : payload.role,
        to: expected,
        source: payload.source && typeof payload.source.kind === 'string' ? payload.source.kind : null,
        id: typeof payload.id === 'string' ? payload.id : null,
      })
      payload.role = expected
      changed += 1
    }
    if (typeof payload.id !== 'string' || payload.id === '') problems.push(`seq ${event.seq}: missing message id`)
    if (!payload.source || typeof payload.source.kind !== 'string') problems.push(`seq ${event.seq}: missing source kind`)
    if (!Array.isArray(payload.content)) problems.push(`seq ${event.seq}: invalid content`)
    out.push(JSON.stringify(event))
  }
  return { text: out.join('\n') + '\n', changed, fixes, problems }
}

/**
 * Repair one session file in place. Returns a summary; never throws on a
 * malformed file (it reports instead).
 */
export function repairSessionFile(file, options = {}) {
  const summary = { file, repaired: false, changed: 0, fixes: [], problems: [] }
  try {
    const buffer = readFileSync(file)
    const text = readSessionLogPlaintext(buffer)
    if (!text.startsWith('{"type":"session"')) {
      summary.problems.push('first line is not a session header')
      return summary
    }
    const result = normalizeMessageRoles(text)
    summary.changed = result.changed
    summary.fixes = result.fixes
    summary.problems = result.problems
    if (result.changed === 0) return summary
    if (options.dryRun) {
      summary.repaired = true
      return summary
    }
    const backup = `${file}.astra-bak-${Date.now()}`
    copyFileSync(file, backup)
    const encoded = encodeSessionLogPlaintext(result.text)
    const temp = `${file}.astra-tmp-${process.pid}`
    writeFileSync(temp, encoded)
    renameSync(temp, file)
    summary.repaired = true
    summary.backup = backup
    return summary
  } catch (error) {
    summary.problems.push(String(error && error.message ? error.message : error))
    return summary
  }
}

/**
 * Locate and repair the listed session ids under `home/sessions`.
 * @param {string} home - DSH_HOME.
 * @param {Iterable<string>} sessionIds - session ids to inspect.
 * @returns {Array<object>} per-file summaries.
 */
export function repairSessionLogs(home, sessionIds, options = {}) {
  const results = []
  if (!home) return results
  const root = path.join(home, 'sessions')
  if (!existsSync(root)) return results
  const targets = new Set(sessionIds)
  if (targets.size === 0) return results
  let projects = []
  try {
    projects = readdirSync(root, { withFileTypes: true }).filter(entry => entry.isDirectory())
  } catch {
    return results
  }
  for (const project of projects) {
    const projectDir = path.join(root, project.name)
    let sessions = []
    try {
      sessions = readdirSync(projectDir, { withFileTypes: true }).filter(entry => entry.isDirectory())
    } catch { continue }
    for (const session of sessions) {
      if (!targets.has(session.name)) continue
      const dir = path.join(projectDir, session.name)
      let files = []
      try {
        files = readdirSync(dir).filter(name => /^session\.v\d+\.jsonl\.zstd$/.test(name))
      } catch { continue }
      for (const name of files) {
        results.push(repairSessionFile(path.join(dir, name), options))
      }
      if (!results.some(result => result.file.startsWith(dir + path.sep) && result.repaired)) continue
      const cache = path.join(home, 'storages', 'session_projcache', 'sessions', `${session.name}.json`)
      if (existsSync(cache)) {
        try {
          const st = statSync(cache)
          if (st.isFile()) renameSync(cache, `${cache}.astra-bak-${Date.now()}`)
        } catch { /* cache rebuild is best effort */ }
      }
    }
  }
  return results
}
