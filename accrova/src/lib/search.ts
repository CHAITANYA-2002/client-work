export interface Command {
  id: string
  label: string
  hint: string
  run: () => void
}

/** Matches when every typed word appears. Names that start with the text come first. */
export function findCommands(commands: Command[], text: string, limit = 8): Command[] {
  const query = text.trim().toLowerCase()
  const words = query.split(/\s+/).filter(Boolean)
  return commands
    .filter((command) => words.every((word) => `${command.label} ${command.hint}`.toLowerCase().includes(word)))
    .map((command, index) => ({ command, index, first: command.label.toLowerCase().startsWith(query) ? 0 : 1 }))
    .sort((a, b) => a.first - b.first || a.index - b.index)
    .slice(0, limit)
    .map(({ command }) => command)
}
