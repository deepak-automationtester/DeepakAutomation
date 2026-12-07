import { expect, type Locator, type Page } from '@playwright/test';
import { BasePage } from './BasePage';

export type SortOption =
  | 'featured'
  | 'price-asc-rank'
  | 'price-desc-rank'
  | 'review-rank'
  | 'date-desc-rank';

export interface ProductSummary {
  title: string;
  price: number | null;
}

export class AmazonPage extends BasePage {
  // ---- Locators ----
  readonly Under500: Locator;
  readonly Under100: Locator;
  readonly search: Locator;
  readonly searchButton: Locator;
  readonly searchresult: Locator;
  readonly sortDropdown: Locator;
  readonly productTitle: Locator;
  readonly productPrice: Locator;
  readonly addToCartButton: Locator;
  readonly cartCount: Locator;
  readonly cartItems: Locator;
  readonly cartItemValidation: Locator;
  readonly locationLink: Locator;
  readonly pincodeInput: Locator;

  constructor(page: Page) {
    super(page);
    // Price refinements in the left nav (text varies slightly by locale, so match loosely)
    this.Under500 = page.locator('#s-refinements').getByRole('link', { name: /under\s*₹?\s*500/i }).first();
    this.Under100 = page.locator('#s-refinements').getByRole('link', { name: /under\s*₹?\s*100\b/i }).first();
    this.search = page.locator('#twotabsearchtextbox');
    this.searchButton = page.locator('#nav-search-submit-button');
    this.searchresult = page.locator('//div[@role="listitem"]');
    this.sortDropdown = page.locator('#s-result-sort-select');
    this.productTitle = page.locator('span#productTitle');
    this.productPrice = page.locator('.a-price-whole').first();
    this.addToCartButton = page.locator('#add-to-cart-button, [name="submit.add-to-cart"]').first();
    this.cartCount = page.locator('#nav-cart-count');
    this.cartItems = page.locator('#sc-active-cart .sc-list-item');
    this.cartItemValidation = page.locator('//span[@class="a-truncate-cut"]');
    this.locationLink = page.locator('#nav-global-location-popover-link');
    this.pincodeInput = page.locator('#GLUXZipUpdateInput');
  }

  // ---- Navigation ----

  async open(path = '/') {
    await super.open(path);
    await this.assertNoCaptcha();
    await this.dismissInterruptions();
  }

  /** Navigates to the Amazon home page (baseURL from playwright.config.ts). */
  async navigateToAmazon(url = '/') {
    await this.open(url);
    await expect(this.page).toHaveTitle(/amazon/i);
    await expect(this.search).toBeVisible();
  }

  /** Clicks the search box, types the product name and submits the search. */
  async searchProduct(productName: string) {
    await this.search.click();
    await this.search.fill(productName);
    await Promise.all([this.page.waitForURL(/[?&]k=/), this.searchButton.click()]);
    await this.assertNoCaptcha();
    await expect(this.searchresult.first()).toBeVisible();
  }

  /** Clears banners / "Continue shopping" interstitials that randomly block clicks. */
  async dismissInterruptions() {
    const candidates = [
      this.page.getByRole('button', { name: /^(accept|accept all)$/i }),
      this.page.getByRole('button', { name: /continue shopping/i }),
      this.page.getByRole('button', { name: /^(not now|no thanks|dismiss)$/i }),
    ];
    for (const candidate of candidates) {
      if (await candidate.first().isVisible({ timeout: 500 }).catch(() => false)) {
        await candidate.first().click().catch(() => undefined);
      }
    }
  }

  /** Amazon may show a CAPTCHA to automated browsers; fail fast with a clear message. */
  async assertNoCaptcha() {
    const blocked = await this.page
      .locator('form[action*="validateCaptcha"], input#captchacharacters')
      .isVisible({ timeout: 500 })
      .catch(() => false);
    if (blocked) {
      throw new Error('Amazon served a CAPTCHA - automated traffic was blocked.');
    }
  }

  // ---- Delivery location ----

  async setDeliveryPincode(pincode: string) {
    await this.locationLink.click();
    await this.pincodeInput.fill(pincode);
    await this.page.locator('#GLUXZipUpdate input[type="submit"], #GLUXZipUpdate').first().click();
    const done = this.page.locator('#GLUXConfirmClose, button[name="glowDoneButton"]').first();
    if (await done.isVisible({ timeout: 2000 }).catch(() => false)) {
      await done.click();
    }
    await expect(this.locationLink).toContainText(pincode);
  }

  // ---- Search ----

  async searchFor(term: string) {
    await this.search.fill(term);
    await Promise.all([this.page.waitForURL(/[?&]k=/), this.searchButton.click()]);
    await this.assertNoCaptcha();
    await expect(this.searchresult.first()).toBeVisible();
  }

  async sortBy(option: SortOption) {
    // The native <select> is hidden behind a custom dropdown; set it by value.
    await this.sortDropdown.selectOption(option, { force: true });
    await this.page.waitForLoadState('domcontentloaded');
    await expect(this.searchresult.first()).toBeVisible();
  }

  async filterUnder500() {
    await this.Under500.click();
    await this.page.waitForLoadState('domcontentloaded');
    await expect(this.searchresult.first()).toBeVisible();
  }

  async filterUnder100() {
    await this.Under100.click();
    await this.page.waitForLoadState('domcontentloaded');
    await expect(this.searchresult.first()).toBeVisible();
  }

