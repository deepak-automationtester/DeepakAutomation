import type { Page } from '@playwright/test';

export class BasePage {
  constructor(readonly page: Page) {}

  async open(path = '/') {
    await this.page.goto(path);
  }
}
