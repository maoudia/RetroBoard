/**
 * The commands that commit a saved export to a repository (change export-destinations-v2). Nothing is pushed by the
 * page: the person runs them. The file name is built by the app from letters, digits, dots and dashes; anything else is
 * quoted so it stays one argument.
 */
const shellArg = (s: string): string => (/^[\w][\w.-]*$/.test(s) ? s : `'${s.replaceAll("'", "'\\''")}'`)

export function toRepoSnippet(file: string): string {
  // Branch and message only ever hold letters, digits, dots, underscores and dashes.
  const name = file.replace(/[^\w.-]+/g, '-')
  const branch = `retro/${name.split('.')[0]}`
  return (
    [
      `git switch -c ${branch}`,
      `git add -- ${shellArg(file)}`,
      `git commit -m "Add ${name}"`,
      `git push -u origin ${branch}`,
      'gh pr create --fill',
    ].join('\n') + '\n'
  )
}
