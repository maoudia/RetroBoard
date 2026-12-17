/**
 * The one way data leaves the page (change export-consolidation, task 2.1): every file save and every clipboard copy of a
 * component goes through here, so the messages, the encrypted choice and the failures are the same everywhere. Pure: the
 * ports, the notifier and the words are given.
 */
import { acceptablePassword, type KdfParams } from '@retroboard/crypto'
import { FILE_KINDS } from './file-kind'
import type { StagedFile } from './file-preview'
import { sealFile } from './sealed-file'

export interface ExportPorts {
  save(name: string, content: string | Uint8Array, mime: string): void
  writeText(text: string): Promise<void>
  writeRich?(html: string, text: string): Promise<void>
}
export interface ExportWords {
  saved(name: string): string
  saveFailed: string
  copied: string
  copyFailed: string
  weakPassphrase: string
}
export type Notify = (text: string, tone: 'ok' | 'warn') => void

/** Text for the clipboard, with its rich twin and the message that confirms it. */
export interface Clip {
  text: string
  html?: string
  done?: string
}

export function createExportActions(ports: ExportPorts, notify: Notify, words: ExportWords, kdf?: KdfParams) {
  /** The file as it will be saved: sealed under the passphrase when one is given and the file is not encrypted already. */
  async function protect(file: StagedFile, passphrase = ''): Promise<StagedFile | null> {
    if (!passphrase || file.encrypted) return file
    if (!acceptablePassword(passphrase)) {
      notify(words.weakPassphrase, 'warn')
      return null
    }
    const content = await sealFile(file, passphrase, kdf)
    return {
      name: `${file.name}.${FILE_KINDS.sealed.ext}`,
      content,
      mime: FILE_KINDS.sealed.mime,
      encrypted: true,
      opaque: true,
    }
  }
  function save(file: StagedFile): boolean {
    try {
      ports.save(file.name, file.content, file.mime)
    } catch {
      notify(words.saveFailed, 'warn')
      return false
    }
    notify(words.saved(file.name), 'ok')
    return true
  }
  async function copy(clip: Clip): Promise<boolean> {
    try {
      if (clip.html && ports.writeRich) await ports.writeRich(clip.html, clip.text)
      else await ports.writeText(clip.text)
    } catch {
      notify(words.copyFailed, 'warn')
      return false
    }
    notify(clip.done ?? words.copied, 'ok')
    return true
  }
  return { protect, save, copy }
}
