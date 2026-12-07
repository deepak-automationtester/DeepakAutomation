import { expect } from '@playwright/test';
import { AmazonPage } from '../pages/Amazon';

export const AMAZON_URL = 'https://www.amazon.in/';

/** Step definitions: business-level actions composed from AmazonPage methods. */
export class AmazonSteps {
  private selectedTitle = '';
  /** Page object for the tab the product was added from (may differ from the search tab). */
  private productPage: AmazonPage;

  constructor(private readonly amazon: AmazonPage) {
    this.productPage = amazon;
  }

  async userNavigatesToAmazon() {
    await this.amazon.navigateToAmazon(AMAZON_URL);
  }

  async userSearchesFor(productName: string) {
    await this.amazon.searchProduct(productName);
  }

  /** `index` is 0-based. */
  async userAddsResultToCart(index: number) {
    const { title, productPage } = await this.amazon.addResultToCartByIndex(index);
    this.selectedTitle = title;
    this.productPage = productPage;
  }

  async userOpensCart() {
    await this.productPage.openCart();
  }

  async cartShouldContainSelectedProduct() {
    expect(this.selectedTitle, 'A product must be added before validating the cart').not.toBe('');
    await this.productPage.expectCartToContain(this.selectedTitle);
  }
}