  /** Any other left-nav refinement, e.g. a brand or "4 Stars & Up". */
  async applyFilter(label: string | RegExp) {
    await this.page.locator('#s-refinements').getByRole('link', { name: label }).first().click();
    await this.page.waitForLoadState('domcontentloaded');
    await expect(this.searchresult.first()).toBeVisible();
  }

  // ---- Results ----

  /** Organic results only - sponsored cards reorder between runs and make tests flaky. */
  organicResults(): Locator {
    return this.searchresult.filter({
      has: this.page.locator('h2'),
      hasNot: this.page.locator('[aria-label*="Sponsored" i], .puis-sponsored-label-text'),
    });
  }

  async getResults(limit = 10): Promise<ProductSummary[]> {
    const cards = this.organicResults();
    const count = Math.min(await cards.count(), limit);
    const results: ProductSummary[] = [];
    for (let i = 0; i < count; i++) {
      const card = cards.nth(i);
      const title = (await card.locator('h2').first().innerText()).trim();
      const priceText = await card.locator('.a-price-whole').first().innerText().catch(() => '');
      results.push({ title, price: parsePrice(priceText) });
    }
    return results;
  }

  /**
   * Opens a result and returns the page showing the product. Handles both
   * same-tab navigation and results that open in a new tab.
   */
  async openResult(index: number): Promise<Page> {
    const link = this.organicResults().nth(index).locator('a:has(h2)').first();
    const popup = this.page.context().waitForEvent('page', { timeout: 3000 }).catch(() => null);
    await link.click();
    const newTab = await popup;
    const productPage = newTab ?? this.page;
    await productPage.waitForLoadState('domcontentloaded');
    await expect(productPage.locator('span#productTitle')).toBeVisible();
    return productPage;
  }

  // ---- Product page ----

  async getProductTitle(): Promise<string> {
    return (await this.productTitle.innerText()).trim();
  }

  async getProductPrice(): Promise<number | null> {
    return parsePrice(await this.productPrice.innerText());
  }

  async setQuantity(quantity: number) {
    await this.page.locator('#quantity').selectOption(String(quantity));
  }

  async addToCart() {
    const before = await this.getCartCount();
    await this.addToCartButton.click();
    await this.skipProtectionPlanUpsell();
    await expect.poll(() => this.getCartCount()).toBeGreaterThan(before);
  }

  /** Warranty side sheet appears after add-to-cart for some items. */
  private async skipProtectionPlanUpsell() {
    const skip = this.page
      .locator('#attachSiNoCoverage input, #attachSiNoCoverage-announce, #siNoCoverage-announce')
      .first();
    if (await skip.isVisible({ timeout: 1500 }).catch(() => false)) {
      await skip.click();
    }
  }

  // ---- Cart ----

  async getCartCount(): Promise<number> {
    return Number.parseInt((await this.cartCount.innerText()).trim(), 10) || 0;
  }

  async openCart() {
    await this.page.locator('#nav-cart').click();
    await this.page.waitForURL(/\/cart/);
    await expect(
      this.page.locator('#sc-active-cart, #sc-empty-cart, .sc-your-amazon-cart-is-empty').first(),
    ).toBeVisible();
  }

  async cartTitles(): Promise<string[]> {
    return (await this.cartItems.locator('.sc-product-title, .a-truncate-cut').allInnerTexts()).map((t) =>
      t.trim(),
    );
  }

  /**
   * Opens the 0-based organic search result at `index`, adds it to the cart and
   * returns the product title (as shown on the product page) plus the page it was added on.
   */
  async addResultToCartByIndex(index: number): Promise<{ title: string; productPage: AmazonPage }> {
    const productTab = await this.openResult(index);
    const product = productTab === this.page ? this : new AmazonPage(productTab);
    const title = await product.getProductTitle();
    await product.addToCart();
    return { title, productPage: product };
  }

  /** Asserts the cart lists an item matching `title` (cart titles are often truncated, so match loosely). */
  async expectCartToContain(title: string) {
    const wanted = normalizeTitle(title);
    await expect
      .poll(async () => (await this.cartTitles()).some((t) => titlesMatch(wanted, t)), {
        message: `Cart should contain an item titled "${title}"`,
      })
      .toBe(true);
  }

  async removeFromCart(index = 0) {
    const before = await this.cartItems.count();
    await this.cartItems
      .nth(index)
      .locator('input[value="Delete"], [data-action="delete-active"] input')
      .first()
      .click();
    await expect(this.cartItems).toHaveCount(before - 1);
  }

  async emptyCart() {
    while ((await this.cartItems.count()) > 0) {
      await this.removeFromCart(0);
    }
  }

  // ---- Composite flow ----

  async searchAndAddFirstResult(term: string): Promise<string> {
    await this.searchFor(term);
    const productPage = await this.openResult(0);
    const product = productPage === this.page ? this : new AmazonPage(productPage);
    const title = await product.getProductTitle();
    await product.addToCart();
    return title;
  }
}

function normalizeTitle(raw: string): string {
  return raw.replace(/\s+/g, ' ').trim().toLowerCase();
}

/** Cart titles are truncated with an ellipsis, so accept a prefix match either way round. */
function titlesMatch(normalizedExpected: string, cartTitle: string): boolean {
  const actual = normalizeTitle(cartTitle).replace(/(\.{3}|…)$/, '').trim();
  return actual.length > 0 && (normalizedExpected.includes(actual) || actual.includes(normalizedExpected));
}

/** "1,29,999." -> 129999. Returns null when no digits are present. */
export function parsePrice(raw: string): number | null {
  const value = Number.parseFloat(raw.replace(/[^\d.]/g, '').replace(/\.$/, ''));
  return Number.isNaN(value) ? null : value;
}
