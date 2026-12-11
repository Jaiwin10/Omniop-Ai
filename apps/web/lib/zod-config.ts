import { z } from 'zod';

// Zod probes whether it may compile code at runtime by calling Function(''). The site's content
// security policy forbids that (no 'unsafe-eval'), and while Zod catches the refusal, Firefox
// still logs it as a page error. Jitless mode skips the probe; parsing works the same.
z.config({ jitless: true });
