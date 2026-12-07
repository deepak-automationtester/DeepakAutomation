import { test as base } from '@playwright/test';
import { AmazonPage } from '../pages/Amazon';
import { AmazonSteps } from '../steps/AmazonSteps';

type Fixtures = {
  amazonPage: AmazonPage;
  amazonSteps: AmazonSteps;
};

export const test = base.extend<Fixtures>({
  amazonPage: async ({ page }, use) => {
    await use(new AmazonPage(page));
  },
  amazonSteps: async ({ amazonPage }, use) => {
    await use(new AmazonSteps(amazonPage));
  },
});

export { expect } from '@playwright/test';
