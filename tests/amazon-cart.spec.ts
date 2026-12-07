import { test } from '../src/fixtures/base.fixture';

test('added product appears in the cart with the same title', async ({ amazonSteps }) => {
  test.setTimeout(90_000); // Amazon pages are slow; the full flow can exceed the 30s default
  await amazonSteps.userNavigatesToAmazon();
  await amazonSteps.userSearchesFor('iPhone 15');
  await amazonSteps.userAddsResultToCart(0);
  await amazonSteps.userOpensCart();
  await amazonSteps.cartShouldContainSelectedProduct();
});
