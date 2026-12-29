import { expect, test } from "@playwright/test";

test("login, student chat OS attendance, and zero console errors", async ({ page }) => {
  const errors: string[] = [];
  page.on("console", (msg) => {
    if (msg.type() === "error") errors.push(msg.text());
  });

  await page.goto("/");
  await expect(page.getByText("CampusGPT")).toBeVisible();

  // Quick demo login as Student (Arun Kumar R)
  await page.getByRole("button", { name: /Arun Kumar R/i }).click();

  // Accept DPDP privacy notice
  await page.getByRole("button", { name: /Accept/i }).click();

  // Ask OS attendance question
  await page.getByRole("button", { name: "What is my attendance in OS?" }).click();
  await expect(page.getByText(/78\.3%/)).toBeVisible();

  // Navigate to Student Dashboard
  await page.getByRole("link", { name: /Dashboard/i }).first().click();
  await expect(page.getByText("Subject Attendance")).toBeVisible();

  expect(errors).toEqual([]);
});
