import { test as base, expect } from '@playwright/test';

/** Every test fails if the page asks anything of another computer. */
export const test = base.extend<{ onlyThisPc: void }>({
  onlyThisPc: [
    async ({ context }, use) => {
      const outside: string[] = [];
      await context.route(
        (url) => /^https?:$/.test(url.protocol) && url.hostname !== 'localhost',
        (route) => {
          outside.push(route.request().url());
          return route.abort();
        },
      );
      await use();
      expect(outside).toEqual([]);
    },
    { auto: true },
  ],
});
export { expect };
