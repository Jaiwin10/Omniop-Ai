import { isCode } from './syntax';

export const LIMITS = { files: 3000, bytes: 1_000_000 } as const;

const NEVER =
  /(^|\/)(node_modules|bower_components|\.git|\.next|\.nuxt|\.venv|venv|env|__pycache__|dist|build|out|coverage|vendor|site-packages|\.turbo|\.cache|target)\//;
const GENERATED =
  /\.min\.[cm]?js$|\.d\.ts$|\.bundle\.js$|(^|\/)(package-lock\.json|omniop-check\.mjs)$/;
/** Files that are not code but where keys end up. */
const SETTINGS =
  /(^|\/)(\.env[^/]*|package\.json|pyproject\.toml|requirements\.txt|Dockerfile|docker-compose[^/]*)$|\.(json|ya?ml|toml|ini|cfg|conf|sh|html|vue|svelte|ipynb)$/i;

/** Whether a file is worth reading, judged by its path alone. */
export const worthReading = (path: string): boolean => {
  const clean = path.replace(/\\/g, '/').replace(/^\.\//, '');
  return !NEVER.test(clean) && !GENERATED.test(clean) && (isCode(clean) || SETTINGS.test(clean));
};
/** `.env` files belong on a computer; they are a problem only when they are shared. */
export const isLocalSettings = (path: string) =>
  /(^|\/)\.env(\.[^/]*)?$/.test(path) && !/\.(example|sample|template|dist)$/.test(path);
