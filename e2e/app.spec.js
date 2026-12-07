import { test, expect } from "@playwright/test";

test.describe("こどもしょうぎ AI — ブラウザー動作検査", () => {
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => {
      localStorage.setItem("komaCfg", JSON.stringify({
        level: 5,
        think: 0,
        inference: 4,
        manual: true,
        help: false,
        bg: "default",
        url: ""
      }));
    });
  });

  test("アプリが読み込まれ、盤面・持ち駒・元のガラスUIが表示される", async ({ page }) => {
    const pageErrors = [];
    page.on("pageerror", error => pageErrors.push(error.message));

    await page.goto("/");
    await expect(page.locator("header h1")).toContainText("こどもしょうぎ AI");
    await expect(page.locator("#board .cell")).toHaveCount(12);
    await expect(page.locator("#player-hand")).toBeVisible();
    await expect(page.locator("#enemy-hand")).toBeVisible();
    await expect(page.locator("#settings-modal")).toBeHidden();
    await expect(page.locator("#board .cell")).toHaveCount(12);
    await expect(page.locator('link[rel="stylesheet"]')).toHaveCount(1);
    const modalDisplay = await page.locator("#settings-modal").evaluate(element => getComputedStyle(element).display);
    expect(modalDisplay).toBe("none");

    const styleState = await page.locator("header").evaluate(element => {
      const style = getComputedStyle(element);
      return {
        background: style.backgroundColor,
        radius: style.borderRadius,
        shadow: style.boxShadow
      };
    });
    expect(styleState.radius).not.toBe("0px");
    expect(styleState.shadow).not.toBe("none");
    expect(pageErrors).toEqual([]);
  });

  test("駒をタップして合法手へ移動でき、捕獲駒が持ち駒に入る", async ({ page }) => {
    await page.goto("/");
    const source = page.locator('#board .cell[data-row="2"][data-col="1"] .piece');
    const target = page.locator('#board .cell[data-row="1"][data-col="1"]');

    await source.dispatchEvent("click");
    await target.dispatchEvent("click");

    await expect(page.locator('#board .cell[data-row="1"][data-col="1"] .piece')).toHaveCount(1);
    await expect(page.locator("#player-hand .piece")).toHaveCount(1);
    await expect(page.locator('#board .cell[data-row="2"][data-col="1"] .piece')).toHaveCount(0);
  });


  test("持ち駒をタップ選択して空きマスへ打てる", async ({ page }) => {
    await page.goto("/");
    // Human captures the opposing chick, then the computer makes a legal
    // manual-mode move so the human can use the captured piece.
    await page.locator('#board .cell[data-row="2"][data-col="1"]').click();
    await page.locator('#board .cell[data-row="1"][data-col="1"]').click();
    await expect(page.locator("#player-hand .piece")).toHaveCount(1);

    await page.locator('#board .cell[data-row="0"][data-col="0"]').click();
    await page.locator('#board .cell[data-row="1"][data-col="0"]').click();

    const handPiece = page.locator("#player-hand .piece").first();
    await handPiece.click();
    await expect(handPiece).toHaveClass(/chosen/);
    await page.locator('#board .cell[data-row="2"][data-col="1"]').click();

    await expect(page.locator("#player-hand .piece")).toHaveCount(0);
    await expect(page.locator('#board .cell[data-row="2"][data-col="1"] .piece')).toHaveCount(1);
    await expect(page.locator('#board .cell[data-row="2"][data-col="1"] .piece')).toHaveAttribute("data-type","chick");
  });

  test("ドラッグ＆ドロップでも一手だけ処理される", async ({ page }) => {
    await page.goto("/");
    const source = page.locator('#board .cell[data-row="2"][data-col="1"] .piece');
    const target = page.locator('#board .cell[data-row="1"][data-col="1"]');
    const sourceBox = await source.boundingBox();
    const targetBox = await target.boundingBox();
    expect(sourceBox).not.toBeNull();
    expect(targetBox).not.toBeNull();

    await page.mouse.move(sourceBox.x + sourceBox.width / 2, sourceBox.y + sourceBox.height / 2);
    await page.mouse.down();
    await page.mouse.move(targetBox.x + targetBox.width / 2, targetBox.y + targetBox.height / 2, { steps: 6 });
    await page.mouse.up();

    await expect(page.locator('#board .cell[data-row="1"][data-col="1"] .piece')).toHaveCount(1);
    await expect(page.locator("#player-hand .piece")).toHaveCount(1);
    await expect(page.locator('#board .cell[data-row="2"][data-col="1"] .piece')).toHaveCount(0);
  });

  test("設定モーダルの開閉とiPhone設定の保存が動作する", async ({ page }) => {
    await page.goto("/");
    await page.locator("#btn-open-settings").click();
    await expect(page.locator("#settings-modal")).toBeVisible();

    await page.locator("#inp-level").evaluate(element => {
      element.value = "17";
      element.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await page.locator("#inp-inference").evaluate(element => {
      element.value = "11";
      element.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await page.locator("#btn-save-settings").click();

    await expect(page.locator("#settings-modal")).toBeHidden();
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("komaCfg")));
    expect(saved.level).toBe(17);
    expect(saved.inference).toBe(11);
    expect(saved.manual).toBe(true);
  });

  test("ページとmanifestとService Workerがサブパス前提で応答する", async ({ page, request }) => {
    await page.goto("/");
    const manifest = await request.get("/manifest.webmanifest");
    const worker = await request.get("/sw.js");
    const diagnostic = await request.get("/gpu-check.html");

    expect(manifest.ok()).toBeTruthy();
    expect(worker.ok()).toBeTruthy();
    expect(diagnostic.ok()).toBeTruthy();
    await expect(page.locator('link[rel="manifest"]')).toHaveAttribute("href", "./manifest.webmanifest");
  });

  test("GPU診断ページが例外でクラッシュせず結果を表示する", async ({ page }) => {
    const pageErrors = [];
    page.on("pageerror", error => pageErrors.push(error.message));

    test.setTimeout(60000);
    await page.goto("/gpu-check.html");
    await expect(page.locator("h1")).toContainText("WebGPU 動作診断");
    await expect(page.locator("#state")).toHaveText("診断スクリプト読み込み済み");
    await page.locator("#run").click();
    await expect(page.locator("#log")).toContainText("1. HTTPS / Secure Context:");
    await expect(page.locator("#run")).toHaveText("もう一度GPUテスト", { timeout: 45000 });
    expect(pageErrors).toEqual([]);
  });
});
