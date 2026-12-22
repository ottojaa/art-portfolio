import readline from "node:readline";

// Answers piped in (not a terminal) are read one line each, so the scripts can be driven by tests.
const piped: string[] = [];
let pipedReady: Promise<void> | undefined;

function readPiped(): Promise<void> {
  pipedReady ??= new Promise((resolve) => {
    const lines = readline.createInterface({ input: process.stdin });
    lines.on("line", (line) => piped.push(line));
    lines.on("close", () => resolve());
  });
  return pipedReady;
}

/** Asks a question on the terminal. With `hidden`, what is typed is not shown. */
export async function ask(question: string, hidden = false): Promise<string> {
  if (!process.stdin.isTTY) {
    process.stdout.write(question + "\n");
    await readPiped();
    return piped.shift() ?? "";
  }
  return new Promise((resolve) => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    if (hidden) {
      const output = rl as unknown as { _writeToOutput: (text: string) => void };
      output._writeToOutput = (text: string) => {
        if (text.startsWith(question)) process.stdout.write(question);
        else if (text.includes("\n") || text.includes("\r")) process.stdout.write("\n");
      };
    }
    rl.question(question, (answer) => {
      rl.close();
      resolve(answer);
    });
  });
}
