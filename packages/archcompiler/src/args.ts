/** The command line, read without a library: the check has to stay one small file. */
export type Args = {
  paths: string[];
  plan?: string;
  server?: string;
  fix: boolean;
  brief: boolean;
  json: boolean;
  offline: boolean;
  strict: boolean;
  help: boolean;
};

export const HELP = `Omniop check: does the code follow the plan?

  node omniop-check.mjs [files or folders]

Reads Python, JavaScript and TypeScript on this computer. Nothing is run, and no code is sent
anywhere: only the names of the AI models found are looked up in Omniop's public catalogue.

  --plan <file>    the plan (omniop-decision.json); found by itself in the current folder
  --fix            make the changes that are certain, then report what is left
  --brief          print a brief for an AI coding tool instead of the report
  --json           print the report as data
  --strict         also fail on findings a person has to look at
  --offline        look nothing up: no prices and no retirement dates
  --server <url>   the Omniop to ask

It ends with 1 when something has to be fixed, so a build can stop there.
`;

/** The options, or a sentence saying which one was not understood. */
export function readArgs(argv: string[]): Args | string {
  const args: Args = {
    paths: [],
    fix: false,
    brief: false,
    json: false,
    offline: false,
    strict: false,
    help: false,
  };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i] ?? '';
    const flag = arg.replace(/^--/, '');
    if (arg === '-h') args.help = true;
    else if (arg === '--plan' || arg === '--server') {
      const value = argv[++i];
      if (!value || value.startsWith('--')) return `${arg} needs a value.`;
      args[arg === '--plan' ? 'plan' : 'server'] = value;
    } else if (/^--(fix|brief|json|offline|strict|help)$/.test(arg)) {
      args[flag as 'fix' | 'brief' | 'json' | 'offline' | 'strict' | 'help'] = true;
    } else if (arg.startsWith('-')) return `${arg} is not an option. Try --help.`;
    else args.paths.push(arg);
  }
  return args;
}
