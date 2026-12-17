import { MIN_PASSWORD_LENGTH } from '@retroboard/crypto'
import { createExportActions } from '~/utils/export-action'

/** The shared export action wired to this page's ports, words and toasts. The only caller of the file and clipboard ports. */
export function useExportAction() {
  const { $ports } = useNuxtApp()
  const { t } = useT()
  const { push } = useToasts()
  return createExportActions(
    {
      save: (name, content, mime) => $ports.file.save(name, content, mime),
      writeText: (text) => $ports.clipboard.writeText(text),
      writeRich: $ports.clipboard.writeRich ? (html, text) => $ports.clipboard.writeRich!(html, text) : undefined,
    },
    push,
    {
      saved: (name) => t('exportAction.saved', { name }),
      get saveFailed() {
        return t('exportAction.saveFailed')
      },
      get copied() {
        return t('exportHub.copied')
      },
      get copyFailed() {
        return t('exportAction.copyFailed')
      },
      get weakPassphrase() {
        return t('exportAction.passphrase.short', { n: MIN_PASSWORD_LENGTH })
      },
    },
  )
}
